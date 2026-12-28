import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { writeFileAtomic } from '../core/crypto.ts';
import { SFX_DIR } from '../core/paths.ts';
import type { Cena } from '../core/schemas.ts';

const execFileAsync = promisify(execFile);

export interface LoudnessMeasurement {
  input_i: number;
  input_tp: number;
  input_lra: number;
  input_thresh: number;
  target_offset: number;
}

export interface AudioLevels {
  meanVolumeDb: number | null;
  maxVolumeDb: number | null;
  audible: boolean;
}

export function formatSrtTime(sec: number): string {
  const clamped = Math.max(0, sec);
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = Math.floor(clamped % 60);
  const ms = Math.round((clamped - Math.floor(clamped)) * 1000);
  const carry = ms === 1000 ? 1 : 0;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s + carry).padStart(2, '0')},${String(carry ? 0 : ms).padStart(3, '0')}`;
}

export function formatVttTime(sec: number): string {
  return formatSrtTime(sec).replace(',', '.');
}

function splitCaptionChunks(text: string, maxChars = 54): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if (!cur) cur = w;
    else if ((cur + ' ' + w).length <= maxChars) cur += ' ' + w;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  const blocks: string[] = [];
  for (let i = 0; i < lines.length; i += 2) {
    blocks.push(lines.slice(i, i + 2).join('\n'));
  }
  return blocks.length ? blocks : [text];
}

export function generateSubtitles(
  cenas: Cena[],
  fps: number,
  srtPath: string,
  vttPath: string,
): { cueCount: number; cues: Array<{ start: number; end: number; text: string }> } {
  const cues: Array<{ start: number; end: number; text: string }> = [];
  for (const c of cenas) {
    const startSec = c.inicio_quadros / fps;
    const speakDur = Math.max(0.8, c.duracao_audio_s || c.duracao_quadros / fps - 0.3);
    const maxEnd = (c.inicio_quadros + c.duracao_quadros) / fps - 0.05;
    const chunks = splitCaptionChunks(c.texto_falado, 54);
    const totalWeight = chunks.reduce((acc, ch) => acc + Math.max(1, ch.length), 0);
    let cursor = startSec;
    for (let i = 0; i < chunks.length; i++) {
      const ch = chunks[i]!;
      const proportion = Math.max(1, ch.length) / totalWeight;
      const chunkDur = speakDur * proportion;
      const end = i === chunks.length - 1 ? Math.min(maxEnd, startSec + speakDur) : Math.min(maxEnd, cursor + chunkDur);
      if (end > cursor + 0.1) {
        cues.push({ start: cursor, end, text: ch });
      }
      cursor = end + 0.01;
    }
  }

  const srt = cues.map((c, i) => `${i + 1}\n${formatSrtTime(c.start)} --> ${formatSrtTime(c.end)}\n${c.text}\n`).join('\n');
  const vtt = 'WEBVTT\n\n' + cues.map((c) => `${formatVttTime(c.start)} --> ${formatVttTime(c.end)}\n${c.text}\n`).join('\n');
  writeFileAtomic(srtPath, srt);
  writeFileAtomic(vttPath, vtt);
  return { cueCount: cues.length, cues };
}

/**
 * Monta narração estéreo 48 kHz com:
 *   1) EQ vocal documental (corte graves <75Hz, presença +2.2dB @3.2kHz, ar +1.5dB @8kHz) + compressão suave
 *   2) Efeitos sonoros originais sintetizados localmente (whoosh nas trocas, tick no recibo, chime no limite, pulso no alerta)
 *   3) Cama ambiente ultra-sutil (-28 dB) opcional
 *   4) Normalização única EBU R128 2-passagens para -14.5 LUFS (padrão ideal YouTube) / TP <= -1.0 dBTP
 */
export async function buildNormalizedNarration(
  sceneWavPaths: string[],
  cenas: Cena[],
  fps: number,
  workDir: string,
  outputWavPath: string,
  options: {
    sfxEnabled?: boolean;
    ambientBedEnabled?: boolean;
    targetLufs?: number;
    masteringPreset?: 'natural' | 'documentario' | 'comercial';
    duckAtSec?: number;
    sfxEvents?: Array<{ timeSec: number; kind: 'whoosh' | 'tick' | 'chime' | 'alert' | 'riser' | 'impact' | 'pop' }>;
  } = {},
): Promise<{
  durationSec: number;
  loudness: LoudnessMeasurement | null;
  postMeasureLufs: number | null;
  postMeasureTp: number | null;
  levels: AudioLevels;
}> {
  mkdirSync(workDir, { recursive: true });
  const targetLufs = options.targetLufs ?? -14.5;
  const preset = options.masteringPreset ?? 'natural';
  const vocalChain =
    preset === 'documentario'
      ? 'highpass=f=65,equalizer=f=170:t=q:w=1.1:g=0.8,equalizer=f=320:t=q:w=1.2:g=-0.6,deesser=i=0.25:m=0.35:f=0.5:s=o,acompressor=threshold=-21dB:ratio=1.8:attack=20:release=210:makeup=1.2'
      : preset === 'comercial'
      ? 'highpass=f=70,equalizer=f=220:t=q:w=1.1:g=-0.7,equalizer=f=3800:t=q:w=1.5:g=0.7,deesser=i=0.30:m=0.38:f=0.5:s=o,acompressor=threshold=-20dB:ratio=2.0:attack=16:release=170:makeup=1.3'
      : 'highpass=f=65,equalizer=f=220:t=q:w=1.0:g=-0.5,deesser=i=0.22:m=0.32:f=0.5:s=o,acompressor=threshold=-21dB:ratio=1.6:attack=22:release=220:makeup=1.0';
  const paddedFiles: string[] = [];
  for (let i = 0; i < cenas.length; i++) {
    const c = cenas[i]!;
    const src = sceneWavPaths[i]!;
    const targetSec = c.duracao_quadros / fps;
    const padded = join(workDir, `pad_${String(i + 1).padStart(2, '0')}.wav`);
    // Pausa natural de entrada de 70 ms + masterização limpa (sem realce metálico de agudos!) + apad exato
    await execFileAsync('ffmpeg', [
      '-y', '-hide_banner', '-loglevel', 'error',
      '-i', src,
      '-af',
      `aresample=48000,adelay=70|70,${vocalChain},pan=stereo|c0=c0|c1=c0,apad=whole_dur=${targetSec.toFixed(4)}`,
      '-t', targetSec.toFixed(4),
      '-c:a', 'pcm_s16le',
      padded,
    ]);
    paddedFiles.push(padded);
  }

  const listPath = join(workDir, 'concat_audio.txt');
  writeFileSync(listPath, paddedFiles.map((f) => `file '${f.replace(/'/g, "'\\''")}'`).join('\n') + '\n');

  const rawVoice = join(workDir, 'raw_voice.wav');
  await execFileAsync('ffmpeg', [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-f', 'concat', '-safe', '0', '-i', listPath,
    '-c:a', 'pcm_s16le', rawVoice,
  ]);

  const totalDur = cenas.reduce((a, b) => a + b.duracao_quadros, 0) / fps;
  let mixSource = rawVoice;

  // Mixar SFX originais + cama ambiente sutil (se habilitado e arquivos existirem)
  const useSfx = options.sfxEnabled !== false && existsSync(join(SFX_DIR, 'whoosh.wav'));
  const useBed = options.ambientBedEnabled !== false && existsSync(join(SFX_DIR, 'ambient_bed.wav'));

  if (useSfx || useBed) {
    const inputs: string[] = ['-i', rawVoice];
    const filterParts: string[] = ['[0:a]volume=1.0[voice]'];
    const mixLabels: string[] = ['[voice]'];
    let idx = 1;

    if (useBed) {
      inputs.push('-stream_loop', '-1', '-i', join(SFX_DIR, 'ambient_bed.wav'));
      const duck = typeof options.duckAtSec === 'number' && options.duckAtSec > 0.2
        ? `,volume=enable='between(t,${options.duckAtSec.toFixed(2)},${(options.duckAtSec + 0.65).toFixed(2)})':volume=0.18`
        : '';
      filterParts.push(`[${idx}:a]atrim=0:${totalDur.toFixed(3)},afade=t=in:st=0:d=1.0,afade=t=out:st=${Math.max(0.2, totalDur - 1.5).toFixed(3)}:d=1.4,volume=0.13${duck}[bed]`);
      mixLabels.push('[bed]');
      idx++;
    }

    if (useSfx) {
      const events = options.sfxEvents ?? cenas.slice(1).map((c) => ({
        timeSec: Math.max(0, c.inicio_quadros / fps - 0.05),
        kind: 'whoosh' as const,
      }));
      const volMap: Record<string, string> = {
        whoosh: '0.16',
        tick: '0.18',
        pop: '0.18',
        chime: '0.24',
        alert: '0.22',
        riser: '0.18',
        impact: '0.28',
      };
      for (const ev of events.slice(0, 22)) {
        const sfxFile = join(SFX_DIR, `${ev.kind}.wav`);
        if (!existsSync(sfxFile)) continue;
        const delayMs = Math.max(0, Math.round(ev.timeSec * 1000));
        const vol = volMap[ev.kind] || '0.28';
        inputs.push('-i', sfxFile);
        filterParts.push(`[${idx}:a]adelay=${delayMs}|${delayMs},volume=${vol}[sfx${idx}]`);
        mixLabels.push(`[sfx${idx}]`);
        idx++;
      }
    }

    const mixed = join(workDir, 'raw_mix.wav');
    filterParts.push(`${mixLabels.join('')}amix=inputs=${mixLabels.length}:duration=first:dropout_transition=0:normalize=0[out]`);
    await execFileAsync('ffmpeg', [
      '-y', '-hide_banner', '-loglevel', 'error',
      ...inputs,
      '-filter_complex', filterParts.join(';'),
      '-map', '[out]',
      '-t', totalDur.toFixed(4),
      '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s16le',
      mixed,
    ]);
    mixSource = mixed;
  }

  // Passagem 1: medir loudness real
  let loudness: LoudnessMeasurement | null = null;
  try {
    const { stderr } = await execFileAsync('ffmpeg', [
      '-hide_banner', '-i', mixSource,
      '-af', `loudnorm=I=${targetLufs}:TP=-1.0:LRA=9:print_format=json`,
      '-f', 'null', '-',
    ]);
    const match = stderr.match(/\{[\s\S]*"input_i"[\s\S]*\}/);
    if (match) {
      const p = JSON.parse(match[0]);
      loudness = {
        input_i: Number(p.input_i),
        input_tp: Number(p.input_tp),
        input_lra: Number(p.input_lra),
        input_thresh: Number(p.input_thresh),
        target_offset: Number(p.target_offset),
      };
    }
  } catch { /* fallback 1-pass */ }

  // Passagem 2: normalização linear única em direção a -14.5 LUFS e TP <= -1.0 dBTP
  const filter = loudness && Number.isFinite(loudness.input_i) && loudness.input_i > -60
    ? `loudnorm=I=${targetLufs}:TP=-1.0:LRA=9:measured_I=${loudness.input_i}:measured_TP=${loudness.input_tp}:measured_LRA=${loudness.input_lra}:measured_thresh=${loudness.input_thresh}:offset=${loudness.target_offset}:linear=true:print_format=summary`
    : `loudnorm=I=${targetLufs}:TP=-1.0:LRA=9`;

  await execFileAsync('ffmpeg', [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-i', mixSource,
    '-af', filter,
    '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s16le',
    outputWavPath,
  ]);

  const post = await measureAudioLoudness(outputWavPath);
  const levels = await detectAudioLevels(outputWavPath);
  const durOut = await execFileAsync('ffprobe', [
    '-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', outputWavPath,
  ]);

  return {
    durationSec: Number.parseFloat(durOut.stdout.trim()) || 0,
    loudness,
    postMeasureLufs: post.lufs,
    postMeasureTp: post.truePeak,
    levels,
  };
}

