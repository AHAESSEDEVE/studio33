import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { DatabaseSync } from 'node:sqlite';
import {
  findEspeak,
  KOKORO_MODEL,
  KOKORO_VOICES,
  PIPER_CADU_CONFIG,
  PIPER_CADU_MODEL,
  PIPER_VOICE_CONFIG,
  PIPER_VOICE_MODEL,
  TOOLS_DIR,
  VENV_PYTHON,
} from './paths.ts';
import { createSecretVault, redactSecrets, sha256String } from './crypto.ts';
import { commitReservation, recordCost, releaseReservation, reserveExternalBudget } from './costs.ts';
import { logAudit } from './db.ts';
import { getGeminiKey } from './gemini.ts';

const execFileAsync = promisify(execFile);

export const VAULT_ELEVENLABS_KEY = 'elevenlabs_api_key';
export const VAULT_CARTESIA_KEY = 'cartesia_api_key';
export const VAULT_OPENAI_TTS_KEY = 'openai_api_key';
export const VAULT_FISH_AUDIO_KEY = 'fish_audio_api_key';

export type TtsEngineId =
  | 'kokoro'
  | 'piper'
  | 'edge'
  | 'elevenlabs'
  | 'cartesia'
  | 'openai_tts'
  | 'fish_audio'
  | 'gemini_tts'
  | 'espeak';

export interface VoiceCatalogEntry {
  id: string;
  nome: string;
  descricao_curta: string;
  engine: TtsEngineId;
  tier: 'estudio_api' | 'neural_gratis' | 'offline_local' | 'contingencia';
  idioma: 'pt-BR' | 'en' | 'es';
  genero: 'M' | 'F' | 'N';
  offline: boolean;
  licenca: string;
  qualidade: string;
  recomendada?: boolean;
  disponivel: boolean;
}

function readVaultOrEnv(envName: string, vaultKey: string): { key: string | null; source: 'env' | 'vault' | 'none' } {
  const envKey = process.env[envName]?.trim();
  if (envKey && envKey.length >= 12) return { key: envKey, source: 'env' };
  const stored = createSecretVault().get(vaultKey)?.trim();
  if (stored && stored.length >= 12) return { key: stored, source: 'vault' };
  return { key: null, source: 'none' };
}

function saveVaultKey(vaultKey: string, rawKey: string, label: string): { ok: boolean; backend: string } {
  const key = rawKey.trim();
  if (key.length < 12 || key.length > 260) {
    throw new Error(`Chave ${label} inválida (verifique se copiou a API key completa).`);
  }
  const vault = createSecretVault();
  vault.set(vaultKey, key);
  return { ok: true, backend: vault.backend };
}

function deleteVaultKey(vaultKey: string): { ok: boolean } {
  createSecretVault().delete(vaultKey);
  return { ok: true };
}

export const getElevenLabsKey = () => readVaultOrEnv('ELEVENLABS_API_KEY', VAULT_ELEVENLABS_KEY).key;
export const saveElevenLabsKeyToVault = (k: string) => saveVaultKey(VAULT_ELEVENLABS_KEY, k, 'ElevenLabs');
export const clearElevenLabsKeyFromVault = () => deleteVaultKey(VAULT_ELEVENLABS_KEY);

export const getCartesiaKey = () => readVaultOrEnv('CARTESIA_API_KEY', VAULT_CARTESIA_KEY).key;
export const saveCartesiaKeyToVault = (k: string) => saveVaultKey(VAULT_CARTESIA_KEY, k, 'Cartesia');
export const clearCartesiaKeyFromVault = () => deleteVaultKey(VAULT_CARTESIA_KEY);

export const getOpenaiTtsKey = () => readVaultOrEnv('OPENAI_API_KEY', VAULT_OPENAI_TTS_KEY).key;
export const saveOpenaiTtsKeyToVault = (k: string) => saveVaultKey(VAULT_OPENAI_TTS_KEY, k, 'OpenAI');
export const clearOpenaiTtsKeyFromVault = () => deleteVaultKey(VAULT_OPENAI_TTS_KEY);

export const getFishAudioKey = () => readVaultOrEnv('FISH_API_KEY', VAULT_FISH_AUDIO_KEY).key;
export const saveFishAudioKeyToVault = (k: string) => saveVaultKey(VAULT_FISH_AUDIO_KEY, k, 'Fish Audio');
export const clearFishAudioKeyFromVault = () => deleteVaultKey(VAULT_FISH_AUDIO_KEY);

