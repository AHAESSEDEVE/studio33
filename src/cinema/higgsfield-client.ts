import { createHmac, timingSafeEqual } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { createSecretVault, redactSecrets, sha256Buffer, writeFileAtomic } from '../core/crypto.ts';
import { OUTPUT_DIR, resolveInside } from '../core/paths.ts';
import { commitReservation, recordCost, releaseReservation, reserveExternalBudget } from '../core/costs.ts';
import { logAudit } from '../core/db.ts';
import { getCameraPresetById } from './camera-presets.ts';

export const VAULT_HF_KEY_ID = 'higgsfield_api_key_id';
export const VAULT_HF_KEY_SECRET = 'higgsfield_api_key_secret';
export const VAULT_HF_WEBHOOK_SECRET = 'higgsfield_webhook_secret';
export const DEFAULT_HF_BASE_URL = 'https://api.higgsfield.ai';

export interface HiggsfieldStatus {
  configured: boolean;
  source: 'env' | 'vault' | 'none';
  backend: string;
  baseUrl: string;
  webhookSecretConfigured: boolean;
  maxConcurrencyDefault: number;
  models: {
    image: string[];
    video: string[];
    lipsync: string[];
  };
}

export function getHiggsfieldCreds(): { keyId: string; keySecret: string; source: 'env' | 'vault' } | null {
  const envId = process.env.HF_API_KEY_ID?.trim();
  const envSec = process.env.HF_API_KEY_SECRET?.trim();
  if (envId && envSec && envId.length >= 6 && envSec.length >= 12) {
    return { keyId: envId, keySecret: envSec, source: 'env' };
  }
  const v = createSecretVault();
  const vid = v.get(VAULT_HF_KEY_ID)?.trim();
  const vsec = v.get(VAULT_HF_KEY_SECRET)?.trim();
  if (vid && vsec && vid.length >= 6 && vsec.length >= 12) {
    return { keyId: vid, keySecret: vsec, source: 'vault' };
  }
  return null;
}

export function saveHiggsfieldCreds(keyId: string, keySecret: string, webhookSecret?: string): { ok: boolean; backend: string } {
  const id = keyId.trim();
  const secret = keySecret.trim();
  if (id.length < 6 || secret.length < 12) {
    throw new Error('Credenciais Higgsfield inválidas (informe Key ID e Key Secret completos de cloud.higgsfield.ai).');
  }
  const vault = createSecretVault();
  vault.set(VAULT_HF_KEY_ID, id);
  vault.set(VAULT_HF_KEY_SECRET, secret);
  if (webhookSecret && webhookSecret.trim().length >= 12) {
    vault.set(VAULT_HF_WEBHOOK_SECRET, webhookSecret.trim());
  }
  return { ok: true, backend: vault.backend };
}

export function clearHiggsfieldCreds(): { ok: boolean } {
  const vault = createSecretVault();
  vault.delete(VAULT_HF_KEY_ID);
  vault.delete(VAULT_HF_KEY_SECRET);
  vault.delete(VAULT_HF_WEBHOOK_SECRET);
  return { ok: true };
}

export function getHiggsfieldStatus(baseUrl = DEFAULT_HF_BASE_URL): HiggsfieldStatus {
  const creds = getHiggsfieldCreds();
  const v = createSecretVault();
  return {
    configured: Boolean(creds),
    source: creds ? creds.source : 'none',
    backend: v.backend,
    baseUrl,
    webhookSecretConfigured: Boolean(process.env.HF_WEBHOOK_SECRET || v.get(VAULT_HF_WEBHOOK_SECRET)),
    maxConcurrencyDefault: 2,
    models: {
      image: ['higgsfield-ai/soul/v2/standard', 'ideogram/v3', 'recraft/v3'],
      video: ['higgsfield-ai/dop/standard', 'kling/v2', 'seedance/v1', 'wan/v2.2', 'ltx/v2'],
      lipsync: ['higgsfield-ai/speak', 'kling/lipsync'],
    },
  };
}

function assertSafeHiggsfieldBaseUrl(rawUrl: string): string {
  const u = new URL(rawUrl.trim());
  const isLoopbackHttp = u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost');
  if (u.protocol !== 'https:' && !isLoopbackHttp) {
    throw new Error('Higgsfield baseUrl exige HTTPS (ou loopback 127.0.0.1 em testes).');
  }
  if (u.username || u.password) throw new Error('Credenciais embutidas na URL não são permitidas.');
  return u.origin + u.pathname.replace(/\/+$/, '');
}

/**
 * Verifies webhook HMAC signature headers (webhook-id, webhook-timestamp, webhook-signature) using timingSafeEqual.
 */
