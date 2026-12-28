import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from 'node:crypto';
import { chmodSync, existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { DATA_DIR, ensureRuntimeDirs } from './paths.ts';

export function sha256Buffer(buf: Buffer | Uint8Array): string {
  return createHash('sha256').update(buf).digest('hex');
}

export function sha256String(text: string): string {
  return sha256Buffer(Buffer.from(text, 'utf8'));
}

export function sha256File(filePath: string): string {
  return sha256Buffer(readFileSync(filePath));
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalJson(obj[k])).join(',') + '}';
}

export function hashObject(value: unknown): string {
  return sha256String(canonicalJson(value));
}

/**
 * Escrita atômica via arquivo temporário no mesmo filesystem + rename.
 */
export function writeFileAtomic(targetPath: string, data: string | Buffer, mode?: number): void {
  const tmpPath = `${targetPath}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
  writeFileSync(tmpPath, data, mode !== undefined ? { mode } : undefined);
  if (mode !== undefined) chmodSync(tmpPath, mode);
  renameSync(tmpPath, targetPath);
}

export function writeJsonAtomic(targetPath: string, value: unknown): void {
  writeFileAtomic(targetPath, JSON.stringify(value, null, 2) + '\n');
}

const SECRET_PATTERNS = [
  /AIza[0-9A-Za-z\-_]{20,}/g,
  /ya29\.[0-9A-Za-z\-_]{20,}/g,
  /GOCSPX-[0-9A-Za-z\-_]{16,}/g,
  /EAAG[0-9A-Za-z\-_]{20,}/g,
  /act\.[0-9A-Za-z\-_.]{16,}/g,
  /o33[-_][0-9A-Za-z\-_]{14,}/gi,
  /est33_[0-9A-Za-z\-_]{16,}/g,
  /whsec_[0-9A-Za-z\-_]{12,}/g,
  /sk[-_][0-9A-Za-z\-_]{16,}/g,
  /1\/\/[0-9A-Za-z\-_]{20,}/g,
  /(authorization\s*[:=]\s*["']?key\s+)[^\s"',&}]+/gi,
  /(access_token|refresh_token|client_secret|authorization|xi-api-key|x-goog-api-key|api[_-]?key|bearer)(\s*[:= ]\s*["']?(?:bearer\s+)?)[^\s"',&}]+/gi,
];

export function redactSecrets(input: string): string {
  let out = input;
  for (const re of SECRET_PATTERNS) {
    out = out.replace(re, (match, g1, g2) => {
      if (typeof g1 === "string" && typeof g2 === "string") return `${g1}${g2}[REDACTED]`;
      return '[REDACTED]';
    });
  }
  return out;
}

export interface SecretVault {
  backend: 'keyring' | 'encrypted_file';
  get(key: string): string | null;
  set(key: string, value: string): void;
  delete(key: string): void;
  listKeys(): string[];
}

interface EncryptedEnvelope {
  v: 1;
  salt: string;
  iv: string;
  tag: string;
  ciphertext: string;
}

function getOrCreateLocalKeyFile(): Buffer {
  ensureRuntimeDirs();
  const keyPath = join(DATA_DIR, '.vault.key');
  if (existsSync(keyPath)) {
    return readFileSync(keyPath);
  }
  const key = randomBytes(32);
  writeFileAtomic(keyPath, key, 0o600);
  return key;
}

function deriveKey(salt: Buffer): Buffer {
  const pass = process.env.ESTUDIO_VAULT_PASSPHRASE;
  if (pass && pass.length >= 8) {
    return scryptSync(pass, salt, 32);
  }
  const machineKey = getOrCreateLocalKeyFile();
  return scryptSync(machineKey, salt, 32);
}

function tryKeyringAvailable(): boolean {
  try {
    execFileSync('which', ['secret-tool'], { stdio: 'ignore' });
    return Boolean(process.env.DBUS_SESSION_BUS_ADDRESS);
  } catch {
    return false;
  }
}

export function createSecretVault(): SecretVault {
  const vaultFile = join(DATA_DIR, 'vault.enc.json');
  const useKeyring = process.env.ESTUDIO_FORCE_FILE_VAULT !== '1' && tryKeyringAvailable();

  const readStore = (): Record<string, string> => {
    if (!existsSync(vaultFile)) return {};
    const env = JSON.parse(readFileSync(vaultFile, 'utf8')) as EncryptedEnvelope;
    const key = deriveKey(Buffer.from(env.salt, 'base64'));
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(env.iv, 'base64'));
    decipher.setAuthTag(Buffer.from(env.tag, 'base64'));
    const plain = Buffer.concat([decipher.update(Buffer.from(env.ciphertext, 'base64')), decipher.final()]);
    return JSON.parse(plain.toString('utf8')) as Record<string, string>;
  };

  const writeStore = (obj: Record<string, string>): void => {
    ensureRuntimeDirs();
    const salt = randomBytes(16);
    const iv = randomBytes(12);
    const key = deriveKey(salt);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const ciphertext = Buffer.concat([cipher.update(Buffer.from(JSON.stringify(obj), 'utf8')), cipher.final()]);
    const tag = cipher.getAuthTag();
    const env: EncryptedEnvelope = {
      v: 1,
      salt: salt.toString('base64'),
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
      ciphertext: ciphertext.toString('base64'),
    };
    writeFileAtomic(vaultFile, JSON.stringify(env, null, 2), 0o600);
  };

  if (useKeyring) {
    return {
      backend: 'keyring',
      get(key) {
        try {
          const out = execFileSync('secret-tool', ['lookup', 'service', 'estudio-video', 'key', key], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
          return out.trim() || null;
        } catch {
          return readStore()[key] ?? null;
        }
      },
      set(key, value) {
        try {
          execFileSync('secret-tool', ['store', '--label=EstudioVideo', 'service', 'estudio-video', 'key', key], { input: value, stdio: ['pipe', 'ignore', 'ignore'] });
        } catch {
          const s = readStore();
          s[key] = value;
          writeStore(s);
        }
      },
      delete(key) {
        try {
          execFileSync('secret-tool', ['clear', 'service', 'estudio-video', 'key', key], { stdio: 'ignore' });
        } catch { /* fallback below */ }
        const s = readStore();
        if (key in s) {
          delete s[key];
          writeStore(s);
        }
      },
      listKeys() {
        return Object.keys(readStore());
      },
    };
  }

  return {
    backend: 'encrypted_file',
    get(key) {
      try {
        return readStore()[key] ?? null;
      } catch {
        return null;
      }
    },
    set(key, value) {
      const s = readStore();
      s[key] = value;
      writeStore(s);
    },
    delete(key) {
      const s = readStore();
      delete s[key];
      writeStore(s);
    },
    listKeys() {
      try {
        return Object.keys(readStore());
      } catch {
        return [];
      }
    },
  };
}
