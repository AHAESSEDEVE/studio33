import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ASSETS_DIR, CACHE_DIR, OUTPUT_DIR } from './paths.ts';
import { hashObject, sha256File, writeFileAtomic, writeJsonAtomic } from './crypto.ts';
import type { AppConfig, Cena } from './schemas.ts';
import { synthesizePhraseLocal } from './tts.ts';
import {
  buildNormalizedNarration,
  concatNormalizedMp4Pair,
  formatSrtTime,
  formatVttTime,
  muxVideoAndAudio,
} from '../render/ffmpeg-pipeline.ts';
import { renderHtmlWithHyperframes } from '../render/hyperframes-adapter.ts';
import { buildSponsorAdHtml } from '../render/templates/sponsor-ad-html.ts';
import { probeAudioDuration } from './tts.ts';

const FPS = 30;
export const BUMPERS_DIR = join(ASSETS_DIR, 'bumpers');

export interface SponsorIntroResult {
  mp4Path: string;
  durationSec: number;
  hash: string;
  reused: boolean;
  narration: string;
  brand: string;
  url: string;
  motorTts: string;
}

export function formatTimeShort(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function shiftSrtContent(rawSrt: string, offsetSec: number, introCueText: string): string {
  const blocks = rawSrt.trim().split(/\r?\n\r?\n/).filter(Boolean);
  const shiftLine = (line: string) =>
    line.replace(
      /(\d{2}):(\d{2}):(\d{2}),(\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2}),(\d{3})/,
      (_m, h1, m1, s1, ms1, h2, m2, s2, ms2) => {
        const t1 = Number(h1) * 3600 + Number(m1) * 60 + Number(s1) + Number(ms1) / 1000 + offsetSec;
        const t2 = Number(h2) * 3600 + Number(m2) * 60 + Number(s2) + Number(ms2) / 1000 + offsetSec;
        return `${formatSrtTime(t1)} --> ${formatSrtTime(t2)}`;
      },
    );
  const shifted: string[] = [
    `1\n${formatSrtTime(0.08)} --> ${formatSrtTime(Math.max(0.5, offsetSec - 0.15))}\n${introCueText.trim()}`,
  ];
  let idx = 2;
  for (const b of blocks) {
    const lines = b.split(/\r?\n/);
    if (lines.length >= 2 && lines[1]!.includes('-->')) {
      shifted.push(`${idx++}\n${shiftLine(lines[1]!)}\n${lines.slice(2).join('\n')}`);
    } else if (lines.length >= 1 && lines[0]!.includes('-->')) {
      shifted.push(`${idx++}\n${shiftLine(lines[0]!)}\n${lines.slice(1).join('\n')}`);
    }
  }
  return shifted.join('\n\n') + '\n';
}

export function shiftVttContent(rawVtt: string, offsetSec: number, introCueText: string): string {
  const body = rawVtt.replace(/^WEBVTT\s*/i, '').trim();
  const blocks = body.split(/\r?\n\r?\n/).filter(Boolean);
  const shiftLine = (line: string) =>
    line.replace(
      /(\d{2}):(\d{2}):(\d{2})\.(\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2})\.(\d{3})/,
      (_m, h1, m1, s1, ms1, h2, m2, s2, ms2) => {
        const t1 = Number(h1) * 3600 + Number(m1) * 60 + Number(s1) + Number(ms1) / 1000 + offsetSec;
        const t2 = Number(h2) * 3600 + Number(m2) * 60 + Number(s2) + Number(ms2) / 1000 + offsetSec;
        return `${formatVttTime(t1)} --> ${formatVttTime(t2)}`;
      },
    );
  const shifted: string[] = [
    `${formatVttTime(0.08)} --> ${formatVttTime(Math.max(0.5, offsetSec - 0.15))}\n${introCueText.trim()}`,
  ];
  for (const b of blocks) {
    const lines = b.split(/\r?\n/);
    if (lines.length >= 1 && lines[0]!.includes('-->')) {
      shifted.push(`${shiftLine(lines[0]!)}\n${lines.slice(1).join('\n')}`);
    }
  }
  return 'WEBVTT\n\n' + shifted.join('\n\n') + '\n';
}