export function verifyHiggsfieldWebhookSignature(params: {
  rawBody: string;
  webhookId: string;
  webhookTimestamp: string;
  webhookSignature: string;
  signingSecret: string;
  toleranceSec?: number;
  nowSec?: number;
}): boolean {
  const nowSec = params.nowSec ?? Math.floor(Date.now() / 1000);
  const ts = Number(params.webhookTimestamp);
  if (!Number.isFinite(ts) || Math.abs(nowSec - ts) > (params.toleranceSec ?? 300)) return false;

  const cleanSecret = params.signingSecret.startsWith('whsec_')
    ? params.signingSecret.slice('whsec_'.length)
    : params.signingSecret;
  if (!cleanSecret) return false;

  const signedPayload = `${params.webhookId}.${params.webhookTimestamp}.${params.rawBody}`;
  const expectedHex = createHmac('sha256', cleanSecret).update(signedPayload, 'utf8').digest('hex');
  const providedCandidates = params.webhookSignature
    .split(',')
    .map((p) => p.trim().replace(/^v1[=,]/, '').replace(/^sha256=/, ''))
    .filter(Boolean);

  for (const cand of providedCandidates) {
    const a = Buffer.from(expectedHex, 'utf8');
    const b = Buffer.from(cand, 'utf8');
    if (a.length === b.length && timingSafeEqual(a, b)) return true;
  }
  return false;
}

export function estimateHiggsfieldCostUsd(params: {
  kind: 'image' | 'video' | 'lipsync';
  durationSec?: number;
  model?: string;
}): number {
  if (params.kind === 'image') return 0.04;
  const dur = Math.max(2, Math.min(30, params.durationSec ?? 5));
  const rate = params.kind === 'lipsync' ? 0.14 : (params.model || '').includes('kling') ? 0.18 : 0.10;
  return Number((dur * rate).toFixed(2));
}

