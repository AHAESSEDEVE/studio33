import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { createSecretVault, redactSecrets, sha256File, writeJsonAtomic } from '../core/crypto.ts';
import { logAudit } from '../core/db.ts';

export const VAULT_TT_ACCESS = 'tiktok_access_token';
export const VAULT_TT_REFRESH = 'tiktok_refresh_token';
export const VAULT_TT_CLIENT_KEY = 'tiktok_client_key';
export const VAULT_TT_CLIENT_SECRET = 'tiktok_client_secret';

export type TiktokPrivacy = 'SELF_ONLY' | 'MUTUAL_FOLLOW_FRIENDS' | 'FOLLOWER_OF_CREATOR' | 'PUBLIC_TO_EVERYONE';

export interface TiktokEndpoints {
  apiBase?: string;
  tokenUrl?: string;
  pollIntervalMs?: number;
  maxPolls?: number;
}

export function getTiktokCreds() {
  const vault = createSecretVault();
  const accessToken = process.env.TIKTOK_ACCESS_TOKEN?.trim() || vault.get(VAULT_TT_ACCESS)?.trim() || null;
  const refreshToken = process.env.TIKTOK_REFRESH_TOKEN?.trim() || vault.get(VAULT_TT_REFRESH)?.trim() || null;
  const clientKey = process.env.TIKTOK_CLIENT_KEY?.trim() || vault.get(VAULT_TT_CLIENT_KEY)?.trim() || null;
  const clientSecret = process.env.TIKTOK_CLIENT_SECRET?.trim() || vault.get(VAULT_TT_CLIENT_SECRET)?.trim() || null;
  return { accessToken, refreshToken, clientKey, clientSecret };
}

export function getTiktokStatus() {
  const c = getTiktokCreds();
  return {
    configured: Boolean(c.accessToken),
    canRefresh: Boolean(c.refreshToken && c.clientKey && c.clientSecret),
    backend: createSecretVault().backend,
    scopesNecessarios: ['video.publish', 'video.upload'],
    notaAuditoria: 'Apps TikTok ainda não auditados publicam apenas como SELF_ONLY (privado) ou Rascunhos Inbox.',
  };
}

export function saveTiktokCreds(params: {
  accessToken: string;
  refreshToken?: string;
  clientKey?: string;
  clientSecret?: string;
}): { ok: boolean; backend: string } {
  const tok = params.accessToken.trim();
  if (tok.length < 12) throw new Error('TIKTOK_ACCESS_TOKEN inválido.');
  const vault = createSecretVault();
  vault.set(VAULT_TT_ACCESS, tok);
  if (params.refreshToken?.trim()) vault.set(VAULT_TT_REFRESH, params.refreshToken.trim());
  if (params.clientKey?.trim()) vault.set(VAULT_TT_CLIENT_KEY, params.clientKey.trim());
  if (params.clientSecret?.trim()) vault.set(VAULT_TT_CLIENT_SECRET, params.clientSecret.trim());
  return { ok: true, backend: vault.backend };
}

export function clearTiktokCreds(): void {
  const vault = createSecretVault();
  vault.delete(VAULT_TT_ACCESS);
  vault.delete(VAULT_TT_REFRESH);
  vault.delete(VAULT_TT_CLIENT_KEY);
  vault.delete(VAULT_TT_CLIENT_SECRET);
}