export function shiftChaptersList(
  chapters: Array<{ tempo: string; titulo: string }>,
  offsetSec: number,
  brand: string,
): Array<{ tempo: string; titulo: string }> {
  const parseSec = (t: string) => {
    const parts = t.split(':').map((x) => Number(x));
    if (parts.length === 2) return parts[0]! * 60 + parts[1]!;
    if (parts.length === 3) return parts[0]! * 3600 + parts[1]! * 60 + parts[2]!;
    return 0;
  };
  const filtered = chapters.filter((c) => !c.titulo.toLowerCase().includes(brand.toLowerCase()));
  return [
    { tempo: '0:00', titulo: `Patrocínio: ${brand}` },
    ...filtered.map((c) => ({
      tempo: formatTimeShort(parseSec(c.tempo) + offsetSec),
      titulo: c.titulo,
    })),
  ];
}

/**
 * Renderiza (e guarda em cache local) a vinheta inicial estilo anúncio do YouTube para api.open33.tech.
 */
export async function ensureSponsorIntroBumper(
  cfg: AppConfig,
  orientation: 'horizontal' | 'vertical' = 'horizontal',
  options: { forceRebuild?: boolean } = {},
): Promise<SponsorIntroResult> {
  mkdirSync(BUMPERS_DIR, { recursive: true });
  const w = orientation === 'vertical' ? 1080 : 1920;
  const h = orientation === 'vertical' ? 1920 : 1080;
  const brand = cfg.sponsor_intro_brand || 'open33.tech';
  const url = cfg.sponsor_intro_url || 'https://api.open33.tech';
  const headline = cfg.sponsor_intro_headline || 'Ainda pagando dólar e IOF em API de IA?';
  const subline = cfg.sponsor_intro_subline || 'Pix em R$ sem IOF • Claude Code, Cursor e VS Code';
  const narration = cfg.sponsor_intro_narration || 'Ainda pagando dólar e IOF em API de IA? Na api ponto open trinta e três ponto tech você paga em reais no Pix e conecta direto no Claude Code, Cursor e VS Code. Link na descrição.';

  const hash = hashObject({
    v: 3,
    orientation,
    brand,
    url,
    headline,
    subline,
    narration,
    ttsEngine: cfg.tts_engine,
    ttsVoice: cfg.tts_voice,
    ttsRate: cfg.tts_rate,
    ttsPitch: cfg.tts_pitch,
    mastering: cfg.mastering_preset,
    targetLufs: cfg.loudness_target_lufs,
  }).slice(0, 12);

  const mp4Path = join(BUMPERS_DIR, `open33-intro-${orientation}-${hash}.mp4`);
  const metaPath = join(BUMPERS_DIR, `open33-intro-${orientation}-${hash}.json`);
  const previewDir = join(OUTPUT_DIR, '_bumpers');
  mkdirSync(previewDir, { recursive: true });
  const previewPath = join(previewDir, `open33-intro-${orientation}.mp4`);

  if (!options.forceRebuild && existsSync(mp4Path) && existsSync(metaPath)) {
    const meta = JSON.parse(readFileSync(metaPath, 'utf8')) as SponsorIntroResult;
    copyFileSync(mp4Path, previewPath);
    return { ...meta, mp4Path, reused: true };
  }

  const workDir = join(CACHE_DIR, 'sponsor-bumper', `${orientation}-${hash}`);
  mkdirSync(workDir, { recursive: true });

  // Síntese neural limpa (zero pitch warp artificial!)
  const tts = await synthesizePhraseLocal({
    outDir: join(workDir, 'tts'),
    sceneId: 'AD01',
    text: narration,
    lang: 'pt-BR',
    voice: cfg.tts_voice,
    speed: 1.03,
    rate: cfg.tts_rate || '+0%',
    pitch: cfg.tts_pitch || '+0Hz',
    styleInstructions: cfg.tts_style_instructions,
    elevenlabsModel: cfg.elevenlabs_model,
    cartesiaModel: cfg.cartesia_model,
    openaiTtsModel: cfg.openai_tts_model,
    fishAudioModel: cfg.fish_audio_model,
    geminiTtsModel: cfg.gemini_tts_model,
    allowExternalTts: cfg.allow_external_tts,
    forceEngine: cfg.tts_engine,
  });

  const durationSec = Number(Math.max(5.5, tts.durationSec + 0.55).toFixed(2));
  const durFrames = Math.ceil(durationSec * FPS);

  const adCena: Cena = {
    id: 'AD01',
    ordem: 1,
    funcao: `Anúncio ${brand}`,
    inicio_quadros: 0,
    duracao_quadros: durFrames,
    duracao_audio_s: tts.durationSec,
    texto_falado: narration,
    texto_tela: brand,
    ativo: 'sponsor_open33',
    fonte_id: 'sponsor_proprio',
    classificacao_numero: 'nao_aplicavel',
    enquadramento: orientation,
    luz: 'dark_tech',
    estado_inicial: 'dor',
    acao: 'apresentacao',
    estado_final: 'cta',
    camera: 'fixa',
    continuidade: 'bumper',
    transicao: 'wipe',
    simulacao_rotulo: false,
    gerada_por_ia_hipotese: false,
    visual_spec: {},
  };

  const wavNorm = join(workDir, 'ad_norm.wav');
  await buildNormalizedNarration([tts.wavPath], [adCena], FPS, join(workDir, 'mix'), wavNorm, {
    sfxEnabled: cfg.sfx_enabled,
    ambientBedEnabled: cfg.ambient_bed_enabled,
    targetLufs: cfg.loudness_target_lufs,
    masteringPreset: cfg.mastering_preset || 'natural',
    sfxEvents: [
      { timeSec: 0.05, kind: 'pop' },
      { timeSec: durationSec * 0.31, kind: 'whoosh' },
      { timeSec: durationSec * 0.72, kind: 'chime' },
      { timeSec: Math.max(0.5, durationSec - 0.35), kind: 'whoosh' },
    ],
  });

  const html = buildSponsorAdHtml({
    brand,
    url,
    headline,
    subline,
    durationSec: durFrames / FPS,
    fps: FPS,
    isVertical: orientation === 'vertical',
  });
  const silentMp4 = join(workDir, 'silent_ad.mp4');
  await renderHtmlWithHyperframes({
    workDir: join(workDir, 'hf'),
    htmlContent: html,
    outputMp4Path: silentMp4,
    width: w,
    height: h,
    fps: FPS,
    durationSec: durFrames / FPS,
    quality: 'draft',
    crf: 21,
    fallbackTitle: brand,
    fallbackSubtitle: subline,
  });

  await muxVideoAndAudio(silentMp4, wavNorm, mp4Path, { width: w, height: h, fps: FPS, crf: 21 });
  const actualDur = await probeAudioDuration(mp4Path);
  copyFileSync(mp4Path, previewPath);

  const meta: SponsorIntroResult = {
    mp4Path,
    durationSec: Number(actualDur.toFixed(3)),
    hash,
    reused: false,
    narration,
    brand,
    url,
    motorTts: `${tts.engine}:${tts.voice}`,
  };
  writeJsonAtomic(metaPath, meta);
  return meta;
}

