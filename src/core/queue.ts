import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { logAudit, withTransaction } from './db.ts';
import { hashObject } from './crypto.ts';

export type JobStatus = 'queued' | 'leased' | 'completed' | 'failed' | 'cancelled';

export interface JobRow {
  id: string;
  project_id: string;
  kind: string;
  dedup_key: string;
  payload_json: string;
  status: JobStatus;
  attempts: number;
  max_attempts: number;
  next_run_at: number;
  lease_owner: string | null;
  lease_expires_at: number | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface EnqueueOptions {
  projectId: string;
  kind: string;
  payload: Record<string, unknown>;
  dedupKey?: string;
  maxAttempts?: number;
}

export function enqueueJob(db: DatabaseSync, opts: EnqueueOptions): { job: JobRow; deduplicated: boolean } {
  const dedupKey = opts.dedupKey || `${opts.projectId}:${opts.kind}:${hashObject(opts.payload)}`;
  return withTransaction(db, () => {
    const existing = db.prepare('SELECT * FROM jobs WHERE dedup_key = ?').get(dedupKey) as JobRow | undefined;
    if (existing) {
      return { job: existing, deduplicated: true };
    }
    const id = `job-${randomUUID().slice(0, 12)}`;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO jobs (id, project_id, kind, dedup_key, payload_json, status, attempts, max_attempts, next_run_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 'queued', 0, ?, 0, ?, ?)
    `).run(id, opts.projectId, opts.kind, dedupKey, JSON.stringify(opts.payload), opts.maxAttempts ?? 3, now, now);
    const created = db.prepare('SELECT * FROM jobs WHERE id = ?').get(id) as unknown as JobRow;
    logAudit(db, 'queue', 'job_enqueued', { jobId: id, kind: opts.kind, dedupKey }, opts.projectId);
    return { job: created, deduplicated: false };
  });
}

export function reclaimExpiredLeases(db: DatabaseSync, nowMs = Date.now()): number {
  const result = db.prepare(`
    UPDATE jobs
       SET status = 'queued',
           lease_owner = NULL,
           lease_expires_at = NULL,
           updated_at = ?
     WHERE status = 'leased'
       AND lease_expires_at IS NOT NULL
       AND lease_expires_at < ?
  `).run(new Date(nowMs).toISOString(), nowMs);
  return Number(result.changes);
}

export function leaseNextJob(
  db: DatabaseSync,
  workerId: string,
  options: { kinds?: string[]; leaseMs?: number; maxConcurrentRenders?: number; nowMs?: number } = {},
): JobRow | null {
  const nowMs = options.nowMs ?? Date.now();
  const leaseMs = options.leaseMs ?? 120_000;
  const maxConcurrentRenders = options.maxConcurrentRenders ?? 1;

  return withTransaction(db, () => {
    reclaimExpiredLeases(db, nowMs);

    const activeRenders = (db.prepare(`
      SELECT COUNT(*) AS c FROM jobs WHERE status = 'leased' AND kind = 'render'
    `).get() as { c: number }).c;

    const candidates = db.prepare(`
      SELECT * FROM jobs
       WHERE status = 'queued' AND next_run_at <= ?
       ORDER BY created_at ASC
       LIMIT 25
    `).all(nowMs) as unknown as JobRow[];

    for (const job of candidates) {
      if (options.kinds && !options.kinds.includes(job.kind)) continue;
      if (job.kind === 'render' && activeRenders >= maxConcurrentRenders) continue;

      const updated = db.prepare(`
        UPDATE jobs
           SET status = 'leased',
               lease_owner = ?,
               lease_expires_at = ?,
               attempts = attempts + 1,
               updated_at = ?
         WHERE id = ? AND status = 'queued'
      `).run(workerId, nowMs + leaseMs, new Date(nowMs).toISOString(), job.id);

      if (Number(updated.changes) === 1) {
        return db.prepare('SELECT * FROM jobs WHERE id = ?').get(job.id) as unknown as JobRow;
      }
    }
    return null;
  });
}

export function completeJob(db: DatabaseSync, jobId: string): void {
  db.prepare(`
    UPDATE jobs SET status = 'completed', lease_owner = NULL, lease_expires_at = NULL, last_error = NULL, updated_at = ?
     WHERE id = ?
  `).run(new Date().toISOString(), jobId);
}

/**
 * Espera exponencial com jitter determinístico/aleatório para evitar rajadas.
 */
export function computeBackoffMs(attempt: number, baseMs = 1500, maxMs = 60_000, jitterRatio = 0.25): number {
  const exp = Math.min(maxMs, baseMs * Math.pow(2, Math.max(0, attempt - 1)));
  const jitter = Math.floor(exp * jitterRatio * Math.random());
  return exp + jitter;
}

export function failJob(db: DatabaseSync, jobId: string, errorMessage: string, retryable = true, nowMs = Date.now()): JobRow | null {
  return withTransaction(db, () => {
    const job = db.prepare('SELECT * FROM jobs WHERE id = ?').get(jobId) as unknown as JobRow | undefined;
    if (!job) return null;
    const canRetry = retryable && job.attempts < job.max_attempts;
    const nextStatus: JobStatus = canRetry ? 'queued' : 'failed';
    const nextRun = canRetry ? nowMs + computeBackoffMs(job.attempts) : 0;
    db.prepare(`
      UPDATE jobs
         SET status = ?,
             lease_owner = NULL,
             lease_expires_at = NULL,
             next_run_at = ?,
             last_error = ?,
             updated_at = ?
       WHERE id = ?
    `).run(nextStatus, nextRun, errorMessage.slice(0, 1000), new Date(nowMs).toISOString(), jobId);
    logAudit(db, 'queue', canRetry ? 'job_retry_scheduled' : 'job_failed', { jobId, attempts: job.attempts, error: errorMessage.slice(0, 200) }, job.project_id);
    return db.prepare('SELECT * FROM jobs WHERE id = ?').get(jobId) as unknown as JobRow;
  });
}

export function cancelProjectJobs(db: DatabaseSync, projectId: string): number {
  const res = db.prepare(`
    UPDATE jobs SET status = 'cancelled', lease_owner = NULL, lease_expires_at = NULL, updated_at = ?
     WHERE project_id = ? AND status IN ('queued', 'leased')
  `).run(new Date().toISOString(), projectId);
  logAudit(db, 'operator', 'project_jobs_cancelled', { cancelled: Number(res.changes) }, projectId);
  return Number(res.changes);
}

export function listJobs(db: DatabaseSync, projectId?: string): JobRow[] {
  if (projectId) {
    return db.prepare('SELECT * FROM jobs WHERE project_id = ? ORDER BY created_at DESC LIMIT 200').all(projectId) as unknown as JobRow[];
  }
  return db.prepare('SELECT * FROM jobs ORDER BY created_at DESC LIMIT 200').all() as unknown as JobRow[];
}
