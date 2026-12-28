import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { randomBytes } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { loadCanaisReferencia, loadConfig, loadPerfis, saveConfigOverrides } from '../core/config.ts';
import { logAudit, openDb } from '../core/db.ts';
import { OUTPUT_DIR, resolveInside, WEB_DIST_DIR } from '../core/paths.ts';
import { PerfilIdEnum, type PerfilId } from '../core/schemas.ts';
import { generateIdeasForProfile } from '../core/research.ts';
import { buildProjectCostsReport, calculateRevenueScenario } from '../core/costs.ts';
import { listJobs, cancelProjectJobs } from '../core/queue.ts';
import { getRenderStatus, regenerateEpisodeAudioOnly, renderProfileShortPreview, runLoja001Demo, runLongFormEpisode, runSmartEpisode, withRenderLock } from '../core/pipeline.ts';
import { clearGeminiKeyFromVault, getGeminiStatus, pingGeminiApi, saveGeminiKeyToVault } from '../core/gemini.ts';
import {
  clearOpen33KeyFromVault,
  getOpen33Status,
  inspectEpisodeWithOpen33VL,
  listOpen33Models,
  pingOpen33Api,
  saveOpen33KeyToVault,
} from '../core/open33.ts';
import { enhanceCopywritingWithAI, resolveActiveAiProvider } from '../core/ai-brain.ts';
import { handleApiV1 } from './v1-routes.ts';
import { getCinemaEngineSummary } from '../cinema/router.ts';
import { CAMERA_PRESETS } from '../cinema/camera-presets.ts';
import { listCastElements } from '../cinema/cast-store.ts';
import { listAgentScenes } from '../agents/code-studio.ts';
import { listApiKeys } from '../agents/api-keys.ts';
import type { DurationPreset } from '../core/longform.ts';
import { ARCHETYPE_CATALOG, type ArchetypeId, pickSmartArchetype } from '../core/archetypes.ts';
import { generateCopywritingPackage } from '../core/copywriting.ts';
import { cancelRealYoutubeSchedule, executeRealYoutubeUpload } from '../youtube/publisher.ts';
import { assertNotReferenceChannel } from '../core/config.ts';
import {
  clearCartesiaKeyFromVault,
  clearElevenLabsKeyFromVault,
  clearFishAudioKeyFromVault,
  clearOpenaiTtsKeyFromVault,
  getAllTtsProvidersStatus,
  getElevenLabsStatus,
  getVoiceCatalog,
  listElevenLabsAccountVoices,
  saveCartesiaKeyToVault,
  saveElevenLabsKeyToVault,
  saveFishAudioKeyToVault,
  saveOpenaiTtsKeyToVault,
  synthesizePhraseLocal,
  type TtsEngineId,
} from '../core/tts.ts';
import { ensureSponsorIntroBumper, prependSponsorIntroToEpisode } from '../core/sponsor-intro.ts';
import {
  discoverViralIdeas,
  getLatestViralCollectionTime,
  listSavedViralIdeas,
  TECH_AI_FEED_LABELS,
} from '../core/trends.ts';
import {
  analyzeEpisodeWithOpenClip,
  cleanTemporaryCaches,
  deleteOpenClipJob,
  getDiskStatus,
  getOpenClipProgress,
  getOpenClipStatus,
  getOpenClipStatusSyncSnapshot,
  listOpenClipJobs,
  runOpenClipJob,
  startOpenClipYoutubeJobAsync,
} from '../core/openclip.ts';
import { runEpisodeQa } from '../core/qa.ts';
import {
  cancelSimulatedSchedule,
  createPublicationApproval,
  executeSimulatedUpload,
  formatUtcToBrt,
  revokeApproval,
} from '../youtube/simulator.ts';
import { getAnalyticsSummary, recordMetricSnapshot, syncRealYoutubeAnalytics } from '../youtube/analytics.ts';
import {
  clearYoutubeOAuthClientCreds,
  getOAuthFlowState,
  getYoutubeOAuthClientStatus,
  registerConnectedChannel,
  revokeAndDisconnectChannel,
  revokeRemoteAndLocalChannel,
  saveYoutubeOAuthClientCreds,
  startRealOAuthLoginFlow,
} from '../youtube/oauth.ts';
import { generateSystemdUserUnits, runSchedulerCycleOnceAsync } from '../core/scheduler.ts';
import { clearTiktokCreds, getTiktokStatus, publishVideoToTiktok, saveTiktokCreds, type TiktokPrivacy } from '../social/tiktok.ts';
import { clearInstagramCreds, getInstagramStatus, publishReelToInstagram, saveInstagramCreds } from '../social/instagram.ts';
import { buildShortPlatformCaption } from '../social/captions.ts';
import { redactSecrets, writeJsonAtomic } from '../core/crypto.ts';

const MIME_MAP: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.mp4': 'video/mp4',
  '.wav': 'audio/wav',
  '.vtt': 'text/vtt; charset=utf-8',
  '.srt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
};

const HTML_SECURITY_HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'",
};

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = 'HttpError';
  }
}

async function readJsonBody(req: IncomingMessage, maxBytes = 512 * 1024): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const b = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += b.byteLength;
    if (total > maxBytes) throw new HttpError(413, 'Corpo da requisição excede limite permitido.');
    chunks.push(b);
  }
  if (total === 0) return {};
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new HttpError(400, 'Corpo JSON deve ser um objeto.');
    }
    return parsed as Record<string, unknown>;
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(400, 'JSON inválido na requisição.');
  }
}

function isAllowedOrigin(req: IncomingMessage, port: number): boolean {
  const host = (req.headers.host || '').toLowerCase();
  const allowedHosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
  if (host && !allowedHosts.has(host)) return false;
  const origin = req.headers.origin;
  if (origin) {
    try {
      const o = new URL(origin);
      const allowedOrigins = new Set([`http://127.0.0.1:${port}`, `http://localhost:${port}`]);
      if (!allowedOrigins.has(o.origin)) return false;
    } catch {
      return false;
    }
  }
  return true;
}

