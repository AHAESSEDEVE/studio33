#!/usr/bin/env node
/**
 * Estúdio 33 — Cross-platform 1-command setup (Windows, macOS, Linux).
 * Usage:
 *   npm run setup
 *   node scripts/setup.mjs --with-openclip
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, statfsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const WITH_OPENCLIP = process.argv.includes('--with-openclip');
const IS_WIN = process.platform === 'win32';

function run(cmd, args, opts = {}) {
  console.log(`\n> ${cmd} ${args.join(' ')}`);
  const res = spawnSync(cmd, args, {
    cwd: ROOT,
    stdio: 'inherit',
    shell: IS_WIN && (cmd === 'npm' || cmd === 'npx'),
    ...opts,
  });
  if (res.status !== 0) {
    throw new Error(`Command failed: ${cmd} ${args.join(' ')} (exit ${res.status ?? 1})`);
  }
}

function hasCmd(cmd, args = ['-version']) {
  const res = spawnSync(cmd, args, { stdio: 'ignore', shell: IS_WIN && cmd === 'npm' });
  return res.status === 0;
}

console.log('\n=================================================');
console.log('  Estudio 33 — Global Cross-Platform Setup');
console.log('=================================================\n');

// 1. Node.js check
const [maj, min] = process.versions.node.split('.').map(Number);
if (maj < 22 || (maj === 22 && min < 19)) {
  console.error(`ERROR: Node.js >= 22.19 required (current: v${process.versions.node}). Install Node 24 LTS: https://nodejs.org/`);
  process.exit(1);
}
console.log(`[OK] Node.js v${process.versions.node} (${process.platform} ${process.arch})`);

// 2. FFmpeg check (warn clearly with OS-specific install command)
if (hasCmd('ffmpeg', ['-version']) && hasCmd('ffprobe', ['-version'])) {
  console.log('[OK] FFmpeg & ffprobe detected');
} else {
  console.warn('[WARN] FFmpeg / ffprobe not found on PATH.');
  if (IS_WIN) console.warn('       Install: winget install Gyan.FFmpeg');
  else if (process.platform === 'darwin') console.warn('       Install: brew install ffmpeg');
  else console.warn('       Install: sudo apt install ffmpeg   (or your distro package manager)');
}

// 3. Free space check (OS-agnostic)
for (const dir of ['dados', 'saidas', '.cache/tmp', '.cache/hf-frames']) {
  mkdirSync(join(ROOT, dir), { recursive: true });
}
try {
  const st = statfsSync(ROOT);
  const freeGb = ((Number(st.bavail) * Number(st.bsize)) / 1024 ** 3).toFixed(1);
  console.log(`[OK] Available storage: ${freeGb} GB`);
} catch { /* ignore unsupported fs */ }

// 4. Install dependencies & build UI
run('npm', ['ci']);
run('npm', ['run', 'build:web']);

// 5. Optional OpenClip 9:16 auto-clipper installation
if (WITH_OPENCLIP) {
  const pyCmd = IS_WIN ? 'python' : 'python3';
  if (!hasCmd('git', ['--version']) || !hasCmd(pyCmd, ['--version'])) {
    console.warn('[WARN] Skipping OpenClip: git and Python 3.10+ are required.');
  } else {
    const ocDir = join(ROOT, 'vendor', 'openclip');
    if (!existsSync(ocDir)) {
      mkdirSync(join(ROOT, 'vendor'), { recursive: true });
      run('git', ['clone', '--depth', '1', 'https://github.com/aionixOS/Openclip.git', ocDir]);
    }
    const venvDir = join(ocDir, '.venv');
    if (!existsSync(venvDir)) run(pyCmd, ['-m', 'venv', venvDir]);
    const pipBin = IS_WIN ? join(venvDir, 'Scripts', 'pip.exe') : join(venvDir, 'bin', 'pip');
    run(pipBin, [
      'install', '--upgrade', 'mediapipe', 'pillow', 'numpy', 'httpx', 'tenacity', 'pydantic',
      'youtube-transcript-api', 'fastapi', 'uvicorn', 'aiosqlite', 'python-multipart',
      'websockets', 'python-dotenv', 'cryptography', 'yt-dlp',
    ]);
    console.log('[OK] OpenClip installed in vendor/openclip/.venv');
  }
}

// 6. Run doctor
spawnSync(process.execPath, [join(ROOT, 'estudio.mjs'), 'doctor'], { cwd: ROOT, stdio: 'inherit' });

console.log('\n=================================================');
console.log('  Setup Complete!');
console.log('=================================================');
console.log(`  1. Start:   ${IS_WIN ? 'estudio.cmd painel   (or: npm start)' : 'npm start   (or: ./estudio painel)'}`);
console.log('  2. Open:    http://127.0.0.1:4317');
console.log('  3. Keys:    Open "Keys & Accounts" and add BOTH for best results:');
console.log('              - Open33.tech      -> https://open33.tech (API: https://api.open33.tech — AI brain, scripts, copy, VL QA)');
console.log('              - Gemini API       -> Google AI Studio        (Natural voices & backup AI)');
console.log('  4. MCP:     node estudio.mjs mcp');
console.log('=================================================\n');