export async function measureAudioLoudness(audioPath: string): Promise<{ lufs: number | null; truePeak: number | null }> {
  try {
    const { stderr } = await execFileAsync('ffmpeg', [
      '-hide_banner', '-i', audioPath,
      '-af', 'ebur128=peak=true',
      '-f', 'null', '-',
    ]);
    const summaryIdx = stderr.lastIndexOf('Summary:');
    const tail = summaryIdx >= 0 ? stderr.slice(summaryIdx) : stderr;
    const iMatch = tail.match(/I:\s*(-?\d+(?:\.\d+)?)\s*LUFS/);
    const tpMatch = tail.match(/Peak:\s*(-?\d+(?:\.\d+)?)\s*dBFS/);
    return {
      lufs: iMatch ? Number(iMatch[1]) : null,
      truePeak: tpMatch ? Number(tpMatch[1]) : null,
    };
  } catch {
    return { lufs: null, truePeak: null };
  }
}

export async function detectAudioLevels(mediaPath: string): Promise<AudioLevels> {
  try {
    const { stderr } = await execFileAsync('ffmpeg', [
      '-hide_banner', '-i', mediaPath,
      '-vn', '-af', 'volumedetect',
      '-f', 'null', '-',
    ]);
    const meanM = stderr.match(/mean_volume:\s*(-?\d+(?:\.\d+)?)\s*dB/);
    const maxM = stderr.match(/max_volume:\s*(-?\d+(?:\.\d+)?)\s*dB/);
    const meanVolumeDb = meanM ? Number(meanM[1]) : null;
    const maxVolumeDb = maxM ? Number(maxM[1]) : null;
    const audible = meanVolumeDb !== null && maxVolumeDb !== null && meanVolumeDb > -32 && maxVolumeDb > -18;
    return { meanVolumeDb, maxVolumeDb, audible };
  } catch {
    return { meanVolumeDb: null, maxVolumeDb: null, audible: false };
  }
}