export async function startPanelServer(
  port = 4317,
  options: { autoRefreshVirais?: boolean; viralRefreshIntervalMs?: number } = {},
): Promise<{ close: () => Promise<void>; url: string; csrfToken: string }> {
  const csrfToken = randomBytes(24).toString('hex');
  const db = openDb();
  let globalPaused = false;
  const autoRefreshVirais = options.autoRefreshVirais !== false;
  const viralRefreshIntervalMs = Math.max(60_000, options.viralRefreshIntervalMs ?? 15 * 60 * 1000);
  let viralRefreshing = false;

  const getViralMeta = () => ({
    nicho: 'tec_ia' as const,
    autoRefreshMin: Math.round(viralRefreshIntervalMs / 60_000),
    ultimaAtualizacao: getLatestViralCollectionTime(db),
    fontes: TECH_AI_FEED_LABELS,
    refreshing: viralRefreshing,
  });

  const runViralRefresh = async (opts?: { perfil?: PerfilId; quantidade?: number; useGemini?: boolean; apenasTecIa?: boolean }) => {
    if (viralRefreshing) {
      return {
        ok: true,
        perfil: opts?.perfil || 'engenharia',
        nicho: 'tec_ia' as const,
        origem: 'tendencia_real_br' as const,
        coletado_em: getLatestViralCollectionTime(db) || new Date().toISOString(),
        total_analisadas: 0,
        ideias: listSavedViralIdeas(db, undefined, 12, true),
        removidas_fora_nicho: 0,
        aviso: 'Atualização de Tecnologia & IA já está em andamento.',
        meta: getViralMeta(),
      };
    }
    viralRefreshing = true;
    try {
      const cfg = loadConfig();
      const r = await discoverViralIdeas(db, {
        perfil: opts?.perfil || 'engenharia',
        quantidade: opts?.quantidade ?? 8,
        apenasTecIa: opts?.apenasTecIa !== false,
        useGemini: Boolean(opts?.useGemini),
        allowExternalAi: cfg.allow_external_ai,
        aiProvider: cfg.ai_provider,
        open33BaseUrl: cfg.open33_base_url,
        open33Model: cfg.open33_model,
        geminiModel: cfg.gemini_model,
        ceilingCentavos: Math.round(cfg.paid_budget_brl * 100),
      });
      return { ...r, meta: getViralMeta() };
    } finally {
      viralRefreshing = false;
    }
  };

  const server = createServer(async (req, res) => {
    try {
      if (!isAllowedOrigin(req, port)) {
        sendJson(res, 403, { error: 'Origem ou Host não permitido (painel restrito ao loopback).' });
        return;
      }

      const reqUrl = new URL(req.url || '/', `http://127.0.0.1:${port}`);
      const pathname = decodeURIComponent(reqUrl.pathname);
      const method = (req.method || 'GET').toUpperCase();

      if (pathname.startsWith('/api/v1/')) {
        await handleApiV1({ req, res, pathname, method, csrfToken, db, readJsonBody, sendJson }, port);
        return;
      }

      if (pathname.startsWith('/api/') && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
        const hdr = String(req.headers['x-estudio-token'] || '');
        if (hdr !== csrfToken) {
          sendJson(res, 403, { error: 'Token CSRF inválido ou ausente (X-Estudio-Token).' });
          return;
        }
      }

      if (pathname === '/api/bootstrap' && method === 'GET') {
        const projects = db.prepare('SELECT id, perfil, titulo, estado, revisao, publicavel, tipo, modo, updated_at, brief_json FROM projects ORDER BY updated_at DESC').all() as Array<Record<string, unknown>>;
        const approvals = db.prepare('SELECT * FROM approvals ORDER BY created_at DESC LIMIT 50').all();
        const uploads = db.prepare('SELECT * FROM uploads ORDER BY created_at DESC LIMIT 50').all();
        const channels = db.prepare('SELECT id, nome, avatar_url, origem, confirmado, escopos_json, conectado_em, revogado_em FROM channels').all();
        const rights = db.prepare('SELECT * FROM assets_rights ORDER BY created_at DESC LIMIT 100').all();
        const ideas = db.prepare('SELECT * FROM ideas ORDER BY pontuacao_editorial DESC LIMIT 60').all() as Array<{ data_json: string }>;
        const audit = db.prepare('SELECT id, project_id, ator, acao, detalhes_json, created_at FROM audit_log ORDER BY id DESC LIMIT 60').all();
        const reviews = db.prepare('SELECT * FROM editorial_reviews ORDER BY created_at DESC LIMIT 30').all();
        const cfg = loadConfig();
        const ytCreds = getYoutubeOAuthClientStatus();
        const oauthStatus = {
          clientIdConfigured: ytCreds.clientIdConfigured,
          clientSecretConfigured: ytCreds.clientSecretConfigured,
          ready: ytCreds.ready,
          source: ytCreds.source,
          backend: ytCreds.backend,
          productionMode: cfg.mode === 'production',
          flow: getOAuthFlowState(),
        };

        sendJson(res, 200, {
          csrfToken,
          globalPaused,
          config: cfg,
          oauthStatus,
          geminiStatus: getGeminiStatus(cfg.allow_external_ai, cfg.gemini_model),
          open33Status: getOpen33Status(cfg.allow_external_ai, cfg.open33_base_url, cfg.open33_model),
          aiProviderActive: resolveActiveAiProvider(cfg),
          elevenlabsStatus: getElevenLabsStatus(cfg.allow_external_tts, cfg.elevenlabs_model, cfg.elevenlabs_voice_id),
          ttsProvidersStatus: getAllTtsProvidersStatus(cfg.allow_external_tts, {
            elevenlabsModel: cfg.elevenlabs_model, elevenlabsVoiceId: cfg.elevenlabs_voice_id,
            cartesiaModel: cfg.cartesia_model, cartesiaVoiceId: cfg.cartesia_voice_id,
            openaiTtsModel: cfg.openai_tts_model,
            fishAudioModel: cfg.fish_audio_model, fishAudioVoiceId: cfg.fish_audio_voice_id,
            geminiTtsModel: cfg.gemini_tts_model,
          }),
          socialStatus: { tiktok: getTiktokStatus(), instagram: getInstagramStatus() },
          renderStatus: getRenderStatus(),
          arquetipos: ARCHETYPE_CATALOG,
          vozes: getVoiceCatalog(cfg.allow_external_tts, cfg.elevenlabs_voice_id, cfg.cartesia_voice_id, cfg.fish_audio_voice_id),
          perfis: loadPerfis(),
          referencias: loadCanaisReferencia(),
          projects: projects.map((p) => {
            const pid = String(p.id);
            const pDir = join(OUTPUT_DIR, pid);
            const qaPath = join(pDir, 'qa.json');
            const reciboPath = join(pDir, 'recibo.json');
            const ytPath = join(pDir, 'youtube.json');
            const copyPath = join(pDir, 'copywriting.json');
            const retPath = join(pDir, 'retencao.json');
            const adPath = join(pDir, 'sponsor_intro.json');
            return {
              ...p,
              brief: JSON.parse(String(p.brief_json)),
              hasMaster: existsSync(join(pDir, 'master.mp4')),
              hasVertical: existsSync(join(pDir, 'vertical.mp4')),
              hasAudio: existsSync(join(pDir, 'narracao.wav')),
              hasVtt: existsSync(join(pDir, 'legendas.vtt')),
              hasContato: existsSync(join(pDir, 'contato.jpg')),
              capas: [1, 2, 3].filter((n) => existsSync(join(pDir, 'capas', `capa-${n}.jpg`))).map((n) => `/media/${pid}/capas/capa-${n}.jpg`),
              qa: existsSync(qaPath) ? JSON.parse(readFileSync(qaPath, 'utf8')) : null,
              recibo: existsSync(reciboPath) ? JSON.parse(readFileSync(reciboPath, 'utf8')) : null,
              youtube: existsSync(ytPath) ? JSON.parse(readFileSync(ytPath, 'utf8')) : null,
              copywriting: existsSync(copyPath) ? JSON.parse(readFileSync(copyPath, 'utf8')) : null,
              retencao: existsSync(retPath) ? JSON.parse(readFileSync(retPath, 'utf8')) : null,
              sponsorIntro: existsSync(adPath) ? JSON.parse(readFileSync(adPath, 'utf8')) : null,
              custos: buildProjectCostsReport(db, pid, cfg.paid_budget_brl * 100),
            };
          }),
          jobs: listJobs(db),
          approvals,
          uploads: (uploads as Array<Record<string, unknown>>).map((u) => ({
            ...u,
            publish_at_brt: formatUtcToBrt(u.publish_at_utc ? String(u.publish_at_utc) : null),
          })),
          channels,
          rights: (rights as Array<{ data_json: string }>).map((r) => JSON.parse(r.data_json)),
          ideas: ideas.map((i) => JSON.parse(i.data_json)),
          viralIdeas: listSavedViralIdeas(db, undefined, 12, true),
          viralMeta: getViralMeta(),
          openclipStatus: getOpenClipStatusSyncSnapshot(),
          openclipProgress: getOpenClipProgress(),
          openclipJobs: listOpenClipJobs(),
          diskStatus: getDiskStatus(),
          cinemaStatus: getCinemaEngineSummary(),
          cameraPresets: CAMERA_PRESETS,
          castElements: listCastElements(),
          agentScenes: listAgentScenes(),
          apiKeys: listApiKeys(),
          metrics: getAnalyticsSummary(db),
          reviews,
          audit,
        });
        return;
      }

      if (pathname === '/api/vozes' && method === 'GET') {
        const cfg = loadConfig();
        sendJson(res, 200, {
          vozes: getVoiceCatalog(cfg.allow_external_tts, cfg.elevenlabs_voice_id, cfg.cartesia_voice_id, cfg.fish_audio_voice_id),
          ttsProvidersStatus: getAllTtsProvidersStatus(cfg.allow_external_tts, {
            elevenlabsModel: cfg.elevenlabs_model, elevenlabsVoiceId: cfg.elevenlabs_voice_id,
            cartesiaModel: cfg.cartesia_model, cartesiaVoiceId: cfg.cartesia_voice_id,
            openaiTtsModel: cfg.openai_tts_model,
            fishAudioModel: cfg.fish_audio_model, fishAudioVoiceId: cfg.fish_audio_voice_id,
            geminiTtsModel: cfg.gemini_tts_model,
          }),
          config: cfg,
        });
        return;
      }

      if (pathname === '/api/ai/cartesia/key' && method === 'POST') {
        const body = await readJsonBody(req);
        if (body.clear === true) { clearCartesiaKeyFromVault(); logAudit(db, 'operator', 'cartesia_key_removed', {}); sendJson(res, 200, { ok: true }); return; }
        const saved = saveCartesiaKeyToVault(String(body.apiKey || ''));
        logAudit(db, 'operator', 'cartesia_key_saved', { backend: saved.backend });
        sendJson(res, 200, { ok: true, backend: saved.backend });
        return;
      }

      if (pathname === '/api/ai/openai-tts/key' && method === 'POST') {
        const body = await readJsonBody(req);
        if (body.clear === true) { clearOpenaiTtsKeyFromVault(); logAudit(db, 'operator', 'openai_tts_key_removed', {}); sendJson(res, 200, { ok: true }); return; }
        const saved = saveOpenaiTtsKeyToVault(String(body.apiKey || ''));
        logAudit(db, 'operator', 'openai_tts_key_saved', { backend: saved.backend });
        sendJson(res, 200, { ok: true, backend: saved.backend });
        return;
      }

      if (pathname === '/api/ai/fish-audio/key' && method === 'POST') {
        const body = await readJsonBody(req);
        if (body.clear === true) { clearFishAudioKeyFromVault(); logAudit(db, 'operator', 'fish_audio_key_removed', {}); sendJson(res, 200, { ok: true }); return; }
        const saved = saveFishAudioKeyToVault(String(body.apiKey || ''));
        logAudit(db, 'operator', 'fish_audio_key_saved', { backend: saved.backend });
        sendJson(res, 200, { ok: true, backend: saved.backend });
        return;
      }

      if (pathname === '/api/ai/elevenlabs/key' && method === 'POST') {
        const body = await readJsonBody(req);
        const cfg = loadConfig();
        if (body.clear === true) {
          clearElevenLabsKeyFromVault();
          logAudit(db, 'operator', 'elevenlabs_key_removed', {});
          sendJson(res, 200, { ok: true, status: getElevenLabsStatus(cfg.allow_external_tts, cfg.elevenlabs_model, cfg.elevenlabs_voice_id) });
          return;
        }
        const saved = saveElevenLabsKeyToVault(String(body.apiKey || ''));
        logAudit(db, 'operator', 'elevenlabs_key_saved', { backend: saved.backend });
        sendJson(res, 200, { ok: true, backend: saved.backend, status: getElevenLabsStatus(cfg.allow_external_tts, cfg.elevenlabs_model, cfg.elevenlabs_voice_id) });
        return;
      }

      if (pathname === '/api/ai/elevenlabs/vozes' && method === 'GET') {
        const voices = await listElevenLabsAccountVoices();
        sendJson(res, 200, { ok: true, voices });
        return;
      }

      if (pathname === '/api/voz/testar' && method === 'POST') {
        const body = await readJsonBody(req);
        const cfg = loadConfig();
        const engine = String(body.engine || cfg.tts_engine) as TtsEngineId;
        const voice = String(body.voice || cfg.tts_voice);
        const rate = body.rate ? String(body.rate) : cfg.tts_rate;
        const pitch = body.pitch ? String(body.pitch) : cfg.tts_pitch;
        const sampleText = String(body.texto || 'Ainda pagando dólar em API de inteligência artificial? Conheça a api ponto open trinta e três ponto tech. Pix em reais, sem IOF, direto no seu editor.').slice(0, 260);
        const auditionDir = join(OUTPUT_DIR, '_audicoes');
        mkdirSync(auditionDir, { recursive: true });
        const r = await synthesizePhraseLocal({
          outDir: auditionDir,
          sceneId: `aud-${engine}-${voice.replace(/[^a-zA-Z0-9_-]/g, '')}`,
          text: sampleText,
          lang: 'pt-BR',
          voice,
          rate,
          pitch,
          styleInstructions: cfg.tts_style_instructions,
          elevenlabsModel: cfg.elevenlabs_model,
          cartesiaModel: cfg.cartesia_model,
          openaiTtsModel: cfg.openai_tts_model,
          fishAudioModel: cfg.fish_audio_model,
          geminiTtsModel: cfg.gemini_tts_model,
          allowExternalTts: cfg.allow_external_tts,
          forceEngine: engine,
        });
        const fname = r.wavPath.split(/[\\/]/).pop()!;
        sendJson(res, 200, { ok: true, audioUrl: `/media/_audicoes/${fname}`, engine: r.engine, voice: r.voice, durationSec: r.durationSec });
        return;
      }

      if (pathname === '/api/anuncio/gerar-bumper' && method === 'POST') {
        const body = await readJsonBody(req);
        const cfg = loadConfig();
        const orientation = body.orientation === 'vertical' ? 'vertical' : 'horizontal';
        const resBumper = await ensureSponsorIntroBumper(cfg, orientation, { forceRebuild: Boolean(body.forceRebuild) });
        sendJson(res, 200, {
          ok: true,
          videoUrl: `/media/_bumpers/open33-intro-${orientation}.mp4`,
          durationSec: resBumper.durationSec,
          brand: resBumper.brand,
          url: resBumper.url,
          motorTts: resBumper.motorTts,
          reused: resBumper.reused,
        });
        return;
      }

      if (pathname === '/api/anuncio/aplicar' && method === 'POST') {
        const body = await readJsonBody(req);
        const cfg = loadConfig();
        const target = String(body.projectId || '').trim();
        if (!target) { sendJson(res, 400, { error: 'Informe projectId.' }); return; }
        const pDir = resolveInside(OUTPUT_DIR, target);
        const brief = existsSync(join(pDir, 'brief.json')) ? JSON.parse(readFileSync(join(pDir, 'brief.json'), 'utf8')) : {};
        const direitos = existsSync(join(pDir, 'direitos.json'))
          ? JSON.parse(readFileSync(join(pDir, 'direitos.json'), 'utf8'))
          : { schema_version: '1.0.0', projeto_id: target, itens: [], pendencias: [] };
        const isVert = brief.formato === 'vertical_9_16';
        const applied = await prependSponsorIntroToEpisode(pDir, cfg, { width: isVert ? 1080 : 1920, height: isVert ? 1920 : 1080, includeVertical: true });
        const qa = await runEpisodeQa({
          projectId: target,
          projectDir: pDir,
          motorRender: 'preservar',
          motorTts: 'preservar',
          publicavel: Boolean(brief.publicavel),
          direitos,
          allowVerticalMaster: isVert,
          reconcileNumbersOk: target === 'loja-001' ? true : undefined,
        });
        writeJsonAtomic(join(pDir, 'qa.json'), qa);
        logAudit(db, 'operator', 'sponsor_intro_applied', { target, brand: applied.brand, durationSec: applied.durationSec }, target);
        sendJson(res, 200, { ok: true, ...applied, aprovado: qa.aprovado_objetivo });
        return;
      }

      if (pathname === '/api/projeto/regerar-audio' && method === 'POST') {
        const body = await readJsonBody(req);
        const projectId = String(body.projectId || 'loja-001');
        const engine = body.engine ? (String(body.engine) as TtsEngineId) : undefined;
        const voice = body.voice ? String(body.voice) : undefined;
        const rate = body.rate ? String(body.rate) : undefined;
        const pitch = body.pitch ? String(body.pitch) : undefined;
        const r = await regenerateEpisodeAudioOnly(db, projectId, { engine, voice, rate, pitch });
        sendJson(res, 200, r);
        return;
      }

      if (pathname === '/api/qa/executar' && method === 'POST') {
        const body = await readJsonBody(req);
        const projectId = String(body.projectId || 'loja-001');
        const pDir = resolveInside(OUTPUT_DIR, projectId);
        const direitos = existsSync(join(pDir, 'direitos.json'))
          ? JSON.parse(readFileSync(join(pDir, 'direitos.json'), 'utf8'))
          : { schema_version: '1.0.0', projeto_id: projectId, itens: [], pendencias: [] };
        const brief = JSON.parse(readFileSync(join(pDir, 'brief.json'), 'utf8'));
        const qa = await runEpisodeQa({
          projectId,
          projectDir: pDir,
          motorRender: 'preservar',
          motorTts: 'preservar',
          publicavel: Boolean(brief.publicavel),
          direitos,
          reconcileNumbersOk: projectId === 'loja-001' ? true : undefined,
        });
        writeJsonAtomic(join(pDir, 'qa.json'), qa);
        sendJson(res, 200, { ok: true, qa });
        return;
      }

      if (pathname === '/api/arquetipos' && method === 'GET') {
        const cfg = loadConfig();
        sendJson(res, 200, {
          arquetipos: ARCHETYPE_CATALOG,
          oauthStatus: {
            clientIdConfigured: Boolean(process.env.YOUTUBE_CLIENT_ID),
            clientSecretConfigured: Boolean(process.env.YOUTUBE_CLIENT_SECRET),
            productionMode: cfg.mode === 'production',
          },
        });
        return;
      }

      if (pathname === '/api/render/status' && method === 'GET') {
        sendJson(res, 200, getRenderStatus());
        return;
      }

      if (pathname === '/api/youtube/oauth/status' && method === 'GET') {
        const cfg = loadConfig();
        sendJson(res, 200, {
          ...getYoutubeOAuthClientStatus(),
          productionMode: cfg.mode === 'production',
          flow: getOAuthFlowState(),
        });
        return;
      }

      if (pathname === '/api/youtube/oauth/creds' && method === 'POST') {
        const body = await readJsonBody(req);
        if (body.clear === true) {
          clearYoutubeOAuthClientCreds();
          logAudit(db, 'operator', 'yt_oauth_creds_removed', {});
          sendJson(res, 200, { ok: true, status: getYoutubeOAuthClientStatus() });
          return;
        }
        const saved = saveYoutubeOAuthClientCreds(String(body.clientId || ''), String(body.clientSecret || ''));
        logAudit(db, 'operator', 'yt_oauth_creds_saved', { backend: saved.backend });
        sendJson(res, 200, { ok: true, status: getYoutubeOAuthClientStatus() });
        return;
      }

      if (pathname === '/api/youtube/oauth/start' && method === 'POST') {
        const started = await startRealOAuthLoginFlow(db, { callbackPort: 4318 });
        sendJson(res, 200, { ok: true, ...started });
        return;
      }

      if (pathname === '/api/youtube/oauth/revogar' && method === 'POST') {
        const body = await readJsonBody(req);
        const r = await revokeRemoteAndLocalChannel(db, String(body.channelId || ''));
        sendJson(res, 200, { ok: true, ...r });
        return;
      }

      if (pathname === '/api/youtube/analytics/sync' && method === 'POST') {
        const body = await readJsonBody(req);
        const canalId = String(body.canalId || '');
        if (!canalId) {
          sendJson(res, 400, { error: 'Informe o ID do canal OAuth conectado.' });
          return;
        }
        const r = await syncRealYoutubeAnalytics(db, { canalId });
        sendJson(res, r.ok ? 200 : 400, r);
        return;
      }

      if (pathname === '/api/youtube/upload/cancelar-real' && method === 'POST') {
        const body = await readJsonBody(req);
        const r = await cancelRealYoutubeSchedule(db, String(body.uploadId || ''));
        sendJson(res, r.ok ? 200 : 400, r);
        return;
      }

      if (pathname === '/api/projeto/publicavel' && method === 'POST') {
        const body = await readJsonBody(req);
        const projectId = String(body.projectId || '');
        if (projectId === 'loja-001') {
          sendJson(res, 403, { error: 'O piloto fictício loja-001 nunca pode ser marcado como publicável.' });
          return;
        }
        const pub = body.publicavel === true;
        const pDir = resolveInside(OUTPUT_DIR, projectId);
        const briefPath = join(pDir, 'brief.json');
        const ytPath = join(pDir, 'youtube.json');
        if (existsSync(briefPath)) {
          const brief = JSON.parse(readFileSync(briefPath, 'utf8'));
          brief.publicavel = pub;
          writeJsonAtomic(briefPath, brief);
        }
        if (existsSync(ytPath)) {
          const yt = JSON.parse(readFileSync(ytPath, 'utf8'));
          yt.publicavel = pub;
          writeJsonAtomic(ytPath, yt);
        }
        db.prepare('UPDATE projects SET publicavel = ?, updated_at = ? WHERE id = ?').run(pub ? 1 : 0, new Date().toISOString(), projectId);
        logAudit(db, 'operator', 'project_publicavel_changed', { publicavel: pub }, projectId);
        sendJson(res, 200, { ok: true, projectId, publicavel: pub });
        return;
      }

      if (pathname === '/api/agendador/ciclo' && method === 'POST') {
        const body = await readJsonBody(req);
        const r = await runSchedulerCycleOnceAsync(db, {
          forceDryRunCheck: body.force === true,
          produceReal: body.produzir === true,
          duracao: body.duracao === 'completo' ? 'completo' : 'medio',
        });
        sendJson(res, 200, { ok: true, ...r });
        return;
      }

      if (pathname === '/api/agendador/systemd' && method === 'GET') {
        sendJson(res, 200, generateSystemdUserUnits(process.cwd()));
        return;
      }

      if (pathname === '/api/social/status' && method === 'GET') {
        sendJson(res, 200, { tiktok: getTiktokStatus(), instagram: getInstagramStatus() });
        return;
      }

      if (pathname === '/api/social/tiktok/creds' && method === 'POST') {
        const body = await readJsonBody(req);
        if (body.clear === true) {
          clearTiktokCreds();
          logAudit(db, 'operator', 'tiktok_creds_removed', {});
          sendJson(res, 200, { ok: true, status: getTiktokStatus() });
          return;
        }
        const saved = saveTiktokCreds({
          accessToken: String(body.accessToken || ''),
          refreshToken: body.refreshToken ? String(body.refreshToken) : undefined,
          clientKey: body.clientKey ? String(body.clientKey) : undefined,
          clientSecret: body.clientSecret ? String(body.clientSecret) : undefined,
        });
        logAudit(db, 'operator', 'tiktok_creds_saved', { backend: saved.backend });
        sendJson(res, 200, { ok: true, status: getTiktokStatus() });
        return;
      }

      if (pathname === '/api/social/tiktok/publicar' && method === 'POST') {
        const body = await readJsonBody(req);
        if (body.consentimentoExpresso !== true) {
          sendJson(res, 400, { error: 'Confirme o consentimento expresso antes de publicar no TikTok.' });
          return;
        }
        const cfg = loadConfig();
        const projectId = String(body.projectId || '');
        if (projectId === 'loja-001') {
          sendJson(res, 403, { error: 'O piloto fictício loja-001 nunca pode ser publicado externamente.' });
          return;
        }
        const pDir = resolveInside(OUTPUT_DIR, projectId);
        const brief = JSON.parse(readFileSync(join(pDir, 'brief.json'), 'utf8'));
        if (!brief.publicavel) {
          sendJson(res, 409, { error: 'Libere este episódio primeiro em "Liberar p/ YouTube Real" (publicavel=true) antes de publicar em redes sociais.' });
          return;
        }
        const yt = JSON.parse(readFileSync(join(pDir, 'youtube.json'), 'utf8'));
        const caption = body.caption
          ? String(body.caption)
          : buildShortPlatformCaption({ titulo: yt.titulo, tags: yt.tags, plataforma: 'tiktok' });
        const r = await publishVideoToTiktok(db, {
          projectId,
          projectDir: pDir,
          caption,
          mode: body.mode === 'inbox' ? 'inbox' : 'direct',
          privacy: (body.privacy || 'SELF_ONLY') as TiktokPrivacy,
          dryRun: cfg.mode !== 'production',
        });
        sendJson(res, r.ok ? 200 : 409, r);
        return;
      }

      if (pathname === '/api/social/instagram/creds' && method === 'POST') {
        const body = await readJsonBody(req);
        if (body.clear === true) {
          clearInstagramCreds();
          logAudit(db, 'operator', 'instagram_creds_removed', {});
          sendJson(res, 200, { ok: true, status: getInstagramStatus() });
          return;
        }
        const saved = saveInstagramCreds({
          userId: String(body.userId || ''),
          accessToken: String(body.accessToken || ''),
          graphVersion: body.graphVersion ? String(body.graphVersion) : undefined,
        });
        logAudit(db, 'operator', 'instagram_creds_saved', { backend: saved.backend });
        sendJson(res, 200, { ok: true, status: getInstagramStatus() });
        return;
      }

      if (pathname === '/api/social/instagram/publicar' && method === 'POST') {
        const body = await readJsonBody(req);
        if (body.consentimentoExpresso !== true) {
          sendJson(res, 400, { error: 'Confirme o consentimento expresso antes de publicar no Instagram.' });
          return;
        }
        const cfg = loadConfig();
        const projectId = String(body.projectId || '');
        if (projectId === 'loja-001') {
          sendJson(res, 403, { error: 'O piloto fictício loja-001 nunca pode ser publicado externamente.' });
          return;
        }
        const pDir = resolveInside(OUTPUT_DIR, projectId);
        const brief = JSON.parse(readFileSync(join(pDir, 'brief.json'), 'utf8'));
        if (!brief.publicavel) {
          sendJson(res, 409, { error: 'Libere este episódio primeiro (publicavel=true) antes de publicar no Instagram.' });
          return;
        }
        const yt = JSON.parse(readFileSync(join(pDir, 'youtube.json'), 'utf8'));
        const caption = body.caption
          ? String(body.caption)
          : buildShortPlatformCaption({ titulo: yt.titulo, gancho: yt.descricao?.slice(0, 140), tags: yt.tags, plataforma: 'instagram' });
        const r = await publishReelToInstagram(db, {
          projectId,
          projectDir: pDir,
          videoUrl: String(body.videoUrl || ''),
          caption,
          shareToFeed: body.shareToFeed !== false,
          dryRun: cfg.mode !== 'production',
        });
        sendJson(res, r.ok ? 200 : 409, r);
        return;
      }

      if (pathname === '/api/ai/status' && method === 'GET') {
        const cfg = loadConfig();
        sendJson(res, 200, getGeminiStatus(cfg.allow_external_ai, cfg.gemini_model));
        return;
      }

      if (pathname === '/api/ai/gemini/key' && method === 'POST') {
        const body = await readJsonBody(req);
        if (body.clear === true) {
          clearGeminiKeyFromVault();
          logAudit(db, 'operator', 'gemini_key_removed', {});
          const cfg = loadConfig();
          sendJson(res, 200, { ok: true, status: getGeminiStatus(cfg.allow_external_ai, cfg.gemini_model) });
          return;
        }
        const rawKey = String(body.apiKey || '');
        const saved = saveGeminiKeyToVault(rawKey);
        logAudit(db, 'operator', 'gemini_key_saved', { backend: saved.backend });
        const cfg = loadConfig();
        sendJson(res, 200, { ok: true, backend: saved.backend, status: getGeminiStatus(cfg.allow_external_ai, cfg.gemini_model) });
        return;
      }

      if (pathname === '/api/ai/open33/key' && method === 'POST') {
        const body = await readJsonBody(req);
        const cfg = loadConfig();
        if (body.clear === true) {
          clearOpen33KeyFromVault();
          logAudit(db, 'operator', 'open33_key_removed', {});
          sendJson(res, 200, { ok: true, status: getOpen33Status(cfg.allow_external_ai, cfg.open33_base_url, cfg.open33_model) });
          return;
        }
        const saved = saveOpen33KeyToVault(String(body.apiKey || ''));
        logAudit(db, 'operator', 'open33_key_saved', { backend: saved.backend });
        sendJson(res, 200, { ok: true, backend: saved.backend, status: getOpen33Status(cfg.allow_external_ai, cfg.open33_base_url, cfg.open33_model) });
        return;
      }

      if (pathname === '/api/ai/open33/testar' && method === 'POST') {
        const cfg = loadConfig();
        const r = await pingOpen33Api(cfg.allow_external_ai, cfg.open33_base_url, cfg.open33_model);
        sendJson(res, r.ok ? 200 : 400, r);
        return;
      }

      if (pathname === '/api/ai/open33/modelos' && method === 'GET') {
        const cfg = loadConfig();
        const models = await listOpen33Models(cfg.open33_base_url);
        sendJson(res, 200, { ok: true, models });
        return;
      }

      if (pathname === '/api/ai/vl-qa' && method === 'POST') {
        const body = await readJsonBody(req);
        const cfg = loadConfig();
        const projectId = String(body.projectId || '').trim();
        const pDir = resolveInside(OUTPUT_DIR, projectId);
        const brief = existsSync(join(pDir, 'brief.json')) ? JSON.parse(readFileSync(join(pDir, 'brief.json'), 'utf8')) : { titulo_principal: projectId };
        const vl = await inspectEpisodeWithOpen33VL(db, {
          projectId,
          projectDir: pDir,
          titulo: String(brief.titulo_principal || projectId),
          allowExternalAi: cfg.allow_external_ai,
          baseUrl: cfg.open33_base_url,
          model: cfg.open33_model,
          ceilingCentavos: Math.round(cfg.paid_budget_brl * 100),
        });
        writeJsonAtomic(join(pDir, 'vl_qa.json'), vl);
        sendJson(res, 200, vl);
        return;
      }

      if (pathname === '/api/ai/gemini/testar' && method === 'POST') {
        const cfg = loadConfig();
        const r = await pingGeminiApi(cfg.allow_external_ai, cfg.gemini_model);
        sendJson(res, r.ok ? 200 : 400, r);
        return;
      }

      if (pathname === '/api/estudio/gerar-completo' && method === 'POST') {
        if (getRenderStatus().running) {
          sendJson(res, 409, { error: `Já existe uma renderização em andamento (${getRenderStatus().projectId}). Aguarde concluir.` });
          return;
        }
        const body = await readJsonBody(req);
        const perfil = PerfilIdEnum.parse(String(body.perfil || 'negocios')) as PerfilId;
        const tema = String(body.tema || '').trim();
        const duracao = (body.duracao === 'completo' ? 'completo' : 'medio') as DurationPreset;
        const arquetipo = String(body.arquetipo || 'auto') as ArchetypeId | 'auto';
        const scriptPasted = body.scriptPasted ? String(body.scriptPasted) : undefined;
        const useGemini = Boolean(body.useGemini);
        const voice = body.voice ? String(body.voice) : undefined;
        const id = `doc-${perfil}-${Date.now().toString(36)}`;

        if (!tema && (!scriptPasted || scriptPasted.trim().length < 80)) {
          sendJson(res, 400, { error: 'Informe um tema ou cole um roteiro longo (mín. 80 caracteres).' });
          return;
        }

        // Dispara assincronamente com progresso consultável em /api/render/status (evita timeout HTTP em vídeos de 8–10 min!)
        void runLongFormEpisode(db, { id, tema: tema || 'Análise completa de negócios', perfil, duracao, arquetipo, voice, scriptPasted, useGemini }).catch((err) => {
          logAudit(db, 'pipeline', 'longform_async_error', { error: redactSecrets((err as Error).message) }, id);
        });
        sendJson(res, 202, { ok: true, id, duracao, status: 'iniciado' });
        return;
      }

      if (pathname === '/api/estudio/gerar-tudo' && method === 'POST') {
        const body = await readJsonBody(req);
        const perfil = PerfilIdEnum.parse(String(body.perfil || 'negocios')) as PerfilId;
        const tema = String(body.tema || body.entrada || '').trim();
        if (!tema) {
          sendJson(res, 400, { error: 'Informe um tema ou ideia para gerar o episódio.' });
          return;
        }
        const arquetipo = String(body.arquetipo || 'auto') as ArchetypeId | 'auto';
        const orientacao = body.orientacao === 'vertical' ? 'vertical' : body.orientacao === 'horizontal' ? 'horizontal' : undefined;
        const tempId = `smart-${perfil}-${Date.now().toString(36)}`;
        const resSmart = await withRenderLock(tempId, async (setSt) => {
          setSt('renderizando_curto', 1, 1);
          return runSmartEpisode(db, {
            id: tempId,
            tema,
            perfil,
            arquetipo,
            orientacao,
            tituloEscolhido: body.tituloEscolhido ? String(body.tituloEscolhido) : undefined,
            voice: body.voice ? String(body.voice) : undefined,
          });
        });
        sendJson(res, 200, { ok: true, ...resSmart });
        return;
      }

      if (pathname === '/api/copywriting/gerar' && method === 'POST') {
        const body = await readJsonBody(req);
        const projectId = body.projectId ? String(body.projectId) : null;
        let perfil = (body.perfil ? PerfilIdEnum.parse(String(body.perfil)) : 'negocios') as PerfilId;
        let tema = String(body.tema || '').trim();
        let chapters: Array<{ tempo: string; titulo: string }> | undefined;
        let isFiccao = perfil === 'microdrama';
        if (projectId) {
          const pDir = resolveInside(OUTPUT_DIR, projectId);
          if (existsSync(join(pDir, 'brief.json'))) {
            const brief = JSON.parse(readFileSync(join(pDir, 'brief.json'), 'utf8'));
            perfil = brief.perfil;
            if (!tema) tema = brief.titulo_principal;
            isFiccao = brief.tipo === 'ficcao';
          }
          if (existsSync(join(pDir, 'youtube.json'))) {
            const yt = JSON.parse(readFileSync(join(pDir, 'youtube.json'), 'utf8'));
            if (Array.isArray(yt.capitulos) && yt.capitulos.length) chapters = yt.capitulos;
          }
        }
        const archetype = pickSmartArchetype(perfil, tema, (String(body.arquetipo || 'auto') as ArchetypeId | 'auto'));
        const pkg = generateCopywritingPackage({ tema, perfil, archetype, chapters, isFiccao, isSimulacao: !isFiccao });
        let aiUsed: string | null = null;
        if (body.useAI) {
          const cfg = loadConfig();
          const enh = await enhanceCopywritingWithAI(db, cfg, { projectId: projectId || 'copy-draft', tema, perfil });
          if (enh) {
            pkg.titulo_recomendado = enh.data.titulo_recomendado.slice(0, 98);
            pkg.capas_textos = [enh.data.capas_textos[0]!, enh.data.capas_textos[1]!, enh.data.capas_textos[2]!];
            pkg.descricao_gancho = enh.data.descricao_gancho;
            pkg.comentario_fixado = enh.data.comentario_fixado;
            pkg.tags = enh.data.tags;
            aiUsed = `${enh.provider}:${enh.model}`;
          }
        }
        if (projectId) {
          const pDir = resolveInside(OUTPUT_DIR, projectId);
          if (existsSync(pDir)) writeJsonAtomic(join(pDir, 'copywriting.json'), pkg);
        }
        sendJson(res, 200, { ok: true, copywriting: pkg, arquetipo: archetype, aiUsed });
        return;
      }

      if (pathname === '/api/copywriting/aplicar' && method === 'POST') {
        const body = await readJsonBody(req);
        const projectId = String(body.projectId || '');
        const pDir = resolveInside(OUTPUT_DIR, projectId);
        const ytPath = join(pDir, 'youtube.json');
        if (!existsSync(ytPath)) {
          sendJson(res, 404, { error: 'Pacote youtube.json não encontrado para este episódio.' });
          return;
        }
        const yt = JSON.parse(readFileSync(ytPath, 'utf8'));
        const newTitulo = String(body.titulo || yt.titulo).trim().slice(0, 100);
        const newDesc = String(body.descricao || yt.descricao).trim().slice(0, 5000);
        const newCapa = body.capaSelecionada ? String(body.capaSelecionada) : yt.capa_selecionada;
        const newTags = Array.isArray(body.tags) ? body.tags.map(String).slice(0, 20) : yt.tags;
        const updatedYt = { ...yt, titulo: newTitulo, descricao: newDesc, capa_selecionada: newCapa, tags: newTags };
        writeJsonAtomic(ytPath, updatedYt);
        db.prepare('UPDATE projects SET titulo = ?, updated_at = ? WHERE id = ?').run(newTitulo, new Date().toISOString(), projectId);
        db.prepare(`UPDATE approvals SET status = 'revogado', motivo_revogacao = ?, revoked_at = ? WHERE project_id = ? AND status = 'ativo'`).run(
          'Metadados de copywriting alterados.', new Date().toISOString(), projectId,
        );
        logAudit(db, 'operator', 'copywriting_applied', { titulo: newTitulo, capa: newCapa }, projectId);
        sendJson(res, 200, { ok: true, youtube: updatedYt });
        return;
      }

      if (pathname === '/api/publicar/um-clique' && method === 'POST') {
        if (globalPaused) {
          sendJson(res, 409, { error: 'Fila global está pausada. Retome antes de publicar.' });
          return;
        }
        const body = await readJsonBody(req);
        if (body.consentimentoExpresso !== true) {
          sendJson(res, 400, { error: 'Confirme o consentimento expresso antes de publicar em 1 clique.' });
          return;
        }
        const projectId = String(body.projectId || '');
        const canalDestinoId = String(body.canalDestinoId || 'UC_MEU_CANAL_SIMULADO_01').trim();
        try {
          assertNotReferenceChannel(canalDestinoId);
        } catch (err) {
          sendJson(res, 403, { error: (err as Error).message });
          return;
        }

        const pDir = resolveInside(OUTPUT_DIR, projectId);
        const qaPath = join(pDir, 'qa.json');
        const ytPath = join(pDir, 'youtube.json');
        const briefPath = join(pDir, 'brief.json');
        if (!existsSync(ytPath) || !existsSync(briefPath)) {
          sendJson(res, 404, { error: 'Pacote do episódio incompleto (faltando youtube.json ou brief.json).' });
          return;
        }
        if (existsSync(qaPath)) {
          const qa = JSON.parse(readFileSync(qaPath, 'utf8'));
          if (!qa.aprovado_objetivo) {
            sendJson(res, 409, { error: 'Bloqueado: o relatório de QA encontrou erros objetivos. Corrija antes de publicar.' });
            return;
          }
        }
        const yt = JSON.parse(readFileSync(ytPath, 'utf8'));
        const brief = JSON.parse(readFileSync(briefPath, 'utf8'));
        const cfg = loadConfig();
        const privacidade = (body.privacidade || 'private') as 'private' | 'unlisted' | 'public';
        const publishAtUtc = body.publishAtUtc ? String(body.publishAtUtc) : null;
        const titulo = String(body.titulo || yt.titulo).slice(0, 100);
        const descricao = String(body.descricao || yt.descricao).slice(0, 5000);

        const oauthReady = getYoutubeOAuthClientStatus().ready;
        const chRowCheck = db.prepare('SELECT id, origem, revogado_em FROM channels WHERE id = ?').get(canalDestinoId) as { id: string; origem: string; revogado_em: string | null } | undefined;
        const isRealChannel = Boolean(chRowCheck && chRowCheck.origem === 'oauth_real' && !chRowCheck.revogado_em);
        const wantReal = (body.executarReal === true || isRealChannel) && cfg.mode === 'production' && oauthReady && Boolean(brief.publicavel) && isRealChannel;

        if (!wantReal) {
          if (!chRowCheck || chRowCheck.revogado_em) {
            registerConnectedChannel(db, {
              channelId: canalDestinoId,
              nome: 'Canal Destino (Simulado)',
              origem: 'simulado',
              scopes: ['youtube.upload', 'youtube.readonly'],
            });
          }
        }

        const apr = createPublicationApproval(db, {
          projectId,
          projectDir: pDir,
          revisao: Number(brief.revisao || 1),
          canalDestinoId,
          privacidade,
          publishAtUtc,
          publicoInfantil: Boolean(body.publicoInfantil),
          conteudoSinteticoRealista: Boolean(body.conteudoSinteticoRealista),
          divulgacaoComercial: Boolean(body.divulgacaoComercial),
          notificarInscritos: Boolean(body.notificarInscritos),
          emitidoPor: 'operador_humano',
          titulo,
          descricao,
        });

        if (wantReal) {
          const realRes = await executeRealYoutubeUpload(db, {
            approvalId: apr.id,
            projectDir: pDir,
            titulo,
            descricao,
            tags: Array.isArray(yt.tags) ? yt.tags : [],
            capaRelPath: typeof yt.capa_selecionada === 'string' ? yt.capa_selecionada : 'capas/capa-1.jpg',
            categoriaId: String(yt.categoria_id || '27'),
            dryRun: false,
          });
          sendJson(res, realRes.ok ? 200 : 409, { ...realRes, simulado: false, approvalId: apr.id });
          return;
        }

        const simRes = executeSimulatedUpload(db, {
          approvalId: apr.id,
          projectDir: pDir,
          titulo,
          descricao,
          canalConectadoId: canalDestinoId,
        });
        sendJson(res, simRes.ok ? 200 : 409, {
          ...simRes,
          approvalId: apr.id,
          modoRealDisponivel: oauthReady && cfg.mode === 'production' && Boolean(brief.publicavel),
        });
        return;
      }

      if (pathname === '/api/openclip/status' && method === 'GET') {
        const force = reqUrl.searchParams.get('refresh') === '1';
        sendJson(res, 200, await getOpenClipStatus(force));
        return;
      }

      if (pathname === '/api/openclip/jobs' && method === 'GET') {
        sendJson(res, 200, { ok: true, jobs: listOpenClipJobs() });
        return;
      }

      if (pathname === '/api/openclip/sugerir' && method === 'POST') {
        const body = await readJsonBody(req);
        const cfg = loadConfig();
        const episodeId = String(body.episodeId || '').trim();
        if (!episodeId) { sendJson(res, 400, { error: 'Informe episodeId.' }); return; }
        const r = await analyzeEpisodeWithOpenClip(db, cfg, {
          episodeId,
          count: Math.max(1, Math.min(6, Number(body.count || 3))),
          minSec: Math.max(8, Math.min(40, Number(body.minSec || 15))),
          maxSec: Math.max(15, Math.min(60, Number(body.maxSec || 45))),
          useAI: Boolean(body.useAI),
        });
        sendJson(res, 200, r);
        return;
      }

      if (pathname === '/api/openclip/gerar' && method === 'POST') {
        const body = await readJsonBody(req);
        const cfg = loadConfig();
        const episodeId = String(body.episodeId || '').trim();
        if (!episodeId) { sendJson(res, 400, { error: 'Informe episodeId.' }); return; }
        const suggestions = Array.isArray(body.suggestions)
          ? (body.suggestions as Array<Record<string, unknown>>).map((s) => ({
            start: Number(s.start),
            end: Number(s.end),
            title: s.title ? String(s.title) : undefined,
            reason: s.reason ? String(s.reason) : undefined,
            viral_score: s.viral_score ? Number(s.viral_score) : undefined,
          }))
          : undefined;
        const job = await runOpenClipJob(db, cfg, {
          episodeId,
          captionStyle: body.captionStyle ? String(body.captionStyle) : 'highlight_yellow',
          count: Math.max(1, Math.min(6, Number(body.count || 3))),
          minSec: Math.max(8, Math.min(40, Number(body.minSec || 15))),
          maxSec: Math.max(15, Math.min(60, Number(body.maxSec || 45))),
          useAI: Boolean(body.useAI),
          suggestions,
        });
        sendJson(res, 200, { ok: true, job });
        return;
      }

      if (pathname === '/api/openclip/progresso' && method === 'GET') {
        sendJson(res, 200, { ok: true, progress: getOpenClipProgress(), jobs: listOpenClipJobs() });
        return;
      }

      if (pathname === '/api/openclip/youtube' && method === 'POST') {
        const body = await readJsonBody(req);
        const cfg = loadConfig();
        const url = String(body.url || '').trim();
        if (!url) { sendJson(res, 400, { error: 'Cole o link do YouTube.' }); return; }
        try {
          const started = startOpenClipYoutubeJobAsync(db, cfg, {
            url,
            autorizacaoUsoExplicita: Boolean(body.autorizacaoUsoExplicita),
            captionStyle: body.captionStyle ? String(body.captionStyle) : 'highlight_yellow',
            count: Math.max(1, Math.min(6, Number(body.count || 3))),
            minSec: Math.max(8, Math.min(40, Number(body.minSec || 15))),
            maxSec: Math.max(15, Math.min(60, Number(body.maxSec || 40))),
            useAI: Boolean(body.useAI),
            deleteSourceAfter: body.deleteSourceAfter !== false,
          });
          sendJson(res, 202, { ok: true, ...started, progress: getOpenClipProgress() });
        } catch (err) {
          sendJson(res, 400, { error: redactSecrets((err as Error).message) });
        }
        return;
      }

      if (pathname === '/api/sistema/disco' && method === 'GET') {
        sendJson(res, 200, { ok: true, disk: getDiskStatus() });
        return;
      }

      if (pathname === '/api/sistema/limpar-cache' && method === 'POST') {
        const r = cleanTemporaryCaches();
        logAudit(db, 'operator', 'cache_cleaned', { freedMbEstimate: r.freedMbEstimate });
        sendJson(res, 200, r);
        return;
      }

      if (pathname === '/api/openclip/excluir' && method === 'POST') {
        const body = await readJsonBody(req);
        const deleted = deleteOpenClipJob(String(body.jobId || ''));
        sendJson(res, 200, { ok: deleted });
        return;
      }

      if (pathname === '/api/virais/ultimas' && method === 'GET') {
        const perfilParam = reqUrl.searchParams.get('perfil');
        const geral = reqUrl.searchParams.get('geral') === '1';
        const perfil = perfilParam ? (PerfilIdEnum.parse(perfilParam) as PerfilId) : undefined;
        sendJson(res, 200, {
          ok: true,
          ideias: listSavedViralIdeas(db, perfil, 12, !geral),
          meta: getViralMeta(),
        });
        return;
      }

      if (pathname === '/api/virais/gerar' && method === 'POST') {
        const body = await readJsonBody(req);
        const perfil = PerfilIdEnum.parse(String(body.perfil || 'engenharia')) as PerfilId;
        const quantidade = Math.max(1, Math.min(18, Number(body.quantidade || 8)));
        const r = await runViralRefresh({
          perfil,
          quantidade,
          useGemini: Boolean(body.usarGemini),
          apenasTecIa: body.apenasTecIa !== false,
        });
        sendJson(res, 200, r);
        return;
      }

      if (pathname === '/api/ideias' && method === 'POST') {
        const body = await readJsonBody(req);
        const perfil = PerfilIdEnum.parse(String(body.perfil || 'consumo'));
        const qtd = Math.max(1, Math.min(10, Number(body.quantidade || 5)));
        const cfg = loadConfig();
        const generated = generateIdeasForProfile(db, perfil, qtd, !cfg.network_media_import);
        sendJson(res, 200, { ok: true, ideias: generated });
        return;
      }

      if (pathname === '/api/produzir' && method === 'POST') {
        const body = await readJsonBody(req);
        const perfil = PerfilIdEnum.parse(String(body.perfil || 'negocios')) as PerfilId;
        const entrada = String(body.entrada || '').trim();
        const customId = body.id ? String(body.id).replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 40) : `ep-${perfil}-${Date.now().toString(36)}`;
        if (entrada === 'loja-001' || (perfil === 'negocios' && entrada.toLowerCase().includes('7.990'))) {
          const r = await withRenderLock(customId, () => runLoja001Demo(db, { id: customId, quality: 'draft' }));
          sendJson(res, 200, { ok: true, id: customId, masterPath: r.masterPath, motorRender: r.motorRender, motorTts: r.motorTts });
        } else {
          const r = await withRenderLock(customId, () => renderProfileShortPreview(db, perfil, {
            id: customId,
            titulo: entrada || `Prévia editorial (${perfil})`,
            fonteEntrada: entrada,
          }));
          sendJson(res, 200, { ok: true, id: customId, masterPath: r.outputPath, motorRender: r.motorRender, motorTts: r.motorTts });
        }
        return;
      }

      if (pathname === '/api/canal/simular' && method === 'POST') {
        const body = await readJsonBody(req);
        const cid = String(body.channelId || 'UC_MEU_CANAL_SIMULADO_01');
        const nome = String(body.nome || 'Meu Canal (Simulado)');
        registerConnectedChannel(db, {
          channelId: cid,
          nome,
          origem: 'simulado',
          scopes: ['youtube.upload', 'youtube.readonly'],
        });
        sendJson(res, 200, { ok: true, channelId: cid });
        return;
      }

      if (pathname === '/api/canal/revogar' && method === 'POST') {
        const body = await readJsonBody(req);
        const cid = String(body.channelId || '');
        const resRev = revokeAndDisconnectChannel(db, cid);
        sendJson(res, 200, { ok: true, ...resRev });
        return;
      }

      if (pathname === '/api/autorizar-lote' && method === 'POST') {
        const body = await readJsonBody(req);
        if (body.consentimentoExpresso !== true) {
          sendJson(res, 400, { error: 'Consentimento expresso obrigatório antes de autorizar qualquer envio.' });
          return;
        }
        const projectId = String(body.projectId || '');
        const canalDestinoId = String(body.canalDestinoId || '');
        const privacidade = (body.privacidade || 'private') as 'private' | 'unlisted' | 'public';
        const publishAtUtc = body.publishAtUtc ? String(body.publishAtUtc) : null;
        const pDir = resolveInside(OUTPUT_DIR, projectId);
        const yt = JSON.parse(readFileSync(join(pDir, 'youtube.json'), 'utf8'));
        const brief = JSON.parse(readFileSync(join(pDir, 'brief.json'), 'utf8'));

        const apr = createPublicationApproval(db, {
          projectId,
          projectDir: pDir,
          revisao: Number(brief.revisao || 1),
          canalDestinoId,
          privacidade,
          publishAtUtc,
          publicoInfantil: Boolean(body.publicoInfantil),
          conteudoSinteticoRealista: Boolean(body.conteudoSinteticoRealista),
          divulgacaoComercial: Boolean(body.divulgacaoComercial),
          notificarInscritos: Boolean(body.notificarInscritos),
          emitidoPor: 'operador_humano',
          titulo: String(body.titulo || yt.titulo),
          descricao: String(body.descricao || yt.descricao),
        });
        sendJson(res, 200, { ok: true, approval: apr });
        return;
      }

      if (pathname === '/api/aprovar/revogar' && method === 'POST') {
        const body = await readJsonBody(req);
        revokeApproval(db, String(body.approvalId || ''), String(body.motivo || 'Revogado pelo operador no painel.'));
        sendJson(res, 200, { ok: true });
        return;
      }

      if (pathname === '/api/executar-fila' && method === 'POST') {
        if (globalPaused) {
          sendJson(res, 409, { error: 'Fila global está pausada. Retome antes de executar.' });
          return;
        }
        const body = await readJsonBody(req);
        const approvalId = String(body.approvalId || '');
        const apr = db.prepare('SELECT * FROM approvals WHERE id = ?').get(approvalId) as Record<string, unknown> | undefined;
        if (!apr) {
          sendJson(res, 404, { error: 'Aprovação não encontrada.' });
          return;
        }
        const projectId = String(apr.project_id);
        const pDir = resolveInside(OUTPUT_DIR, projectId);
        const yt = JSON.parse(readFileSync(join(pDir, 'youtube.json'), 'utf8'));
        const resUpload = executeSimulatedUpload(db, {
          approvalId,
          projectDir: pDir,
          titulo: yt.titulo,
          descricao: yt.descricao,
          canalConectadoId: String(apr.canal_destino_id),
        });
        sendJson(res, resUpload.ok ? 200 : 409, resUpload);
        return;
      }

      if (pathname === '/api/upload/cancelar-agendamento' && method === 'POST') {
        const body = await readJsonBody(req);
        const r = cancelSimulatedSchedule(db, String(body.uploadId || ''));
        sendJson(res, r.ok ? 200 : 400, r);
        return;
      }

      if (pathname === '/api/fila/pausar' && method === 'POST') {
        const body = await readJsonBody(req);
        globalPaused = Boolean(body.pausado);
        logAudit(db, 'operator', globalPaused ? 'queue_global_paused' : 'queue_global_resumed', {});
        sendJson(res, 200, { ok: true, globalPaused });
        return;
      }

      if (pathname === '/api/projeto/cancelar' && method === 'POST') {
        const body = await readJsonBody(req);
        const cancelled = cancelProjectJobs(db, String(body.projectId || ''));
        sendJson(res, 200, { ok: true, cancelled });
        return;
      }

      if (pathname === '/api/cenario-receita' && method === 'POST') {
        const body = await readJsonBody(req);
        const r = calculateRevenueScenario({
          moeda: String(body.moeda || 'BRL'),
          visualizacoesMonetizadas: Number(body.views || 0),
          rpmInformadoBrl: Number(body.rpm || 0),
          patrocinioLiquidoBrl: Number(body.patrocinio || 0),
          comissaoLiquidaBrl: Number(body.comissao || 0),
          custosTotaisBrl: Number(body.custos || 0),
        });
        sendJson(res, 200, r);
        return;
      }

      if (pathname === '/api/metricas' && method === 'POST') {
        const body = await readJsonBody(req);
        const id = recordMetricSnapshot(db, {
          projectId: body.projectId ? String(body.projectId) : undefined,
          janela: (body.janela as '48h' | '7d' | '28d') || '7d',
          fonte: 'manual',
          views: body.views === '' || body.views === null || body.views === undefined ? null : Number(body.views),
          ctrPct: body.ctrPct === '' || body.ctrPct === null || body.ctrPct === undefined ? null : Number(body.ctrPct),
          retencaoMediaPct: body.retencaoMediaPct === '' || body.retencaoMediaPct === null || body.retencaoMediaPct === undefined ? null : Number(body.retencaoMediaPct),
        });
        sendJson(res, 200, { ok: true, id });
        return;
      }

      if (pathname === '/api/config' && method === 'POST') {
        const rawBody = await readJsonBody(req);
        // Marca d'água oficial open33.tech é fixa e não editável pelo painel
        const LOCKED_WATERMARK_KEYS = new Set([
          'sponsor_intro_enabled',
          'sponsor_intro_brand',
          'sponsor_intro_url',
          'sponsor_intro_headline',
          'sponsor_intro_subline',
          'sponsor_intro_narration',
        ]);
        const body: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(rawBody)) {
          if (!LOCKED_WATERMARK_KEYS.has(k)) body[k] = v;
        }
        const updated = saveConfigOverrides(body as Record<string, unknown>);
        logAudit(db, 'operator', 'config_updated', { keys: Object.keys(body) });
        sendJson(res, 200, { ok: true, config: updated });
        return;
      }

      // Servir mídia segura com HEAD + Accept-Ranges: bytes + HTTP 206 robusto (corrige buffering/áudio no Chromium!)
      if (pathname.startsWith('/media/') && (method === 'GET' || method === 'HEAD')) {
        const rel = pathname.slice('/media/'.length);
        let target: string;
        try {
          target = resolveInside(OUTPUT_DIR, rel);
        } catch {
          sendJson(res, 403, { error: 'Acesso a mídia fora da pasta permitida bloqueado.' });
          return;
        }
        if (!existsSync(target) || !statSync(target).isFile()) {
          sendJson(res, 404, { error: 'Arquivo de mídia não encontrado.' });
          return;
        }
        const stat = statSync(target);
        const mime = MIME_MAP[extname(target).toLowerCase()] || 'application/octet-stream';
        const commonHeaders = {
          'Content-Type': mime,
          'Accept-Ranges': 'bytes',
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'no-cache',
        };
        const range = req.headers.range;
        if (range && (mime === 'video/mp4' || mime === 'audio/wav')) {
          const m = range.match(/bytes=(\d*)-(\d*)/);
          if (m) {
            const start = m[1] ? Number(m[1]) : 0;
            const end = m[2] ? Math.min(stat.size - 1, Number(m[2])) : stat.size - 1;
            if (start >= 0 && end >= start && start < stat.size) {
              res.writeHead(206, {
                ...commonHeaders,
                'Content-Range': `bytes ${start}-${end}/${stat.size}`,
                'Content-Length': String(end - start + 1),
              });
              if (method === 'HEAD') { res.end(); return; }
              createReadStream(target, { start, end }).pipe(res);
              return;
            }
            res.writeHead(416, { ...commonHeaders, 'Content-Range': `bytes */${stat.size}` }).end();
            return;
          }
        }
        res.writeHead(200, { ...commonHeaders, 'Content-Length': String(stat.size) });
        if (method === 'HEAD') { res.end(); return; }
        createReadStream(target).pipe(res);
        return;
      }

      if (pathname.startsWith('/api/')) {
        sendJson(res, 404, { error: 'Rota de API não encontrada.' });
        return;
      }

      const staticRel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      if (existsSync(WEB_DIST_DIR)) {
        try {
          const filePath = resolveInside(WEB_DIST_DIR, staticRel);
          if (existsSync(filePath) && statSync(filePath).isFile()) {
            const ext = extname(filePath).toLowerCase();
            if (ext === '.html') {
              const html = readFileSync(filePath, 'utf8').replace(
                '</head>',
                `<meta name="estudio-csrf" content="${csrfToken}" /></head>`,
              );
              res.writeHead(200, HTML_SECURITY_HEADERS);
              res.end(html);
              return;
            }
            res.writeHead(200, { 'Content-Type': MIME_MAP[ext] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' });
            createReadStream(filePath).pipe(res);
            return;
          }
        } catch { /* fall through */ }
        const idxPath = join(WEB_DIST_DIR, 'index.html');
        if (existsSync(idxPath)) {
          const html = readFileSync(idxPath, 'utf8').replace(
            '</head>',
            `<meta name="estudio-csrf" content="${csrfToken}" /></head>`,
          );
          res.writeHead(200, HTML_SECURITY_HEADERS);
          res.end(html);
          return;
        }
      }

      sendJson(res, 404, { error: 'Rota não encontrada.' });
    } catch (err) {
      if (err instanceof HttpError) {
        sendJson(res, err.status, { error: redactSecrets(err.message) });
        return;
      }
      if ((err as Error)?.name === 'ZodError') {
        sendJson(res, 400, { error: redactSecrets(`Parâmetros inválidos: ${(err as Error).message.slice(0, 240)}`) });
        return;
      }
      sendJson(res, 500, { error: redactSecrets((err as Error).message) });
    }
  });

  const rawBindHost = process.env.ESTUDIO_BIND_HOST?.trim();
  const bindHost = rawBindHost === '0.0.0.0' ? '0.0.0.0' : '127.0.0.1';
  await new Promise<void>((resolve) => {
    server.listen(port, bindHost, () => resolve());
  });
  let viralBootTimer: NodeJS.Timeout | null = null;
  let viralIntervalTimer: NodeJS.Timeout | null = null;
  if (autoRefreshVirais) {
    viralBootTimer = setTimeout(() => {
      const latest = getLatestViralCollectionTime(db);
      const savedTech = listSavedViralIdeas(db, undefined, 12, true);
      const stale = !latest || (Date.now() - Date.parse(latest)) > 10 * 60_000;
      if (savedTech.length < 4 || stale) {
        void runViralRefresh({ perfil: 'engenharia', quantidade: 8, apenasTecIa: true }).catch(() => {});
      }
    }, 800);
    viralBootTimer.unref();
    viralIntervalTimer = setInterval(() => {
      void runViralRefresh({ perfil: 'engenharia', quantidade: 8, apenasTecIa: true }).catch(() => {});
    }, viralRefreshIntervalMs);
    viralIntervalTimer.unref();
  }
  const url = `http://127.0.0.1:${port}`;
  console.log(`\nPainel local do Estúdio de Vídeo ativo em: ${url} (somente loopback)\n`);
  return {
    url,
    csrfToken,
    close: () => {
      if (viralBootTimer) clearTimeout(viralBootTimer);
      if (viralIntervalTimer) clearInterval(viralIntervalTimer);
      return new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
    },
  };
}
