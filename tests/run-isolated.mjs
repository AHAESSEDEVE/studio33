import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(__dirname, '..');
const tmpRoot = join(projectRoot, '.cache', 'tmp');
mkdirSync(tmpRoot, { recursive: true });

const mode = process.argv[2] === 'e2e' ? 'e2e' : 'unit';
const isoRoot = mkdtempSync(join(tmpRoot, `estudio-iso-${mode}-`));
const isoDataDir = join(isoRoot, 'dados');
const isoOutputDir = join(isoRoot, 'saidas');
mkdirSync(isoDataDir, { recursive: true });
mkdirSync(isoOutputDir, { recursive: true });

const loaderPath = join(projectRoot, 'node_modules', 'tsx', 'dist', 'loader.mjs');
const args = mode === 'e2e'
  ? ['--import', loaderPath, join(projectRoot, 'tests', 'e2e-playwright.mjs')]
  : ['--test', '--import', loaderPath, join(projectRoot, 'tests', 'unit-and-integration.test.ts')];

let exitCode = 1;
try {
  const res = spawnSync(process.execPath, args, {
    cwd: projectRoot,
    stdio: 'inherit',
    env: {
      ...process.env,
      ESTUDIO_ROOT: projectRoot,
      ESTUDIO_DATA_DIR: isoDataDir,
      ESTUDIO_OUTPUT_DIR: isoOutputDir,
      ESTUDIO_FORCE_FILE_VAULT: '1',
    },
  });
  if (res.error) throw res.error;
  exitCode = res.status ?? 1;
} finally {
  rmSync(isoRoot, { recursive: true, force: true });
}

process.exit(exitCode);