export async function submitHiggsfieldJob(params: {
  db: DatabaseSync;
  projectId: string;
  kind: 'image' | 'video' | 'lipsync';
  modelPath: string;
  prompt: string;
  cameraPresetId?: string;
  durationSec?: number;
  aspectRatio?: '16:9' | '9:16' | '1:1';
  seed?: number;
  ceilingCentavos: number;
  usdToBrl?: number;
  baseUrl?: string;
  webhookUrl?: string;
  credsOverride?: { keyId: string; keySecret: string };
}): Promise<{ ok: boolean; requestId: string; status: string; estimatedUsd: number; estimatedBrlCentavos: number }> {
  const creds = params.credsOverride || getHiggsfieldCreds();
  if (!creds) throw new Error('Credenciais Higgsfield não configuradas (HF_API_KEY_ID / HF_API_KEY_SECRET).');

  const safeBase = assertSafeHiggsfieldBaseUrl(params.baseUrl || DEFAULT_HF_BASE_URL);
  const cleanModel = params.modelPath.replace(/^\/+|\/+$/g, '');
  if (!/^[a-zA-Z0-9._/-]{3,80}$/.test(cleanModel) || cleanModel.includes('..')) {
    throw new Error('Modelo Higgsfield inválido.');
  }

  const usd = estimateHiggsfieldCostUsd({ kind: params.kind, durationSec: params.durationSec, model: cleanModel });
  const fx = params.usdToBrl ?? 5.5;
  const estCentavos = Math.max(1, Math.round(usd * fx * 100));
  const dedupKey = `hf:${params.projectId}:${cleanModel}:${Date.now().toString(36)}`;

  const resv = reserveExternalBudget(params.db, {
    projectId: params.projectId,
    dedupKey,
    amountCentavos: estCentavos,
    ceilingCentavos: params.ceilingCentavos,
    reason: `Higgsfield ${params.kind} (${cleanModel}, ~US$ ${usd.toFixed(2)})`,
  });
  if (!resv.allowed) {
    throw new Error(resv.motivo || 'Orçamento externo bloqueou a chamada Higgsfield.');
  }

  const preset = params.cameraPresetId ? getCameraPresetById(params.cameraPresetId) : null;
  const fullPrompt = preset ? `${params.prompt.trim()}, ${preset.promptModifier}` : params.prompt.trim();
  const url = new URL(`${safeBase}/${cleanModel}`);
  if (params.webhookUrl) {
    const wu = new URL(params.webhookUrl);
    if (wu.protocol !== 'https:') throw new Error('hf_webhook exige URL HTTPS pública.');
    url.searchParams.set('hf_webhook', wu.toString());
  }

  try {
    const res = await fetch(url.toString(), {
      method: 'POST',
      headers: {
        Authorization: `Key ${creds.keyId}:${creds.keySecret}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        prompt: fullPrompt,
        aspect_ratio: params.aspectRatio ?? '16:9',
        ...(params.durationSec ? { duration: params.durationSec } : {}),
        ...(params.seed !== undefined ? { seed: params.seed } : {}),
      }),
      redirect: 'error',
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) {
      const txt = redactSecrets((await res.text()).slice(0, 240));
      if (resv.reservationId) releaseReservation(params.db, resv.reservationId);
      throw new Error(`Higgsfield HTTP ${res.status}: ${txt}`);
    }
    const payload = (await res.json()) as { request_id?: string; status?: string };
    const requestId = String(payload.request_id || '');
    if (!requestId) {
      if (resv.reservationId) releaseReservation(params.db, resv.reservationId);
      throw new Error('Higgsfield não retornou request_id.');
    }

    if (resv.reservationId) commitReservation(params.db, resv.reservationId);
    recordCost(params.db, {
      projectId: params.projectId,
      escopo: 'episodio',
      referenciaId: requestId,
      categoria: 'servico_api',
      descricao: `Higgsfield ${params.kind} (${cleanModel})`,
      estimadoCentavos: estCentavos,
      reservadoCentavos: estCentavos,
      realizadoCentavos: estCentavos,
      externoPago: true,
      dedupKey: `${dedupKey}:cost`,
    });
    logAudit(params.db, 'cinema33', 'higgsfield_submitted', { requestId, model: cleanModel, estCentavos }, params.projectId);
    return { ok: true, requestId, status: String(payload.status || 'queued'), estimatedUsd: usd, estimatedBrlCentavos: estCentavos };
  } catch (err) {
    if (resv.reservationId) {
      try { releaseReservation(params.db, resv.reservationId); } catch { /* ignore already released */ }
    }
    throw err;
  }
}

export async function getHiggsfieldJobStatus(params: {
  requestId: string;
  baseUrl?: string;
  credsOverride?: { keyId: string; keySecret: string };
}): Promise<{ requestId: string; status: string; mediaUrl: string | null; error: string | null }> {
  if (!/^[a-zA-Z0-9_-]{8,128}$/.test(params.requestId)) {
    throw new Error('request_id Higgsfield inválido.');
  }
  const creds = params.credsOverride || getHiggsfieldCreds();
  if (!creds) throw new Error('Credenciais Higgsfield não configuradas.');
  const safeBase = assertSafeHiggsfieldBaseUrl(params.baseUrl || DEFAULT_HF_BASE_URL);
  const res = await fetch(`${safeBase}/requests/${encodeURIComponent(params.requestId)}/status`, {
    headers: { Authorization: `Key ${creds.keyId}:${creds.keySecret}` },
    redirect: 'error',
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Falha ao consultar status Higgsfield (HTTP ${res.status}).`);
  const data = (await res.json()) as {
    status?: string;
    error?: string | null;
    payload?: { images?: Array<{ url?: string }>; video?: { url?: string } };
  };
  const mediaUrl = data.payload?.video?.url || data.payload?.images?.[0]?.url || null;
  if (mediaUrl) {
    const mu = new URL(mediaUrl);
    if (mu.protocol !== 'https:' && !(mu.protocol === 'http:' && (mu.hostname === '127.0.0.1' || mu.hostname === 'localhost'))) {
      throw new Error('URL de mídia retornada bloqueada (somente HTTPS ou loopback local).');
    }
  }
  return {
    requestId: params.requestId,
    status: String(data.status || 'unknown'),
    mediaUrl,
    error: data.error ? redactSecrets(String(data.error)) : null,
  };
}

function detectMediaMagic(buf: Buffer): 'mp4' | 'png' | 'jpg' | 'webp' | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return 'webp';
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') return 'mp4';
  return null;
}

/**
 * Downloads a Higgsfield result safely: HTTPS/loopback only, no redirects,
 * 250 MB cap, magic-bytes verification, SHA-256 digest, atomic write inside OUTPUT_DIR.
 */
export async function downloadHiggsfieldMediaSafe(params: {
  mediaUrl: string;
  targetRelPath: string;
  maxBytes?: number;
}): Promise<{ ok: boolean; path: string; kind: 'mp4' | 'png' | 'jpg' | 'webp'; bytes: number; sha256: string }> {
  const u = new URL(params.mediaUrl.trim());
  const isLoopback = u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost');
  if (u.protocol !== 'https:' && !isLoopback) {
    throw new Error('Download bloqueado: somente HTTPS ou loopback local são permitidos.');
  }
  if (u.hostname === '169.254.169.254') throw new Error('Endereço de metadados bloqueado.');
  const maxBytes = params.maxBytes ?? 250 * 1024 * 1024;
  const outPath = resolveInside(OUTPUT_DIR, params.targetRelPath);

  const res = await fetch(u.toString(), { redirect: 'error', signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`Download falhou (HTTP ${res.status}).`);
  const contentLen = Number(res.headers.get('content-length') || 0);
  if (contentLen > maxBytes) throw new Error(`Arquivo excede o limite seguro (${Math.round(maxBytes / 1024 ** 2)} MB).`);

  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > maxBytes) throw new Error(`Arquivo baixado excede o limite seguro.`);
  const kind = detectMediaMagic(buf);
  if (!kind) throw new Error('Formato inválido: magic bytes não correspondem a MP4/PNG/JPEG/WebP.');

  mkdirSync(dirname(outPath), { recursive: true });
  writeFileAtomic(outPath, buf);
  return { ok: true, path: outPath, kind, bytes: buf.length, sha256: sha256Buffer(buf) };
}
