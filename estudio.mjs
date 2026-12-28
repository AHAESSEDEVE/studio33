#!/usr/bin/env node
/**
 * Cross-platform launcher for Estúdio 33 (Windows, macOS, Linux).
 * Usage:
 *   node estudio.mjs painel
 *   node estudio.mjs doctor
 *   node estudio.mjs testar
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const major = Number(process.versions.node.split('.')[0] || 0);
const minor = Number(process.versions.node.split('.')[1] || 0);
if (major < 22 || (major === 22 && minor < 19)) {
  console.error(`Error: Node.js >= 22.19 required (current: v${process.versions.node}). Install Node 24 LTS.`);
  process.exit(1);
}

const cacheTmp = resolve(process.env.TMPDIR || process.env.TEMP || process.env.TMP || join(ROOT, '.cache', 'tmp'));
const npmCache = resolve(process.env.npm_config_cache || join(ROOT, '.cache', 'npm'));
for (const dir of [cacheTmp, npmCache, join(ROOT, 'dados'), join(ROOT, 'saidas'), join(ROOT, '.cache', 'hf-frames')]) {
  mkdirSync(dir, { recursive: true });
}

function findLocalChrome() {
  if (process.env.HYPERFRAMES_BROWSER_PATH && existsSync(process.env.HYPERFRAMES_BROWSER_PATH)) {
    return process.env.HYPERFRAMES_BROWSER_PATH;
  }
  const candidates = [];
  if (process.env.ESTUDIO_CHROME_PATH) candidates.push(process.env.ESTUDIO_CHROME_PATH);
  const pwRoots = [
    process.env.PLAYWRIGHT_BROWSERS_PATH || '',
    join(homedir(), '.cache', 'ms-playwright'),
    join(homedir(), 'Library', 'Caches', 'ms-playwright'),
    process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'ms-playwright') : '',
  ].filter(Boolean);
  for (const pwRoot of pwRoots) {
    if (!existsSync(pwRoot)) continue;
    try {
      for (const entry of readdirSync(pwRoot).sort().reverse()) {
        if (entry.startsWith('chromium_headless_shell-')) {
          candidates.push(join(pwRoot, entry, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe'));
          candidates.push(join(pwRoot, entry, 'chrome-headless-shell-linux64', 'chrome-headless-shell'));
          candidates.push(join(pwRoot, entry, 'chrome-headless-shell-mac-arm64', 'chrome-headless-shell'));
          candidates.push(join(pwRoot, entry, 'chrome-headless-shell-mac-x64', 'chrome-headless-shell'));
        } else if (entry.startsWith('chromium-')) {
          candidates.push(join(pwRoot, entry, 'chrome-win64', 'chrome.exe'));
          candidates.push(join(pwRoot, entry, 'chrome-linux64', 'chrome'));
          candidates.push(join(pwRoot, entry, 'chrome-mac-arm64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'));
        }
      }
    } catch { /* ignore */ }
  }
  candidates.push(
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    process.env.PROGRAMFILES ? join(process.env.PROGRAMFILES, 'Google', 'Chrome', 'Application', 'chrome.exe') : '',
    process.env['PROGRAMFILES(X86)'] ? join(process.env['PROGRAMFILES(X86)'], 'Google', 'Chrome', 'Application', 'chrome.exe') : '',
    process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'Google', 'Chrome', 'Application', 'chrome.exe') : '',
  );
  return candidates.find((p) => p && existsSync(p)) || '';
}

const chrome = findLocalChrome();
const loaderUrl = pathToFileURL(join(ROOT, 'node_modules', 'tsx', 'dist', 'loader.mjs')).href;
const cliEntry = join(ROOT, 'src', 'cli', 'index.ts');

const res = spawnSync(
  process.execPath,
  ['--import', loaderUrl, cliEntry, ...process.argv.slice(2)],
  {
    cwd: ROOT,
    stdio: 'inherit',
    env: {
      ...process.env,
      ESTUDIO_ROOT: ROOT,
      PATH: `${dirname(process.execPath)}${delimiter}${process.env.PATH ?? ''}`,
      TMPDIR: cacheTmp,
      TEMP: cacheTmp,
      TMP: cacheTmp,
      npm_config_cache: npmCache,
      PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD: '1',
      PUPPETEER_SKIP_DOWNLOAD: 'true',
      ...(chrome ? { HYPERFRAMES_BROWSER_PATH: chrome } : {}),
    },
  },
);

if (res.error) {
  console.error(res.error);
  process.exit(1);
}
process.exit(res.status ?? 0);