export async function refreshTiktokTokenIfNeeded(tokenUrl = 'https://open.tiktokapis.com/v2/oauth/token/'): Promise<string> {
  const c = getTiktokCreds();
  if (!c.refreshToken || !c.clientKey || !c.clientSecret) {
    if (c.accessToken) return c.accessToken;
    throw new Error('Credenciais TikTok não configuradas no cofre.');
  }
  const body = new URLSearchParams({
    client_key: c.clientKey,
    client_secret: c.clientSecret,
    grant_type: 'refresh_token',
    refresh_token: c.refreshToken,
  });
  const res = await fetch(tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Falha ao renovar token TikTok (HTTP ${res.status}).`);
  const data = (await res.json()) as { access_token?: string; refresh_token?: string };
  if (!data.access_token) throw new Error('Resposta de refresh TikTok sem access_token.');
  saveTiktokCreds({ accessToken: data.access_token, refreshToken: data.refresh_token || c.refreshToken });
  return data.access_token;
}

/**
 * Publicação REAL via TikTok Content Posting API v2 (FILE_UPLOAD chunked PUT + status/fetch).
 * Prefere vertical.mp4 (9:16 nativo) se existir no episódio; senão envia master.mp4.
 */
export async function publishVideoToTiktok(
  db: DatabaseSync,
  params: {
    projectId: string;
    projectDir: string;
    caption: string;
    mode: 'direct' | 'inbox';
    privacy?: TiktokPrivacy;
    dryRun: boolean;
    endpoints?: TiktokEndpoints;
  },
): Promise<{
  ok: boolean;
  publishId?: string;
  status: string;
  arquivoUsado?: string;
  motivo: string;
}> {
  if (params.dryRun) {
    return { ok: false, status: 'dry_run_blocked', motivo: 'Modo dry_run ativo: publicação real no TikTok está bloqueada.' };
  }
  const creds = getTiktokCreds();
  if (!creds.accessToken) {
    return { ok: false, status: 'no_credentials', motivo: 'Salve TIKTOK_ACCESS_TOKEN no cofre (Vozes & Config → TikTok) antes de publicar.' };
  }

  const verticalPath = join(params.projectDir, 'vertical.mp4');
  const masterPath = join(params.projectDir, 'master.mp4');
  const videoPath = existsSync(verticalPath) ? verticalPath : masterPath;
  if (!existsSync(videoPath)) {
    return { ok: false, status: 'missing_video', motivo: 'Nenhum MP4 encontrado para envio ao TikTok.' };
  }

  const apiBase = params.endpoints?.apiBase || 'https://open.tiktokapis.com';
  const fileBuf = readFileSync(videoPath);
  const videoSize = statSync(videoPath).size;
  // TikTok exige chunks entre 5 MB e 64 MB (ou tamanho exato quando <= 64 MB em 1 chunk)
  const MAX_SINGLE = 64 * 1024 * 1024;
  const CHUNK_SIZE = videoSize <= MAX_SINGLE ? videoSize : 10 * 1024 * 1024;
  const totalChunkCount = Math.ceil(videoSize / CHUNK_SIZE);

  const initPath = params.mode === 'inbox'
    ? '/v2/post/publish/inbox/video/init/'
    : '/v2/post/publish/video/init/';

  const payload = params.mode === 'inbox'
    ? {
        source_info: {
          source: 'FILE_UPLOAD',
          video_size: videoSize,
          chunk_size: CHUNK_SIZE,
          total_chunk_count: totalChunkCount,
        },
      }
    : {
        post_info: {
          privacy_level: params.privacy || 'SELF_ONLY',
          title: params.caption.slice(0, 2200),
          disable_comment: false,
          disable_duet: false,
          disable_stitch: false,
        },
        source_info: {
          source: 'FILE_UPLOAD',
          video_size: videoSize,
          chunk_size: CHUNK_SIZE,
          total_chunk_count: totalChunkCount,
        },
      };

  const initRes = await fetch(`${apiBase}${initPath}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${creds.accessToken}`,
      'Content-Type': 'application/json; charset=UTF-8',
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(25_000),
  });
  if (!initRes.ok) {
    const errText = redactSecrets((await initRes.text()).slice(0, 200));
    return { ok: false, status: 'init_failed', motivo: `TikTok init falhou (HTTP ${initRes.status}): ${errText}` };
  }
  const initJson = (await initRes.json()) as {
    data?: { publish_id?: string; upload_url?: string };
    error?: { code?: string; message?: string };
  };
  const publishId = initJson.data?.publish_id;
  const uploadUrl = initJson.data?.upload_url;
  if (!publishId || !uploadUrl) {
    return {
      ok: false,
      status: 'init_invalid',
      motivo: `TikTok não retornou publish_id/upload_url (${initJson.error?.code || 'erro'}: ${initJson.error?.message || 'sem detalhes'}).`,
    };
  }

  // Envio binário chunked (PUT com Content-Range)
  for (let i = 0; i < totalChunkCount; i++) {
    const start = i * CHUNK_SIZE;
    const end = Math.min(videoSize, start + CHUNK_SIZE) - 1;
    const slice = fileBuf.subarray(start, end + 1);
    const putRes = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': 'video/mp4',
        'Content-Length': String(slice.byteLength),
        'Content-Range': `bytes ${start}-${end}/${videoSize}`,
      },
      body: new Uint8Array(slice),
      signal: AbortSignal.timeout(10 * 60_000),
    });
    if (!putRes.ok && putRes.status !== 201 && putRes.status !== 206) {
      return { ok: false, status: 'upload_failed', publishId, motivo: `Falha no envio do chunk ${i + 1}/${totalChunkCount} ao TikTok (HTTP ${putRes.status}).` };
    }
  }

  // Polling status/fetch
  const maxPolls = params.endpoints?.maxPolls ?? 10;
  const pollMs = params.endpoints?.pollIntervalMs ?? 2500;
  let finalStatus = 'PROCESSING_UPLOAD';
  let failReason = '';
  for (let p = 0; p < maxPolls; p++) {
    const stRes = await fetch(`${apiBase}/v2/post/publish/status/fetch/`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${creds.accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
      },
      body: JSON.stringify({ publish_id: publishId }),
      signal: AbortSignal.timeout(15_000),
    });
    if (stRes.ok) {
      const stJson = (await stRes.json()) as { data?: { status?: string; fail_reason?: string } };
      finalStatus = stJson.data?.status || finalStatus;
      failReason = stJson.data?.fail_reason || '';
      if (finalStatus === 'PUBLISH_COMPLETE' || finalStatus === 'SEND_TO_USER_INBOX' || finalStatus === 'FAILED') break;
    }
    if (p < maxPolls - 1 && pollMs > 0) await new Promise((r) => setTimeout(r, pollMs));
  }

  const ok = finalStatus !== 'FAILED';
  const recibo = {
    plataforma: 'tiktok',
    simulado: false,
    projeto_id: params.projectId,
    modo: params.mode,
    privacidade: params.mode === 'inbox' ? 'INBOX_DRAFT' : (params.privacy || 'SELF_ONLY'),
    publish_id: publishId,
    status: finalStatus,
    fail_reason: failReason || null,
    arquivo: videoPath,
    sha256: sha256File(videoPath),
    emitido_em: new Date().toISOString(),
  };
  writeJsonAtomic(join(params.projectDir, 'recibo-tiktok.json'), recibo);
  logAudit(db, 'tiktok_real', ok ? 'publish_sent' : 'publish_failed', { publishId, finalStatus, mode: params.mode }, params.projectId);

  return {
    ok,
    publishId,
    status: finalStatus,
    arquivoUsado: videoPath.split(/[\\/]/).pop(),
    motivo: ok
      ? `TikTok (${params.mode}) status="${finalStatus}" (ID ${publishId}).`
      : `TikTok falhou (${failReason || 'sem detalhe'}).`,
  };
}
