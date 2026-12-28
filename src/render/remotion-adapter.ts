import { execFile } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { findChromeExecutable, PROJECT_ROOT, REMOTION_BIN, REMOTION_CLI_JS, TMP_DIR } from '../core/paths.ts';

const execFileAsync = promisify(execFile);

/**
 * Renderiza uma cena curta de teste pelo adaptador Remotion (sem duplicar o episódio inteiro).
 */
export async function renderRemotionSampleScene(outputMp4: string): Promise<{ ok: boolean; outputMp4: string; engine: string }> {
  mkdirSync(dirname(outputMp4), { recursive: true });
  const entry = join(PROJECT_ROOT, 'src', 'remotion', 'index.ts');
  const chrome = findChromeExecutable();
  const browserExec = chrome.headlessShell || chrome.chrome;
  const remotionJsExists = existsSync(REMOTION_CLI_JS);
  if (!remotionJsExists && !existsSync(REMOTION_BIN)) {
    throw new Error('Remotion CLI não encontrado em node_modules/@remotion/cli.');
  }
  const args = [
    'render',
    entry,
    'LojaSceneTeste',
    outputMp4,
    '--codec=h264',
    '--pixel-format=yuv420p',
    '--concurrency=1',
    '--log=error',
  ];
  if (browserExec) {
    args.push(`--browser-executable=${browserExec}`);
  }
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PATH: `${dirname(process.execPath)}${delimiter}${process.env.PATH ?? ''}`,
    TMPDIR: TMP_DIR,
    TEMP: TMP_DIR,
    TMP: TMP_DIR,
  };
  if (remotionJsExists) {
    await execFileAsync(process.execPath, [REMOTION_CLI_JS, ...args], { cwd: PROJECT_ROOT, timeout: 180_000, env });
  } else {
    await execFileAsync(REMOTION_BIN, args, { cwd: PROJECT_ROOT, timeout: 180_000, env });
  }
  return { ok: existsSync(outputMp4), outputMp4, engine: 'remotion@4.0.551' };
}
