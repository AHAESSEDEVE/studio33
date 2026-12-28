import type { IncomingMessage, ServerResponse } from 'node:http';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { loadConfig } from '../core/config.ts';
import { OUTPUT_DIR } from '../core/paths.ts';
import { logAudit } from '../core/db.ts';
import { redactSecrets } from '../core/crypto.ts';
import { CAMERA_PRESETS } from '../cinema/camera-presets.ts';
import { deleteCastElement, listCastElements, saveCastElement } from '../cinema/cast-store.ts';
import {
  clearHiggsfieldCreds,
  getHiggsfieldStatus,
  saveHiggsfieldCreds,
} from '../cinema/higgsfield-client.ts';
import { probeComfyUiStatus, saveComfyConfig } from '../cinema/comfyui-adapter.ts';
import { buildCinema25dShotHtml, estimateCinemaShot, getCinemaEngineSummary, type CinemaEngine } from '../cinema/router.ts';
import {
  ALLOWED_PROCEDURAL_VARIANTS,
  auditAgentSceneCode,
  deleteAgentScene,
  generateAgentSceneWithOptionalAI,
  getAgentSceneHtml,
  listAgentScenes,
  renderAgentScenePreview,
  renderAgentSceneToMp4,
  saveAgentScene,
  type ProceduralVariant,
} from '../agents/code-studio.ts';
import { ALL_API_SCOPES, createApiKey, listApiKeys, revokeApiKey, verifyApiKey, type ApiScope } from '../agents/api-keys.ts';
import { listSavedViralIdeas } from '../core/trends.ts';
import { generateCopywritingPackage } from '../core/copywriting.ts';
import { pickSmartArchetype, type ArchetypeId } from '../core/archetypes.ts';
import { PerfilIdEnum, type PerfilId } from '../core/schemas.ts';
import { DEFAULT_CAPTION_STYLES, getDiskStatus, getOpenClipStatus } from '../core/openclip.ts';
import { buildCmx3600Edl, buildFcpxml, loadEpisodeTimelineInput } from '../core/nle-export.ts';
import {
  createWebhook,
  deleteWebhook,
  listWebhooks,
  sendTestWebhookPing,
  WEBHOOK_EVENTS,
  type WebhookEventType,
} from '../core/webhooks.ts';
import { planCinemaStoryboard } from '../cinema/storyboard-batch.ts';

// Sliding-window in-memory rate limiter for /api/v1/* (protects local CPU & vault endpoints).
const RATE_BUCKETS = new Map<string, number[]>();
const RATE_WINDOW_MS = 60_000;
function checkRateLimit(bucketKey: string, limit: number, now = Date.now()): { ok: boolean; retryAfterSec: number } {
  const cutoff = now - RATE_WINDOW_MS;
  const arr = (RATE_BUCKETS.get(bucketKey) || []).filter((ts) => ts > cutoff);
  if (arr.length >= limit) {
    const oldest = arr[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + RATE_WINDOW_MS - now) / 1000));
    RATE_BUCKETS.set(bucketKey, arr);
    return { ok: false, retryAfterSec };
  }
  arr.push(now);
  RATE_BUCKETS.set(bucketKey, arr);
  if (RATE_BUCKETS.size > 500) {
    for (const [k, v] of RATE_BUCKETS.entries()) {
      if (!v.some((ts) => ts > cutoff)) RATE_BUCKETS.delete(k);
    }
  }
  return { ok: true, retryAfterSec: 0 };
}

export interface V1Context {
  req: IncomingMessage;
  res: ServerResponse;
  pathname: string;
  method: string;
  csrfToken: string;
  db: DatabaseSync;
  readJsonBody: (req: IncomingMessage) => Promise<Record<string, unknown>>;
  sendJson: (res: ServerResponse, status: number, payload: unknown) => void;
}