export function getAllTtsProvidersStatus(allowExternalTts = false, opts: {
  elevenlabsModel?: string; elevenlabsVoiceId?: string;
  cartesiaModel?: string; cartesiaVoiceId?: string;
  openaiTtsModel?: string;
  fishAudioModel?: string; fishAudioVoiceId?: string;
  geminiTtsModel?: string;
} = {}) {
  const backend = createSecretVault().backend;
  const el = readVaultOrEnv('ELEVENLABS_API_KEY', VAULT_ELEVENLABS_KEY);
  const ct = readVaultOrEnv('CARTESIA_API_KEY', VAULT_CARTESIA_KEY);
  const oa = readVaultOrEnv('OPENAI_API_KEY', VAULT_OPENAI_TTS_KEY);
  const fa = readVaultOrEnv('FISH_API_KEY', VAULT_FISH_AUDIO_KEY);
  const gm = Boolean(getGeminiKey());
  return {
    backend,
    elevenlabs: { configured: Boolean(el.key), source: el.source, enabled: Boolean(allowExternalTts && el.key), model: opts.elevenlabsModel || 'eleven_v3', voiceId: opts.elevenlabsVoiceId || '', backend },
    cartesia: { configured: Boolean(ct.key), source: ct.source, enabled: Boolean(allowExternalTts && ct.key), model: opts.cartesiaModel || 'sonic-3.6', voiceId: opts.cartesiaVoiceId || '', backend },
    openai: { configured: Boolean(oa.key), source: oa.source, enabled: Boolean(allowExternalTts && oa.key), model: opts.openaiTtsModel || 'gpt-4o-mini-tts', backend },
    fish: { configured: Boolean(fa.key), source: fa.source, enabled: Boolean(allowExternalTts && fa.key), model: opts.fishAudioModel || 's1', voiceId: opts.fishAudioVoiceId || '', backend },
    gemini: { configured: gm, source: process.env.GEMINI_API_KEY?.trim() ? 'env' : gm ? 'vault' : 'none', enabled: Boolean(allowExternalTts && gm), model: opts.geminiTtsModel || 'gemini-2.5-flash-preview-tts', backend },
  };
}

export function getElevenLabsStatus(allowExternalTts = false, model = 'eleven_v3', voiceId = '') {
  return getAllTtsProvidersStatus(allowExternalTts, { elevenlabsModel: model, elevenlabsVoiceId: voiceId }).elevenlabs;
}

