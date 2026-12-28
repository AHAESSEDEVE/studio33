/**
 * Estúdio 33 — Stdio Model Context Protocol (MCP) Server (JSON-RPC 2.0, zero external dependencies).
 *
 * Compatible with Claude Code, Cursor, VS Code, Codex, Antigravity, and any MCP stdio client.
 * Protocol version: 2024-11-05
 *
 * Usage:
 *   node estudio.mjs mcp
 *   npm run mcp
 */
import { createInterface } from 'node:readline';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadConfig, loadPerfis } from '../core/config.ts';
import { openDb, logAudit } from '../core/db.ts';
import { OUTPUT_DIR } from '../core/paths.ts';
import { CAMERA_PRESETS } from '../cinema/camera-presets.ts';
import { listCastElements, saveCastElement } from '../cinema/cast-store.ts';
import { estimateCinemaShot, getCinemaEngineSummary, type CinemaEngine } from '../cinema/router.ts';
import {
  ALLOWED_PROCEDURAL_VARIANTS,
  auditAgentSceneCode,
  generateAgentSceneWithOptionalAI,
  listAgentScenes,
  renderAgentSceneToMp4,
  saveAgentScene,
  type ProceduralVariant,
} from '../agents/code-studio.ts';
import { listSavedViralIdeas } from '../core/trends.ts';
import { generateCopywritingPackage } from '../core/copywriting.ts';
import { pickSmartArchetype, type ArchetypeId } from '../core/archetypes.ts';
import { DEFAULT_CAPTION_STYLES, getDiskStatus, getOpenClipStatus, loadEpisodeTranscript, suggestViralClipsHeuristic } from '../core/openclip.ts';
import { buildCmx3600Edl, buildFcpxml, loadEpisodeTimelineInput } from '../core/nle-export.ts';
import { listWebhooks } from '../core/webhooks.ts';
import { planCinemaStoryboard } from '../cinema/storyboard-batch.ts';
import { PerfilIdEnum, type PerfilId } from '../core/schemas.ts';

