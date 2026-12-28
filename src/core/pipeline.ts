import { execFile } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { DatabaseSync } from 'node:sqlite';
import { EXAMPLES_DIR, episodeOutputDir } from './paths.ts';
import { getPerfilById, loadConfig } from './config.ts';
import { hashObject, sha256File, writeFileAtomic, writeJsonAtomic } from './crypto.ts';
import { logAudit } from './db.ts';
import { buildProjectCostsReport, recordCost } from './costs.ts';
import { filterAssetsForMaster, persistRights } from './rights.ts';
import {
  type Cena,
  type DireitosArquivo,
  DireitosArquivoSchema,
  type PerfilId,
  type ProjetoBrief,
  ReciboSchema,
  SCHEMA_VERSION,
  YoutubePackageSchema,
} from './schemas.ts';
import {
  checkEditorialReviewNeed,
  createBriefFromLojaPiloto,
  createGenericBriefForProfile,
  formatBRL,
  formatBRLFull,
} from './script.ts';
import {
  applyRealAudioTimings,
  buildLoja001Scenes,
  buildProfilePreviewScene,
  buildVerticalLoja001Scenes,
  exportFlowManifest,
  FPS,
} from './storyboard.ts';
import { probeAudioDuration, synthesizePhraseLocal, type TtsEngineId } from './tts.ts';
const execFileAsync = promisify(execFile);

function voiceRightsMeta(ttsEngine: TtsEngineId, ttsVoice: string) {
  const isOnline = ['edge', 'elevenlabs', 'cartesia', 'openai_tts', 'fish_audio', 'gemini_tts'].includes(ttsEngine);
  const titularMap: Record<TtsEngineId, string> = {
    elevenlabs: 'ElevenLabs API (comercial)',
    cartesia: 'Cartesia Sonic API (comercial)',
    openai_tts: 'OpenAI Audio Speech API (comercial)',
    fish_audio: 'Fish Audio API (comercial)',
    gemini_tts: 'Google Gemini TTS API (comercial)',
    edge: 'Microsoft Edge Read Aloud (opt-in gratuito não oficial)',
    kokoro: 'hexgrad/Kokoro-82M (kokoro-onnx)',
    piper: 'OHF-Voice / voice-datasets',
    espeak: 'eSpeak NG',
  };
  const licencaMap: Record<TtsEngineId, string> = {
    elevenlabs: 'Termos Comerciais ElevenLabs',
    cartesia: 'Termos Comerciais Cartesia',
    openai_tts: 'Termos Comerciais OpenAI',
    fish_audio: 'Termos Comerciais Fish Audio',
    gemini_tts: 'Termos Google Gemini API',
    edge: 'Termos Microsoft Edge TTS (não oficial)',
    kokoro: 'Apache-2.0',
    piper: 'CC0-1.0',
    espeak: 'GPL-3.0',
  };
  const titular = titularMap[ttsEngine];
  const licenca = licencaMap[ttsEngine];
  const comprovante =
    ttsEngine === 'kokoro' ? 'assets/voices/kokoro-82m/SHA256SUMS' :
    ttsEngine === 'piper' ? 'assets/voices/' :
    `motor_online=${ttsEngine}`;
  return {
    id: `ATIVO-VOZ-${ttsEngine.toUpperCase()}`,
    origem: isOnline ? 'servico_online_optin' : 'modelo_local_offline',
    titular,
    licenca,
    uso_permitido: { aquisicao: true, analise: true, transformacao: true, processamento_externo: isOnline, uso_comercial: true, publicacao: true, imagem_pessoas: false, audio_pessoas: false },
    comprovante,
    exige_credito: false,
    texto_credito: `Voz sintética: ${ttsEngine} / ${ttsVoice}`,
    prazo_validade: null,
    restricoes_territoriais: [],
    hash_sha256: hashObject({ ttsEngine, ttsVoice }),
    substituido_por: null,
    status: 'aprovado' as const,
  };
}

async function fitWavToSlot(srcWav: string, targetSec: number, outWav: string): Promise<{ path: string; ratio: number }> {
  const dur = await probeAudioDuration(srcWav);
  const maxVoiceSec = Math.max(0.5, targetSec - 0.14);
  if (dur <= maxVoiceSec) return { path: srcWav, ratio: 1 };
  const ratio = Math.min(1.38, dur / maxVoiceSec);
  await execFileAsync('ffmpeg', [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-i', srcWav,
    '-af', `atempo=${ratio.toFixed(4)}`,
    '-ar', '48000', '-ac', '1', '-c:a', 'pcm_s16le',
    outWav,
  ]);
  return { path: outWav, ratio };
}
import {
  buildNormalizedNarration,
  concatMp4Chunks,
  generateContactSheet,
  generateSubtitles,
  muxVideoAndAudio,
  remuxAudioOnly,
} from '../render/ffmpeg-pipeline.ts';
import {
  buildLoja001HorizontalHtml,
  buildLoja001VerticalHtml,
  buildThumbnailHtml,
} from '../render/templates/loja001-html.ts';
import { buildProfilePreviewHtml } from '../render/templates/perfis-html.ts';
import {
  renderHtmlWithHyperframes,
  screenshotHtmlThumbnail,
} from '../render/hyperframes-adapter.ts';
import { runEpisodeQa } from './qa.ts';
import { getInvalidatedStagesForLineChange } from './state-machine.ts';
import { ARCHETYPE_CATALOG, type ArchetypeId, pickSmartArchetype } from './archetypes.ts';
import { generateCopywritingPackage } from './copywriting.ts';
import { auditRetentionPlan, buildRetentionScenes, buildRetentionSfxPlan } from './retention.ts';
import { buildSmartEpisodeHtml, buildSmartThumbnailHtml } from '../render/templates/archetype-html.ts';
import { buildLongChapterHtml } from '../render/templates/longform-html.ts';
import { generateLongFormWithGemini, getGeminiStatus } from './gemini.ts';
import { generateLongFormWithAI, generateSmartShortWithAI, resolveActiveAiProvider } from './ai-brain.ts';
import { buildOfflineLongFormScript, type DurationPreset, parseUserLongScript } from './longform.ts';
import { CenaSchema } from './schemas.ts';
import { prependSponsorIntroToEpisode } from './sponsor-intro.ts';

// Mutex em memória para garantir render_concurrency = 1 (evita disputa de CPU em cliques simultâneos!)
let renderChain: Promise<unknown> = Promise.resolve();
let activeRenderState: {
  running: boolean;
  projectId: string | null;
  etapa: string;
  capituloAtual: number;
  capitulosTotal: number;
  iniciadoEm: string | null;
  ultimoErro: string | null;
} = {
  running: false,
  projectId: null,
  etapa: 'ocioso',
  capituloAtual: 0,
  capitulosTotal: 0,
  iniciadoEm: null,
  ultimoErro: null,
};

export function getRenderStatus() {
  return { ...activeRenderState };
}

export async function withRenderLock<T>(projectId: string, fn: (update: (etapa: string, cap?: number, total?: number) => void) => Promise<T>): Promise<T> {
  const run = renderChain.then(async () => {
    activeRenderState = {
      running: true,
      projectId,
      etapa: 'iniciando',
      capituloAtual: 0,
      capitulosTotal: 0,
      iniciadoEm: new Date().toISOString(),
      ultimoErro: null,
    };
    try {
      const res = await fn((etapa, cap, total) => {
        activeRenderState.etapa = etapa;
        if (typeof cap === 'number') activeRenderState.capituloAtual = cap;
        if (typeof total === 'number') activeRenderState.capitulosTotal = total;
      });
      activeRenderState.running = false;
      activeRenderState.etapa = 'concluido';
      return res;
    } catch (err) {
      activeRenderState.running = false;
      activeRenderState.etapa = 'erro';
      activeRenderState.ultimoErro = (err as Error).message;
      throw err;
    }
  });
  renderChain = run.catch(() => {});
  return run;
}

