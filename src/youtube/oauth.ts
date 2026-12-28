import { createHash, randomBytes } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { DatabaseSync } from 'node:sqlite';
import { createSecretVault, redactSecrets } from '../core/crypto.ts';
import { assertNotReferenceChannel } from '../core/config.ts';
import { logAudit } from '../core/db.ts';

export const YOUTUBE_SCOPES = {
  upload: 'https://www.googleapis.com/auth/youtube.upload',
  readonly: 'https://www.googleapis.com/auth/youtube.readonly',
  captions: 'https://www.googleapis.com/auth/youtube.force-ssl',
  analytics: 'https://www.googleapis.com/auth/yt-analytics.readonly',
} as const;

export const VAULT_YT_CLIENT_ID = 'yt_oauth_client_id';
export const VAULT_YT_CLIENT_SECRET = 'yt_oauth_client_secret';

export interface OAuthEndpoints {
  tokenUrl?: string;
  revokeUrl?: string;
  apiBase?: string;
}

export interface PkceSession {
  state: string;
  codeVerifier: string;
  codeChallenge: string;
  authUrl: string;
  redirectUri: string;
  scopes: string[];
}

export function getYoutubeOAuthClientCreds(): { clientId: string | null; clientSecret: string | null; source: 'env' | 'vault' | 'none' } {
  const envId = process.env.YOUTUBE_CLIENT_ID?.trim();
  const envSec = process.env.YOUTUBE_CLIENT_SECRET?.trim();
  if (envId && envSec) return { clientId: envId, clientSecret: envSec, source: 'env' };
  const vault = createSecretVault();
  const vId = vault.get(VAULT_YT_CLIENT_ID)?.trim() || null;
  const vSec = vault.get(VAULT_YT_CLIENT_SECRET)?.trim() || null;
  if (vId && vSec) return { clientId: vId, clientSecret: vSec, source: 'vault' };
  return { clientId: envId || vId, clientSecret: envSec || vSec, source: 'none' };
}

export function getYoutubeOAuthClientStatus() {
  const creds = getYoutubeOAuthClientCreds();
  return {
    clientIdConfigured: Boolean(creds.clientId),
    clientSecretConfigured: Boolean(creds.clientSecret),
    ready: Boolean(creds.clientId && creds.clientSecret),
    source: creds.source,
    backend: createSecretVault().backend,
  };
}

export function saveYoutubeOAuthClientCreds(clientId: string, clientSecret: string): { ok: boolean; backend: string } {
  const id = clientId.trim();
  const sec = clientSecret.trim();
  if (id.length < 12 || !id.includes('.apps.googleusercontent.com')) {
    throw new Error('YOUTUBE_CLIENT_ID inválido (esperado formato *.apps.googleusercontent.com).');
  }
  if (sec.length < 10) {
    throw new Error('YOUTUBE_CLIENT_SECRET inválido.');
  }
  const vault = createSecretVault();
  vault.set(VAULT_YT_CLIENT_ID, id);
  vault.set(VAULT_YT_CLIENT_SECRET, sec);
  return { ok: true, backend: vault.backend };
}

export function clearYoutubeOAuthClientCreds(): void {
  const vault = createSecretVault();
  vault.delete(VAULT_YT_CLIENT_ID);
  vault.delete(VAULT_YT_CLIENT_SECRET);
}

export function buildOAuthPkceUrl(options: {
  clientId: string;
  redirectUri?: string;
  scopes?: string[];
}): PkceSession {
  const redirectUri = options.redirectUri || 'http://127.0.0.1:4318/oauth2callback';
  const u = new URL(redirectUri);
  if (!['127.0.0.1', 'localhost'].includes(u.hostname)) {
    throw new Error('OAuth de aplicativo instalado exige redirect URI em loopback (127.0.0.1 ou localhost).');
  }
  const codeVerifier = randomBytes(32).toString('base64url');
  const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
  const state = randomBytes(16).toString('hex');
  const scopes = options.scopes ?? [
    YOUTUBE_SCOPES.upload,
    YOUTUBE_SCOPES.readonly,
    YOUTUBE_SCOPES.captions,
    YOUTUBE_SCOPES.analytics,
  ];
  const params = new URLSearchParams({
    client_id: options.clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: scopes.join(' '),
    access_type: 'offline',
    prompt: 'consent',
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
  });
  return {
    state,
    codeVerifier,
    codeChallenge,
    authUrl: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
    redirectUri,
    scopes,
  };
}