export async function listElevenLabsAccountVoices(apiBase = 'https://api.elevenlabs.io'): Promise<Array<{ voice_id: string; name: string; category: string; labels: Record<string, string> }>> {
  const key = getElevenLabsKey();
  if (!key) throw new Error('Salve ELEVENLABS_API_KEY no cofre antes de listar vozes.');
  const res = await fetch(`${apiBase.replace(/\/$/, '')}/v1/voices`, {
    headers: { 'xi-api-key': key },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) {
    throw new Error(`ElevenLabs retornou HTTP ${res.status}: ${redactSecrets((await res.text().catch(() => '')).slice(0, 180))}`);
  }
  const json = (await res.json()) as { voices?: Array<{ voice_id: string; name: string; category?: string; labels?: Record<string, string> }> };
  return (json.voices || []).map((v) => ({
    voice_id: v.voice_id,
    name: v.name,
    category: v.category || 'premade',
    labels: v.labels || {},
  }));
}

function hasSystemEdgeTts(): boolean {
  return (
    existsSync(join(homedir(), '.local', 'bin', 'edge-tts')) ||
    existsSync('/usr/bin/edge-tts') ||
    existsSync('/usr/local/bin/edge-tts')
  );
}

export function getVoiceCatalog(
  allowExternalTts = false,
  customElevenVoiceId = '',
  customCartesiaVoiceId = '',
  customFishVoiceId = '',
): VoiceCatalogEntry[] {
  const kokoroOk = existsSync(VENV_PYTHON) && existsSync(KOKORO_MODEL) && existsSync(KOKORO_VOICES);
  const caduOk = existsSync(VENV_PYTHON) && existsSync(PIPER_CADU_MODEL) && existsSync(PIPER_CADU_CONFIG);
  const faberOk = existsSync(VENV_PYTHON) && existsSync(PIPER_VOICE_MODEL) && existsSync(PIPER_VOICE_CONFIG);
  const edgeOk = hasSystemEdgeTts();
  const espeakOk = Boolean(findEspeak());
  const st = getAllTtsProvidersStatus(allowExternalTts);

  return [
    // Tier 1: Estúdio API Comercial (Melhores do planeta)
    ...(customElevenVoiceId
      ? [{
          id: customElevenVoiceId,
          nome: 'ElevenLabs Personalizada',
          descricao_curta: `Clone / Voice Library (${customElevenVoiceId.slice(0, 10)}…)`,
          engine: 'elevenlabs' as const,
          tier: 'estudio_api' as const,
          idioma: 'pt-BR' as const,
          genero: 'N' as const,
          offline: false,
          licenca: 'Comercial ElevenLabs',
          qualidade: 'Topo mundial (v3 / clone)',
          recomendada: true,
          disponivel: st.elevenlabs.enabled,
        }]
      : []),
    { id: 'pNInz6obpgDQGcFmaJgB', nome: 'Adam · ElevenLabs v3', descricao_curta: 'Grave cinematográfico para documentários & ads', engine: 'elevenlabs', tier: 'estudio_api', idioma: 'pt-BR', genero: 'M', offline: false, licenca: 'Comercial ElevenLabs', qualidade: 'Topo mundial (expressividade máxima)', recomendada: true, disponivel: st.elevenlabs.enabled },
    { id: 'JBFqnCBsd6RMkjVDRZzb', nome: 'George · ElevenLabs v3', descricao_curta: 'Narrador quente e autoritário', engine: 'elevenlabs', tier: 'estudio_api', idioma: 'pt-BR', genero: 'M', offline: false, licenca: 'Comercial ElevenLabs', qualidade: 'Topo mundial (long-form)', disponivel: st.elevenlabs.enabled },
    { id: 'EXAVITQu4vr4xnSDxMaL', nome: 'Sarah · ElevenLabs v3', descricao_curta: 'Feminina natural para anúncios & reviews', engine: 'elevenlabs', tier: 'estudio_api', idioma: 'pt-BR', genero: 'F', offline: false, licenca: 'Comercial ElevenLabs', qualidade: 'Topo mundial (comercial)', disponivel: st.elevenlabs.enabled },

    { id: customCartesiaVoiceId || 'db6b0ed5-d5d3-463d-ae85-518a07d3c2b4', nome: 'Sonic 3.6 · Cartesia', descricao_curta: 'Líder em PT-BR natural e ultra-rápido (sub-90ms)', engine: 'cartesia', tier: 'estudio_api', idioma: 'pt-BR', genero: 'N', offline: false, licenca: 'Comercial Cartesia', qualidade: 'Topo mundial PT-BR (44.1 kHz)', recomendada: true, disponivel: st.cartesia.enabled },

    { id: 'onyx', nome: 'Onyx · OpenAI GPT-4o TTS', descricao_curta: 'Grave firme guiado por prompt de direção', engine: 'openai_tts', tier: 'estudio_api', idioma: 'pt-BR', genero: 'M', offline: false, licenca: 'Comercial OpenAI', qualidade: 'Estúdio (com instruções de emoção)', disponivel: st.openai.enabled },
    { id: 'coral', nome: 'Coral · OpenAI GPT-4o TTS', descricao_curta: 'Energética e comercial para YouTube Ads', engine: 'openai_tts', tier: 'estudio_api', idioma: 'pt-BR', genero: 'F', offline: false, licenca: 'Comercial OpenAI', qualidade: 'Estúdio (com instruções de emoção)', disponivel: st.openai.enabled },
    { id: 'ballad', nome: 'Ballad · OpenAI GPT-4o TTS', descricao_curta: 'Storytelling envolvente para retenção longa', engine: 'openai_tts', tier: 'estudio_api', idioma: 'pt-BR', genero: 'M', offline: false, licenca: 'Comercial OpenAI', qualidade: 'Estúdio (storytelling)', disponivel: st.openai.enabled },

    { id: customFishVoiceId || 'default', nome: 'Fish Audio S1', descricao_curta: 'Suporta clones rápidos e tags emocionais', engine: 'fish_audio', tier: 'estudio_api', idioma: 'pt-BR', genero: 'N', offline: false, licenca: 'Comercial Fish Audio', qualidade: 'Estúdio (consistência longa)', disponivel: st.fish.enabled },

    { id: 'Charon', nome: 'Charon · Gemini TTS', descricao_curta: 'Grave documental (usa GEMINI_API_KEY)', engine: 'gemini_tts', tier: 'estudio_api', idioma: 'pt-BR', genero: 'M', offline: false, licenca: 'Comercial Google', qualidade: 'Estúdio (~US$ 0,02/min)', disponivel: st.gemini.enabled },
    { id: 'Aoede', nome: 'Aoede · Gemini TTS', descricao_curta: 'Natural e clara para ads & tutoriais', engine: 'gemini_tts', tier: 'estudio_api', idioma: 'pt-BR', genero: 'F', offline: false, licenca: 'Comercial Google', qualidade: 'Estúdio (~US$ 0,02/min)', disponivel: st.gemini.enabled },
    { id: 'Fenrir', nome: 'Fenrir · Gemini TTS', descricao_curta: 'Intenso para mistérios e tensão', engine: 'gemini_tts', tier: 'estudio_api', idioma: 'pt-BR', genero: 'M', offline: false, licenca: 'Comercial Google', qualidade: 'Estúdio (~US$ 0,02/min)', disponivel: st.gemini.enabled },

    // Tier 2: Neural Grátis Online (zero chave, zero CPU)
    { id: 'pt-BR-ThalitaMultilingualNeural', nome: 'Thalita Multilingual', descricao_curta: 'Melhor voz grátis PT-BR — acerta inglês (API, Cursor, Code) naturalmente', engine: 'edge', tier: 'neural_gratis', idioma: 'pt-BR', genero: 'F', offline: false, licenca: 'Edge Read Aloud (grátis)', qualidade: 'Excelente grátis (48 kHz multilíngue)', recomendada: true, disponivel: edgeOk && allowExternalTts },
    { id: 'pt-BR-FranciscaNeural', nome: 'Francisca Neural', descricao_curta: 'Expressiva e calorosa para vídeos didáticos', engine: 'edge', tier: 'neural_gratis', idioma: 'pt-BR', genero: 'F', offline: false, licenca: 'Edge Read Aloud (grátis)', qualidade: 'Muito boa grátis (48 kHz)', disponivel: edgeOk && allowExternalTts },
    { id: 'pt-BR-AntonioNeural', nome: 'Antônio Neural', descricao_curta: 'Masculina formal (use em +0Hz para soar limpa)', engine: 'edge', tier: 'neural_gratis', idioma: 'pt-BR', genero: 'M', offline: false, licenca: 'Edge Read Aloud (grátis)', qualidade: 'Boa grátis (48 kHz)', disponivel: edgeOk && allowExternalTts },

    // Tier 3: Offline Local (100% sem internet)
    { id: 'pm_santa', nome: 'Santa · Kokoro-82M', descricao_curta: 'Grave local Apache-2.0 sem internet', engine: 'kokoro', tier: 'offline_local', idioma: 'pt-BR', genero: 'M', offline: true, licenca: 'Apache-2.0', qualidade: 'Melhor offline CPU (24 kHz)', disponivel: kokoroOk },
    { id: 'pf_dora', nome: 'Dora · Kokoro-82M', descricao_curta: 'Feminina local Apache-2.0 sem internet', engine: 'kokoro', tier: 'offline_local', idioma: 'pt-BR', genero: 'F', offline: true, licenca: 'Apache-2.0', qualidade: 'Boa offline CPU (24 kHz)', disponivel: kokoroOk },
    { id: 'pm_alex', nome: 'Alex · Kokoro-82M', descricao_curta: 'Masculina leve local', engine: 'kokoro', tier: 'offline_local', idioma: 'pt-BR', genero: 'M', offline: true, licenca: 'Apache-2.0', qualidade: 'Básica offline CPU (24 kHz)', disponivel: kokoroOk },
    { id: 'pt_BR-cadu-medium', nome: 'Cadu · Piper', descricao_curta: 'Ultra-rápida offline', engine: 'piper', tier: 'offline_local', idioma: 'pt-BR', genero: 'M', offline: true, licenca: 'CC0-1.0', qualidade: 'Leve (22 kHz)', disponivel: caduOk },
    { id: 'pt_BR-faber-medium', nome: 'Faber · Piper (Legado)', descricao_curta: 'Prévia antiga offline', engine: 'piper', tier: 'offline_local', idioma: 'pt-BR', genero: 'M', offline: true, licenca: 'CC0-1.0', qualidade: 'Legado (22 kHz)', disponivel: faberOk },

    // Tier 4: Contingência
    { id: 'espeak-pt-br', nome: 'eSpeak NG', descricao_curta: 'Apenas emergência offline', engine: 'espeak', tier: 'contingencia', idioma: 'pt-BR', genero: 'N', offline: true, licenca: 'GPL-3.0', qualidade: 'Mínima', disponivel: espeakOk },
  ];
}

export interface SynthesizedLine {
  sceneId: string;
  text: string;
  textHash: string;
  wavPath: string;
  durationSec: number;
  engine:
    | 'elevenlabs_api'
    | 'cartesia_api'
    | 'openai_tts_api'
    | 'fish_audio_api'
    | 'gemini_tts_api'
    | 'edge_neural_optin'
    | 'kokoro_82m_pt_br'
    | 'piper_cadu_pt_br'
    | 'piper_local_pt_br'
    | 'espeak_ng_preview'
    | 'tone_fallback';
  voice: string;
  reusedFromCache: boolean;
  warning?: string;
}

export interface TtsOptions {
  outDir: string;
  sceneId: string;
  text: string;
  lang?: 'pt-BR' | 'en' | 'es';
  voice?: string;
  lengthScale?: number;
  speed?: number;
  rate?: string;
  pitch?: string;
  styleInstructions?: string;
  allowExternalTts?: boolean;
  forceEngine?: TtsEngineId | 'fail_test';
  allowToneFallback?: boolean;
  elevenlabsModel?: string;
  cartesiaModel?: string;
  openaiTtsModel?: string;
  fishAudioModel?: string;
  geminiTtsModel?: string;
  db?: DatabaseSync;
  projectId?: string;
  ceilingCentavos?: number;
  endpoints?: {
    elevenlabsBase?: string;
    cartesiaBase?: string;
    openaiBase?: string;
    fishBase?: string;
    geminiBase?: string;
  };
}

export async function probeAudioDuration(audioPath: string): Promise<number> {
  const { stdout } = await execFileAsync('ffprobe', [
    '-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', audioPath,
  ]);
  const d = Number.parseFloat(stdout.trim());
  if (!Number.isFinite(d) || d <= 0) throw new Error(`Não foi possível medir duração do áudio: ${audioPath}`);
  return d;
}

async function convertBufferToMono48kWav(buf: Buffer, wavPath: string, inputArgs: string[], inputExt: string): Promise<void> {
  const tmpIn = `${wavPath}.in.${inputExt}`;
  const tmpOut = `${wavPath}.out.wav`;
  writeFileSync(tmpIn, buf);
  try {
    await execFileAsync('ffmpeg', [
      '-y', '-hide_banner', '-loglevel', 'error',
      ...inputArgs, '-i', tmpIn,
      '-f', 'wav', '-ar', '48000', '-ac', '1', '-c:a', 'pcm_s16le',
      tmpOut,
    ]);
    renameSync(tmpOut, wavPath);
  } finally {
    try { if (existsSync(tmpIn)) unlinkSync(tmpIn); } catch { /* ignore */ }
    try { if (existsSync(tmpOut)) unlinkSync(tmpOut); } catch { /* ignore */ }
  }
}

async function withBudget<T>(
  opts: { db?: DatabaseSync; projectId?: string; ceilingCentavos?: number; dedupKey: string; estCentavos: number; reason: string; categoria?: 'locucao' | 'servico_api'; actor: string },
  fn: () => Promise<T>,
): Promise<T> {
  let reservationId: string | undefined;
  if (opts.db && opts.projectId) {
    const resv = reserveExternalBudget(opts.db, {
      projectId: opts.projectId,
      dedupKey: opts.dedupKey,
      amountCentavos: opts.estCentavos,
      ceilingCentavos: opts.ceilingCentavos ?? 0,
      reason: opts.reason,
    });
    if (!resv.allowed) throw new Error(resv.motivo || 'Orçamento externo bloqueou a síntese.');
    reservationId = resv.reservationId;
  }
  try {
    const out = await fn();
    if (opts.db && opts.projectId) {
      if (reservationId) commitReservation(opts.db, reservationId);
      recordCost(opts.db, {
        projectId: opts.projectId,
        escopo: 'cena',
        referenciaId: opts.dedupKey,
        categoria: opts.categoria || 'locucao',
        descricao: opts.reason,
        estimadoCentavos: opts.estCentavos,
        reservadoCentavos: opts.estCentavos,
        realizadoCentavos: opts.estCentavos,
        externoPago: true,
        dedupKey: `${opts.dedupKey}:cost`,
      });
      logAudit(opts.db, opts.actor, 'tts_synthesized', { reason: opts.reason }, opts.projectId);
    }
    return out;
  } catch (err) {
    if (opts.db && reservationId) {
      try { releaseReservation(opts.db, reservationId); } catch { /* ignore */ }
    }
    throw new Error(redactSecrets((err as Error).message));
  }
}

export async function synthesizeWithElevenLabs(params: {
  text: string; voiceId: string; modelId?: string; wavPath: string;
  db?: DatabaseSync; projectId?: string; ceilingCentavos?: number; dedupKey: string; apiBase?: string;
}): Promise<{ voice: string; model: string }> {
  const apiKey = getElevenLabsKey();
  if (!apiKey) throw new Error('ELEVENLABS_API_KEY não configurada no cofre.');
  const model = (params.modelId || 'eleven_v3').replace(/[^a-zA-Z0-9._-]/g, '');
  const voiceId = params.voiceId.replace(/[^a-zA-Z0-9_-]/g, '');
  const est = Math.max(1, Math.ceil(params.text.length * (model.includes('flash') ? 0.06 : 0.16)));
  const base = (params.apiBase || 'https://api.elevenlabs.io').replace(/\/$/, '');
  return withBudget({ db: params.db, projectId: params.projectId, ceilingCentavos: params.ceilingCentavos, dedupKey: `${params.dedupKey}:eleven`, estCentavos: est, reason: `ElevenLabs ${model}`, actor: 'elevenlabs_api' }, async () => {
    const res = await fetch(`${base}/v1/text-to-speech/${encodeURIComponent(voiceId)}`, {
      method: 'POST',
      headers: { Accept: 'audio/mpeg', 'Content-Type': 'application/json', 'xi-api-key': apiKey },
      body: JSON.stringify({
        text: params.text,
        model_id: model,
        voice_settings: { stability: 0.45, similarity_boost: 0.82, style: 0.28, use_speaker_boost: true },
      }),
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) throw new Error(`ElevenLabs HTTP ${res.status}: ${redactSecrets((await res.text().catch(() => '')).slice(0, 200))}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength < 64) throw new Error('ElevenLabs retornou áudio vazio.');
    await convertBufferToMono48kWav(buf, params.wavPath, [], 'tmp.mp3');
    return { voice: voiceId, model };
  });
}

export async function synthesizeWithCartesia(params: {
  text: string; voiceId: string; modelId?: string; wavPath: string;
  db?: DatabaseSync; projectId?: string; ceilingCentavos?: number; dedupKey: string; apiBase?: string;
}): Promise<{ voice: string; model: string }> {
  const apiKey = getCartesiaKey();
  if (!apiKey) throw new Error('CARTESIA_API_KEY não configurada no cofre.');
  const model = (params.modelId || 'sonic-3.6').replace(/[^a-zA-Z0-9._-]/g, '');
  const voiceId = (params.voiceId || 'db6b0ed5-d5d3-463d-ae85-518a07d3c2b4').replace(/[^a-zA-Z0-9_-]/g, '');
  const est = Math.max(1, Math.ceil(params.text.length * 0.05));
  const base = (params.apiBase || 'https://api.cartesia.ai').replace(/\/$/, '');
  return withBudget({ db: params.db, projectId: params.projectId, ceilingCentavos: params.ceilingCentavos, dedupKey: `${params.dedupKey}:cartesia`, estCentavos: est, reason: `Cartesia ${model}`, actor: 'cartesia_api' }, async () => {
    const res = await fetch(`${base}/tts/bytes`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Cartesia-Version': '2026-08-14', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model_id: model,
        transcript: params.text,
        voice: { mode: 'id', id: voiceId },
        language: 'pt',
        output_format: { container: 'wav', encoding: 'pcm_s16le', sample_rate: 44100 },
      }),
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) throw new Error(`Cartesia HTTP ${res.status}: ${redactSecrets((await res.text().catch(() => '')).slice(0, 200))}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength < 64) throw new Error('Cartesia retornou áudio vazio.');
    await convertBufferToMono48kWav(buf, params.wavPath, [], 'tmp.wav');
    return { voice: voiceId, model };
  });
}

export async function synthesizeWithOpenaiTts(params: {
  text: string; voice: string; model?: string; instructions?: string; wavPath: string;
  db?: DatabaseSync; projectId?: string; ceilingCentavos?: number; dedupKey: string; apiBase?: string;
}): Promise<{ voice: string; model: string }> {
  const apiKey = getOpenaiTtsKey();
  if (!apiKey) throw new Error('OPENAI_API_KEY não configurada no cofre.');
  const model = (params.model || 'gpt-4o-mini-tts').replace(/[^a-zA-Z0-9._-]/g, '');
  const voice = ['onyx', 'coral', 'ballad', 'ash', 'nova', 'sage', 'verse', 'alloy', 'echo', 'fable', 'shimmer'].includes(params.voice) ? params.voice : 'onyx';
  const est = Math.max(1, Math.ceil((params.text.length / 900) * 10));
  const base = (params.apiBase || 'https://api.openai.com').replace(/\/$/, '');
  return withBudget({ db: params.db, projectId: params.projectId, ceilingCentavos: params.ceilingCentavos, dedupKey: `${params.dedupKey}:openai`, estCentavos: est, reason: `OpenAI TTS ${model}/${voice}`, actor: 'openai_tts_api' }, async () => {
    const bodyObj: Record<string, unknown> = { model, voice, input: params.text, response_format: 'mp3' };
    if (model.includes('4o-mini-tts') && params.instructions?.trim()) {
      bodyObj.instructions = params.instructions.trim().slice(0, 350);
    }
    const res = await fetch(`${base}/v1/audio/speech`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(bodyObj),
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) throw new Error(`OpenAI TTS HTTP ${res.status}: ${redactSecrets((await res.text().catch(() => '')).slice(0, 200))}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength < 64) throw new Error('OpenAI TTS retornou áudio vazio.');
    await convertBufferToMono48kWav(buf, params.wavPath, [], 'tmp.mp3');
    return { voice, model };
  });
}

export async function synthesizeWithFishAudio(params: {
  text: string; referenceId?: string; model?: string; wavPath: string;
  db?: DatabaseSync; projectId?: string; ceilingCentavos?: number; dedupKey: string; apiBase?: string;
}): Promise<{ voice: string; model: string }> {
  const apiKey = getFishAudioKey();
  if (!apiKey) throw new Error('FISH_API_KEY não configurada no cofre.');
  const model = (params.model || 's1').replace(/[^a-zA-Z0-9._-]/g, '');
  const ref = params.referenceId && params.referenceId !== 'default' ? params.referenceId.trim() : undefined;
  const est = Math.max(1, Math.ceil(params.text.length * 0.05));
  const base = (params.apiBase || 'https://api.fish.audio').replace(/\/$/, '');
  return withBudget({ db: params.db, projectId: params.projectId, ceilingCentavos: params.ceilingCentavos, dedupKey: `${params.dedupKey}:fish`, estCentavos: est, reason: `Fish Audio ${model}`, actor: 'fish_audio_api' }, async () => {
    const bodyObj: Record<string, unknown> = { text: params.text, format: 'mp3' };
    if (ref) bodyObj.reference_id = ref;
    const res = await fetch(`${base}/v1/tts`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', model },
      body: JSON.stringify(bodyObj),
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) throw new Error(`Fish Audio HTTP ${res.status}: ${redactSecrets((await res.text().catch(() => '')).slice(0, 200))}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength < 64) throw new Error('Fish Audio retornou áudio vazio.');
    await convertBufferToMono48kWav(buf, params.wavPath, [], 'tmp.mp3');
    return { voice: ref || 'default', model };
  });
}

export async function synthesizeWithGeminiTts(params: {
  text: string; voiceName: string; model?: string; styleInstructions?: string; wavPath: string;
  db?: DatabaseSync; projectId?: string; ceilingCentavos?: number; dedupKey: string; apiBase?: string;
}): Promise<{ voice: string; model: string }> {
  const apiKey = getGeminiKey();
  if (!apiKey) throw new Error('GEMINI_API_KEY não configurada no cofre.');
  const model = (params.model || 'gemini-2.5-flash-preview-tts').replace(/[^a-zA-Z0-9._-]/g, '');
  const voiceName = ['Charon', 'Fenrir', 'Puck', 'Kore', 'Aoede', 'Orus', 'Leda', 'Zephyr'].includes(params.voiceName) ? params.voiceName : 'Charon';
  const est = Math.max(1, Math.ceil((params.text.length / 900) * 14));
  const base = (params.apiBase || 'https://generativelanguage.googleapis.com').replace(/\/$/, '');
  const promptedText = params.styleInstructions?.trim()
    ? `${params.styleInstructions.trim()} Leia exatamente o texto abaixo:\n${params.text}`
    : params.text;
  return withBudget({ db: params.db, projectId: params.projectId, ceilingCentavos: params.ceilingCentavos, dedupKey: `${params.dedupKey}:geminitts`, estCentavos: est, reason: `Gemini TTS ${model}/${voiceName}`, actor: 'gemini_tts' }, async () => {
    const res = await fetch(`${base}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: [{ parts: [{ text: promptedText }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
        },
      }),
      signal: AbortSignal.timeout(90_000),
    });
    if (!res.ok) throw new Error(`Gemini TTS HTTP ${res.status}: ${redactSecrets((await res.text().catch(() => '')).slice(0, 200))}`);
    const payload = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ inlineData?: { mimeType?: string; data?: string } }> } }>;
    };
    const inline = payload.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
    if (!inline?.data) throw new Error('Gemini TTS respondeu sem áudio inlineData.');
    const audioBuf = Buffer.from(inline.data, 'base64');
    const mime = (inline.mimeType || 'audio/L16;rate=24000').toLowerCase();
    if (mime.includes('wav') || audioBuf.subarray(0, 4).toString('ascii') === 'RIFF') {
      await convertBufferToMono48kWav(audioBuf, params.wavPath, [], 'tmp.wav');
    } else {
      const rateMatch = mime.match(/rate=(\d{4,6})/);
      await convertBufferToMono48kWav(audioBuf, params.wavPath, ['-f', 's16le', '-ar', rateMatch?.[1] || '24000', '-ac', '1'], 'tmp.pcm');
    }
    return { voice: voiceName, model };
  });
}

export async function synthesizePhraseLocal(opts: TtsOptions): Promise<SynthesizedLine> {
  mkdirSync(opts.outDir, { recursive: true });
  const lang = opts.lang ?? 'pt-BR';
  const speed = opts.speed ?? (opts.lengthScale ? Number((1 / opts.lengthScale).toFixed(2)) : 1.03);
  const enginePref = opts.forceEngine || 'kokoro';
  const requestedVoice = opts.voice || (
    enginePref === 'edge' ? 'pt-BR-ThalitaMultilingualNeural' :
    enginePref === 'gemini_tts' ? 'Charon' :
    enginePref === 'openai_tts' ? 'onyx' :
    enginePref === 'cartesia' ? 'db6b0ed5-d5d3-463d-ae85-518a07d3c2b4' :
    enginePref === 'fish_audio' ? 'default' :
    enginePref === 'elevenlabs' ? 'pNInz6obpgDQGcFmaJgB' :
    'pm_santa'
  );
  const rate = opts.rate || '+0%';
  const pitch = opts.pitch || '+0Hz';

  if (enginePref === 'fail_test') throw new Error('Falha simulada de TTS (modo fail_test).');
  const onlineEngines: TtsEngineId[] = ['edge', 'elevenlabs', 'cartesia', 'openai_tts', 'fish_audio', 'gemini_tts'];
  if (onlineEngines.includes(enginePref) && !opts.allowExternalTts) {
    throw new Error(`Motor online "${enginePref}" está desativado. Ative allow_external_tts em Vozes & Config.`);
  }

  const textHash = sha256String(`${lang}|${enginePref}|${requestedVoice}|${speed}|${rate}|${pitch}|${opts.elevenlabsModel || ''}|${opts.cartesiaModel || ''}|${opts.openaiTtsModel || ''}|${opts.fishAudioModel || ''}|${opts.geminiTtsModel || ''}|${opts.text}`);
  const wavPath = join(opts.outDir, `${opts.sceneId}-${textHash.slice(0, 12)}.wav`);

  const engineTagMap: Record<TtsEngineId, SynthesizedLine['engine']> = {
    elevenlabs: 'elevenlabs_api',
    cartesia: 'cartesia_api',
    openai_tts: 'openai_tts_api',
    fish_audio: 'fish_audio_api',
    gemini_tts: 'gemini_tts_api',
    edge: 'edge_neural_optin',
    kokoro: 'kokoro_82m_pt_br',
    piper: requestedVoice.includes('cadu') ? 'piper_cadu_pt_br' : 'piper_local_pt_br',
    espeak: 'espeak_ng_preview',
  };

  if (existsSync(wavPath)) {
    const dur = await probeAudioDuration(wavPath);
    return { sceneId: opts.sceneId, text: opts.text, textHash, wavPath, durationSec: dur, engine: engineTagMap[enginePref], voice: requestedVoice, reusedFromCache: true };
  }

  const dedupKey = `${opts.sceneId}:${textHash.slice(0, 16)}`;
  if (enginePref === 'elevenlabs') {
    const r = await synthesizeWithElevenLabs({ text: opts.text, voiceId: requestedVoice, modelId: opts.elevenlabsModel, wavPath, db: opts.db, projectId: opts.projectId, ceilingCentavos: opts.ceilingCentavos, dedupKey, apiBase: opts.endpoints?.elevenlabsBase });
    return { sceneId: opts.sceneId, text: opts.text, textHash, wavPath, durationSec: await probeAudioDuration(wavPath), engine: 'elevenlabs_api', voice: r.voice, reusedFromCache: false };
  }
  if (enginePref === 'cartesia') {
    const r = await synthesizeWithCartesia({ text: opts.text, voiceId: requestedVoice, modelId: opts.cartesiaModel, wavPath, db: opts.db, projectId: opts.projectId, ceilingCentavos: opts.ceilingCentavos, dedupKey, apiBase: opts.endpoints?.cartesiaBase });
    return { sceneId: opts.sceneId, text: opts.text, textHash, wavPath, durationSec: await probeAudioDuration(wavPath), engine: 'cartesia_api', voice: r.voice, reusedFromCache: false };
  }
  if (enginePref === 'openai_tts') {
    const r = await synthesizeWithOpenaiTts({ text: opts.text, voice: requestedVoice, model: opts.openaiTtsModel, instructions: opts.styleInstructions, wavPath, db: opts.db, projectId: opts.projectId, ceilingCentavos: opts.ceilingCentavos, dedupKey, apiBase: opts.endpoints?.openaiBase });
    return { sceneId: opts.sceneId, text: opts.text, textHash, wavPath, durationSec: await probeAudioDuration(wavPath), engine: 'openai_tts_api', voice: r.voice, reusedFromCache: false };
  }
  if (enginePref === 'fish_audio') {
    const r = await synthesizeWithFishAudio({ text: opts.text, referenceId: requestedVoice, model: opts.fishAudioModel, wavPath, db: opts.db, projectId: opts.projectId, ceilingCentavos: opts.ceilingCentavos, dedupKey, apiBase: opts.endpoints?.fishBase });
    return { sceneId: opts.sceneId, text: opts.text, textHash, wavPath, durationSec: await probeAudioDuration(wavPath), engine: 'fish_audio_api', voice: r.voice, reusedFromCache: false };
  }
  if (enginePref === 'gemini_tts') {
    const r = await synthesizeWithGeminiTts({ text: opts.text, voiceName: requestedVoice, model: opts.geminiTtsModel, styleInstructions: opts.styleInstructions, wavPath, db: opts.db, projectId: opts.projectId, ceilingCentavos: opts.ceilingCentavos, dedupKey, apiBase: opts.endpoints?.geminiBase });
    return { sceneId: opts.sceneId, text: opts.text, textHash, wavPath, durationSec: await probeAudioDuration(wavPath), engine: 'gemini_tts_api', voice: r.voice, reusedFromCache: false };
  }
  if (enginePref === 'edge' && opts.allowExternalTts) {
    const edgeVoice = requestedVoice.startsWith('pt-BR-') ? requestedVoice : 'pt-BR-ThalitaMultilingualNeural';
    const script = join(TOOLS_DIR, 'tts_edge.py');
    const safeRate = /^[+-]\d{1,2}%$/.test(rate) ? rate : '+0%';
    const safePitch = /^[+-]\d{1,2}Hz$/.test(pitch) ? pitch : '+0Hz';
    await execFileAsync('python3', [script, '--voice', edgeVoice, `--rate=${safeRate}`, `--pitch=${safePitch}`, '--text', opts.text, '--output', wavPath], { timeout: 90_000 });
    return { sceneId: opts.sceneId, text: opts.text, textHash, wavPath, durationSec: await probeAudioDuration(wavPath), engine: 'edge_neural_optin', voice: edgeVoice, reusedFromCache: false };
  }

  // Offline 1: Kokoro-82M (Apache-2.0)
  if (enginePref === 'kokoro' && existsSync(VENV_PYTHON) && existsSync(KOKORO_MODEL) && existsSync(KOKORO_VOICES)) {
    const kokoroVoice = ['pm_alex', 'pf_dora', 'pm_santa', 'af_heart', 'af_bella', 'am_michael', 'ef_dora', 'em_alex'].includes(requestedVoice)
      ? requestedVoice : lang === 'en' ? 'af_heart' : lang === 'es' ? 'ef_dora' : 'pm_santa';
    const kokoroLang = lang === 'en' ? 'en-us' : lang === 'es' ? 'es' : 'pt-br';
    try {
      await execFileAsync(VENV_PYTHON, [join(TOOLS_DIR, 'tts_kokoro.py'), '--model', KOKORO_MODEL, '--voices', KOKORO_VOICES, '--voice', kokoroVoice, '--lang', kokoroLang, '--speed', String(speed), '--text', opts.text, '--output', wavPath], { timeout: 90_000 });
      return { sceneId: opts.sceneId, text: opts.text, textHash, wavPath, durationSec: await probeAudioDuration(wavPath), engine: 'kokoro_82m_pt_br', voice: kokoroVoice, reusedFromCache: false };
    } catch { /* fallback piper */ }
  }

  // Offline 2: Piper PT-BR
  const piperCandidates = requestedVoice.includes('faber')
    ? [{ model: PIPER_VOICE_MODEL, cfg: PIPER_VOICE_CONFIG, engine: 'piper_local_pt_br' as const, name: 'pt_BR-faber-medium' }]
    : [
        { model: PIPER_CADU_MODEL, cfg: PIPER_CADU_CONFIG, engine: 'piper_cadu_pt_br' as const, name: 'pt_BR-cadu-medium' },
        { model: PIPER_VOICE_MODEL, cfg: PIPER_VOICE_CONFIG, engine: 'piper_local_pt_br' as const, name: 'pt_BR-faber-medium' },
      ];
  if (enginePref !== 'espeak' && lang === 'pt-BR' && existsSync(VENV_PYTHON)) {
    for (const cand of piperCandidates) {
      if (!existsSync(cand.model) || !existsSync(cand.cfg)) continue;
      try {
        await execFileAsync(VENV_PYTHON, [join(TOOLS_DIR, 'tts_piper.py'), '--model', cand.model, '--config', cand.cfg, '--text', opts.text, '--output', wavPath, '--length-scale', String(opts.lengthScale ?? 1.0)], { timeout: 60_000 });
        return { sceneId: opts.sceneId, text: opts.text, textHash, wavPath, durationSec: await probeAudioDuration(wavPath), engine: cand.engine, voice: cand.name, reusedFromCache: false };
      } catch { continue; }
    }
  }

  // Offline 3: eSpeak NG
  const espeak = findEspeak();
  if (espeak) {
    const voice = lang === 'en' ? 'en-us' : lang === 'es' ? 'es' : 'pt-br';
    const tmpWav = `${wavPath}.tmp.wav`;
    await execFileAsync(espeak.bin, ['-v', voice, '-s', '150', '-w', tmpWav, opts.text], { timeout: 30_000, env: { ...process.env, ...espeak.env } });
    renameSync(tmpWav, wavPath);
    return { sceneId: opts.sceneId, text: opts.text, textHash, wavPath, durationSec: await probeAudioDuration(wavPath), engine: 'espeak_ng_preview', voice: `espeak-${voice}`, reusedFromCache: false, warning: 'eSpeak NG usado apenas como contingência.' };
  }

  if (opts.allowToneFallback) {
    const dur = Math.max(2.5, opts.text.split(/\s+/).length * 0.35);
    await execFileAsync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', `sine=frequency=220:duration=${dur.toFixed(2)}`, '-af', 'volume=0.05', '-ar', '22050', '-ac', '1', wavPath]);
    return { sceneId: opts.sceneId, text: opts.text, textHash, wavPath, durationSec: dur, engine: 'tone_fallback', voice: 'tone', reusedFromCache: false, warning: 'Tom de teste.' };
  }

  writeFileSync(`${wavPath}.err`, 'Nenhum motor TTS disponível.');
  throw new Error('Falha de TTS: nenhum motor local disponível.');
}