interface JsonRpcReq {
  jsonrpc: '2.0';
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

const MCP_TOOLS = [
  {
    name: 'studio_status',
    description: 'Return Estúdio 33 health summary: disk storage, active AI brain, Cinema 33 engines, episodes count, and agent scenes count.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'studio_list_camera_presets',
    description: `List all ${CAMERA_PRESETS.length} DOP cinematic camera presets with lens/aperture specs and cross-engine curves.`,
    inputSchema: {
      type: 'object',
      properties: { category: { type: 'string', description: 'Optional filter: push, pull, pan, orbital, aerial, handheld, optical, dramatic' } },
      additionalProperties: false,
    },
  },
  {
    name: 'studio_list_cast',
    description: 'List persistent Cast & Elements personas/locations/props saved in dados/elenco/.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'studio_save_cast',
    description: 'Create or update a persistent character/location/prop persona (requires explicit consent_confirmed for characters).',
    inputSchema: {
      type: 'object',
      required: ['id', 'name', 'description', 'consent_confirmed'],
      properties: {
        id: { type: 'string' },
        kind: { type: 'string', enum: ['character', 'location', 'prop'] },
        name: { type: 'string' },
        description: { type: 'string' },
        visual_style: { type: 'string' },
        seed: { type: 'number' },
        consent_confirmed: { type: 'boolean' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'studio_estimate_shot',
    description: 'Estimate cost (USD/BRL) and readiness for a Cinema 33 shot across cinema_25d_cpu, comfyui_local, or higgsfield_cloud.',
    inputSchema: {
      type: 'object',
      required: ['engine'],
      properties: {
        engine: { type: 'string', enum: ['cinema_25d_cpu', 'comfyui_local', 'higgsfield_cloud'] },
        cameraPresetId: { type: 'string' },
        durationSec: { type: 'number' },
        kind: { type: 'string', enum: ['image', 'video', 'lipsync'] },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'studio_create_agent_scene',
    description: 'Program or procedurally generate a sandboxed, offline-only animated HTML/SVG/CSS HyperFrames scene. Automatically runs static security audit and injects strict CSP.',
    inputSchema: {
      type: 'object',
      required: ['title', 'prompt'],
      properties: {
        id: { type: 'string' },
        title: { type: 'string' },
        prompt: { type: 'string' },
        html: { type: 'string', description: 'Optional custom HTML scene code (strictly audited offline)' },
        variant: { type: 'string', enum: [...ALLOWED_PROCEDURAL_VARIANTS] },
        cameraPresetId: { type: 'string' },
        orientation: { type: 'string', enum: ['horizontal', 'vertical'] },
        durationSec: { type: 'number' },
        accent: { type: 'string' },
        useAI: { type: 'boolean' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'studio_list_agent_scenes',
    description: 'List sandboxed agent-programmed scenes and their security audit scores.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'studio_audit_agent_scene',
    description: 'Run the static security gate on raw scene HTML without saving it.',
    inputSchema: {
      type: 'object',
      required: ['html'],
      properties: { html: { type: 'string' } },
      additionalProperties: false,
    },
  },
  {
    name: 'studio_list_episodes',
    description: 'List local rendered episodes from saidas/ with basic metadata (no secrets).',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'studio_get_trends',
    description: 'Get cached live Tech & AI viral trends from the local SQLite database.',
    inputSchema: {
      type: 'object',
      properties: { limit: { type: 'number' } },
      additionalProperties: false,
    },
  },
  {
    name: 'studio_generate_copy',
    description: 'Generate 6 anti-cliché CTR-scored title options, thumbnail hooks, and SEO description for a topic.',
    inputSchema: {
      type: 'object',
      required: ['tema'],
      properties: {
        tema: { type: 'string' },
        perfil: { type: 'string' },
        arquetipo: { type: 'string' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'studio_suggest_clips',
    description: 'Suggest non-overlapping 9:16 viral cuts for a local episode using its SRT/VTT transcript.',
    inputSchema: {
      type: 'object',
      required: ['episodeId'],
      properties: {
        episodeId: { type: 'string' },
        count: { type: 'number' },
        minSec: { type: 'number' },
        maxSec: { type: 'number' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'studio_list_caption_styles',
    description: 'List all 12 animated Lato/libass caption themes supported by OpenClip 9:16 auto-clipping.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'studio_render_agent_scene',
    description: 'Render an approved sandboxed Agent Code Studio scene directly to H.264 MP4 via local HyperFrames.',
    inputSchema: {
      type: 'object',
      required: ['id'],
      properties: { id: { type: 'string' } },
      additionalProperties: false,
    },
  },
  {
    name: 'studio_export_timeline',
    description: 'Export a local episode timeline as Final Cut Pro / DaVinci Resolve XML (FCPXML 1.10) or CMX 3600 EDL.',
    inputSchema: {
      type: 'object',
      required: ['episodeId'],
      properties: {
        episodeId: { type: 'string' },
        format: { type: 'string', enum: ['fcpxml', 'edl'] },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'studio_plan_storyboard',
    description: 'Build a multi-shot Cinema 33 storyboard plan with diverse DOP presets (from all 40), cost estimates, and FCPXML/EDL export.',
    inputSchema: {
      type: 'object',
      required: ['title'],
      properties: {
        title: { type: 'string' },
        beats: { type: 'array', items: { type: 'string' } },
        engine: { type: 'string', enum: ['cinema_25d_cpu', 'comfyui_local', 'higgsfield_cloud'] },
        orientation: { type: 'string', enum: ['horizontal', 'vertical'] },
        shotCount: { type: 'number' },
        castIds: { type: 'array', items: { type: 'string' } },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'studio_list_webhooks',
    description: 'List configured outbound automation webhooks (masked secret hints only, never exposes signing secrets).',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
];

function listEpisodesSafe() {
  if (!existsSync(OUTPUT_DIR)) return [];
  const out: Array<Record<string, unknown>> = [];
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
    out.push({ id: name, title, hasMaster, hasVertical: existsSync(join(epDir, 'vertical.mp4')) });
  }
  return out;
}

export async function dispatchMcpTool(name: string, args: Record<string, unknown> = {}): Promise<unknown> {
  const db = openDb();
  const cfg = loadConfig();

  if (name === 'studio_status') {
    const disk = getDiskStatus();
    return {
      ok: true,
      locale: cfg.locale,
      mode: cfg.mode,
      ai_provider: cfg.ai_provider,
      storage: { available: disk.available, freeGb: disk.freeGb, totalGb: disk.totalGb, lowSpace: disk.lowSpace },
      cinema: getCinemaEngineSummary(),
      profilesCount: loadPerfis().length,
      episodesCount: listEpisodesSafe().length,
      agentScenesCount: listAgentScenes().length,
    };
  }
  if (name === 'studio_list_camera_presets') {
    const cat = typeof args.category === 'string' ? args.category.trim().toLowerCase() : '';
    return { presets: cat ? CAMERA_PRESETS.filter((p) => p.category === cat) : CAMERA_PRESETS };
  }
  if (name === 'studio_list_cast') {
    return { cast: listCastElements() };
  }
  if (name === 'studio_save_cast') {
    const rec = saveCastElement({
      id: String(args.id || ''),
      kind: (args.kind === 'location' || args.kind === 'prop') ? args.kind : 'character',
      name: String(args.name || ''),
      description: String(args.description || ''),
      visual_style: typeof args.visual_style === 'string' ? args.visual_style : undefined,
      seed: typeof args.seed === 'number' ? args.seed : undefined,
      consent_confirmed: Boolean(args.consent_confirmed),
    });
    logAudit(db, 'mcp_agent', 'cast_saved', { id: rec.id, kind: rec.kind });
    return { ok: true, element: rec };
  }
  if (name === 'studio_estimate_shot') {
    return estimateCinemaShot({
      engine: String(args.engine || 'cinema_25d_cpu') as CinemaEngine,
      cameraPresetId: typeof args.cameraPresetId === 'string' ? args.cameraPresetId : undefined,
      durationSec: typeof args.durationSec === 'number' ? args.durationSec : undefined,
      kind: (args.kind === 'image' || args.kind === 'lipsync') ? args.kind : 'video',
    });
  }
  if (name === 'studio_create_agent_scene') {
    if (typeof args.html === 'string' && args.html.trim().length > 0) {
      const saved = saveAgentScene(db, {
        id: typeof args.id === 'string' && args.id.trim() ? args.id.trim() : `mcp-${Date.now().toString(36)}`,
        title: String(args.title || 'Agent Scene'),
        html: args.html,
        prompt: String(args.prompt || ''),
        author: 'mcp_agent',
        cameraPresetId: typeof args.cameraPresetId === 'string' ? args.cameraPresetId : undefined,
        orientation: args.orientation === 'vertical' ? 'vertical' : 'horizontal',
        durationSec: typeof args.durationSec === 'number' ? args.durationSec : 5,
      });
      return { ok: saved.audit.passed, record: saved.record, audit: saved.audit };
    }
    const gen = await generateAgentSceneWithOptionalAI(db, cfg, {
      id: typeof args.id === 'string' && args.id.trim() ? args.id.trim() : undefined,
      title: String(args.title || 'Agent Scene'),
      prompt: String(args.prompt || ''),
      variant: (typeof args.variant === 'string' ? args.variant : 'orbital_hud') as ProceduralVariant,
      cameraPresetId: typeof args.cameraPresetId === 'string' ? args.cameraPresetId : undefined,
      orientation: args.orientation === 'vertical' ? 'vertical' : 'horizontal',
      durationSec: typeof args.durationSec === 'number' ? args.durationSec : 5,
      accent: typeof args.accent === 'string' ? args.accent : undefined,
      useAI: Boolean(args.useAI),
      author: 'mcp_agent',
    });
    return { ok: gen.audit.passed, provider: gen.provider, record: gen.record, audit: gen.audit };
  }
  if (name === 'studio_list_agent_scenes') {
    return { scenes: listAgentScenes() };
  }
  if (name === 'studio_audit_agent_scene') {
    return auditAgentSceneCode(String(args.html || ''));
  }
  if (name === 'studio_list_episodes') {
    return { episodes: listEpisodesSafe() };
  }
  if (name === 'studio_get_trends') {
    const limit = Math.max(1, Math.min(20, Number(args.limit || 8)));
    return { ideas: listSavedViralIdeas(db, undefined, limit, true) };
  }
  if (name === 'studio_generate_copy') {
    const tema = String(args.tema || '').trim();
    if (!tema) throw new Error('tema is required.');
    const perfil = PerfilIdEnum.safeParse(args.perfil || 'negocios').success
      ? (String(args.perfil || 'negocios') as PerfilId)
      : 'negocios';
    const arq = pickSmartArchetype(perfil, tema, String(args.arquetipo || 'auto') as ArchetypeId | 'auto');
    return generateCopywritingPackage({ tema, perfil, archetype: arq });
  }
  if (name === 'studio_suggest_clips') {
    const epId = String(args.episodeId || '').trim();
    const tr = loadEpisodeTranscript(epId);
    const totalDur = tr.segments.length ? tr.segments[tr.segments.length - 1]!.end : 60;
    const suggestions = suggestViralClipsHeuristic(tr.segments, totalDur, {
      count: typeof args.count === 'number' ? args.count : 3,
      minSec: typeof args.minSec === 'number' ? args.minSec : 15,
      maxSec: typeof args.maxSec === 'number' ? args.maxSec : 40,
    });
    return { episodeId: epId, transcriptSource: tr.source, suggestions };
  }
  if (name === 'studio_list_caption_styles') {
    const status = await getOpenClipStatus();
    const styles = status.captionStyles.length > 0 ? status.captionStyles : DEFAULT_CAPTION_STYLES;
    return { count: styles.length, styles };
  }
  if (name === 'studio_render_agent_scene') {
    const sceneId = String(args.id || '').trim();
    if (!sceneId) throw new Error('id is required.');
    const rendered = await renderAgentSceneToMp4(sceneId);
    logAudit(db, 'mcp_agent', 'agent_scene_rendered', { id: sceneId });
    return rendered;
  }
  if (name === 'studio_export_timeline') {
    const epId = String(args.episodeId || '').trim();
    const fmt = args.format === 'edl' ? 'edl' : 'fcpxml';
    const tl = loadEpisodeTimelineInput(epId);
    const content = fmt === 'edl' ? buildCmx3600Edl(tl) : buildFcpxml(tl);
    return {
      ok: true,
      episodeId: epId,
      format: fmt,
      mimeType: fmt === 'edl' ? 'text/plain' : 'application/xml',
      clipCount: tl.clips.length,
      content,
    };
  }
  if (name === 'studio_plan_storyboard') {
    const title = String(args.title || '').trim();
    if (!title) throw new Error('title is required.');
    const plan = planCinemaStoryboard({
      title,
      beats: Array.isArray(args.beats) ? args.beats.map(String) : undefined,
      engine: (args.engine === 'comfyui_local' || args.engine === 'higgsfield_cloud') ? args.engine : 'cinema_25d_cpu',
      orientation: args.orientation === 'vertical' ? 'vertical' : 'horizontal',
      shotCount: typeof args.shotCount === 'number' ? args.shotCount : undefined,
      castIds: Array.isArray(args.castIds) ? args.castIds.map(String) : undefined,
    });
    return { ok: true, plan };
  }
  if (name === 'studio_list_webhooks') {
    return { webhooks: listWebhooks() };
  }
  throw new Error(`Unknown MCP tool: ${name}`);
}

export async function handleMcpRpc(msg: JsonRpcReq): Promise<Record<string, unknown> | null> {
  const { id, method, params } = msg;
  if (method === 'notifications/initialized' || method.startsWith('notifications/')) {
    return null;
  }
  if (id === undefined || id === null) return null;

  try {
    if (method === 'initialize') {
      return {
        jsonrpc: '2.0', id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {}, resources: {} },
          serverInfo: { name: 'estudio33-mcp', version: '1.0.0' },
        },
      };
    }
    if (method === 'ping') {
      return { jsonrpc: '2.0', id, result: {} };
    }
    if (method === 'tools/list') {
      return { jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } };
    }
    if (method === 'tools/call') {
      const toolName = String(params?.name || '');
      const toolArgs = (params?.arguments || {}) as Record<string, unknown>;
      const data = await dispatchMcpTool(toolName, toolArgs);
      return {
        jsonrpc: '2.0', id,
        result: { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }], isError: false },
      };
    }
    if (method === 'resources/list') {
      return {
        jsonrpc: '2.0', id,
        result: {
          resources: [
            { uri: 'estudio33://status', name: 'Studio Status', mimeType: 'application/json' },
            { uri: 'estudio33://camera-presets', name: 'Cinema 33 DOP Camera Presets', mimeType: 'application/json' },
          ],
        },
      };
    }
    if (method === 'resources/read') {
      const uri = String(params?.uri || '');
      const payload =
        uri === 'estudio33://status'
          ? await dispatchMcpTool('studio_status', {})
          : uri === 'estudio33://camera-presets'
            ? { presets: CAMERA_PRESETS }
            : null;
      if (!payload) {
        return { jsonrpc: '2.0', id, error: { code: -32002, message: `Resource not found: ${uri}` } };
      }
      return {
        jsonrpc: '2.0', id,
        result: { contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(payload, null, 2) }] },
      };
    }
    return { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } };
  } catch (err) {
    if (method === 'tools/call') {
      return {
        jsonrpc: '2.0', id,
        result: { content: [{ type: 'text', text: JSON.stringify({ error: (err as Error).message }) }], isError: true },
      };
    }
    return { jsonrpc: '2.0', id, error: { code: -32603, message: (err as Error).message } };
  }
}

export function startMcpStdioServer(): void {
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let parsed: JsonRpcReq;
    try {
      parsed = JSON.parse(trimmed) as JsonRpcReq;
    } catch {
      process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }) + '\n');
      return;
    }
    const resp = await handleMcpRpc(parsed);
    if (resp) process.stdout.write(JSON.stringify(resp) + '\n');
  });
  rl.on('close', () => process.exit(0));
}

export { MCP_TOOLS };