function saveProjectRow(db: DatabaseSync, brief: ProjetoBrief): void {
  db.prepare(`
    INSERT OR REPLACE INTO projects (
      id, perfil, idioma, moeda, modo, tipo, titulo, estado, revisao, publicavel,
      canal_destino, orcamento_centavos, fonte_entrada, brief_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    brief.id, brief.perfil, brief.idioma, brief.moeda, brief.modo, brief.tipo,
    brief.titulo_principal, brief.estado, brief.revisao, brief.publicavel ? 1 : 0,
    brief.canal_destino, brief.orcamento_centavos, brief.fonte_entrada,
    JSON.stringify(brief), brief.criado_em, brief.atualizado_em,
  );
}

function recordStage(db: DatabaseSync, projectId: string, stage: string, inputHash: string, outPath: string, outHash: string): void {
  db.prepare(`
    INSERT OR REPLACE INTO stage_artifacts (project_id, stage, input_hash, output_path, output_hash, status, updated_at)
    VALUES (?, ?, ?, ?, ?, 'ok', ?)
  `).run(projectId, stage, inputHash, outPath, outHash, new Date().toISOString());
}

function buildLoja001SfxEvents(cenas: Cena[], fps: number): Array<{ timeSec: number; kind: 'whoosh' | 'tick' | 'chime' | 'alert' }> {
  const events: Array<{ timeSec: number; kind: 'whoosh' | 'tick' | 'chime' | 'alert' }> = [];
  for (let i = 1; i < cenas.length; i++) {
    const c = cenas[i]!;
    const st = c.inicio_quadros / fps;
    const dur = c.duracao_quadros / fps;
    events.push({ timeSec: Math.max(0, st - 0.04), kind: 'whoosh' });
    if (i === 2) {
      events.push({ timeSec: st + dur * 0.08, kind: 'tick' });
      events.push({ timeSec: st + dur * 0.45, kind: 'tick' });
    } else if (i === 3) {
      events.push({ timeSec: st + dur * 0.06, kind: 'tick' });
      events.push({ timeSec: st + dur * 0.34, kind: 'tick' });
      events.push({ timeSec: st + dur * 0.60, kind: 'tick' });
    } else if (i === 4) {
      events.push({ timeSec: st + dur * 0.48, kind: 'chime' });
    } else if (i === 5) {
      events.push({ timeSec: st + dur * 0.12, kind: 'alert' });
    }
  }
  return events;
}

export async function runLoja001Demo(
  db: DatabaseSync,
  options: {
    id?: string;
    entradaPath?: string;
    quality?: 'draft' | 'looks' | 'delivery';
    skipVertical?: boolean;
    forceEngine?: TtsEngineId;
    voice?: string;
    onProgress?: (msg: string) => void;
  } = {},
): Promise<{
  projectDir: string;
  masterPath: string;
  verticalPath: string | null;
  qaPath: string;
  reciboPath: string;
  motorRender: string;
  motorTts: string;
}> {
  const log = options.onProgress ?? ((m: string) => console.log(`[demo] ${m}`));
  const cfg = loadConfig();
  const id = options.id || 'loja-001';
  const inputFile = options.entradaPath || join(EXAMPLES_DIR, 'loja-001.json');
  const rawInput = JSON.parse(readFileSync(inputFile, 'utf8'));
  const { brief, fontes, calc, piloto } = createBriefFromLojaPiloto(rawInput, id);

  const ttsEngine = options.forceEngine || cfg.tts_engine || 'kokoro';
  const ttsVoice = options.voice || cfg.tts_voice || 'pm_santa';

  const projectDir = episodeOutputDir(id);
  const audioDir = join(projectDir, 'audio_cenas');
  const workDir = join(projectDir, 'work');
  const capasDir = join(projectDir, 'capas');
  mkdirSync(audioDir, { recursive: true });
  mkdirSync(workDir, { recursive: true });
  mkdirSync(capasDir, { recursive: true });

  brief.estado = 'pesquisa';
  saveProjectRow(db, brief);
  writeJsonAtomic(join(projectDir, 'brief.json'), brief);
  writeJsonAtomic(join(projectDir, 'fontes.json'), { schema_version: SCHEMA_VERSION, projeto_id: id, fontes });

  const direitos: DireitosArquivo = DireitosArquivoSchema.parse({
    schema_version: SCHEMA_VERSION,
    projeto_id: id,
    itens: [
      {
        id: 'ATIVO-ROTEIRO-LOJA',
        origem: 'criacao_propria',
        titular: 'EstudioVideo (projeto local)',
        licenca: 'autoral_propria',
        uso_permitido: { aquisicao: true, analise: true, transformacao: true, processamento_externo: false, uso_comercial: true, publicacao: false, imagem_pessoas: false, audio_pessoas: false },
        comprovante: 'exemplos/loja-001.json (gerado localmente)',
        exige_credito: false,
        texto_credito: '',
        prazo_validade: null,
        restricoes_territoriais: [],
        hash_sha256: sha256File(inputFile),
        substituido_por: null,
        status: 'aprovado',
      },
      voiceRightsMeta(ttsEngine, ttsVoice),
      {
        id: 'ATIVO-SFX-SINTETIZADO',
        origem: 'criacao_propria',
        titular: 'EstudioVideo (síntese NumPy local)',
        licenca: 'autoral_propria',
        uso_permitido: { aquisicao: true, analise: true, transformacao: true, processamento_externo: false, uso_comercial: true, publicacao: true, imagem_pessoas: false, audio_pessoas: false },
        comprovante: 'tools/gerar_sfx.py → assets/sfx/*.wav',
        exige_credito: false,
        texto_credito: '',
        prazo_validade: null,
        restricoes_territoriais: [],
        hash_sha256: sha256File(inputFile),
        substituido_por: null,
        status: 'aprovado',
      },
    ],
    pendencias: [],
  });
  const rightsEval = filterAssetsForMaster(db, direitos);
  writeJsonAtomic(join(projectDir, 'direitos.json'), rightsEval.direitosAtualizado);
  persistRights(db, rightsEval.direitosAtualizado);

  brief.estado = 'roteiro';
  saveProjectRow(db, brief);
  let cenas = buildLoja001Scenes(piloto.cenas, calc);
  const roteiroMd = [
    `# ${brief.titulo_principal}`,
    ``,
    `> **${brief.rotulo}** — ${brief.aviso}`,
    ``,
    `## Checagem numérica (centavos inteiros)`,
    `- Unidades: ${calc.unidades} | Preço unitário: ${formatBRLFull(calc.precoCentavos)}`,
    `- Faturamento: ${formatBRL(calc.receitaCentavos)}`,
    `- Fornecedor (${formatBRL(calc.mercadoriaCentavos)}) + Tarifas (${formatBRL(calc.tarifasCentavos)}) → Saldo: ${formatBRL(calc.saldoAposFornecedorTarifasCentavos)}`,
    `- Frete (${formatBRL(calc.freteCentavos)}) + Embalagens (${formatBRL(calc.embalagemCentavos)}) + Fixos (${formatBRL(calc.fixosCentavos)}) → Saldo pré-anúncios: ${formatBRL(calc.antesAnunciosCentavos)}`,
    `- Limite máximo em anúncios/pedido: **${formatBRLFull(calc.limiteAnunciosPedidoCentavos)}**`,
    `- Anúncios gastos (${formatBRLFull(calc.anunciosPedidoCentavos)}/pedido × 100 = ${formatBRL(calc.anunciosTotalCentavos)}) → Resultado: **${formatBRL(calc.resultadoCentavos)}**`,
    ``,
    `## Cenas`,
    ...cenas.map((c) => `### ${c.id} — ${c.funcao}\n- **Fonte:** \`${c.fonte_id}\` (${c.classificacao_numero})\n- **Locução:** ${c.texto_falado}\n- **Visual:** ${c.acao}\n- **Texto tela:** ${c.texto_tela}\n`),
  ].join('\n');
  writeFileAtomic(join(projectDir, 'roteiro.md'), roteiroMd);
  checkEditorialReviewNeed(db, id, roteiroMd);

  log(`Sintetizando locução PT-BR (${ttsEngine} / ${ttsVoice}) por cena...`);
  const wavPaths: string[] = [];
  const durations: number[] = [];
  let motorTts = `${ttsEngine}:${ttsVoice}`;
  for (const c of cenas) {
    const res = await synthesizePhraseLocal({
      outDir: audioDir,
      sceneId: c.id,
      text: c.texto_falado,
      lang: 'pt-BR',
      voice: ttsVoice,
      speed: 1.03,
      rate: cfg.tts_rate,
      pitch: cfg.tts_pitch,
      elevenlabsModel: cfg.elevenlabs_model,
      cartesiaModel: cfg.cartesia_model,
      openaiTtsModel: cfg.openai_tts_model,
      fishAudioModel: cfg.fish_audio_model,
      geminiTtsModel: cfg.gemini_tts_model,
      styleInstructions: cfg.tts_style_instructions,
      allowExternalTts: cfg.allow_external_tts,
      forceEngine: ttsEngine,
      db,
      projectId: id,
      ceilingCentavos: Math.round(cfg.paid_budget_brl * 100),
    });
    wavPaths.push(res.wavPath);
    durations.push(res.durationSec);
    motorTts = `${res.engine}:${res.voice}`;
    c.audio_arquivo = `audio_cenas/${res.wavPath.split(/[\\/]/).pop()}`;
    db.prepare(`
      INSERT OR REPLACE INTO scene_lines (project_id, scene_id, texto_hash, texto_falado, audio_path, duracao_s, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, c.id, res.textHash, c.texto_falado, res.wavPath, res.durationSec, new Date().toISOString());
    log(`  ${c.id}: ${res.durationSec.toFixed(2)}s (${res.engine} / ${res.voice}${res.reusedFromCache ? ', cache' : ''})`);
  }

  cenas = applyRealAudioTimings(cenas, durations, 0.55);
  brief.estado = 'cenas';
  saveProjectRow(db, brief);
  writeJsonAtomic(join(projectDir, 'cenas.json'), { schema_version: SCHEMA_VERSION, projeto_id: id, fps: FPS, cenas });
  exportFlowManifest(projectDir, id, cenas);

  log(`Mixando voz (EQ + compressor) + SFX originais (${cfg.sfx_enabled ? 'ON' : 'OFF'}) + cama ambiente (${cfg.ambient_bed_enabled ? 'ON' : 'OFF'}) → ${cfg.loudness_target_lufs} LUFS...`);
  const narracaoPath = join(projectDir, 'narracao.wav');
  const sfxEvents = buildLoja001SfxEvents(cenas, FPS);
  const audioBuild = await buildNormalizedNarration(wavPaths, cenas, FPS, join(workDir, 'audio_h'), narracaoPath, {
    sfxEnabled: cfg.sfx_enabled,
    ambientBedEnabled: cfg.ambient_bed_enabled,
    targetLufs: cfg.loudness_target_lufs,
    sfxEvents,
  });
  const srtPath = join(projectDir, 'legendas.srt');
  const vttPath = join(projectDir, 'legendas.vtt');
  const subs = generateSubtitles(cenas, FPS, srtPath, vttPath);

  brief.estado = 'render';
  saveProjectRow(db, brief);
  const totalDurH = cenas.reduce((a, b) => a + b.duracao_quadros, 0) / FPS;
  log(`Renderizando horizontal 1920×1080 (${totalDurH.toFixed(1)}s)...`);
  const htmlH = buildLoja001HorizontalHtml(cenas, calc, FPS, subs.cues);
  const silentH = join(workDir, 'silent_master.mp4');
  const renderH = await renderHtmlWithHyperframes({
    workDir: join(workDir, 'hf_h'),
    htmlContent: htmlH,
    outputMp4Path: silentH,
    width: 1920,
    height: 1080,
    fps: FPS,
    durationSec: totalDurH,
    quality: options.quality ?? 'draft',
    crf: 22,
    fallbackTitle: 'Como uma loja fatura R$ 7.990 e perde R$ 110?',
    fallbackSubtitle: 'Exemplo ficticio • Simulacao didatica • Limite R$ 16,90/pedido',
  });
  const masterPath = join(projectDir, 'master.mp4');
  await muxVideoAndAudio(silentH, narracaoPath, masterPath, { width: 1920, height: 1080, fps: FPS, crf: 22 });
  log(`Master horizontal concluído (${renderH.engine}, áudio média ${audioBuild.levels.meanVolumeDb} dB): ${masterPath}`);

  let verticalPath: string | null = existsSync(join(projectDir, 'vertical.mp4')) ? join(projectDir, 'vertical.mp4') : null;
  if (!options.skipVertical) {
    log('Gerando corte vertical independente 1080×1920...');
    const vRaw = buildVerticalLoja001Scenes(calc);
    const vWavs: string[] = [];
    const vDurs: number[] = [];
    for (const vs of vRaw) {
      const r = await synthesizePhraseLocal({
        outDir: join(audioDir, 'vertical'),
        sceneId: vs.id,
        text: vs.texto_falado,
        lang: 'pt-BR',
        voice: ttsVoice,
        speed: 1.07,
        rate: cfg.tts_rate,
        pitch: cfg.tts_pitch,
        elevenlabsModel: cfg.elevenlabs_model,
        geminiTtsModel: cfg.gemini_tts_model,
        allowExternalTts: cfg.allow_external_tts,
        forceEngine: ttsEngine,
        db,
        projectId: id,
        ceilingCentavos: Math.round(cfg.paid_budget_brl * 100),
      });
      vWavs.push(r.wavPath);
      vDurs.push(r.durationSec);
    }
    let vCursor = 0;
    const vMeta = vRaw.map((vs, idx) => {
      const d = Math.max(2.0, vDurs[idx]! + 0.45);
      const start = vCursor;
      vCursor += d;
      return { id: vs.id, start, dur: d, texto_tela: vs.texto_tela, sceneIndex: vs.sceneIndex, texto_falado: vs.texto_falado };
    });
    const vCenasFake: Cena[] = vMeta.map((vm, idx) => ({
      ...cenas[0]!,
      id: vm.id,
      ordem: idx + 1,
      inicio_quadros: Math.round(vm.start * FPS),
      duracao_quadros: Math.max(1, Math.round(vm.dur * FPS)),
      duracao_audio_s: vDurs[idx]!,
      texto_falado: vm.texto_falado,
      texto_tela: vm.texto_tela,
    }));
    const vAudioPath = join(workDir, 'narracao_vertical.wav');
    await buildNormalizedNarration(vWavs, vCenasFake, FPS, join(workDir, 'audio_v'), vAudioPath, {
      sfxEnabled: cfg.sfx_enabled,
      ambientBedEnabled: cfg.ambient_bed_enabled,
      targetLufs: cfg.loudness_target_lufs,
      sfxEvents: vCenasFake.slice(1).map((vc, idx) => ({
        timeSec: vc.inicio_quadros / FPS - 0.04,
        kind: idx === 1 ? 'alert' : 'whoosh',
      })),
    });
    const vTotalDur = vCenasFake.reduce((a, b) => a + b.duracao_quadros, 0) / FPS;
    const htmlV = buildLoja001VerticalHtml(vMeta, vTotalDur, FPS);
    const silentV = join(workDir, 'silent_vertical.mp4');
    await renderHtmlWithHyperframes({
      workDir: join(workDir, 'hf_v'),
      htmlContent: htmlV,
      outputMp4Path: silentV,
      width: 1080,
      height: 1920,
      fps: FPS,
      durationSec: vTotalDur,
      quality: 'draft',
      crf: 22,
      fallbackTitle: 'Faturou R$ 7.990 e perdeu R$ 110?',
      fallbackSubtitle: 'Corte vertical • Simulacao',
    });
    verticalPath = join(projectDir, 'vertical.mp4');
    await muxVideoAndAudio(silentV, vAudioPath, verticalPath, { width: 1080, height: 1920, fps: FPS, crf: 22 });
    log(`Vertical concluído (${vTotalDur.toFixed(1)}s): ${verticalPath}`);
  }

  log('Gerando 3 miniaturas originais...');
  for (const n of [1, 2, 3] as const) {
    const out = join(capasDir, `capa-${n}.jpg`);
    await screenshotHtmlThumbnail(buildThumbnailHtml(n), out, 1280, 720);
  }

  log('Gerando folha de contato (contato.jpg)...');
  const sampleTimes = cenas.map((c) => Number(((c.inicio_quadros + c.duracao_quadros * 0.6) / FPS).toFixed(2)));
  const contactPath = join(projectDir, 'contato.jpg');
  await generateContactSheet(masterPath, sampleTimes, contactPath, join(workDir, 'cs'));

  recordCost(db, {
    projectId: id,
    escopo: 'episodio',
    referenciaId: id,
    categoria: 'locucao',
    descricao: `Síntese (${motorTts})`,
    estimadoCentavos: 0,
    reservadoCentavos: 0,
    realizadoCentavos: 0,
    externoPago: false,
    dedupKey: `${id}:cost:tts:${ttsEngine}:${ttsVoice}`,
  });
  recordCost(db, {
    projectId: id,
    escopo: 'episodio',
    referenciaId: id,
    categoria: 'computacao',
    descricao: `Renderização local CPU (${renderH.engine} + FFmpeg)`,
    estimadoCentavos: 0,
    reservadoCentavos: 0,
    realizadoCentavos: 0,
    externoPago: false,
    dedupKey: `${id}:cost:render`,
  });
  const custos = buildProjectCostsReport(db, id, cfg.paid_budget_brl * 100);
  writeJsonAtomic(join(projectDir, 'custos.json'), custos);

  const formatChap = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const youtubePkg = YoutubePackageSchema.parse({
    schema_version: SCHEMA_VERSION,
    projeto_id: id,
    publicavel: false,
    titulo: brief.titulo_principal,
    descricao: [
      `${brief.titulo_principal} — ${brief.rotulo}.`,
      ``,
      brief.aviso,
      ``,
      `Capítulos:`,
      ...cenas.map((c) => `${formatChap(c.inicio_quadros / FPS)} ${c.funcao}`),
      ``,
      `Fontes e créditos:`,
      `- Simulação aritmética local: exemplos/loja-001.json`,
      `- Voz sintética: ${motorTts}`,
      `- Efeitos sonoros e cama ambiente: síntese original local (tools/gerar_sfx.py)`,
      `- Divulgação comercial: Não se aplica (demonstração local não publicável).`,
    ].join('\n'),
    tags: ['simulacao', 'educacao financeira', 'ecommerce', 'custos', 'margem'],
    categoria_id: '27',
    idioma_padrao: 'pt-BR',
    capitulos: cenas.map((c) => ({ tempo: formatChap(c.inicio_quadros / FPS), titulo: c.funcao })),
    creditos: [`Voz: ${motorTts}`, 'SFX originais sintetizados localmente', 'Gráficos originais EstudioVideo / HyperFrames'],
    divulgacao_comercial: false,
    publico_infantil: false,
    conteudo_sintetico_realista: false,
    notificar_inscritos: false,
    privacidade: 'private',
    publish_at_utc: null,
    publish_at_brt: null,
    canal_destino_id: null,
    capas_opcoes: ['capas/capa-1.jpg', 'capas/capa-2.jpg', 'capas/capa-3.jpg'],
    capa_selecionada: 'capas/capa-1.jpg',
    texto_acessibilidade: 'Recibo animado em fundo escuro mostrando 100 pedidos somando R$ 7.990 de faturamento e régua de custo por venda cruzando R$ 16,90 até R$ 18,00, fechando em −R$ 110.',
  });
  writeJsonAtomic(join(projectDir, 'youtube.json'), youtubePkg);

  if (cfg.sponsor_intro_enabled) {
    log(`Aplicando anúncio inicial estilo YouTube Ad (${cfg.sponsor_intro_brand})...`);
    await prependSponsorIntroToEpisode(projectDir, cfg, { width: 1920, height: 1080, includeVertical: true });
  }

  brief.estado = 'verificacao';
  saveProjectRow(db, brief);
  log('Executando verificação integral (ffprobe + decode + audibilidade + loudness + legendas)...');
  const qa = await runEpisodeQa({
    projectId: id,
    projectDir,
    motorRender: renderH.engine,
    motorTts,
    publicavel: false,
    direitos: rightsEval.direitosAtualizado,
    reconcileNumbersOk: true,
  });
  const qaPath = join(projectDir, 'qa.json');
  writeJsonAtomic(qaPath, qa);

  const recibo = ReciboSchema.parse({
    schema_version: SCHEMA_VERSION,
    projeto_id: id,
    revisao: brief.revisao,
    simulado: true,
    dry_run: true,
    status_final: qa.aprovado_objetivo ? 'revisao_simulada_local' : 'bloqueado_qa',
    canal_destino_id: null,
    video_remoto_id: null,
    privacidade_aplicada: 'private',
    publish_at_utc: null,
    hash_master_sha256: existsSync(masterPath) ? sha256File(masterPath) : null,
    hash_vertical_sha256: verticalPath && existsSync(verticalPath) ? sha256File(verticalPath) : null,
    hash_capa_sha256: sha256File(join(capasDir, 'capa-1.jpg')),
    hash_legenda_sha256: sha256File(srtPath),
    gastos_externos_centavos: 0,
    etapas_concluidas: ['pesquisa', 'direitos', 'roteiro', `voz:${motorTts}`, 'sfx_local', 'storyboard', 'render_horizontal', ...(verticalPath ? ['render_vertical'] : []), 'capas', 'contato', 'qa'],
    aviso: `SIMULAÇÃO LOCAL (dry_run=true). Piloto não publicável. Loudness final: ${qa.loudness_lufs ?? 'N/A'} LUFS (média ${audioBuild.levels.meanVolumeDb ?? 'N/A'} dB).`,
    emitido_em: new Date().toISOString(),
  });
  const reciboPath = join(projectDir, 'recibo.json');
  writeJsonAtomic(reciboPath, recibo);

  brief.estado = qa.aprovado_objetivo ? 'revisao' : 'bloqueado';
  brief.atualizado_em = new Date().toISOString();
  saveProjectRow(db, brief);
  recordStage(db, id, 'demo_complete', hashObject({ id, calc, ttsEngine, ttsVoice }), masterPath, sha256File(masterPath));
  logAudit(db, 'pipeline', 'demo_loja001_finished', { id, motorRender: renderH.engine, motorTts, aprovado: qa.aprovado_objetivo, lufs: qa.loudness_lufs }, id);

  return { projectDir, masterPath, verticalPath, qaPath, reciboPath, motorRender: renderH.engine, motorTts };
}

/**
 * Troca rapidamente apenas a narração/mixagem de um episódio existente (sem re-renderizar frames!).
 */
export async function regenerateEpisodeAudioOnly(
  db: DatabaseSync,
  id: string,
  opts: { engine?: TtsEngineId; voice?: string; rate?: string; pitch?: string } = {},
): Promise<{ ok: boolean; motorTts: string; lufs: number | null; meanDb: number | null; atempoMax: number }> {
  const cfg = loadConfig();
  const engine = opts.engine || cfg.tts_engine;
  const voice = opts.voice || cfg.tts_voice;
  const rate = opts.rate || cfg.tts_rate;
  const pitch = opts.pitch || cfg.tts_pitch;
  const projectDir = episodeOutputDir(id);
  const cenasFile = JSON.parse(readFileSync(join(projectDir, 'cenas.json'), 'utf8')) as { cenas: Cena[]; fps: number };
  const fps = cenasFile.fps || FPS;
  const audioDir = join(projectDir, 'audio_cenas');
  const fitDir = join(projectDir, 'work', 'audio_fit');
  const workDir = join(projectDir, 'work');
  mkdirSync(fitDir, { recursive: true });
  const wavPaths: string[] = [];
  let motorTts = `${engine}:${voice}`;
  let atempoMax = 1;
  for (const c of cenasFile.cenas) {
    const r = await synthesizePhraseLocal({
      outDir: audioDir,
      sceneId: c.id,
      text: c.texto_falado,
      lang: 'pt-BR',
      voice,
      rate,
      pitch,
      elevenlabsModel: cfg.elevenlabs_model,
      cartesiaModel: cfg.cartesia_model,
      openaiTtsModel: cfg.openai_tts_model,
      fishAudioModel: cfg.fish_audio_model,
      geminiTtsModel: cfg.gemini_tts_model,
      styleInstructions: cfg.tts_style_instructions,
      allowExternalTts: cfg.allow_external_tts,
      forceEngine: engine,
      db,
      projectId: id,
      ceilingCentavos: Math.round(cfg.paid_budget_brl * 100),
    });
    const targetSec = c.duracao_quadros / fps;
    const fit = await fitWavToSlot(r.wavPath, targetSec, join(fitDir, `${c.id}_fit.wav`));
    if (fit.ratio > atempoMax) atempoMax = fit.ratio;
    wavPaths.push(fit.path);
    motorTts = `${r.engine}:${r.voice}`;
    if (engine === 'edge' && !r.reusedFromCache) {
      await new Promise((resolve) => setTimeout(resolve, 1200));
    }
  }
  const newWav = join(projectDir, 'narracao.wav');
  const mix = await buildNormalizedNarration(wavPaths, cenasFile.cenas, fps, join(workDir, 'audio_remix'), newWav, {
    sfxEnabled: cfg.sfx_enabled,
    ambientBedEnabled: cfg.ambient_bed_enabled,
    targetLufs: cfg.loudness_target_lufs,
    masteringPreset: cfg.mastering_preset,
    sfxEvents: id === 'loja-001' ? buildLoja001SfxEvents(cenasFile.cenas, fps) : undefined,
  });
  const masterPath = join(projectDir, 'master.mp4');
  const bodyBackup = join(workDir, 'master_sem_anuncio.mp4');
  if (existsSync(bodyBackup)) {
    await remuxAudioOnly(bodyBackup, newWav, bodyBackup);
    await prependSponsorIntroToEpisode(projectDir, cfg, { includeVertical: false });
  } else {
    await remuxAudioOnly(masterPath, newWav, masterPath);
  }
  const direitos = existsSync(join(projectDir, 'direitos.json'))
    ? JSON.parse(readFileSync(join(projectDir, 'direitos.json'), 'utf8'))
    : { schema_version: SCHEMA_VERSION, projeto_id: id, itens: [], pendencias: [] };
  const brief = JSON.parse(readFileSync(join(projectDir, 'brief.json'), 'utf8'));
  const qa = await runEpisodeQa({
    projectId: id,
    projectDir,
    motorRender: 'preservar',
    motorTts,
    publicavel: Boolean(brief.publicavel),
    direitos,
    reconcileNumbersOk: id === 'loja-001' ? true : undefined,
  });
  writeJsonAtomic(join(projectDir, 'qa.json'), qa);
  logAudit(db, 'pipeline', 'audio_regenerated', { id, motorTts, lufs: mix.postMeasureLufs, atempoMax: Number(atempoMax.toFixed(2)) }, id);
  return { ok: true, motorTts, lufs: mix.postMeasureLufs, meanDb: mix.levels.meanVolumeDb, atempoMax: Number(atempoMax.toFixed(2)) };
}

export async function renderProfileShortPreview(
  db: DatabaseSync,
  perfilId: PerfilId,
  options: { id?: string; titulo?: string; fonteEntrada?: string; voice?: string; forceEngine?: TtsEngineId } = {},
): Promise<{ outputPath: string; projectDir: string; motorRender: string; motorTts: string }> {
  const cfg = loadConfig();
  const perfil = getPerfilById(perfilId);
  const id = options.id || `preview-${perfilId}`;
  const defaultTitle = perfilId === 'engenharia' ? 'Por que uma roda pequena trava em uma fresta?' : perfil.pautas[0]!;
  const titulo = options.titulo || defaultTitle;
  const { brief, fontes } = createGenericBriefForProfile(perfilId, id, titulo, options.fonteEntrada);
  const projectDir = episodeOutputDir(id);
  const workDir = join(projectDir, 'work');
  mkdirSync(workDir, { recursive: true });

  const cenas = buildProfilePreviewScene(perfilId, brief);
  const c0 = cenas[0]!;
  const ttsEngine = options.forceEngine || cfg.tts_engine || 'kokoro';
  const ttsVoice = options.voice || (
    ttsEngine === 'kokoro'
      ? (perfilId === 'misterios' || perfilId === 'historia' ? 'pm_santa' : perfilId === 'microdrama' ? 'pf_dora' : cfg.tts_voice || 'pm_santa')
      : cfg.tts_voice
  );

  const tts = await synthesizePhraseLocal({
    outDir: join(projectDir, 'audio_cenas'),
    sceneId: 'C01',
    text: c0.texto_falado,
    lang: 'pt-BR',
    voice: ttsVoice,
    rate: cfg.tts_rate,
    pitch: cfg.tts_pitch,
    elevenlabsModel: cfg.elevenlabs_model,
    geminiTtsModel: cfg.gemini_tts_model,
    allowExternalTts: cfg.allow_external_tts,
    forceEngine: ttsEngine,
    db,
    projectId: id,
    ceilingCentavos: Math.round(cfg.paid_budget_brl * 100),
  });
  const adjusted = applyRealAudioTimings(cenas, [tts.durationSec], 0.5);
  const durSec = adjusted[0]!.duracao_quadros / FPS;
  const isVertical = perfil.orientacao === 'vertical';
  const w = isVertical ? 1080 : 1920;
  const h = isVertical ? 1920 : 1080;

  const html = buildProfilePreviewHtml(perfil, titulo, c0.texto_falado, c0.texto_tela, durSec);
  const silent = join(workDir, 'silent.mp4');
  const res = await renderHtmlWithHyperframes({
    workDir: join(workDir, 'hf'),
    htmlContent: html,
    outputMp4Path: silent,
    width: w,
    height: h,
    fps: FPS,
    durationSec: durSec,
    quality: 'draft',
    crf: 23,
    fallbackTitle: titulo,
    fallbackSubtitle: perfil.nome,
  });

  const wavNorm = join(projectDir, 'narracao.wav');
  await buildNormalizedNarration([tts.wavPath], adjusted, FPS, join(workDir, 'aud'), wavNorm, {
    sfxEnabled: cfg.sfx_enabled,
    ambientBedEnabled: cfg.ambient_bed_enabled,
    targetLufs: cfg.loudness_target_lufs,
  });
  const outMp4 = join(projectDir, 'master.mp4');
  await muxVideoAndAudio(silent, wavNorm, outMp4, { width: w, height: h, fps: FPS, crf: 23 });
  generateSubtitles(adjusted, FPS, join(projectDir, 'legendas.srt'), join(projectDir, 'legendas.vtt'));
  if (cfg.sponsor_intro_enabled) {
    await prependSponsorIntroToEpisode(projectDir, cfg, { width: w, height: h, includeVertical: false });
  }

  brief.estado = 'revisao';
  brief.atualizado_em = new Date().toISOString();
  saveProjectRow(db, brief);
  writeJsonAtomic(join(projectDir, 'brief.json'), brief);
  writeJsonAtomic(join(projectDir, 'fontes.json'), { schema_version: SCHEMA_VERSION, projeto_id: id, fontes });
  writeJsonAtomic(join(projectDir, 'cenas.json'), { schema_version: SCHEMA_VERSION, projeto_id: id, fps: FPS, cenas: adjusted });
  exportFlowManifest(projectDir, id, adjusted);
  return { outputPath: outMp4, projectDir, motorRender: res.engine, motorTts: `${tts.engine}:${tts.voice}` };
}

export function updateSingleSceneLine(db: DatabaseSync, projectId: string, sceneId: string, newText: string) {
  const row = db.prepare('SELECT texto_hash, texto_falado FROM scene_lines WHERE project_id = ? AND scene_id = ?').get(projectId, sceneId) as
    | { texto_hash: string; texto_falado: string }
    | undefined;
  const newHash = hashObject({ sceneId, newText });
  if (row && row.texto_hash === newHash) {
    return { changed: false, invalidated: [], preserved: ['todos'] };
  }
  db.prepare(`
    INSERT OR REPLACE INTO scene_lines (project_id, scene_id, texto_hash, texto_falado, audio_path, duracao_s, updated_at)
    VALUES (?, ?, ?, ?, NULL, 0, ?)
  `).run(projectId, sceneId, newHash, newText, new Date().toISOString());
  db.prepare(`UPDATE approvals SET status = 'revogado', motivo_revogacao = ?, revoked_at = ? WHERE project_id = ? AND status = 'ativo'`).run(
    `Fala da cena ${sceneId} alterada.`, new Date().toISOString(), projectId,
  );
  const inv = getInvalidatedStagesForLineChange(sceneId);
  logAudit(db, 'pipeline', 'scene_line_invalidated', inv, projectId);
  return { changed: true, ...inv };
}

export async function runSmartEpisode(
  db: DatabaseSync,
  options: {
    id?: string;
    tema: string;
    perfil: PerfilId;
    arquetipo?: ArchetypeId | 'auto';
    orientacao?: 'horizontal' | 'vertical';
    tituloEscolhido?: string;
    forceEngine?: TtsEngineId;
    voice?: string;
    onProgress?: (msg: string) => void;
  },
): Promise<{
  id: string;
  projectDir: string;
  masterPath: string;
  arquetipoId: string;
  titulo: string;
  scoreCtr: number;
  scoreRetencao: number;
  motorRender: string;
  motorTts: string;
  lufs: number | null;
}> {
  const log = options.onProgress ?? ((m: string) => console.log(`[smart] ${m}`));
  const cfg = loadConfig();
  const perfil = getPerfilById(options.perfil);
  const tema = options.tema.trim() || perfil.pautas[0]!;
  const orientacao = options.orientacao || perfil.orientacao || 'horizontal';
  const isVertical = orientacao === 'vertical';
  const archetype = pickSmartArchetype(options.perfil, tema, options.arquetipo || 'auto', orientacao);

  const id = (options.id || `smart-${options.perfil}-${Date.now().toString(36)}`).replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 48);
  const projectDir = episodeOutputDir(id);
  const audioDir = join(projectDir, 'audio_cenas');
  const workDir = join(projectDir, 'work');
  const capasDir = join(projectDir, 'capas');
  mkdirSync(audioDir, { recursive: true });
  mkdirSync(workDir, { recursive: true });
  mkdirSync(capasDir, { recursive: true });

  const isFiccao = options.perfil === 'microdrama';
  const copy = generateCopywritingPackage({
    tema,
    perfil: options.perfil,
    archetype,
    isFiccao,
    isSimulacao: !isFiccao,
  });
  if (options.tituloEscolhido && options.tituloEscolhido.trim()) {
    copy.titulo_recomendado = options.tituloEscolhido.trim().slice(0, 98);
  }

  const { brief, fontes } = createGenericBriefForProfile(options.perfil, id, copy.titulo_recomendado, tema);
  brief.formato = isVertical ? 'vertical_9_16' : 'horizontal_16_9';
  brief.titulos_alternativos = copy.titulos_opcoes.slice(0, 3).map((t) => t.texto);
  brief.capas_conceitos = [...copy.capas_textos];
  brief.estado = 'roteiro';
  saveProjectRow(db, brief);
  writeJsonAtomic(join(projectDir, 'brief.json'), brief);
  writeJsonAtomic(join(projectDir, 'fontes.json'), { schema_version: SCHEMA_VERSION, projeto_id: id, fontes });

  const ttsEngine = options.forceEngine || cfg.tts_engine || 'kokoro';
  const ttsVoice = options.voice || (ttsEngine === 'kokoro' ? archetype.voz_recomendada : cfg.tts_voice) || cfg.tts_voice || 'pm_santa';

  const direitos: DireitosArquivo = DireitosArquivoSchema.parse({
    schema_version: SCHEMA_VERSION,
    projeto_id: id,
    itens: [
      {
        id: `ATIVO-ROTEIRO-${id.toUpperCase()}`,
        origem: 'criacao_propria',
        titular: 'EstudioVideo (gerado localmente)',
        licenca: 'autoral_propria',
        uso_permitido: { aquisicao: true, analise: true, transformacao: true, processamento_externo: false, uso_comercial: true, publicacao: true, imagem_pessoas: false, audio_pessoas: false },
        comprovante: `Arquétipo ${archetype.id} + copywriting determinístico local`,
        exige_credito: false,
        texto_credito: '',
        prazo_validade: null,
        restricoes_territoriais: [],
        hash_sha256: hashObject({ id, tema, arquetipo: archetype.id }),
        substituido_por: null,
        status: 'aprovado',
      },
      voiceRightsMeta(ttsEngine, ttsVoice),
      {
        id: 'ATIVO-SFX-RETENCAO',
        origem: 'criacao_propria',
        titular: 'EstudioVideo (síntese NumPy local)',
        licenca: 'autoral_propria',
        uso_permitido: { aquisicao: true, analise: true, transformacao: true, processamento_externo: false, uso_comercial: true, publicacao: true, imagem_pessoas: false, audio_pessoas: false },
        comprovante: 'tools/gerar_sfx.py → assets/sfx/*.wav',
        exige_credito: false,
        texto_credito: '',
        prazo_validade: null,
        restricoes_territoriais: [],
        hash_sha256: hashObject({ sfx: 'riser+impact+pop+whoosh+tick+chime+alert+bed' }),
        substituido_por: null,
        status: 'aprovado',
      },
    ],
    pendencias: [],
  });
  const rightsEval = filterAssetsForMaster(db, direitos);
  writeJsonAtomic(join(projectDir, 'direitos.json'), rightsEval.direitosAtualizado);
  persistRights(db, rightsEval.direitosAtualizado);

  const built = buildRetentionScenes({ brief, copy, archetype, tema });
  let cenas = built.cenas;
  const aiShort = await generateSmartShortWithAI(db, cfg, { projectId: id, tema, perfil: options.perfil });
  if (aiShort) {
    log(`Roteiro curto gerado por IA real (${aiShort.provider} / ${aiShort.model})!`);
    cenas = cenas.map((c, idx) => {
      const sc = aiShort.script.cenas[idx];
      if (!sc) return c;
      return {
        ...c,
        funcao: sc.funcao,
        texto_falado: sc.fala,
        texto_tela: sc.tela,
        gerada_por_ia_hipotese: true,
        visual_spec: { ...(c.visual_spec || {}), papel: sc.papel, metrica: sc.metrica, sub: sc.sub, pct: sc.pct },
      };
    });
    if (!options.tituloEscolhido) copy.titulo_recomendado = aiShort.script.titulo_recomendado.slice(0, 98);
    copy.capas_textos = [aiShort.script.capas_textos[0]!, aiShort.script.capas_textos[1]!, aiShort.script.capas_textos[2]!];
    copy.descricao_gancho = aiShort.script.descricao_gancho;
    copy.comentario_fixado = aiShort.script.comentario_fixado;
  }
  log(`Sintetizando 5 beats com ${ttsEngine}/${ttsVoice} (arquétipo ${archetype.nome})...`);
  const wavPaths: string[] = [];
  const durations: number[] = [];
  let motorTts = `${ttsEngine}:${ttsVoice}`;
  for (const c of cenas) {
    const r = await synthesizePhraseLocal({
      outDir: audioDir,
      sceneId: c.id,
      text: c.texto_falado,
      lang: 'pt-BR',
      voice: ttsVoice,
      speed: archetype.velocidade_fala,
      rate: cfg.tts_rate,
      pitch: cfg.tts_pitch,
      elevenlabsModel: cfg.elevenlabs_model,
      cartesiaModel: cfg.cartesia_model,
      openaiTtsModel: cfg.openai_tts_model,
      fishAudioModel: cfg.fish_audio_model,
      geminiTtsModel: cfg.gemini_tts_model,
      styleInstructions: cfg.tts_style_instructions,
      allowExternalTts: cfg.allow_external_tts,
      forceEngine: ttsEngine,
      db,
      projectId: id,
      ceilingCentavos: Math.round(cfg.paid_budget_brl * 100),
    });
    wavPaths.push(r.wavPath);
    durations.push(r.durationSec);
    motorTts = `${r.engine}:${r.voice}`;
    c.audio_arquivo = `audio_cenas/${r.wavPath.split(/[\\/]/).pop()}`;
    db.prepare(`
      INSERT OR REPLACE INTO scene_lines (project_id, scene_id, texto_hash, texto_falado, audio_path, duracao_s, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, c.id, r.textHash, c.texto_falado, r.wavPath, r.durationSec, new Date().toISOString());
  }

  cenas = applyRealAudioTimings(cenas, durations, 0.38);
  const formatChap = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const chapters = cenas.map((c) => ({ tempo: formatChap(c.inicio_quadros / FPS), titulo: c.funcao }));
  const finalCopy = generateCopywritingPackage({
    tema,
    perfil: options.perfil,
    archetype,
    chapters,
    isFiccao,
    isSimulacao: !isFiccao,
  });
  if (options.tituloEscolhido && options.tituloEscolhido.trim()) {
    finalCopy.titulo_recomendado = options.tituloEscolhido.trim().slice(0, 98);
  }
  const retencao = auditRetentionPlan(cenas, FPS, built.beats, finalCopy);

  writeJsonAtomic(join(projectDir, 'copywriting.json'), finalCopy);
  writeJsonAtomic(join(projectDir, 'retencao.json'), retencao);
  writeJsonAtomic(join(projectDir, 'cenas.json'), { schema_version: SCHEMA_VERSION, projeto_id: id, fps: FPS, cenas });
  writeFileAtomic(join(projectDir, 'roteiro.md'), [
    `# ${finalCopy.titulo_recomendado}`,
    '',
    `> Arquétipo: **${archetype.nome}** (${archetype.id}) • Score CTR copy: **${finalCopy.titulos_opcoes[0]?.score_ctr ?? 0}/100** • Score Retenção: **${retencao.score}/100**`,
    '',
    '## Cenas (curva dente-de-serra)',
    ...cenas.map((c) => `### ${c.id} — ${c.funcao}\n- **Locução:** ${c.texto_falado}\n- **Tela:** ${c.texto_tela}\n- **Ação:** ${c.acao}\n`),
    '## Descrição SEO',
    finalCopy.descricao_completa,
    '',
    `## Comentário fixado sugerido\n${finalCopy.comentario_fixado}`,
  ].join('\n'));
  checkEditorialReviewNeed(db, id, `${finalCopy.titulo_recomendado}\n${cenas.map((c) => c.texto_falado).join('\n')}`);
  exportFlowManifest(projectDir, id, cenas);

  const narracaoPath = join(projectDir, 'narracao.wav');
  const sfxPlan = buildRetentionSfxPlan(cenas, FPS, archetype);
  const audioBuild = await buildNormalizedNarration(wavPaths, cenas, FPS, join(workDir, 'audio_s'), narracaoPath, {
    sfxEnabled: cfg.sfx_enabled,
    ambientBedEnabled: cfg.ambient_bed_enabled,
    targetLufs: cfg.loudness_target_lufs,
    duckAtSec: sfxPlan.duckAtSec,
    sfxEvents: sfxPlan.sfxEvents,
  });

  const srtPath = join(projectDir, 'legendas.srt');
  const vttPath = join(projectDir, 'legendas.vtt');
  const subs = generateSubtitles(cenas, FPS, srtPath, vttPath);

  const totalDur = cenas.reduce((a, b) => a + b.duracao_quadros, 0) / FPS;
  const w = isVertical ? 1080 : 1920;
  const h = isVertical ? 1920 : 1080;
  log(`Renderizando ${w}×${h} (${totalDur.toFixed(1)}s) com legendas cinéticas...`);
  const html = buildSmartEpisodeHtml({
    cenas,
    archetype,
    copy: finalCopy,
    fps: FPS,
    cues: subs.cues,
    isVertical,
    rotulo: isFiccao ? 'FICÇÃO ORIGINAL • CAPÍTULO 1' : `${perfil.nome.toUpperCase()} • PRÉVIA LOCAL`,
  });
  const silent = join(workDir, 'silent_smart.mp4');
  const renderRes = await renderHtmlWithHyperframes({
    workDir: join(workDir, 'hf_s'),
    htmlContent: html,
    outputMp4Path: silent,
    width: w,
    height: h,
    fps: FPS,
    durationSec: totalDur,
    quality: 'draft',
    crf: 22,
    fallbackTitle: finalCopy.titulo_recomendado,
    fallbackSubtitle: archetype.nome,
  });
  const masterPath = join(projectDir, 'master.mp4');
  await muxVideoAndAudio(silent, narracaoPath, masterPath, { width: w, height: h, fps: FPS, crf: 22 });

  log('Gerando 3 capas de alto contraste complementares...');
  for (const n of [1, 2, 3] as const) {
    await screenshotHtmlThumbnail(
      buildSmartThumbnailHtml({
        variant: n,
        archetype,
        titleShort: finalCopy.titulo_recomendado,
        thumbCopy: finalCopy.capas_textos[n - 1]!,
        perfilLabel: perfil.id,
      }),
      join(capasDir, `capa-${n}.jpg`),
      1280,
      720,
    );
  }

  const sampleTimes = cenas.map((c) => Number(((c.inicio_quadros + c.duracao_quadros * 0.52) / FPS).toFixed(2)));
  await generateContactSheet(masterPath, sampleTimes, join(projectDir, 'contato.jpg'), join(workDir, 'cs'));

  recordCost(db, {
    projectId: id,
    escopo: 'episodio',
    referenciaId: id,
    categoria: 'locucao',
    descricao: `Síntese (${motorTts})`,
    estimadoCentavos: 0,
    reservadoCentavos: 0,
    realizadoCentavos: 0,
    externoPago: false,
    dedupKey: `${id}:cost:tts:${ttsEngine}:${ttsVoice}`,
  });
  recordCost(db, {
    projectId: id,
    escopo: 'episodio',
    referenciaId: id,
    categoria: 'computacao',
    descricao: `Render local (${renderRes.engine} / ${archetype.id})`,
    estimadoCentavos: 0,
    reservadoCentavos: 0,
    realizadoCentavos: 0,
    externoPago: false,
    dedupKey: `${id}:cost:render`,
  });
  writeJsonAtomic(join(projectDir, 'custos.json'), buildProjectCostsReport(db, id, cfg.paid_budget_brl * 100));

  const ytPkg = YoutubePackageSchema.parse({
    schema_version: SCHEMA_VERSION,
    projeto_id: id,
    publicavel: false,
    titulo: finalCopy.titulo_recomendado.slice(0, 100),
    descricao: finalCopy.descricao_completa.slice(0, 5000),
    tags: finalCopy.tags,
    categoria_id: '27',
    idioma_padrao: 'pt-BR',
    capitulos: chapters,
    creditos: [`Arquétipo: ${archetype.nome}`, `Voz: ${motorTts}`, 'SFX retenção sintetizados localmente'],
    divulgacao_comercial: false,
    publico_infantil: false,
    conteudo_sintetico_realista: false,
    notificar_inscritos: false,
    privacidade: 'private',
    publish_at_utc: null,
    publish_at_brt: null,
    canal_destino_id: null,
    capas_opcoes: ['capas/capa-1.jpg', 'capas/capa-2.jpg', 'capas/capa-3.jpg'],
    capa_selecionada: 'capas/capa-1.jpg',
    texto_acessibilidade: `${archetype.nome}: ${finalCopy.titulo_recomendado} (${finalCopy.capas_textos[0]})`,
  });
  writeJsonAtomic(join(projectDir, 'youtube.json'), ytPkg);

  if (cfg.sponsor_intro_enabled) {
    log(`Aplicando anúncio inicial estilo YouTube Ad (${cfg.sponsor_intro_brand})...`);
    await prependSponsorIntroToEpisode(projectDir, cfg, { width: w, height: h, includeVertical: false });
  }

  const qa = await runEpisodeQa({
    projectId: id,
    projectDir,
    motorRender: renderRes.engine,
    motorTts,
    publicavel: false,
    direitos: rightsEval.direitosAtualizado,
    allowVerticalMaster: isVertical,
  });
  writeJsonAtomic(join(projectDir, 'qa.json'), qa);

  const recibo = ReciboSchema.parse({
    schema_version: SCHEMA_VERSION,
    projeto_id: id,
    revisao: 1,
    simulado: true,
    dry_run: true,
    status_final: qa.aprovado_objetivo ? 'pronto_para_1_clique' : 'bloqueado_qa',
    canal_destino_id: null,
    video_remoto_id: null,
    privacidade_aplicada: 'private',
    publish_at_utc: null,
    hash_master_sha256: existsSync(masterPath) ? sha256File(masterPath) : null,
    hash_vertical_sha256: isVertical && existsSync(masterPath) ? sha256File(masterPath) : null,
    hash_capa_sha256: sha256File(join(capasDir, 'capa-1.jpg')),
    hash_legenda_sha256: sha256File(srtPath),
    gastos_externos_centavos: 0,
    etapas_concluidas: ['copywriting', `arquetipo:${archetype.id}`, 'retencao', `voz:${motorTts}`, 'sfx_retencao', 'render', 'capas', 'contato', 'qa'],
    aviso: `Pronto para publicação simulada em 1 clique. Loudness: ${qa.loudness_lufs ?? 'N/A'} LUFS • Retenção: ${retencao.score}/100 • Copy CTR: ${finalCopy.titulos_opcoes[0]?.score_ctr ?? 0}/100.`,
    emitido_em: new Date().toISOString(),
  });
  writeJsonAtomic(join(projectDir, 'recibo.json'), recibo);

  brief.estado = qa.aprovado_objetivo ? 'revisao' : 'bloqueado';
  brief.atualizado_em = new Date().toISOString();
  saveProjectRow(db, brief);
  recordStage(db, id, 'smart_complete', hashObject({ id, tema, archetype: archetype.id, voice: ttsVoice }), masterPath, sha256File(masterPath));
  logAudit(db, 'pipeline', 'smart_episode_created', { id, archetype: archetype.id, scoreCtr: finalCopy.titulos_opcoes[0]?.score_ctr, scoreRetencao: retencao.score, lufs: audioBuild.postMeasureLufs }, id);

  return {
    id,
    projectDir,
    masterPath,
    arquetipoId: archetype.id,
    titulo: finalCopy.titulo_recomendado,
    scoreCtr: finalCopy.titulos_opcoes[0]?.score_ctr ?? 0,
    scoreRetencao: retencao.score,
    motorRender: renderRes.engine,
    motorTts,
    lufs: qa.loudness_lufs,
  };
}

export function listArchetypesCatalog() {
  return ARCHETYPE_CATALOG;
}

/**
 * Pipeline documental COMPLETO (médio ~3–4 min ou completo ~7–10 min) 100% em animação/gráficos originais.
 * Usa renderização retomável por capítulos (chunks/ch_XX-<hash>.mp4 + concat FFmpeg -c copy) para caber na CPU/RAM.
 * Suporta:
 *   1) Gemini API (opt-in com chave no cofre AES-256-GCM e reserva transacional de orçamento);
 *   2) Roteiro longo colado pelo operador;
 *   3) Roteiros documentais locais reconciliados em centavos inteiros (R$ 0, offline).
 */
export async function runLongFormEpisode(
  db: DatabaseSync,
  options: {
    id?: string;
    tema: string;
    perfil: PerfilId;
    duracao: DurationPreset;
    arquetipo?: ArchetypeId | 'auto';
    voice?: string;
    forceEngine?: TtsEngineId;
    scriptPasted?: string;
    useGemini?: boolean;
    onProgress?: (msg: string) => void;
  },
): Promise<{
  id: string;
  projectDir: string;
  masterPath: string;
  fonteRoteiro: 'open33' | 'gemini' | 'operador' | 'local_reconciliado';
  capitulos: number;
  duracaoSec: number;
  motorRender: string;
  motorTts: string;
  lufs: number | null;
  titulo: string;
}> {
  const id = (options.id || `doc-${options.perfil}-${Date.now().toString(36)}`).replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 48);
  return withRenderLock(id, async (setStatus) => {
    const log = options.onProgress ?? ((m: string) => console.log(`[longo] ${m}`));
    const cfg = loadConfig();
    const perfil = getPerfilById(options.perfil);
    const tema = options.tema.trim() || perfil.pautas[0]!;
    const archetype = pickSmartArchetype(options.perfil, tema, options.arquetipo || 'auto', 'horizontal');
    const targetMinutes = options.duracao === 'completo' ? 8 : 3.5;
    const chapterCount = options.duracao === 'completo' ? 8 : 5;

    const projectDir = episodeOutputDir(id);
    const audioDir = join(projectDir, 'audio_cenas');
    const chunksDir = join(projectDir, 'chunks');
    const workDir = join(projectDir, 'work');
    const capasDir = join(projectDir, 'capas');
    mkdirSync(audioDir, { recursive: true });
    mkdirSync(chunksDir, { recursive: true });
    mkdirSync(workDir, { recursive: true });
    mkdirSync(capasDir, { recursive: true });

    setStatus('gerando_roteiro', 0, chapterCount);
    let fonteRoteiro: 'open33' | 'gemini' | 'operador' | 'local_reconciliado' = 'local_reconciliado';
    let scriptDoc;
    const activeAi = resolveActiveAiProvider(cfg);

    if (options.scriptPasted && options.scriptPasted.trim().length >= 80) {
      scriptDoc = parseUserLongScript(options.scriptPasted, tema);
      fonteRoteiro = 'operador';
      log(`Roteiro fornecido pelo operador dividido em ${scriptDoc.capitulos.length} capítulos.`);
    } else if (options.useGemini && activeAi !== 'offline') {
      log(`Gerando roteiro longo com IA (${activeAi === 'open33' ? `open33.tech / ${cfg.open33_model}` : cfg.gemini_model})...`);
      const g = await generateLongFormWithAI(db, cfg, {
        projectId: id,
        tema,
        perfil: options.perfil,
        targetMinutes,
        chapterCount,
      });
      scriptDoc = g.script;
      fonteRoteiro = g.provider;
    } else {
      scriptDoc = buildOfflineLongFormScript({ tema, perfil: options.perfil, duracao: options.duracao });
      fonteRoteiro = 'local_reconciliado';
      log(`Roteiro documental local gerado (${scriptDoc.capitulos.length} capítulos, R$ 0,00).`);
    }

    const { brief, fontes } = createGenericBriefForProfile(options.perfil, id, scriptDoc.titulo_recomendado, tema);
    brief.formato = 'horizontal_16_9';
    brief.titulos_alternativos = scriptDoc.titulos_alternativos.slice(0, 3);
    brief.capas_conceitos = [...scriptDoc.capas_textos];
    brief.rotulo = fonteRoteiro === 'open33'
      ? `Documentário original • Roteiro Open33 (${cfg.open33_model})`
      : fonteRoteiro === 'gemini'
      ? `Documentário original • Roteiro Gemini API (${cfg.gemini_model})`
      : fonteRoteiro === 'operador'
      ? 'Documentário original • Roteiro do operador'
      : 'Documentário original • Simulação didática local';
    brief.estado = 'roteiro';
    saveProjectRow(db, brief);
    writeJsonAtomic(join(projectDir, 'brief.json'), brief);
    writeJsonAtomic(join(projectDir, 'fontes.json'), { schema_version: SCHEMA_VERSION, projeto_id: id, fontes });

    const ttsEngine = options.forceEngine || cfg.tts_engine || 'kokoro';
    const ttsVoice = options.voice || (ttsEngine === 'kokoro' ? archetype.voz_recomendada : cfg.tts_voice) || cfg.tts_voice || 'pm_santa';

    const direitos: DireitosArquivo = DireitosArquivoSchema.parse({
      schema_version: SCHEMA_VERSION,
      projeto_id: id,
      itens: [
        {
          id: `ATIVO-ROTEIRO-LONGO-${id.toUpperCase()}`,
          origem: fonteRoteiro === 'gemini' ? 'api_gemini_optin' : 'criacao_propria',
          titular: 'EstudioVideo (100% original em animação/diagramas)',
          licenca: 'autoral_propria',
          uso_permitido: { aquisicao: true, analise: true, transformacao: true, processamento_externo: fonteRoteiro === 'gemini', uso_comercial: true, publicacao: true, imagem_pessoas: false, audio_pessoas: false },
          comprovante: `fonte_roteiro=${fonteRoteiro}`,
          exige_credito: false,
          texto_credito: '',
          prazo_validade: null,
          restricoes_territoriais: [],
          hash_sha256: hashObject({ id, titulo: scriptDoc.titulo_recomendado, caps: scriptDoc.capitulos.length }),
          substituido_por: null,
          status: 'aprovado',
        },
        voiceRightsMeta(ttsEngine, ttsVoice),
        {
          id: 'ATIVO-SFX-RETENCAO',
          origem: 'criacao_propria',
          titular: 'EstudioVideo (síntese NumPy local)',
          licenca: 'autoral_propria',
          uso_permitido: { aquisicao: true, analise: true, transformacao: true, processamento_externo: false, uso_comercial: true, publicacao: true, imagem_pessoas: false, audio_pessoas: false },
          comprovante: 'tools/gerar_sfx.py → assets/sfx/*.wav',
          exige_credito: false,
          texto_credito: '',
          prazo_validade: null,
          restricoes_territoriais: [],
          hash_sha256: hashObject({ sfx: 'riser+impact+pop+whoosh+tick+chime+alert+bed' }),
          substituido_por: null,
          status: 'aprovado',
        },
      ],
      pendencias: [],
    });
    const rightsEval = filterAssetsForMaster(db, direitos);
    writeJsonAtomic(join(projectDir, 'direitos.json'), rightsEval.direitosAtualizado);
    persistRights(db, rightsEval.direitosAtualizado);

    // Passo 1: Sintetizar locução de cada capítulo (cache por hash!)
    const totalCaps = scriptDoc.capitulos.length;
    const wavPaths: string[] = [];
    const durations: number[] = [];
    let motorTts = `${ttsEngine}:${ttsVoice}`;
    for (let i = 0; i < totalCaps; i++) {
      const cap = scriptDoc.capitulos[i]!;
      setStatus(`sintetizando_voz`, i + 1, totalCaps);
      const r = await synthesizePhraseLocal({
        outDir: audioDir,
        sceneId: `CH${String(i + 1).padStart(2, '0')}`,
        text: cap.texto_falado,
        lang: 'pt-BR',
        voice: ttsVoice,
        speed: archetype.velocidade_fala,
        rate: cfg.tts_rate,
        pitch: cfg.tts_pitch,
        elevenlabsModel: cfg.elevenlabs_model,
        geminiTtsModel: cfg.gemini_tts_model,
        allowExternalTts: cfg.allow_external_tts,
        forceEngine: ttsEngine,
        db,
        projectId: id,
        ceilingCentavos: Math.round(cfg.paid_budget_brl * 100),
      });
      wavPaths.push(r.wavPath);
      durations.push(r.durationSec);
      motorTts = `${r.engine}:${r.voice}`;
      log(`  Voz cap ${i + 1}/${totalCaps}: ${r.durationSec.toFixed(1)}s${r.reusedFromCache ? ' (cache)' : ''}`);
    }

    // Construir cenas com timings reais exatos (nunca corta última sílaba!)
    let cursorFrames = 0;
    const cenas: Cena[] = scriptDoc.capitulos.map((cap, i) => {
      const durSec = Math.max(4.0, durations[i]! + 0.55);
      const durFrames = Math.ceil(durSec * FPS);
      const c = CenaSchema.parse({
        id: `C${String(i + 1).padStart(2, '0')}`,
        ordem: i + 1,
        funcao: cap.titulo,
        inicio_quadros: cursorFrames,
        duracao_quadros: durFrames,
        duracao_audio_s: Number(durations[i]!.toFixed(3)),
        texto_falado: cap.texto_falado,
        texto_tela: cap.texto_tela,
        ativo: `longo-${cap.visual_tipo}-${i + 1}`,
        fonte_id: `SRC-${id.toUpperCase()}`,
        classificacao_numero: 'hipotetico',
        enquadramento: `16:9 animado (${cap.visual_tipo})`,
        luz: `Arquétipo ${archetype.nome}`,
        estado_inicial: `Entrada do capítulo ${i + 1}`,
        acao: cap.sub_destaque,
        estado_final: `Fechamento limpo do capítulo ${i + 1}`,
        camera: 'Micro-escala contínua',
        continuidade: `Paleta ${archetype.id}`,
        transicao: cap.papel === 'payoff' ? 'Riser + dip + impact' : 'Whoosh limpo',
        audio_arquivo: `audio_cenas/${wavPaths[i]!.split(/[\\/]/).pop()}`,
        hash_insumo: hashObject({ cap, ttsVoice }),
        simulacao_rotulo: true,
        gerada_por_ia_hipotese: false,
        visual_spec: { template: 'longform_chunk', chapter: cap },
      });
      cursorFrames += durFrames;
      return c;
    });

    const totalDur = cursorFrames / FPS;
    const formatChap = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    const chaptersMeta = cenas.map((c) => ({ tempo: formatChap(c.inicio_quadros / FPS), titulo: c.funcao }));
    const copyPkg = generateCopywritingPackage({
      tema,
      perfil: options.perfil,
      archetype,
      chapters: chaptersMeta,
      isSimulacao: true,
    });
    copyPkg.titulo_recomendado = scriptDoc.titulo_recomendado;
    copyPkg.capas_textos = [scriptDoc.capas_textos[0]!, scriptDoc.capas_textos[1]!, scriptDoc.capas_textos[2]!];
    copyPkg.descricao_gancho = scriptDoc.descricao_gancho;
    copyPkg.comentario_fixado = scriptDoc.comentario_fixado;
    copyPkg.tags = scriptDoc.tags;
    copyPkg.descricao_completa = [
      scriptDoc.descricao_gancho,
      '',
      'Capítulos:',
      ...chaptersMeta.map((c) => `${c.tempo} ${c.titulo}`),
      '',
      ...(scriptDoc.fontes_a_verificar.length ? ['Premissas e verificação:', ...scriptDoc.fontes_a_verificar.map((f) => `- ${f}`), ''] : []),
      'Produção 100% original em gráficos, mapas e animações gerados localmente.',
      `Arquétipo visual: ${archetype.nome} • Voz: ${motorTts}`,
    ].join('\n');

    const retBeats = scriptDoc.capitulos.map((cap, i) => ({
      id: `C${String(i + 1).padStart(2, '0')}`,
      papel: (cap.papel === 'contexto' || cap.papel === 'comparacao' || cap.papel === 'aplicacao' ? 'escalada' : cap.papel) as 'gancho' | 'loop_aberto' | 'escalada' | 'payoff' | 'proximo_loop',
      rotulo: cap.titulo,
      tempo_alvo: `${Math.round(cenas[i]!.inicio_quadros / FPS)}s–${Math.round((cenas[i]!.inicio_quadros + cenas[i]!.duracao_quadros) / FPS)}s`,
      metrica_visual: cap.metrica_destaque,
      sfx: (cap.papel === 'payoff' ? 'impact' : i === 0 ? 'impact' : i === totalCaps - 2 ? 'riser' : 'whoosh') as 'impact' | 'pop' | 'whoosh' | 'tick' | 'riser' | 'chime' | 'alert',
      descricao_curta: cap.sub_destaque,
    }));
    const retencao = auditRetentionPlan(cenas, FPS, retBeats, copyPkg);

    writeJsonAtomic(join(projectDir, 'cenas.json'), { schema_version: SCHEMA_VERSION, projeto_id: id, fps: FPS, cenas });
    writeJsonAtomic(join(projectDir, 'copywriting.json'), copyPkg);
    writeJsonAtomic(join(projectDir, 'retencao.json'), retencao);
    writeFileAtomic(join(projectDir, 'roteiro.md'), [
      `# ${scriptDoc.titulo_recomendado}`,
      '',
      `> Fonte do roteiro: **${fonteRoteiro}** • Duração real: **${totalDur.toFixed(1)}s (~${(totalDur / 60).toFixed(1)} min)** • ${totalCaps} capítulos`,
      '',
      ...scriptDoc.capitulos.map((cap, i) => `## ${chaptersMeta[i]!.tempo} — ${cap.titulo}\n- **Visual:** \`${cap.visual_tipo}\` (${cap.metrica_destaque})\n- **Locução:** ${cap.texto_falado}\n`),
    ].join('\n'));
    checkEditorialReviewNeed(db, id, scriptDoc.capitulos.map((c) => c.texto_falado).join('\n'));
    exportFlowManifest(projectDir, id, cenas);

    // Passo 2: Mixagem contínua com EQ + compressor + riser/impact/whoosh/tick + duck antes do payoff + -14.5 LUFS
    setStatus('mixando_audio', 0, totalCaps);
    const sfxEvents: Array<{ timeSec: number; kind: 'whoosh' | 'tick' | 'chime' | 'alert' | 'riser' | 'impact' | 'pop' }> = [
      { timeSec: 0.05, kind: 'impact' },
    ];
    let duckAtSec: number | undefined;
    for (let i = 1; i < totalCaps; i++) {
      const st = cenas[i]!.inicio_quadros / FPS;
      if (scriptDoc.capitulos[i]!.papel === 'payoff') {
        sfxEvents.push({ timeSec: Math.max(0, st - 1.22), kind: 'riser' });
        sfxEvents.push({ timeSec: st + 0.02, kind: 'impact' });
        duckAtSec = Math.max(0.2, st - 0.55);
      } else {
        sfxEvents.push({ timeSec: Math.max(0, st - 0.04), kind: i % 2 === 0 ? 'whoosh' : 'pop' });
      }
    }
    const narracaoPath = join(projectDir, 'narracao.wav');
    const audioBuild = await buildNormalizedNarration(wavPaths, cenas, FPS, join(workDir, 'audio_long'), narracaoPath, {
      sfxEnabled: cfg.sfx_enabled,
      ambientBedEnabled: cfg.ambient_bed_enabled,
      targetLufs: cfg.loudness_target_lufs,
      duckAtSec,
      sfxEvents,
    });
    const srtPath = join(projectDir, 'legendas.srt');
    const vttPath = join(projectDir, 'legendas.vtt');
    const subs = generateSubtitles(cenas, FPS, srtPath, vttPath);

    // Passo 3: Renderizar cada capítulo em bloco independente com cache por hash (retomável!)
    const chunkPaths: string[] = [];
    let motorRender = 'hyperframes';
    for (let i = 0; i < totalCaps; i++) {
      const cap = scriptDoc.capitulos[i]!;
      const cena = cenas[i]!;
      const chStart = cena.inicio_quadros / FPS;
      const chDur = cena.duracao_quadros / FPS;
      const cuesLocal = subs.cues
        .filter((cu) => cu.end > chStart && cu.start < chStart + chDur)
        .map((cu) => ({
          start: Math.max(0, cu.start - chStart),
          end: Math.min(chDur, cu.end - chStart),
          text: cu.text,
        }));
      const chHash = hashObject({ cap, chDur, archetype: archetype.id, cuesLocal }).slice(0, 12);
      const chMp4 = join(chunksDir, `ch_${String(i + 1).padStart(2, '0')}-${chHash}.mp4`);
      chunkPaths.push(chMp4);
      if (existsSync(chMp4)) {
        log(`  Capítulo ${i + 1}/${totalCaps} reutilizado do cache.`);
        continue;
      }
      setStatus(`renderizando_capitulo`, i + 1, totalCaps);
      log(`  Renderizando capítulo ${i + 1}/${totalCaps} (${chDur.toFixed(1)}s, ${cap.visual_tipo})...`);
      const html = buildLongChapterHtml({
        chapter: cap,
        chapterIndex: i,
        totalChapters: totalCaps,
        globalOffsetSec: chStart,
        globalTotalSec: totalDur,
        durationSec: chDur,
        fps: FPS,
        archetype,
        cuesLocal,
        rotulo: 'ANÁLISE ORIGINAL • NEGÓCIOS & DINHEIRO',
      });
      const r = await renderHtmlWithHyperframes({
        workDir: join(workDir, `hf_ch_${i + 1}`),
        htmlContent: html,
        outputMp4Path: chMp4,
        width: 1920,
        height: 1080,
        fps: FPS,
        durationSec: chDur,
        quality: 'draft',
        crf: 23,
        fallbackTitle: cap.titulo,
        fallbackSubtitle: cap.texto_tela,
      });
      motorRender = r.engine;
    }

    // Passo 4: Concatenar blocos sem perda (-c copy) + muxar áudio normalizado
    setStatus('concatenando_master', totalCaps, totalCaps);
    const silentFull = join(workDir, 'silent_full.mp4');
    await concatMp4Chunks(chunkPaths, silentFull, join(workDir, 'concat'));
    const masterPath = join(projectDir, 'master.mp4');
    await muxVideoAndAudio(silentFull, narracaoPath, masterPath, { width: 1920, height: 1080, fps: FPS, crf: 23 });

    // Capas + Folha de contato
    setStatus('gerando_capas_e_qa', totalCaps, totalCaps);
    for (const n of [1, 2, 3] as const) {
      await screenshotHtmlThumbnail(
        buildSmartThumbnailHtml({
          variant: n,
          archetype,
          titleShort: scriptDoc.titulo_recomendado,
          thumbCopy: scriptDoc.capas_textos[n - 1]!,
          perfilLabel: perfil.id,
        }),
        join(capasDir, `capa-${n}.jpg`),
        1280,
        720,
      );
    }
    const sampleTimes = cenas.map((c) => Number(((c.inicio_quadros + c.duracao_quadros * 0.55) / FPS).toFixed(2)));
    await generateContactSheet(masterPath, sampleTimes, join(projectDir, 'contato.jpg'), join(workDir, 'cs'));

    recordCost(db, {
      projectId: id,
      escopo: 'episodio',
      referenciaId: id,
      categoria: 'locucao',
      descricao: `Locução longa (${motorTts}, ${totalCaps} caps)`,
      estimadoCentavos: 0,
      reservadoCentavos: 0,
      realizadoCentavos: 0,
      externoPago: false,
      dedupKey: `${id}:cost:tts`,
    });
    writeJsonAtomic(join(projectDir, 'custos.json'), buildProjectCostsReport(db, id, Math.round(cfg.paid_budget_brl * 100)));

    writeJsonAtomic(join(projectDir, 'youtube.json'), YoutubePackageSchema.parse({
      schema_version: SCHEMA_VERSION,
      projeto_id: id,
      publicavel: false,
      titulo: scriptDoc.titulo_recomendado.slice(0, 100),
      descricao: copyPkg.descricao_completa.slice(0, 5000),
      tags: scriptDoc.tags,
      categoria_id: '27',
      idioma_padrao: 'pt-BR',
      capitulos: chaptersMeta,
      creditos: [`Arquétipo: ${archetype.nome}`, `Roteiro: ${fonteRoteiro}`, `Voz: ${motorTts}`],
      divulgacao_comercial: false,
      publico_infantil: false,
      conteudo_sintetico_realista: false,
      notificar_inscritos: false,
      privacidade: 'private',
      publish_at_utc: null,
      publish_at_brt: null,
      canal_destino_id: null,
      capas_opcoes: ['capas/capa-1.jpg', 'capas/capa-2.jpg', 'capas/capa-3.jpg'],
      capa_selecionada: 'capas/capa-1.jpg',
      texto_acessibilidade: `${scriptDoc.titulo_recomendado} (${scriptDoc.capas_textos[0]})`,
    }));

    if (cfg.sponsor_intro_enabled) {
      setStatus('aplicando_anuncio_inicial', totalCaps, totalCaps);
      log(`Aplicando anúncio inicial estilo YouTube Ad (${cfg.sponsor_intro_brand})...`);
      await prependSponsorIntroToEpisode(projectDir, cfg, { width: 1920, height: 1080, includeVertical: false });
    }

    const qa = await runEpisodeQa({
      projectId: id,
      projectDir,
      motorRender,
      motorTts,
      publicavel: false,
      direitos: rightsEval.direitosAtualizado,
    });
    writeJsonAtomic(join(projectDir, 'qa.json'), qa);

    writeJsonAtomic(join(projectDir, 'recibo.json'), ReciboSchema.parse({
      schema_version: SCHEMA_VERSION,
      projeto_id: id,
      revisao: 1,
      simulado: true,
      dry_run: true,
      status_final: qa.aprovado_objetivo ? 'pronto_para_1_clique' : 'bloqueado_qa',
      canal_destino_id: null,
      video_remoto_id: null,
      privacidade_aplicada: 'private',
      publish_at_utc: null,
      hash_master_sha256: existsSync(masterPath) ? sha256File(masterPath) : null,
      hash_vertical_sha256: null,
      hash_capa_sha256: sha256File(join(capasDir, 'capa-1.jpg')),
      hash_legenda_sha256: sha256File(srtPath),
      gastos_externos_centavos: 0,
      etapas_concluidas: [`roteiro:${fonteRoteiro}`, `capitulos:${totalCaps}`, `voz:${motorTts}`, 'sfx_retencao', 'concat_chunks', 'capas', 'contato', 'qa'],
      aviso: `Documentário (${totalDur.toFixed(1)}s, ${totalCaps} caps) pronto para publicação em 1 clique. Loudness: ${audioBuild.postMeasureLufs ?? 'N/A'} LUFS.`,
      emitido_em: new Date().toISOString(),
    }));

    brief.estado = qa.aprovado_objetivo ? 'revisao' : 'bloqueado';
    brief.atualizado_em = new Date().toISOString();
    saveProjectRow(db, brief);
    recordStage(db, id, 'longform_complete', hashObject({ id, tema, duracao: options.duracao, fonteRoteiro }), masterPath, sha256File(masterPath));
    logAudit(db, 'pipeline', 'longform_episode_finished', { id, fonteRoteiro, capitulos: totalCaps, duracaoSec: Number(totalDur.toFixed(1)), lufs: qa.loudness_lufs }, id);

    return {
      id,
      projectDir,
      masterPath,
      fonteRoteiro,
      capitulos: totalCaps,
      duracaoSec: Number(totalDur.toFixed(2)),
      motorRender,
      motorTts,
      lufs: qa.loudness_lufs,
      titulo: scriptDoc.titulo_recomendado,
    };
  });
}

export function copyReferenceExampleIntoDir(targetDir: string): void {
  const src = join(EXAMPLES_DIR, 'referencia-propria.mp4');
  if (existsSync(src)) copyFileSync(src, join(targetDir, 'referencia-propria.mp4'));
}