export async function muxVideoAndAudio(
  silentVideoPath: string,
  audioWavPath: string,
  outputMp4Path: string,
  options: { width?: number; height?: number; fps?: number; crf?: number } = {},
): Promise<void> {
  const fps = options.fps ?? 30;
  const crf = options.crf ?? 21;
  const tmpOut = `${outputMp4Path}.tmp.mp4`;
  const vf = options.width && options.height
    ? ['-vf', `scale=${options.width}:${options.height}:force_original_aspect_ratio=decrease,pad=${options.width}:${options.height}:(ow-iw)/2:(oh-ih)/2,format=yuv420p`]
    : ['-pix_fmt', 'yuv420p'];

  await execFileAsync('ffmpeg', [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-i', silentVideoPath,
    '-i', audioWavPath,
    '-map', '0:v:0', '-map', '1:a:0',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', String(crf),
    '-r', String(fps),
    ...vf,
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2',
    '-movflags', '+faststart',
    '-shortest',
    tmpOut,
  ]);
  renameSync(tmpOut, outputMp4Path);
}

/**
 * Troca apenas a faixa de áudio de um MP4 existente sem re-renderizar quadros (ultra rápido!).
 */
export async function remuxAudioOnly(
  existingMp4Path: string,
  newAudioWavPath: string,
  outputMp4Path: string,
): Promise<void> {
  const tmpOut = `${outputMp4Path}.remux.tmp.mp4`;
  await execFileAsync('ffmpeg', [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-i', existingMp4Path,
    '-i', newAudioWavPath,
    '-map', '0:v:0', '-map', '1:a:0',
    '-c:v', 'copy',
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2',
    '-movflags', '+faststart',
    '-shortest',
    tmpOut,
  ]);
  renameSync(tmpOut, outputMp4Path);
}

