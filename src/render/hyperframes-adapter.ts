import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, delimiter } from 'node:path';
import { promisify } from 'node:util';
import { findChromeExecutable, HF_FRAMES_CACHE_DIR, HYPERFRAMES_BIN, HYPERFRAMES_CLI_JS, TMP_DIR } from '../core/paths.ts';
import { renderFfmpegFallbackClip } from './ffmpeg-pipeline.ts';

const execFileAsync = promisify(execFile);

export interface RenderHtmlOptions {
  workDir: string;
  htmlContent: string;
  outputMp4Path: string;
  width: number;
  height: number;
  fps?: number;
  durationSec: number;
  quality?: 'draft' | 'looks' | 'delivery';
  crf?: number;
  fallbackTitle: string;
  fallbackSubtitle: string;
}

export interface RenderResult {
  engine: 'hyperframes' | 'ffmpeg_fallback';
  lintOk: boolean;
  warnings: string[];
  outputPath: string;
}

export async function renderHtmlWithHyperframes(opts: RenderHtmlOptions): Promise<RenderResult> {
  mkdirSync(opts.workDir, { recursive: true });
  mkdirSync(HF_FRAMES_CACHE_DIR, { recursive: true });
  const htmlPath = join(opts.workDir, 'index.html');
  writeFileSync(htmlPath, opts.htmlContent, 'utf8');

  const chromeInfo = findChromeExecutable();
  const browserPath = chromeInfo.headlessShell || chromeInfo.chrome || '';
  const warnings: string[] = [];

  const hfJsExists = existsSync(HYPERFRAMES_CLI_JS);
  if ((hfJsExists || existsSync(HYPERFRAMES_BIN)) && browserPath) {
    const runHf = (args: string[], timeout: number, cwd?: string) =>
      hfJsExists
        ? execFileAsync(process.execPath, [HYPERFRAMES_CLI_JS, ...args], { env, timeout, cwd })
        : execFileAsync(HYPERFRAMES_BIN, args, { env, timeout, cwd });
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      PATH: `${dirname(process.execPath)}${delimiter}${process.env.PATH ?? ''}`,
      TMPDIR: TMP_DIR,
      TEMP: TMP_DIR,
      TMP: TMP_DIR,
      HYPERFRAMES_BROWSER_PATH: browserPath,
      HYPERFRAMES_NO_TELEMETRY: '1',
      PRODUCER_FRAMES_CACHE_DIR: HF_FRAMES_CACHE_DIR,
      HYPERFRAMES_CHROME_SANDBOX: '0',
    };

    let lintOk = true;
    try {
      await runHf(['lint', opts.workDir], 60_000);
    } catch (err) {
      lintOk = false;
      warnings.push(`Lint HyperFrames retornou aviso/erro: ${(err as Error).message.slice(0, 200)}`);
    }

    try {
      const args = [
        'render',
        '-c', htmlPath,
        '-o', opts.outputMp4Path,
        '-f', String(opts.fps ?? 30),
        '-q', opts.quality ?? 'draft',
        '--no-browser-gpu',
        '-w', '2',
        '--quiet',
      ];
      if (opts.crf !== undefined) {
        args.push('--crf', String(opts.crf));
      }
      await runHf(args, 420_000, opts.workDir);
      if (existsSync(opts.outputMp4Path)) {
        return { engine: 'hyperframes', lintOk, warnings, outputPath: opts.outputMp4Path };
      }
    } catch (err) {
      warnings.push(`HyperFrames falhou; acionando fallback FFmpeg local: ${(err as Error).message.slice(0, 280)}`);
    }
  } else {
    warnings.push('HyperFrames CLI ou Chrome local não encontrado; usando fallback FFmpeg.');
  }

  await renderFfmpegFallbackClip(
    opts.outputMp4Path,
    opts.width,
    opts.height,
    opts.durationSec,
    opts.fallbackTitle,
    opts.fallbackSubtitle,
  );
  return { engine: 'ffmpeg_fallback', lintOk: false, warnings, outputPath: opts.outputMp4Path };
}

/**
 * Renderiza uma miniatura PNG/JPG via Playwright Core reusando o Chromium local já instalado.
 */
export async function screenshotHtmlThumbnail(
  htmlContent: string,
  outputPath: string,
  width = 1280,
  height = 720,
): Promise<string> {
  const { chromium } = await import('playwright-core');
  const chromeInfo = findChromeExecutable();
  const executablePath = chromeInfo.chrome || chromeInfo.headlessShell;
  if (!executablePath) {
    throw new Error('Chromium local não encontrado para captura de miniatura.');
  }
  const pwTmp = process.platform !== 'win32' && TMP_DIR.length > 40 ? '/tmp' : TMP_DIR;
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
    env: { ...process.env, TMPDIR: pwTmp, TEMP: pwTmp, TMP: pwTmp },
  });
  try {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
    await page.setContent(htmlContent, { waitUntil: 'load' });
    await page.screenshot({
      path: outputPath,
      type: outputPath.endsWith('.png') ? 'png' : 'jpeg',
      quality: outputPath.endsWith('.png') ? undefined : 92,
    });
    return outputPath;
  } finally {
    await browser.close();
  }
}