export interface StoredOAuthTokens {
  accessToken: string;
  refreshToken?: string;
  expiresAtIso?: string;
  scope?: string;
}

export async function exchangeCodeForTokens(params: {
  code: string;
  codeVerifier: string;
  redirectUri: string;
  clientId: string;
  clientSecret: string;
  tokenUrl?: string;
}): Promise<StoredOAuthTokens> {
  const tokenUrl = params.tokenUrl || 'https://oauth2.googleapis.com/token';
  const body = new URLSearchParams({
    code: params.code,
    client_id: params.clientId,
    client_secret: params.clientSecret,
    redirect_uri: params.redirectUri,
    grant_type: 'authorization_code',
    code_verifier: params.codeVerifier,
  });
  const res = await fetch(tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) {
    throw new Error(`Falha na troca OAuth (HTTP ${res.status}): ${redactSecrets((await res.text()).slice(0, 200))}`);
  }
  const data = (await res.json()) as { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string };
  if (!data.access_token) throw new Error('Resposta OAuth sem access_token.');
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAtIso: data.expires_in ? new Date(Date.now() + data.expires_in * 1000).toISOString() : undefined,
    scope: data.scope,
  };
}

export async function fetchAuthenticatedChannelInfo(
  accessToken: string,
  apiBase = 'https://www.googleapis.com',
): Promise<{ channelId: string; nome: string; avatarUrl?: string }> {
  const res = await fetch(`${apiBase}/youtube/v3/channels?part=snippet&mine=true`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    throw new Error(`Falha ao consultar canal autenticado (HTTP ${res.status}).`);
  }
  const data = (await res.json()) as {
    items?: Array<{ id?: string; snippet?: { title?: string; thumbnails?: { default?: { url?: string } } } }>;
  };
  const ch = data.items?.[0];
  if (!ch?.id) throw new Error('Nenhum canal YouTube encontrado nesta conta Google.');
  return {
    channelId: ch.id,
    nome: ch.snippet?.title || ch.id,
    avatarUrl: ch.snippet?.thumbnails?.default?.url,
  };
}

/**
 * Renova automaticamente o access_token caso falte <= 90 s para expirar.
 */
export async function ensureFreshAccessToken(
  channelId: string,
  opts: { tokenUrl?: string; clientId?: string; clientSecret?: string } = {},
): Promise<string> {
  const vault = createSecretVault();
  const raw = vault.get(`yt_tokens:${channelId}`);
  if (!raw) throw new Error(`Sem tokens OAuth salvos no cofre para o canal ${channelId}.`);
  const tokens = JSON.parse(raw) as StoredOAuthTokens;
  const expiresMs = tokens.expiresAtIso ? new Date(tokens.expiresAtIso).getTime() : Number.POSITIVE_INFINITY;
  if (tokens.accessToken && expiresMs - Date.now() > 90_000) {
    return tokens.accessToken;
  }
  if (!tokens.refreshToken) {
    throw new Error('Access token expirado e sem refresh_token. Reconecte o canal via OAuth.');
  }
  const creds = getYoutubeOAuthClientCreds();
  const clientId = opts.clientId || creds.clientId;
  const clientSecret = opts.clientSecret || creds.clientSecret;
  if (!clientId || !clientSecret) {
    throw new Error('YOUTUBE_CLIENT_ID/SECRET ausentes para renovar token OAuth.');
  }
  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: tokens.refreshToken,
    grant_type: 'refresh_token',
  });
  const res = await fetch(opts.tokenUrl || 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) {
    throw new Error(`Falha ao renovar token OAuth (HTTP ${res.status}). Reconecte o canal.`);
  }
  const refreshed = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!refreshed.access_token) throw new Error('Resposta de refresh sem access_token.');
  const updated: StoredOAuthTokens = {
    ...tokens,
    accessToken: refreshed.access_token,
    expiresAtIso: refreshed.expires_in ? new Date(Date.now() + refreshed.expires_in * 1000).toISOString() : undefined,
  };
  vault.set(`yt_tokens:${channelId}`, JSON.stringify(updated));
  return updated.accessToken;
}