/**
 * Concatena blocos MP4 já codificados com os mesmos parâmetros (rápido e sem perda via -c copy).
 */
export async function concatMp4Chunks(chunkPaths: string[], outputMp4Path: string, workDir: string): Promise<void> {
  mkdirSync(workDir, { recursive: true });
  const listFile = join(workDir, 'concat_video.txt');
  writeFileSync(listFile, chunkPaths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n') + '\n');
  const tmpOut = `${outputMp4Path}.concat.tmp.mp4`;
  await execFileAsync('ffmpeg', [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-f', 'concat', '-safe', '0', '-i', listFile,
    '-c', 'copy',
    tmpOut,
  ]);
  renameSync(tmpOut, outputMp4Path);
}

/**
 * Concatena dois MP4s com áudio garantindo mesma resolução, SAR, fps, yuv420p e AAC 48 kHz estéreo.
 * Evita travamentos, dessincronia ou divergência de SPS/PPS na emenda entre anúncio inicial e conteúdo.
 */
export async function concatNormalizedMp4Pair(
  introMp4Path: string,
  bodyMp4Path: string,
  outputMp4Path: string,
  options: { width: number; height: number; fps?: number; crf?: number },
): Promise<void> {
  const fps = options.fps ?? 30;
  const crf = options.crf ?? 22;
  const tmpOut = `${outputMp4Path}.intro.tmp.mp4`;
  const vf = `scale=${options.width}:${options.height}:force_original_aspect_ratio=decrease,pad=${options.width}:${options.height}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=${fps},format=yuv420p`;
  const fc = [
    `[0:v:0]${vf}[v0]`,
    `[1:v:0]${vf}[v1]`,
    `[0:a:0]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo[a0]`,
    `[1:a:0]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo[a1]`,
    `[v0][a0][v1][a1]concat=n=2:v=1:a=1[v][a]`,
  ].join(';');
  await execFileAsync('ffmpeg', [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-i', introMp4Path,
    '-i', bodyMp4Path,
    '-filter_complex', fc,
    '-map', '[v]', '-map', '[a]',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(crf),
    '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2',
    '-movflags', '+faststart',
    tmpOut,
  ], { timeout: 240_000 });
  renameSync(tmpOut, outputMp4Path);
}

export async function generateContactSheet(
  videoPath: string,
  sampleTimesSec: number[],
  outputJpgPath: string,
  workDir: string,
): Promise<string> {
  mkdirSync(workDir, { recursive: true });
  const frames: string[] = [];
  for (let i = 0; i < sampleTimesSec.length; i++) {
    const t = Math.max(0.1, sampleTimesSec[i]!);
    const out = join(workDir, `cs_${String(i + 1).padStart(2, '0')}.png`);
    await execFileAsync('ffmpeg', [
      '-y', '-hide_banner', '-loglevel', 'error',
      '-ss', t.toFixed(2),
      '-i', videoPath,
      '-frames:v', '1',
      '-vf', `scale=480:-2,drawtext=text='${t.toFixed(1)}s':fontcolor=white:fontsize=20:box=1:boxcolor=black@0.65:x=12:y=12`,
      out,
    ]);
    if (existsSync(out)) frames.push(out);
  }
  if (frames.length === 0) throw new Error('Nenhum quadro extraído para a folha de contato.');
  const cols = Math.min(3, frames.length);
  const listInputs = frames.flatMap((f) => ['-i', f]);
  const layoutParts: string[] = [];
  for (let i = 0; i < frames.length; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = col === 0 ? '0' : Array.from({ length: col }, (_, k) => `w${k}`).join('+');
    const y = row === 0 ? '0' : Array.from({ length: row }, (_, k) => `h${k * cols}`).join('+');
    layoutParts.push(`${x}_${y}`);
  }
  const refs = frames.map((_, i) => `[${i}:v]`).join('');
  await execFileAsync('ffmpeg', [
    '-y', '-hide_banner', '-loglevel', 'error',
    ...listInputs,
    '-filter_complex', `${refs}xstack=inputs=${frames.length}:layout=${layoutParts.join('|')}:fill=#0f172a[out]`,
    '-map', '[out]', '-q:v', '3',
    outputJpgPath,
  ]);
  return outputJpgPath;
}

export async function ffprobeJson(filePath: string): Promise<Record<string, unknown>> {
  const { stdout } = await execFileAsync('ffprobe', [
    '-v', 'error',
    '-print_format', 'json',
    '-show_format', '-show_streams',
    filePath,
  ]);
  return JSON.parse(stdout) as Record<string, unknown>;
}

export async function fullDecodeCheck(filePath: string): Promise<{ ok: boolean; errors: string }> {
  try {
    const { stderr } = await execFileAsync('ffmpeg', [
      '-v', 'error',
      '-i', filePath,
      '-f', 'null', '-',
    ], { timeout: 120_000 });
    return { ok: stderr.trim().length === 0, errors: stderr.trim() };
  } catch (err) {
    return { ok: false, errors: (err as Error).message };
  }
}

export async function detectFreezeOrBlack(filePath: string): Promise<{ freezes: number; blackSegments: number }> {
  try {
    const { stderr } = await execFileAsync('ffmpeg', [
      '-hide_banner', '-i', filePath,
      '-vf', 'freezedetect=n=0.002:d=6.0,blackdetect=d=0.5:pix_th=0.04',
      '-an', '-f', 'null', '-',
    ], { timeout: 90_000 });
    return {
      freezes: (stderr.match(/freeze_start/g) || []).length,
      blackSegments: (stderr.match(/black_start/g) || []).length,
    };
  } catch {
    return { freezes: 0, blackSegments: 0 };
  }
}

export async function renderFfmpegFallbackClip(
  outMp4: string,
  width: number,
  height: number,
  durationSec: number,
  title: string,
  subtitle: string,
  bgHex = '0f172a',
): Promise<void> {
  const esc = (s: string) => s.replace(/[':\\]/g, ' ').slice(0, 80);
  await execFileAsync('ffmpeg', [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-f', 'lavfi', '-i', `color=c=0x${bgHex}:s=${width}x${height}:r=30:d=${durationSec.toFixed(2)}`,
    '-vf',
    `drawbox=x=40:y=40:w=${width - 80}:h=${height - 80}:color=0x334155@0.8:t=4,` +
    `drawtext=text='${esc(title)}':fontcolor=white:fontsize=${Math.round(width * 0.036)}:x=(w-text_w)/2:y=(h-text_h)/2-40,` +
    `drawtext=text='${esc(subtitle)}':fontcolor=0x94a3b8:fontsize=${Math.round(width * 0.022)}:x=(w-text_w)/2:y=(h-text_h)/2+36`,
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '22',
    outMp4,
  ]);
}
