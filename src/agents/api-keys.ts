import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { join } from 'node:path';
import { DATA_DIR } from '../core/paths.ts';
import { sha256String, writeJsonAtomic } from '../core/crypto.ts';

export type ApiScope = 'read' | 'scenes:write' | 'cinema:write' | 'generate:write';

export const ALL_API_SCOPES: ApiScope[] = ['read', 'scenes:write', 'cinema:write', 'generate:write'];

export interface StoredApiKey {
  id: string;
  label: string;
  prefix: string;
  hash: string;
  scopes: ApiScope[];
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
}

export type PublicApiKeyView = Omit<StoredApiKey, 'hash'>;

function keysFilePath(): string {
  mkdirSync(DATA_DIR, { recursive: true });
  return join(DATA_DIR, 'api-keys.json');
}

function readAll(): StoredApiKey[] {
  const fp = keysFilePath();
  if (!existsSync(fp)) return [];
  try {
    const raw = JSON.parse(readFileSync(fp, 'utf8'));
    return Array.isArray(raw) ? (raw as StoredApiKey[]) : [];
  } catch {
    return [];
  }
}

function writeAll(items: StoredApiKey[]): void {
  writeJsonAtomic(keysFilePath(), items);
}

export function listApiKeys(): PublicApiKeyView[] {
  return readAll().map(({ hash: _h, ...pub }) => pub);
}

export function createApiKey(label: string, scopes: ApiScope[] = ['read', 'scenes:write', 'cinema:write']): {
  key: string;
  meta: PublicApiKeyView;
} {
  const cleanLabel = label.trim().slice(0, 64) || 'MCP / External Agent';
  const validScopes = [...new Set(scopes.filter((s) => ALL_API_SCOPES.includes(s)))];
  if (validScopes.length === 0) validScopes.push('read');

  const secret = `est33_${randomBytes(24).toString('hex')}`;
  const stored: StoredApiKey = {
    id: `key-${randomBytes(6).toString('hex')}`,
    label: cleanLabel,
    prefix: `${secret.slice(0, 12)}…${secret.slice(-4)}`,
    hash: sha256String(secret),
    scopes: validScopes,
    created_at: new Date().toISOString(),
    last_used_at: null,
    revoked_at: null,
  };
  const all = readAll();
  all.unshift(stored);
  writeAll(all.slice(0, 50));
  const { hash: _h, ...meta } = stored;
  return { key: secret, meta };
}

export function revokeApiKey(id: string): boolean {
  const all = readAll();
  const hit = all.find((k) => k.id === id);
  if (!hit) return false;
  hit.revoked_at = new Date().toISOString();
  writeAll(all);
  return true;
}

export function verifyApiKey(rawToken: string, requiredScope?: ApiScope): {
  ok: boolean;
  key?: PublicApiKeyView;
  reason?: string;
} {
  const token = rawToken.trim();
  if (!token.startsWith('est33_') || token.length < 30) {
    return { ok: false, reason: 'Invalid API key format.' };
  }
  const candHash = Buffer.from(sha256String(token), 'utf8');
  const all = readAll();
  for (const rec of all) {
    if (rec.revoked_at) continue;
    const storedHash = Buffer.from(rec.hash, 'utf8');
    if (storedHash.length === candHash.length && timingSafeEqual(storedHash, candHash)) {
      if (requiredScope && !rec.scopes.includes(requiredScope)) {
        return { ok: false, reason: `Missing required scope: ${requiredScope}` };
      }
      rec.last_used_at = new Date().toISOString();
      writeAll(all);
      const { hash: _h, ...pub } = rec;
      return { ok: true, key: pub };
    }
  }
  return { ok: false, reason: 'API key not found or revoked.' };
}