let activeOAuthServer: Server | null = null;
let oauthFlowState: {
  status: 'ocioso' | 'aguardando_navegador' | 'conectado' | 'erro';
  authUrl: string | null;
  channelId: string | null;
  channelName: string | null;
  erro: string | null;
} = { status: 'ocioso', authUrl: null, channelId: null, channelName: null, erro: null };

export function getOAuthFlowState() {
  return { ...oauthFlowState };
}

/**
 * Inicia servidor de callback OAuth 2.0 loopback real (127.0.0.1:4318/oauth2callback).
 */
export async function startRealOAuthLoginFlow(
  db: DatabaseSync,
  options: { callbackPort?: number; endpoints?: OAuthEndpoints } = {},
): Promise<{ authUrl: string; redirectUri: string; state: string }> {
  const creds = getYoutubeOAuthClientCreds();
  if (!creds.clientId || !creds.clientSecret) {
    throw new Error('Salve YOUTUBE_CLIENT_ID e YOUTUBE_CLIENT_SECRET no cofre antes de conectar o canal.');
  }
  if (activeOAuthServer) {
    try { activeOAuthServer.close(); } catch { /* ignore */ }
    activeOAuthServer = null;
  }
  const port = options.callbackPort ?? 4318;
  const redirectUri = `http://127.0.0.1:${port}/oauth2callback`;
  const pkce = buildOAuthPkceUrl({ clientId: creds.clientId, redirectUri });

  oauthFlowState = { status: 'aguardando_navegador', authUrl: pkce.authUrl, channelId: null, channelName: null, erro: null };

  const server = createServer(async (req, res) => {
    try {
      const u = new URL(req.url || '/', `http://127.0.0.1:${port}`);
      if (u.pathname !== '/oauth2callback') {
        res.writeHead(404).end('Not found');
        return;
      }
      const errParam = u.searchParams.get('error');
      const code = u.searchParams.get('code');
      const st = u.searchParams.get('state');
      if (errParam) throw new Error(`Consentimento recusado pelo Google: ${errParam}`);
      if (!st || st !== pkce.state) throw new Error('Parâmetro state inválido (proteção CSRF).');
      if (!code) throw new Error('Código OAuth ausente no callback.');

      const tokens = await exchangeCodeForTokens({
        code,
        codeVerifier: pkce.codeVerifier,
        redirectUri,
        clientId: creds.clientId!,
        clientSecret: creds.clientSecret!,
        tokenUrl: options.endpoints?.tokenUrl,
      });
      const ch = await fetchAuthenticatedChannelInfo(tokens.accessToken, options.endpoints?.apiBase);
      assertNotReferenceChannel(ch.channelId);
      assertNotReferenceChannel(ch.nome);
      registerConnectedChannel(db, {
        channelId: ch.channelId,
        nome: ch.nome,
        avatarUrl: ch.avatarUrl,
        origem: 'oauth_real',
        scopes: pkce.scopes,
        tokens,
      });
      oauthFlowState = { status: 'conectado', authUrl: null, channelId: ch.channelId, channelName: ch.nome, erro: null };
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<html><body style="font-family:sans-serif;background:#0b1120;color:#fff;padding:48px;text-align:center;"><h2>Canal conectado com sucesso!</h2><p>${ch.nome} (${ch.channelId})</p><p>Você já pode fechar esta janela e voltar ao Estúdio de Vídeo.</p></body></html>`);
    } catch (err) {
      const msg = redactSecrets((err as Error).message);
      oauthFlowState = { status: 'erro', authUrl: null, channelId: null, channelName: null, erro: msg };
      res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<html><body style="font-family:sans-serif;background:#0b1120;color:#fca5a5;padding:48px;text-align:center;"><h2>Falha ao conectar canal</h2><p>${msg}</p></body></html>`);
    } finally {
      setTimeout(() => {
        try { server.close(); } catch { /* ignore */ }
        if (activeOAuthServer === server) activeOAuthServer = null;
      }, 250);
    }
  });
  activeOAuthServer = server;
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve());
  });
  // Timeout de segurança: fecha servidor de callback após 5 min
  setTimeout(() => {
    if (activeOAuthServer === server) {
      try { server.close(); } catch { /* ignore */ }
      activeOAuthServer = null;
      if (oauthFlowState.status === 'aguardando_navegador') {
        oauthFlowState = { status: 'erro', authUrl: null, channelId: null, channelName: null, erro: 'Tempo limite do login OAuth (5 min) expirou.' };
      }
    }
  }, 5 * 60_000).unref();

  return { authUrl: pkce.authUrl, redirectUri, state: pkce.state };
}