export function buildOpenApiSpec(port: number) {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Estúdio 33 Local API',
      version: '1.3.0',
      description: 'Local-first programmable video studio, Cinema 33 dual-engine router (CPU 2.5D / ComfyUI / Higgsfield BYOK), and sandboxed Agent Code Studio API.',
    },
    servers: [{ url: `http://127.0.0.1:${port}` }],
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', description: 'Scoped est33_ API key minted in the UI.' },
      },
    },
    paths: {
      '/api/v1/health': { get: { summary: 'Studio health and counts' } },
      '/api/v1/cinema/status': { get: { summary: 'Cinema 33 engines status', security: [{ bearerAuth: [] }] } },
      '/api/v1/cinema/presets': { get: { summary: `List ${CAMERA_PRESETS.length} DOP camera presets`, security: [{ bearerAuth: [] }] } },
      '/api/v1/cinema/estimate': { post: { summary: 'Estimate cost for a shot across engines', security: [{ bearerAuth: [] }] } },
      '/api/v1/cinema/storyboard': { post: { summary: 'Plan multi-shot storyboard with 40 DOP presets + FCPXML/EDL export', security: [{ bearerAuth: [] }] } },
      '/api/v1/webhooks': { get: { summary: 'List outbound signed webhooks (UI CSRF only)' }, post: { summary: 'Register HMAC-SHA256 webhook (UI CSRF only)' } },
      '/api/v1/webhooks/test': { post: { summary: 'Send signed test.ping event (UI CSRF only)' } },
      '/api/v1/cinema/cast': { get: { summary: 'List persistent cast/elements' }, post: { summary: 'Create/update persona' } },
      '/api/v1/scenes': { get: { summary: 'List sandboxed agent scenes' }, post: { summary: 'Save audited HTML scene' } },
      '/api/v1/scenes/generate': { post: { summary: 'Procedurally or AI-generate an audited scene' } },
      '/api/v1/scenes/audit': { post: { summary: 'Run static security audit on HTML' } },
      '/api/v1/scenes/preview': { post: { summary: 'Render PNG preview via local Chromium' } },
      '/api/v1/scenes/render': { post: { summary: 'Render approved scene to H.264 MP4 via HyperFrames' } },
      '/api/v1/episodes': { get: { summary: 'List rendered episodes' } },
      '/api/v1/episodes/export': { post: { summary: 'Export episode timeline to FCPXML 1.10 or CMX 3600 EDL', security: [{ bearerAuth: [] }] } },
      '/api/v1/trends': { get: { summary: 'List cached Tech & AI viral trends' } },
      '/api/v1/openclip/styles': { get: { summary: 'List animated OpenClip 9:16 caption themes', security: [{ bearerAuth: [] }] } },
      '/api/v1/copy': { post: { summary: 'Generate 6 CTR-scored titles and SEO description' } },
    },
  };
}

function checkV1Auth(
  req: IncomingMessage,
  csrfToken: string,
  requiredScope: ApiScope,
  adminOnly = false,
): { ok: true; actor: string } | { ok: false; error: string } {
  const csrfHdr = String(req.headers['x-estudio-token'] || '');
  if (csrfHdr && csrfHdr === csrfToken) {
    return { ok: true, actor: 'operator_ui' };
  }
  if (adminOnly) {
    return { ok: false, error: 'Admin endpoint requires local UI session (X-Estudio-Token).' };
  }
  const auth = String(req.headers.authorization || '');
  if (auth.toLowerCase().startsWith('bearer ')) {
    const token = auth.slice(7).trim();
    const verified = verifyApiKey(token, requiredScope);
    if (verified.ok && verified.key) {
      return { ok: true, actor: `api_key:${verified.key.id}` };
    }
    return { ok: false, error: verified.reason || 'Invalid Bearer API key.' };
  }
  return { ok: false, error: 'Authentication required (Authorization: Bearer est33_... or X-Estudio-Token).' };
}

function listEpisodesSummary() {
  if (!existsSync(OUTPUT_DIR)) return [];
  const items: Array<Record<string, unknown>> = [];
  for (const name of readdirSync(OUTPUT_DIR)) {
    if (name.startsWith('_')) continue;
    const epDir = join(OUTPUT_DIR, name);
    const hasMaster = existsSync(join(epDir, 'master.mp4'));
    if (!hasMaster && !existsSync(join(epDir, 'brief.json'))) continue;
    let title = name;
    const ytPath = join(epDir, 'youtube.json');
    if (existsSync(ytPath)) {
      try { title = String(JSON.parse(readFileSync(ytPath, 'utf8')).titulo || name); } catch { /* ignore */ }
    }
    items.push({ id: name, title, hasMaster, hasVertical: existsSync(join(epDir, 'vertical.mp4')) });
  }
  return items;
}