/**
 * Aplica a vinheta inicial open33.tech de forma 100% idempotente em um episódio.
 * Mantém backup limpo em work/master_sem_anuncio.mp4 (e legendas/youtube) para nunca duplicar o anúncio!
 */
export async function prependSponsorIntroToEpisode(
  projectDir: string,
  cfg: AppConfig,
  options: { width?: number; height?: number; includeVertical?: boolean } = {},
): Promise<{ applied: boolean; durationSec: number; brand: string; url: string; hash: string }> {
  const w = options.width ?? 1920;
  const h = options.height ?? 1080;
  const isVertical = h > w;
  const masterPath = join(projectDir, 'master.mp4');
  if (!existsSync(masterPath)) {
    throw new Error(`master.mp4 ausente em ${projectDir}`);
  }
  const workDir = join(projectDir, 'work');
  mkdirSync(workDir, { recursive: true });
  const bodyBackup = join(workDir, 'master_sem_anuncio.mp4');
  const srtPath = join(projectDir, 'legendas.srt');
  const vttPath = join(projectDir, 'legendas.vtt');
  const srtBackup = join(workDir, 'legendas_sem_anuncio.srt');
  const vttBackup = join(workDir, 'legendas_sem_anuncio.vtt');
  const ytPath = join(projectDir, 'youtube.json');
  const ytBackup = join(workDir, 'youtube_sem_anuncio.json');

  // Primeiro uso: salva cópia limpa do corpo sem anúncio
  if (!existsSync(bodyBackup)) copyFileSync(masterPath, bodyBackup);
  if (existsSync(srtPath) && !existsSync(srtBackup)) copyFileSync(srtPath, srtBackup);
  if (existsSync(vttPath) && !existsSync(vttBackup)) copyFileSync(vttPath, vttBackup);
  if (existsSync(ytPath) && !existsSync(ytBackup)) copyFileSync(ytPath, ytBackup);

  const bumper = await ensureSponsorIntroBumper(cfg, isVertical ? 'vertical' : 'horizontal');
  await concatNormalizedMp4Pair(bumper.mp4Path, bodyBackup, masterPath, { width: w, height: h, fps: FPS, crf: 22 });

  // Vertical opcional (ex.: loja-001)
  if (options.includeVertical !== false) {
    const vertPath = join(projectDir, 'vertical.mp4');
    if (existsSync(vertPath)) {
      const vertBackup = join(workDir, 'vertical_sem_anuncio.mp4');
      if (!existsSync(vertBackup)) copyFileSync(vertPath, vertBackup);
      const bumperV = await ensureSponsorIntroBumper(cfg, 'vertical');
      await concatNormalizedMp4Pair(bumperV.mp4Path, vertBackup, vertPath, { width: 1080, height: 1920, fps: FPS, crf: 22 });
    }
  }

  // Atualizar legendas SRT/VTT deslocando pelo tempo exato da vinheta
  if (existsSync(srtBackup)) {
    writeFileAtomic(srtPath, shiftSrtContent(readFileSync(srtBackup, 'utf8'), bumper.durationSec, bumper.narration));
  }
  if (existsSync(vttBackup)) {
    writeFileAtomic(vttPath, shiftVttContent(readFileSync(vttBackup, 'utf8'), bumper.durationSec, bumper.narration));
  }

  // Atualizar youtube.json (divulgação comercial honesta + link + capítulos deslocados)
  if (existsSync(ytBackup)) {
    const yt = JSON.parse(readFileSync(ytBackup, 'utf8')) as {
      descricao?: string;
      capitulos?: Array<{ tempo: string; titulo: string }>;
      creditos?: string[];
      divulgacao_comercial?: boolean;
      [k: string]: unknown;
    };
    const nextChapters = shiftChaptersList(yt.capitulos || [], bumper.durationSec, bumper.brand);
    const adLine = `Anúncio próprio (${bumper.brand}): ${bumper.url} — API de IA em reais no Pix, sem IOF.`;
    const descBase = (yt.descricao || '').replace(/^\s*Anúncio próprio[\s\S]*?\n\n/, '').trim();
    yt.descricao = `${adLine}\n\n${descBase}`.slice(0, 5000);
    yt.capitulos = nextChapters;
    yt.divulgacao_comercial = true;
    const creds = (yt.creditos || []).filter((c) => !c.includes(bumper.brand));
    yt.creditos = [...creds, `Patrocínio inicial próprio: ${bumper.brand} (${bumper.url})`];
    writeJsonAtomic(ytPath, yt);
  }

  writeJsonAtomic(join(projectDir, 'sponsor_intro.json'), {
    applied: true,
    brand: bumper.brand,
    url: bumper.url,
    durationSec: bumper.durationSec,
    hash: bumper.hash,
    sha256_master: sha256File(masterPath),
    motorTts: bumper.motorTts,
    appliedAt: new Date().toISOString(),
  });

  return { applied: true, durationSec: bumper.durationSec, brand: bumper.brand, url: bumper.url, hash: bumper.hash };
}