export function registerConnectedChannel(
  db: DatabaseSync,
  params: {
    channelId: string;
    nome: string;
    avatarUrl?: string;
    origem: 'simulado' | 'oauth_real';
    scopes: string[];
    tokens?: StoredOAuthTokens;
  },
): void {
  assertNotReferenceChannel(params.channelId);
  assertNotReferenceChannel(params.nome);
  const now = new Date().toISOString();
  db.prepare(`
    INSERT OR REPLACE INTO channels (id, nome, avatar_url, origem, confirmado, escopos_json, conectado_em, revogado_em)
    VALUES (?, ?, ?, ?, 1, ?, ?, NULL)
  `).run(params.channelId, params.nome, params.avatarUrl ?? null, params.origem, JSON.stringify(params.scopes), now);

  if (params.tokens) {
    const vault = createSecretVault();
    vault.set(`yt_tokens:${params.channelId}`, JSON.stringify(params.tokens));
  }
  logAudit(db, 'oauth', 'channel_connected', { channelId: params.channelId, origem: params.origem, scopes: params.scopes });
}

export async function revokeRemoteAndLocalChannel(
  db: DatabaseSync,
  channelId: string,
  revokeUrl = 'https://oauth2.googleapis.com/revoke',
): Promise<{ deletedTokens: boolean; remoteRevoked: boolean }> {
  const vault = createSecretVault();
  let remoteRevoked = false;
  try {
    const raw = vault.get(`yt_tokens:${channelId}`);
    if (raw) {
      const tokens = JSON.parse(raw) as StoredOAuthTokens;
      const toRevoke = tokens.refreshToken || tokens.accessToken;
      if (toRevoke) {
        const res = await fetch(revokeUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ token: toRevoke }).toString(),
          signal: AbortSignal.timeout(10_000),
        });
        remoteRevoked = res.ok;
      }
    }
  } catch { /* sempre limpa localmente mesmo sem rede */ }
  revokeAndDisconnectChannel(db, channelId);
  return { deletedTokens: true, remoteRevoked };
}

export function revokeAndDisconnectChannel(db: DatabaseSync, channelId: string): { deletedTokens: boolean } {
  const vault = createSecretVault();
  vault.delete(`yt_tokens:${channelId}`);
  db.prepare(`UPDATE channels SET revogado_em = ?, confirmado = 0 WHERE id = ?`).run(new Date().toISOString(), channelId);
  logAudit(db, 'oauth', 'channel_revoked_disconnected', { channelId });
  return { deletedTokens: true };
}

export function getConnectedChannel(db: DatabaseSync, channelId: string): {
  id: string;
  nome: string;
  origem: string;
  confirmado: number;
  revogado_em: string | null;
} | null {
  const row = db.prepare('SELECT id, nome, origem, confirmado, revogado_em FROM channels WHERE id = ?').get(channelId) as
    | { id: string; nome: string; origem: string; confirmado: number; revogado_em: string | null }
    | undefined;
  return row ?? null;
}
