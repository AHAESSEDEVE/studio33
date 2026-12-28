import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { createSecretVault, redactSecrets, writeJsonAtomic } from '../core/crypto.ts';
import { logAudit } from '../core/db.ts';

export const VAULT_IG_USER_ID = 'ig_business_user_id';
export const VAULT_IG_ACCESS_TOKEN = 'ig_access_token';
export const VAULT_IG_GRAPH_VERSION = 'ig_graph_version';

export interface InstagramEndpoints {
  graphBase?: string;
  pollIntervalMs?: number;
  maxPolls?: number;
}

export function getInstagramCreds() {
  const vault = createSecretVault();
  const userId = process.env.IG_USER_ID?.trim() || vault.get(VAULT_IG_USER_ID)?.trim() || null;
  const accessToken = process.env.IG_ACCESS_TOKEN?.trim() || vault.get(VAULT_IG_ACCESS_TOKEN)?.trim() || null;
  const version = process.env.IG_GRAPH_VERSION?.trim() || vault.get(VAULT_IG_GRAPH_VERSION)?.trim() || 'v27.0';
  return { userId, accessToken, version };
}

export function getInstagramStatus() {
  const c = getInstagramCreds();
  return {
    configured: Boolean(c.userId && c.accessToken),
    userIdConfigured: Boolean(c.userId),
    tokenConfigured: Boolean(c.accessToken),
    graphVersion: c.version,
    backend: createSecretVault().backend,
    permissoesNecessarias: ['instagram_business_basic', 'instagram_business_content_publish'],
    notaVideoUrl: 'A Graph API oficial exige uma URL pública HTTPS do MP4 (ex.: Cloudflare R2, S3 ou servidor HTTPS próprio).',
  };
}

export function saveInstagramCreds(params: {
  userId: string;
  accessToken: string;
  graphVersion?: string;
}): { ok: boolean; backend: string } {
  const uid = params.userId.trim();
  const tok = params.accessToken.trim();
  if (!/^\d{6,25}$/.test(uid)) throw new Error('IG_USER_ID inválido (informe o ID numérico da conta Instagram Business/Creator).');
  if (tok.length < 16) throw new Error('IG_ACCESS_TOKEN inválido.');
  const vault = createSecretVault();
  vault.set(VAULT_IG_USER_ID, uid);
  vault.set(VAULT_IG_ACCESS_TOKEN, tok);
  if (params.graphVersion?.trim()) vault.set(VAULT_IG_GRAPH_VERSION, params.graphVersion.trim());
  return { ok: true, backend: vault.backend };
}

export function clearInstagramCreds(): void {
  const vault = createSecretVault();
  vault.delete(VAULT_IG_USER_ID);
  vault.delete(VAULT_IG_ACCESS_TOKEN);
  vault.delete(VAULT_IG_GRAPH_VERSION);
}

/**
 * Publicação REAL de Reels via Instagram Graph API oficial (3 etapas):
 *   1) POST /{version}/{ig-user-id}/media (media_type=REELS + video_url HTTPS pública)
 *   2) GET  /{version}/{creation-id}?fields=status_code,status (polling até FINISHED)
 *   3) POST /{version}/{ig-user-id}/media_publish (creation_id)
 */
