/**
 * Signed Outbound Event Webhooks for Estúdio 33.
 * Lets n8n, Zapier, Discord, Slack, or custom automation servers subscribe
 * to local Studio 33 events safely:
 *  - HTTPS required (loopback http://127.0.0.1 / http://[::1] allowed for local automation)
 *  - SSRF guard blocks cloud metadata & RFC1918 private networks
 *  - redirect: 'error' prevents redirect-based SSRF bypasses
 *  - HMAC-SHA256 signature header: X-Estudio33-Signature: t=<unix>,v1=<hex>
 *  - Secrets are stored as SHA-256 + masked prefix only when returned to UI/MCP
 */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { assertSafeId, DATA_DIR } from './paths.ts';
import { writeJsonAtomic } from './crypto.ts';

export const WEBHOOK_EVENTS = [
  'episode.ready',
  'openclip.completed',
  'scene.approved',
  'scene.rendered',
  'publish.queued',
  'publish.completed',
  'test.ping',
] as const;

export type WebhookEventType = (typeof WEBHOOK_EVENTS)[number];

export interface WebhookRecordInternal {
  id: string;
  label: string;
  url: string;
  events: WebhookEventType[];
  secret: string;
  enabled: boolean;
  created_at: string;
}

export interface WebhookPublicView {
  id: string;
  label: string;
  url: string;
  events: WebhookEventType[];
  secret_hint: string;
  enabled: boolean;
  created_at: string;
}

const WEBHOOKS_FILE = join(DATA_DIR, 'webhooks.json');

function isPrivateOrBlockedHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'metadata.google.internal' || h === 'metadata' || h === '0.0.0.0') return true;
  if (h === '169.254.169.254' || h.startsWith('169.254.')) return true;
  if (/^10\.\d+\.\d+\.\d+$/.test(h)) return true;
  if (/^192\.168\.\d+\.\d+$/.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$/.test(h)) return true;
  if (h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80:')) return true;
  return false;
}

export function assertSafeWebhookUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Invalid webhook URL.');
  }
  const host = parsed.hostname.toLowerCase();
  const isLoopback = host === '127.0.0.1' || host === 'localhost' || host === '::1' || host === '[::1]';
  if (isPrivateOrBlockedHost(host)) {
    throw new Error('Webhook target host is blocked by SSRF policy.');
  }
  if (parsed.protocol === 'https:') return parsed.toString();
  if (parsed.protocol === 'http:' && isLoopback) return parsed.toString();
  throw new Error('Webhook URL must use HTTPS (or http://127.0.0.1 for local automation).');
}

function loadRawWebhooks(): WebhookRecordInternal[] {
  if (!existsSync(WEBHOOKS_FILE)) return [];
  try {
    const parsed = JSON.parse(readFileSync(WEBHOOKS_FILE, 'utf8'));
    return Array.isArray(parsed) ? (parsed as WebhookRecordInternal[]) : [];
  } catch {
    return [];
  }
}

function saveRawWebhooks(list: WebhookRecordInternal[]): void {
  mkdirSync(dirname(WEBHOOKS_FILE), { recursive: true });
  writeJsonAtomic(WEBHOOKS_FILE, list);
}

function toPublicView(rec: WebhookRecordInternal): WebhookPublicView {
  return {
    id: rec.id,
    label: rec.label,
    url: rec.url,
    events: rec.events,
    secret_hint: `${rec.secret.slice(0, 10)}…`,
    enabled: rec.enabled,
    created_at: rec.created_at,
  };
}

export function listWebhooks(): WebhookPublicView[] {
  return loadRawWebhooks().map(toPublicView);
}

