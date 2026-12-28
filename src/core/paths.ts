import { existsSync, mkdirSync, readdirSync, realpathSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { delimiter, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export const IS_WINDOWS = process.platform === 'win32';
export const IS_MAC = process.platform === 'darwin';

export function venvBin(baseDir: string, name: string): string {
  return IS_WINDOWS
    ? join(baseDir, '.venv', 'Scripts', `${name}.exe`)
    : join(baseDir, '.venv', 'bin', name);
}

function findInSystemPath(names: string[]): string | null {
  const pathVal = process.env.PATH || '';
  if (!pathVal) return null;
  for (const dir of pathVal.split(delimiter)) {
    if (!dir) continue;
    for (const name of names) {
      const full = join(dir, name);
      if (existsSync(full)) return full;
    }
  }
  return null;
}

export const PROJECT_ROOT = resolve(process.env.ESTUDIO_ROOT || join(__dirname, '..', '..'));
export const CONFIG_DIR = join(PROJECT_ROOT, 'config');
export const EXAMPLES_DIR = join(PROJECT_ROOT, 'exemplos');
export const SCHEMAS_DIR = join(PROJECT_ROOT, 'schemas');
export const ASSETS_DIR = join(PROJECT_ROOT, 'assets');
export const SFX_DIR = join(ASSETS_DIR, 'sfx');
export const TOOLS_DIR = join(PROJECT_ROOT, 'tools');
export const CACHE_DIR = join(PROJECT_ROOT, '.cache');
export const TMP_DIR = resolve(process.env.TMPDIR || process.env.TEMP || process.env.TMP || join(CACHE_DIR, 'tmp') || tmpdir());
export const HF_FRAMES_CACHE_DIR = join(CACHE_DIR, 'hf-frames');
export const DATA_DIR = resolve(process.env.ESTUDIO_DATA_DIR || join(PROJECT_ROOT, 'dados'));
export const OUTPUT_DIR = resolve(process.env.ESTUDIO_OUTPUT_DIR || join(PROJECT_ROOT, 'saidas'));
export const DB_PATH = join(DATA_DIR, 'estudio.sqlite');
export const WEB_DIST_DIR = join(PROJECT_ROOT, 'web', 'dist');

export const VENV_PYTHON = venvBin(PROJECT_ROOT, 'python');
export const VENV_PIPER = venvBin(PROJECT_ROOT, 'piper');
export const VENV_YTDLP = venvBin(PROJECT_ROOT, 'yt-dlp');

export const KOKORO_MODEL = join(ASSETS_DIR, 'voices', 'kokoro-82m', 'kokoro-v1.0.int8.onnx');
export const KOKORO_VOICES = join(ASSETS_DIR, 'voices', 'kokoro-82m', 'voices-v1.0.bin');
export const PIPER_CADU_MODEL = join(ASSETS_DIR, 'voices', 'pt_BR-cadu-medium', 'pt_BR-cadu-medium.onnx');
export const PIPER_CADU_CONFIG = join(ASSETS_DIR, 'voices', 'pt_BR-cadu-medium', 'pt_BR-cadu-medium.onnx.json');
export const PIPER_VOICE_MODEL = join(ASSETS_DIR, 'voices', 'pt_BR-faber-medium', 'pt_BR-faber-medium.onnx');
export const PIPER_VOICE_CONFIG = join(ASSETS_DIR, 'voices', 'pt_BR-faber-medium', 'pt_BR-faber-medium.onnx.json');

export const LOCAL_ESPEAK_BIN = join(PROJECT_ROOT, '.local', 'espeak-ng', 'usr', 'bin', 'espeak-ng');
export const LOCAL_ESPEAK_LIB = join(PROJECT_ROOT, '.local', 'espeak-ng', 'usr', 'lib', 'x86_64-linux-gnu');
export const LOCAL_ESPEAK_DATA = join(LOCAL_ESPEAK_LIB, 'espeak-ng-data');

export const HYPERFRAMES_BIN = join(PROJECT_ROOT, 'node_modules', '.bin', IS_WINDOWS ? 'hyperframes.cmd' : 'hyperframes');
export const HYPERFRAMES_CLI_JS = join(PROJECT_ROOT, 'node_modules', 'hyperframes', 'bin', 'hyperframes.mjs');
export const REMOTION_BIN = join(PROJECT_ROOT, 'node_modules', '.bin', IS_WINDOWS ? 'remotion.cmd' : 'remotion');
export const REMOTION_CLI_JS = join(PROJECT_ROOT, 'node_modules', '@remotion', 'cli', 'remotion-cli.js');

export function ensureRuntimeDirs(): void {
  for (const dir of [CACHE_DIR, TMP_DIR, HF_FRAMES_CACHE_DIR, DATA_DIR, OUTPUT_DIR, SCHEMAS_DIR]) {
    mkdirSync(dir, { recursive: true });
  }
}

function getPlaywrightCacheRoots(): string[] {
  const roots = [
    process.env.PLAYWRIGHT_BROWSERS_PATH || '',
    join(homedir(), '.cache', 'ms-playwright'),
    join(homedir(), 'Library', 'Caches', 'ms-playwright'),
    process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'ms-playwright') : '',
  ].filter(Boolean);
  return [...new Set(roots)];
}

function discoverPlaywrightBinaries(): { headlessShells: string[]; chromes: string[] } {
  const headlessShells: string[] = [];
  const chromes: string[] = [];
  for (const pwRoot of getPlaywrightCacheRoots()) {
    if (!existsSync(pwRoot)) continue;
    try {
      const entries = readdirSync(pwRoot).sort().reverse();
      for (const entry of entries) {
        if (entry.startsWith('chromium_headless_shell-')) {
          headlessShells.push(join(pwRoot, entry, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe'));
          headlessShells.push(join(pwRoot, entry, 'chrome-headless-shell-linux64', 'chrome-headless-shell'));
          headlessShells.push(join(pwRoot, entry, 'chrome-headless-shell-mac-arm64', 'chrome-headless-shell'));
          headlessShells.push(join(pwRoot, entry, 'chrome-headless-shell-mac-x64', 'chrome-headless-shell'));
        } else if (entry.startsWith('chromium-')) {
          chromes.push(join(pwRoot, entry, 'chrome-win64', 'chrome.exe'));
          chromes.push(join(pwRoot, entry, 'chrome-win', 'chrome.exe'));
          chromes.push(join(pwRoot, entry, 'chrome-linux64', 'chrome'));
          chromes.push(join(pwRoot, entry, 'chrome-mac-arm64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'));
          chromes.push(join(pwRoot, entry, 'chrome-mac-x64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'));
        }
      }
    } catch { /* ignore unreadable cache */ }
  }
  return { headlessShells, chromes };
}

export function findChromeExecutable(): { headlessShell: string | null; chrome: string | null } {
  const pw = discoverPlaywrightBinaries();
  const headlessCandidates = [
    process.env.ESTUDIO_CHROME_PATH || '',
    process.env.HYPERFRAMES_BROWSER_PATH || '',
    ...pw.headlessShells,
  ].filter(Boolean);
  const chromeCandidates = [
    ...pw.chromes,
    process.env.ESTUDIO_CHROME_PATH || '',
    // Linux
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/snap/bin/chromium',
    // macOS
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    // Windows
    process.env.PROGRAMFILES ? join(process.env.PROGRAMFILES, 'Google', 'Chrome', 'Application', 'chrome.exe') : '',
    process.env['PROGRAMFILES(X86)'] ? join(process.env['PROGRAMFILES(X86)'], 'Google', 'Chrome', 'Application', 'chrome.exe') : '',
    process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'Google', 'Chrome', 'Application', 'chrome.exe') : '',
    process.env.PROGRAMFILES ? join(process.env.PROGRAMFILES, 'Microsoft', 'Edge', 'Application', 'msedge.exe') : '',
    process.env['PROGRAMFILES(X86)'] ? join(process.env['PROGRAMFILES(X86)'], 'Microsoft', 'Edge', 'Application', 'msedge.exe') : '',
    findInSystemPath(IS_WINDOWS ? ['chrome.exe', 'msedge.exe'] : ['google-chrome', 'chromium', 'chromium-browser']) || '',
  ].filter(Boolean);

  const headlessShell = headlessCandidates.find((p) => existsSync(p)) ?? null;
  const chrome = chromeCandidates.find((p) => existsSync(p)) ?? null;
  return { headlessShell, chrome };
}

export function findEspeak(): { bin: string; env: Record<string, string> } | null {
  if (!IS_WINDOWS && existsSync(LOCAL_ESPEAK_BIN) && existsSync(LOCAL_ESPEAK_DATA)) {
    return {
      bin: LOCAL_ESPEAK_BIN,
      env: {
        LD_LIBRARY_PATH: LOCAL_ESPEAK_LIB,
        ESPEAK_DATA_PATH: LOCAL_ESPEAK_DATA,
      },
    };
  }
  const candidates = IS_WINDOWS
    ? [
        process.env.PROGRAMFILES ? join(process.env.PROGRAMFILES, 'eSpeak NG', 'espeak-ng.exe') : '',
        process.env['PROGRAMFILES(X86)'] ? join(process.env['PROGRAMFILES(X86)'], 'eSpeak NG', 'espeak-ng.exe') : '',
        findInSystemPath(['espeak-ng.exe', 'espeak.exe']) || '',
      ]
    : [
        '/usr/bin/espeak-ng',
        '/usr/bin/espeak',
        '/opt/homebrew/bin/espeak-ng',
        '/usr/local/bin/espeak-ng',
        findInSystemPath(['espeak-ng', 'espeak']) || '',
      ];
  for (const sys of candidates.filter(Boolean)) {
    if (existsSync(sys)) return { bin: sys, env: {} };
  }
  return null;
}

export function assertSafeId(id: string): string {
  const cleaned = id.trim();
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(cleaned)) {
    throw new Error(`Identificador inválido: "${id}". Use apenas letras, números, hífen ou sublinhado (máx. 64 caracteres).`);
  }
  return cleaned;
}

export function resolveInside(baseDir: string, userPath: string): string {
  const baseResolved = existsSync(baseDir) ? realpathSync(baseDir) : resolve(baseDir);
  const target = isAbsolute(userPath) ? resolve(userPath) : resolve(baseResolved, userPath);
  const rel = relative(baseResolved, target);
  if (rel.startsWith('..') || isAbsolute(rel)) {
    throw new Error(`Acesso negado: caminho fora do diretório permitido (${userPath}).`);
  }
  if (existsSync(target)) {
    const realTarget = realpathSync(target);
    const realRel = relative(baseResolved, realTarget);
    if (realRel.startsWith('..') || isAbsolute(realRel)) {
      throw new Error(`Acesso negado: link simbólico aponta para fora do diretório permitido (${userPath}).`);
    }
    return realTarget;
  }
  return target;
}

export function episodeOutputDir(id: string): string {
  const safeId = assertSafeId(id);
  const dir = resolveInside(OUTPUT_DIR, safeId);
  mkdirSync(dir, { recursive: true });
  return dir;
}