export async function publishReelToInstagram(
  db: DatabaseSync,
  params: {
    projectId: string;
    projectDir: string;
    videoUrl: string;
    caption: string;
    shareToFeed?: boolean;
    dryRun: boolean;
    endpoints?: InstagramEndpoints;
  },
): Promise<{
  ok: boolean;
  creationId?: string;
  mediaId?: string;
  status: string;
  motivo: string;
}> {
  if (params.dryRun) {
    return { ok: false, status: 'dry_run_blocked', motivo: 'Modo dry_run ativo: publicação real no Instagram está bloqueada.' };
  }
  const creds = getInstagramCreds();
  if (!creds.userId || !creds.accessToken) {
    return { ok: false, status: 'no_credentials', motivo: 'Salve IG_USER_ID e IG_ACCESS_TOKEN no cofre (Vozes & Config → Instagram) antes de publicar.' };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(params.videoUrl.trim());
  } catch {
    return { ok: false, status: 'invalid_url', motivo: 'video_url inválida para Instagram Reels.' };
  }
  const allowLoopbackTest = Boolean(params.endpoints?.graphBase);
  if (parsedUrl.protocol !== 'https:' && !allowLoopbackTest) {
    return { ok: false, status: 'insecure_url', motivo: 'Instagram Graph API exige video_url pública em HTTPS (ex.: Cloudflare R2, S3 ou domínio HTTPS próprio).' };
  }

  const base = params.endpoints?.graphBase || 'https://graph.instagram.com';
  const ver = creds.version;

  // Etapa 1: criar container REELS
  const createBody = new URLSearchParams({
    media_type: 'REELS',
    video_url: parsedUrl.toString(),
    caption: params.caption.slice(0, 2200),
    share_to_feed: params.shareToFeed === false ? 'false' : 'true',
    access_token: creds.accessToken,
  });
  const cRes = await fetch(`${base}/${ver}/${encodeURIComponent(creds.userId)}/media`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: createBody.toString(),
    signal: AbortSignal.timeout(25_000),
  });
  if (!cRes.ok) {
    const errText = redactSecrets((await cRes.text()).slice(0, 220));
    return { ok: false, status: 'container_failed', motivo: `Falha ao criar container Reel (HTTP ${cRes.status}): ${errText}` };
  }
  const cJson = (await cRes.json()) as { id?: string };
  if (!cJson.id) return { ok: false, status: 'missing_creation_id', motivo: 'Instagram API não retornou ID do container.' };
  const creationId = cJson.id;

  // Etapa 2: polling até status_code = FINISHED
  const maxPolls = params.endpoints?.maxPolls ?? 16;
  const pollMs = params.endpoints?.pollIntervalMs ?? 3000;
  let statusCode = 'IN_PROGRESS';
  for (let p = 0; p < maxPolls; p++) {
    const sRes = await fetch(
      `${base}/${ver}/${encodeURIComponent(creationId)}?fields=status_code,status&access_token=${encodeURIComponent(creds.accessToken)}`,
      { signal: AbortSignal.timeout(15_000) },
    );
    if (sRes.ok) {
      const sJson = (await sRes.json()) as { status_code?: string; status?: string };
      statusCode = sJson.status_code || statusCode;
      if (statusCode === 'FINISHED') break;
      if (statusCode === 'ERROR' || statusCode === 'EXPIRED') {
        return {
          ok: false,
          creationId,
          status: statusCode,
          motivo: `Processamento do Reel falhou (${statusCode}: ${sJson.status || 'verifique codec H.264/AAC e URL pública'}).`,
        };
      }
    }
    if (p < maxPolls - 1 && pollMs > 0) await new Promise((r) => setTimeout(r, pollMs));
  }
  if (statusCode !== 'FINISHED') {
    return { ok: false, creationId, status: statusCode, motivo: `Container ainda processando (${statusCode}). Tente publicar novamente em instantes.` };
  }

  // Etapa 3: publicar container
  const pubBody = new URLSearchParams({
    creation_id: creationId,
    access_token: creds.accessToken,
  });
  const pRes = await fetch(`${base}/${ver}/${encodeURIComponent(creds.userId)}/media_publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: pubBody.toString(),
    signal: AbortSignal.timeout(25_000),
  });
  if (!pRes.ok) {
    const errText = redactSecrets((await pRes.text()).slice(0, 200));
    return { ok: false, creationId, status: 'publish_failed', motivo: `Falha ao publicar Reel (HTTP ${pRes.status}): ${errText}` };
  }
  const pJson = (await pRes.json()) as { id?: string };
  if (!pJson.id) return { ok: false, creationId, status: 'missing_media_id', motivo: 'Instagram não retornou media_id publicado.' };

  const recibo = {
    plataforma: 'instagram',
    simulado: false,
    projeto_id: params.projectId,
    creation_id: creationId,
    media_id: pJson.id,
    video_url: parsedUrl.toString(),
    share_to_feed: params.shareToFeed !== false,
    emitido_em: new Date().toISOString(),
  };
  writeJsonAtomic(join(params.projectDir, 'recibo-instagram.json'), recibo);
  logAudit(db, 'instagram_real', 'reel_published', { creationId, mediaId: pJson.id }, params.projectId);

  return {
    ok: true,
    creationId,
    mediaId: pJson.id,
    status: 'PUBLISHED',
    motivo: `Reel publicado no Instagram com sucesso (Media ID ${pJson.id}).`,
  };
}