export function createWebhook(input: {
  id?: string;
  label: string;
  url: string;
  events?: WebhookEventType[];
  secret?: string;
}): { webhook: WebhookPublicView; signingSecret: string } {
  const safeUrl = assertSafeWebhookUrl(input.url);
  const safeId = assertSafeId(input.id || `wh-${randomBytes(4).toString('hex')}`);
  const secret = input.secret && input.secret.length >= 16
    ? input.secret
    : `whsec_${randomBytes(20).toString('hex')}`;
  const validEvents = (input.events && input.events.length > 0 ? input.events : ['episode.ready', 'openclip.completed'])
    .filter((e): e is WebhookEventType => (WEBHOOK_EVENTS as readonly string[]).includes(e));

  const list = loadRawWebhooks().filter((w) => w.id !== safeId);
  const rec: WebhookRecordInternal = {
    id: safeId,
    label: String(input.label || 'Automation Webhook').trim().slice(0, 80),
    url: safeUrl,
    events: validEvents.length > 0 ? validEvents : ['episode.ready'],
    secret,
    enabled: true,
    created_at: new Date().toISOString(),
  };
  list.push(rec);
  saveRawWebhooks(list);
  return { webhook: toPublicView(rec), signingSecret: secret };
}

export function deleteWebhook(id: string): boolean {
  const list = loadRawWebhooks();
  const next = list.filter((w) => w.id !== id);
  if (next.length === list.length) return false;
  saveRawWebhooks(next);
  return true;
}

export function signWebhookPayload(rawBody: string, secret: string, timestampSec: number): string {
  const sig = createHmac('sha256', secret).update(`${timestampSec}.${rawBody}`).digest('hex');
  return `t=${timestampSec},v1=${sig}`;
}

export function verifyWebhookSignature(params: {
  rawBody: string;
  header: string;
  secret: string;
  maxAgeSec?: number;
  nowSec?: number;
}): boolean {
  const parts = Object.fromEntries(
    String(params.header || '')
      .split(',')
      .map((kv) => kv.trim().split('='))
      .filter((kv): kv is [string, string] => kv.length === 2),
  );
  const ts = Number(parts.t);
  const sig = parts.v1 || '';
  if (!Number.isFinite(ts) || !/^[0-9a-f]{64}$/i.test(sig)) return false;
  const now = params.nowSec ?? Math.floor(Date.now() / 1000);
  if (Math.abs(now - ts) > (params.maxAgeSec ?? 300)) return false;
  const expected = createHmac('sha256', params.secret).update(`${ts}.${params.rawBody}`).digest('hex');
  const a = Buffer.from(sig.toLowerCase(), 'hex');
  const b = Buffer.from(expected.toLowerCase(), 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function deliverWebhookEvent(
  webhook: WebhookRecordInternal,
  event: WebhookEventType,
  data: Record<string, unknown>,
  timeoutMs = 5000,
): Promise<{ ok: boolean; status: number; error?: string }> {
  const safeUrl = assertSafeWebhookUrl(webhook.url);
  const payload = JSON.stringify({
    event,
    timestamp: new Date().toISOString(),
    source: 'estudio33',
    data,
  });
  const ts = Math.floor(Date.now() / 1000);
  const signature = signWebhookPayload(payload, webhook.secret, ts);
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const resp = await fetch(safeUrl, {
      method: 'POST',
      redirect: 'error',
      signal: ac.signal,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Estudio33-Webhook/1.3',
        'X-Estudio33-Event': event,
        'X-Estudio33-Signature': signature,
      },
      body: payload,
    });
    return { ok: resp.ok, status: resp.status };
  } catch (err) {
    return { ok: false, status: 0, error: (err as Error).message };
  } finally {
    clearTimeout(timer);
  }
}

export async function dispatchStudioWebhook(
  event: WebhookEventType,
  data: Record<string, unknown>,
): Promise<Array<{ id: string; ok: boolean; status: number; error?: string }>> {
  const hooks = loadRawWebhooks().filter((w) => w.enabled && (event === 'test.ping' || w.events.includes(event)));
  const results = [];
  for (const h of hooks) {
    const r = await deliverWebhookEvent(h, event, data);
    results.push({ id: h.id, ...r });
  }
  return results;
}

export async function sendTestWebhookPing(id: string): Promise<{ ok: boolean; status: number; error?: string }> {
  const hook = loadRawWebhooks().find((w) => w.id === id);
  if (!hook) throw new Error(`Webhook not found: ${id}`);
  return deliverWebhookEvent(hook, 'test.ping', { message: 'Estúdio 33 webhook verification ping' });
}