export async function handleApiV1(ctx: V1Context, port: number): Promise<boolean> {
  const { req, res, pathname, method, csrfToken, db, readJsonBody, sendJson } = ctx;
  if (!pathname.startsWith('/api/v1/')) return false;

  // Hardening headers on every API v1 response
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');

  // Sliding-window rate limiting (stricter for heavy render/preview/key endpoints)
  const isHeavy = pathname === '/api/v1/scenes/render' || pathname === '/api/v1/scenes/preview' || pathname === '/api/v1/keys';
  const ip = String(req.socket.remoteAddress || '127.0.0.1');
  const rl = checkRateLimit(`${ip}:${isHeavy ? 'heavy' : 'std'}`, isHeavy ? 20 : 120);
  if (!rl.ok) {
    res.setHeader('Retry-After', String(rl.retryAfterSec));
    sendJson(res, 429, { error: 'Rate limit exceeded. Please slow down.', retryAfterSec: rl.retryAfterSec });
    return true;
  }

  // Public loopback endpoints
  if (pathname === '/api/v1/health' && method === 'GET') {
    const disk = getDiskStatus();
    sendJson(res, 200, {
      ok: true,
      version: '1.3.0',
      storage: { available: disk.available, freeGb: disk.freeGb, totalGb: disk.totalGb, lowSpace: disk.lowSpace },
      counts: { episodes: listEpisodesSummary().length, scenes: listAgentScenes().length, presets: CAMERA_PRESETS.length },
    });
    return true;
  }
  if (pathname === '/api/v1/openapi.json' && method === 'GET') {
    sendJson(res, 200, buildOpenApiSpec(port));
    return true;
  }

  // Admin-only UI CSRF routes (API keys cannot mint/revoke keys or touch vault creds)
  if (pathname === '/api/v1/keys' && method === 'GET') {
    const auth = checkV1Auth(req, csrfToken, 'read', true);
    if (!auth.ok) { sendJson(res, 403, { error: auth.error }); return true; }
    sendJson(res, 200, { ok: true, keys: listApiKeys(), scopesAvailable: ALL_API_SCOPES });
    return true;
  }
  if (pathname === '/api/v1/keys' && method === 'POST') {
    const auth = checkV1Auth(req, csrfToken, 'read', true);
    if (!auth.ok) { sendJson(res, 403, { error: auth.error }); return true; }
    const body = await readJsonBody(req);
    const scopes = Array.isArray(body.scopes)
      ? (body.scopes.map(String) as ApiScope[])
      : (['read', 'scenes:write', 'cinema:write'] as ApiScope[]);
    const created = createApiKey(String(body.label || 'External Agent'), scopes);
    logAudit(db, auth.actor, 'api_key_created', { id: created.meta.id, label: created.meta.label, scopes: created.meta.scopes });
    sendJson(res, 201, { ok: true, ...created });
    return true;
  }
  if (pathname === '/api/v1/keys/revoke' && method === 'POST') {
    const auth = checkV1Auth(req, csrfToken, 'read', true);
    if (!auth.ok) { sendJson(res, 403, { error: auth.error }); return true; }
    const body = await readJsonBody(req);
    const ok = revokeApiKey(String(body.id || ''));
    logAudit(db, auth.actor, 'api_key_revoked', { id: String(body.id || ''), ok });
    sendJson(res, ok ? 200 : 404, { ok });
    return true;
  }
  if (pathname === '/api/v1/cinema/higgsfield/key' && method === 'POST') {
    const auth = checkV1Auth(req, csrfToken, 'cinema:write', true);
    if (!auth.ok) { sendJson(res, 403, { error: auth.error }); return true; }
    const body = await readJsonBody(req);
    if (body.clear === true) {
      clearHiggsfieldCreds();
      logAudit(db, auth.actor, 'higgsfield_creds_removed', {});
      sendJson(res, 200, { ok: true, status: getHiggsfieldStatus() });
      return true;
    }
    try {
      const saved = saveHiggsfieldCreds(
        String(body.keyId || ''),
        String(body.keySecret || ''),
        body.webhookSecret ? String(body.webhookSecret) : undefined,
      );
      logAudit(db, auth.actor, 'higgsfield_creds_saved', { backend: saved.backend });
      sendJson(res, 200, { ok: true, status: getHiggsfieldStatus() });
    } catch (err) {
      sendJson(res, 400, { error: redactSecrets((err as Error).message) });
    }
    return true;
  }
  if (pathname === '/api/v1/cinema/comfyui/config' && method === 'POST') {
    const auth = checkV1Auth(req, csrfToken, 'cinema:write', true);
    if (!auth.ok) { sendJson(res, 403, { error: auth.error }); return true; }
    const body = await readJsonBody(req);
    try {
      const cfg = saveComfyConfig({
        enabled: body.enabled !== undefined ? Boolean(body.enabled) : undefined,
        baseUrl: body.baseUrl ? String(body.baseUrl) : undefined,
        workflowFamily: (body.workflowFamily === 'wan22_14b' || body.workflowFamily === 'ltx2' || body.workflowFamily === 'liveportrait')
          ? body.workflowFamily
          : body.workflowFamily === 'wan22_5b'
            ? 'wan22_5b'
            : undefined,
      });
      logAudit(db, auth.actor, 'comfyui_config_saved', { enabled: cfg.enabled, baseUrl: cfg.baseUrl, workflowFamily: cfg.workflowFamily });
      sendJson(res, 200, { ok: true, comfyui: cfg });
    } catch (err) {
      sendJson(res, 400, { error: redactSecrets((err as Error).message) });
    }
    return true;
  }
  if (pathname === '/api/v1/cinema/cast/delete' && method === 'POST') {
    const auth = checkV1Auth(req, csrfToken, 'cinema:write', true);
    if (!auth.ok) { sendJson(res, 403, { error: auth.error }); return true; }
    const body = await readJsonBody(req);
    try {
      sendJson(res, 200, { ok: deleteCastElement(String(body.id || '')) });
    } catch (err) {
      sendJson(res, 400, { error: (err as Error).message });
    }
    return true;
  }
  if (pathname === '/api/v1/scenes/delete' && method === 'POST') {
    const auth = checkV1Auth(req, csrfToken, 'scenes:write', true);
    if (!auth.ok) { sendJson(res, 403, { error: auth.error }); return true; }
    const body = await readJsonBody(req);
    try {
      sendJson(res, 200, { ok: deleteAgentScene(String(body.id || '')) });
    } catch (err) {
      sendJson(res, 400, { error: (err as Error).message });
    }
    return true;
  }

  // Dual-auth endpoints (UI CSRF or Bearer est33_ API key)
  if (pathname === '/api/v1/cinema/status' && method === 'GET') {
    const auth = checkV1Auth(req, csrfToken, 'read');
    if (!auth.ok) { sendJson(res, 401, { error: auth.error }); return true; }
    sendJson(res, 200, { ok: true, ...getCinemaEngineSummary() });
    return true;
  }
  if (pathname === '/api/v1/cinema/comfyui/probe' && method === 'GET') {
    const auth = checkV1Auth(req, csrfToken, 'read');
    if (!auth.ok) { sendJson(res, 401, { error: auth.error }); return true; }
    sendJson(res, 200, { ok: true, ...(await probeComfyUiStatus()) });
    return true;
  }
  if (pathname === '/api/v1/cinema/presets' && method === 'GET') {
    const auth = checkV1Auth(req, csrfToken, 'read');
    if (!auth.ok) { sendJson(res, 401, { error: auth.error }); return true; }
    sendJson(res, 200, { ok: true, count: CAMERA_PRESETS.length, presets: CAMERA_PRESETS });
    return true;
  }
  if (pathname === '/api/v1/cinema/estimate' && method === 'POST') {
    const auth = checkV1Auth(req, csrfToken, 'read');
    if (!auth.ok) { sendJson(res, 401, { error: auth.error }); return true; }
    const body = await readJsonBody(req);
    const engine: CinemaEngine =
      body.engine === 'comfyui_local' || body.engine === 'higgsfield_cloud' ? body.engine : 'cinema_25d_cpu';
    const est = estimateCinemaShot({
      engine,
      cameraPresetId: body.cameraPresetId ? String(body.cameraPresetId) : undefined,
      durationSec: body.durationSec ? Number(body.durationSec) : undefined,
      kind: body.kind === 'image' || body.kind === 'lipsync' ? body.kind : 'video',
    });
    sendJson(res, 200, { ok: true, estimate: est });
    return true;
  }
  if (pathname === '/api/v1/cinema/shot-html' && method === 'POST') {
    const auth = checkV1Auth(req, csrfToken, 'cinema:write');
    if (!auth.ok) { sendJson(res, 401, { error: auth.error }); return true; }
    const body = await readJsonBody(req);
    const html = buildCinema25dShotHtml({
      compositionId: String(body.id || 'cine-shot'),
      headline: String(body.headline || 'Cinema 33 Shot'),
      subline: String(body.subline || 'Zero-GPU 2.5D DOP Camera'),
      metric: body.metric ? String(body.metric) : undefined,
      cameraPresetId: String(body.cameraPresetId || 'dolly_in_slow'),
      orientation: body.orientation === 'vertical' ? 'vertical' : 'horizontal',
      durationSec: body.durationSec ? Number(body.durationSec) : 5,
    });
    sendJson(res, 200, { ok: true, html });
    return true;
  }
  if (pathname === '/api/v1/cinema/cast' && method === 'GET') {
    const auth = checkV1Auth(req, csrfToken, 'read');
    if (!auth.ok) { sendJson(res, 401, { error: auth.error }); return true; }
    sendJson(res, 200, { ok: true, cast: listCastElements() });
    return true;
  }
  if (pathname === '/api/v1/cinema/cast' && method === 'POST') {
    const auth = checkV1Auth(req, csrfToken, 'cinema:write');
    if (!auth.ok) { sendJson(res, 401, { error: auth.error }); return true; }
    const body = await readJsonBody(req);
    try {
      const rec = saveCastElement({
        id: String(body.id || ''),
        kind: body.kind === 'location' || body.kind === 'prop' ? body.kind : 'character',
        name: String(body.name || ''),
        description: String(body.description || ''),
        visual_style: body.visual_style ? String(body.visual_style) : undefined,
        seed: body.seed !== undefined ? Number(body.seed) : undefined,
        consent_confirmed: Boolean(body.consent_confirmed),
      });
      logAudit(db, auth.actor, 'cast_saved', { id: rec.id, kind: rec.kind });
      sendJson(res, 201, { ok: true, element: rec });
    } catch (err) {
      sendJson(res, 400, { error: (err as Error).message });
    }
    return true;
  }
  if (pathname === '/api/v1/scenes' && method === 'GET') {
    const auth = checkV1Auth(req, csrfToken, 'read');
    if (!auth.ok) { sendJson(res, 401, { error: auth.error }); return true; }
    sendJson(res, 200, { ok: true, scenes: listAgentScenes() });
    return true;
  }
  if (pathname === '/api/v1/scenes/source' && method === 'POST') {
    const auth = checkV1Auth(req, csrfToken, 'read');
    if (!auth.ok) { sendJson(res, 401, { error: auth.error }); return true; }
    const body = await readJsonBody(req);
    try {
      const resData = getAgentSceneHtml(String(body.id || ''), body.version ? Number(body.version) : undefined);
      sendJson(res, 200, { ok: true, ...resData });
    } catch (err) {
      sendJson(res, 404, { error: (err as Error).message });
    }
    return true;
  }
  if (pathname === '/api/v1/scenes/audit' && method === 'POST') {
    const auth = checkV1Auth(req, csrfToken, 'read');
    if (!auth.ok) { sendJson(res, 401, { error: auth.error }); return true; }
    const body = await readJsonBody(req);
    sendJson(res, 200, { ok: true, audit: auditAgentSceneCode(String(body.html || '')) });
    return true;
  }
  if (pathname === '/api/v1/scenes' && method === 'POST') {
    const auth = checkV1Auth(req, csrfToken, 'scenes:write');
    if (!auth.ok) { sendJson(res, 401, { error: auth.error }); return true; }
    const body = await readJsonBody(req);
    try {
      const saved = saveAgentScene(db, {
        id: String(body.id || `scene-${Date.now().toString(36)}`),
        title: String(body.title || 'Agent Scene'),
        html: String(body.html || ''),
        prompt: body.prompt ? String(body.prompt) : undefined,
        author: auth.actor,
        cameraPresetId: body.cameraPresetId ? String(body.cameraPresetId) : undefined,
        orientation: body.orientation === 'vertical' ? 'vertical' : 'horizontal',
        durationSec: body.durationSec ? Number(body.durationSec) : 5,
      });
      sendJson(res, saved.audit.passed ? 201 : 400, { ok: saved.audit.passed, record: saved.record, audit: saved.audit });
    } catch (err) {
      sendJson(res, 400, { error: (err as Error).message });
    }
    return true;
  }
  if (pathname === '/api/v1/scenes/generate' && method === 'POST') {
    const auth = checkV1Auth(req, csrfToken, 'scenes:write');
    if (!auth.ok) { sendJson(res, 401, { error: auth.error }); return true; }
    const body = await readJsonBody(req);
    const cfg = loadConfig();
    try {
      const requestedVariant = String(body.variant || 'orbital_hud');
      const variant: ProceduralVariant = (ALLOWED_PROCEDURAL_VARIANTS as readonly string[]).includes(requestedVariant)
        ? (requestedVariant as ProceduralVariant)
        : 'orbital_hud';
      const gen = await generateAgentSceneWithOptionalAI(db, cfg, {
        id: body.id ? String(body.id) : undefined,
        title: String(body.title || 'Procedural Scene'),
        prompt: String(body.prompt || 'Kinetic motion showcase'),
        variant,
        cameraPresetId: body.cameraPresetId ? String(body.cameraPresetId) : undefined,
        orientation: body.orientation === 'vertical' ? 'vertical' : 'horizontal',
        durationSec: body.durationSec ? Number(body.durationSec) : 5,
        accent: body.accent ? String(body.accent) : undefined,
        useAI: Boolean(body.useAI),
        author: auth.actor,
      });
      sendJson(res, 201, { ok: gen.audit.passed, provider: gen.provider, record: gen.record, audit: gen.audit });
    } catch (err) {
      sendJson(res, 400, { error: (err as Error).message });
    }
    return true;
  }
  if (pathname === '/api/v1/scenes/preview' && method === 'POST') {
    const auth = checkV1Auth(req, csrfToken, 'scenes:write');
    if (!auth.ok) { sendJson(res, 401, { error: auth.error }); return true; }
    const body = await readJsonBody(req);
    try {
      const p = await renderAgentScenePreview(String(body.id || ''));
      sendJson(res, 200, p);
    } catch (err) {
      sendJson(res, 400, { error: redactSecrets((err as Error).message) });
    }
    return true;
  }
  if (pathname === '/api/v1/scenes/render' && method === 'POST') {
    const auth = checkV1Auth(req, csrfToken, 'scenes:write');
    if (!auth.ok) { sendJson(res, 401, { error: auth.error }); return true; }
    const body = await readJsonBody(req);
    try {
      const r = await renderAgentSceneToMp4(String(body.id || ''));
      sendJson(res, 200, r);
    } catch (err) {
      sendJson(res, 400, { error: redactSecrets((err as Error).message) });
    }
    return true;
  }
  // Admin-only UI CSRF routes for outbound webhooks (API keys cannot create/delete exfil targets)
  if (pathname === '/api/v1/webhooks' && method === 'GET') {
    const auth = checkV1Auth(req, csrfToken, 'read', true);
    if (!auth.ok) { sendJson(res, 403, { error: auth.error }); return true; }
    sendJson(res, 200, { ok: true, eventsAvailable: WEBHOOK_EVENTS, webhooks: listWebhooks() });
    return true;
  }
  if (pathname === '/api/v1/webhooks' && method === 'POST') {
    const auth = checkV1Auth(req, csrfToken, 'read', true);
    if (!auth.ok) { sendJson(res, 403, { error: auth.error }); return true; }
    const body = await readJsonBody(req);
    try {
      const created = createWebhook({
        id: body.id ? String(body.id) : undefined,
        label: String(body.label || 'Automation Webhook'),
        url: String(body.url || ''),
        events: Array.isArray(body.events) ? (body.events.map(String) as WebhookEventType[]) : undefined,
        secret: body.secret ? String(body.secret) : undefined,
      });
      logAudit(db, auth.actor, 'webhook_created', { id: created.webhook.id, url: created.webhook.url });
      sendJson(res, 201, { ok: true, ...created });
    } catch (err) {
      sendJson(res, 400, { error: (err as Error).message });
    }
    return true;
  }
  if (pathname === '/api/v1/webhooks' && method === 'DELETE') {
    const auth = checkV1Auth(req, csrfToken, 'read', true);
    if (!auth.ok) { sendJson(res, 403, { error: auth.error }); return true; }
    const body = await readJsonBody(req);
    const ok = deleteWebhook(String(body.id || ''));
    logAudit(db, auth.actor, 'webhook_deleted', { id: String(body.id || ''), ok });
    sendJson(res, ok ? 200 : 404, { ok });
    return true;
  }
  if (pathname === '/api/v1/webhooks/test' && method === 'POST') {
    const auth = checkV1Auth(req, csrfToken, 'read', true);
    if (!auth.ok) { sendJson(res, 403, { error: auth.error }); return true; }
    const body = await readJsonBody(req);
    try {
      const ping = await sendTestWebhookPing(String(body.id || ''));
      sendJson(res, ping.ok ? 200 : 502, ping);
    } catch (err) {
      sendJson(res, 400, { error: (err as Error).message });
    }
    return true;
  }
  if (pathname === '/api/v1/cinema/storyboard' && method === 'POST') {
    const auth = checkV1Auth(req, csrfToken, 'read');
    if (!auth.ok) { sendJson(res, 401, { error: auth.error }); return true; }
    const body = await readJsonBody(req);
    const title = String(body.title || '').trim();
    if (!title) { sendJson(res, 400, { error: 'title is required.' }); return true; }
    const plan = planCinemaStoryboard({
      id: body.id ? String(body.id) : undefined,
      title,
      beats: Array.isArray(body.beats) ? body.beats.map(String) : undefined,
      engine: (body.engine === 'comfyui_local' || body.engine === 'higgsfield_cloud') ? body.engine : 'cinema_25d_cpu',
      orientation: body.orientation === 'vertical' ? 'vertical' : 'horizontal',
      shotCount: body.shotCount ? Number(body.shotCount) : undefined,
      castIds: Array.isArray(body.castIds) ? body.castIds.map(String) : undefined,
    });
    sendJson(res, 200, { ok: true, plan });
    return true;
  }
  if (pathname === '/api/v1/episodes' && method === 'GET') {
    const auth = checkV1Auth(req, csrfToken, 'read');
    if (!auth.ok) { sendJson(res, 401, { error: auth.error }); return true; }
    sendJson(res, 200, { ok: true, episodes: listEpisodesSummary() });
    return true;
  }
  if (pathname === '/api/v1/episodes/export' && method === 'POST') {
    const auth = checkV1Auth(req, csrfToken, 'read');
    if (!auth.ok) { sendJson(res, 401, { error: auth.error }); return true; }
    const body = await readJsonBody(req);
    try {
      const epId = String(body.episodeId || '').trim();
      const fmt = body.format === 'edl' ? 'edl' : 'fcpxml';
      const tl = loadEpisodeTimelineInput(epId);
      const content = fmt === 'edl' ? buildCmx3600Edl(tl) : buildFcpxml(tl);
      sendJson(res, 200, {
        ok: true,
        episodeId: epId,
        format: fmt,
        mimeType: fmt === 'edl' ? 'text/plain' : 'application/xml',
        clipCount: tl.clips.length,
        content,
      });
    } catch (err) {
      sendJson(res, 400, { error: (err as Error).message });
    }
    return true;
  }
  if (pathname === '/api/v1/trends' && method === 'GET') {
    const auth = checkV1Auth(req, csrfToken, 'read');
    if (!auth.ok) { sendJson(res, 401, { error: auth.error }); return true; }
    sendJson(res, 200, { ok: true, ideas: listSavedViralIdeas(db, undefined, 12, true) });
    return true;
  }
  if (pathname === '/api/v1/openclip/styles' && method === 'GET') {
    const auth = checkV1Auth(req, csrfToken, 'read');
    if (!auth.ok) { sendJson(res, 401, { error: auth.error }); return true; }
    const st = await getOpenClipStatus();
    const styles = st.captionStyles.length > 0 ? st.captionStyles : DEFAULT_CAPTION_STYLES;
    sendJson(res, 200, { ok: true, count: styles.length, styles });
    return true;
  }
  if (pathname === '/api/v1/copy' && method === 'POST') {
    const auth = checkV1Auth(req, csrfToken, 'read');
    if (!auth.ok) { sendJson(res, 401, { error: auth.error }); return true; }
    const body = await readJsonBody(req);
    const tema = String(body.tema || '').trim();
    if (!tema) { sendJson(res, 400, { error: 'tema is required.' }); return true; }
    const perfil = PerfilIdEnum.safeParse(body.perfil || 'negocios').success
      ? (String(body.perfil || 'negocios') as PerfilId)
      : 'negocios';
    const arq = pickSmartArchetype(perfil, tema, String(body.arquetipo || 'auto') as ArchetypeId | 'auto');
    sendJson(res, 200, { ok: true, copywriting: generateCopywritingPackage({ tema, perfil, archetype: arq }) });
    return true;
  }

  sendJson(res, 404, { error: `API v1 route not found: ${method} ${pathname}` });
  return true;
}
