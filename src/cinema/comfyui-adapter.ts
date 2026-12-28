import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_DIR } from '../core/paths.ts';
import { writeJsonAtomic } from '../core/crypto.ts';
import { getCameraPresetById } from './camera-presets.ts';

export const COMFY_CONFIG_PATH = join(DATA_DIR, 'comfyui-config.json');

export interface ComfyUiConfig {
  enabled: boolean;
  baseUrl: string;
  workflowFamily: 'wan22_5b' | 'wan22_14b' | 'ltx2' | 'liveportrait';
}

const DEFAULT_COMFY: ComfyUiConfig = {
  enabled: false,
  baseUrl: 'http://127.0.0.1:8188',
  workflowFamily: 'wan22_5b',
};

export function loadComfyConfig(): ComfyUiConfig {
  if (!existsSync(COMFY_CONFIG_PATH)) return { ...DEFAULT_COMFY };
  try {
    const raw = JSON.parse(readFileSync(COMFY_CONFIG_PATH, 'utf8')) as Partial<ComfyUiConfig>;
    return {
      enabled: Boolean(raw.enabled),
      baseUrl: assertSafeComfyBaseUrl(raw.baseUrl || DEFAULT_COMFY.baseUrl),
      workflowFamily:
        raw.workflowFamily === 'wan22_14b' || raw.workflowFamily === 'ltx2' || raw.workflowFamily === 'liveportrait'
          ? raw.workflowFamily
          : 'wan22_5b',
    };
  } catch {
    return { ...DEFAULT_COMFY };
  }
}

export function assertSafeComfyBaseUrl(rawUrl: string): string {
  const u = new URL(rawUrl.trim());
  const h = u.hostname.toLowerCase();
  const isLoopback = h === '127.0.0.1' || h === 'localhost' || h === '[::1]';
  if (h === '169.254.169.254' || h.endsWith('.internal')) {
    throw new Error('Endereço de metadados em nuvem bloqueado por segurança.');
  }
  if (!isLoopback && u.protocol !== 'https:') {
    throw new Error('ComfyUI remoto exige HTTPS (HTTP é permitido apenas em loopback 127.0.0.1/localhost).');
  }
  if (u.username || u.password) {
    throw new Error('Credenciais embutidas na URL não são permitidas.');
  }
  return u.origin + u.pathname.replace(/\/+$/, '');
}

export function saveComfyConfig(patch: Partial<ComfyUiConfig>): ComfyUiConfig {
  const cur = loadComfyConfig();
  const next: ComfyUiConfig = {
    enabled: patch.enabled !== undefined ? Boolean(patch.enabled) : cur.enabled,
    baseUrl: patch.baseUrl ? assertSafeComfyBaseUrl(patch.baseUrl) : cur.baseUrl,
    workflowFamily: patch.workflowFamily || cur.workflowFamily,
  };
  writeJsonAtomic(COMFY_CONFIG_PATH, next);
  return next;
}

export async function probeComfyUiStatus(cfgOverride?: ComfyUiConfig): Promise<{
  reachable: boolean;
  baseUrl: string;
  workflowFamily: string;
  vramTotalGb: number | null;
  vramFreeGb: number | null;
  deviceName: string | null;
  recommendedTier: 'cpu_only' | 'mid_gpu_8_12gb' | 'pro_gpu_16gb_plus';
}> {
  const cfg = cfgOverride || loadComfyConfig();
  const base = assertSafeComfyBaseUrl(cfg.baseUrl);
  try {
    const res = await fetch(`${base}/system_stats`, {
      redirect: 'error',
      signal: AbortSignal.timeout(4_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      devices?: Array<{ name?: string; vram_total?: number; vram_free?: number }>;
    };
    const dev = data.devices?.[0];
    const totalGb = dev?.vram_total ? Number((dev.vram_total / 1024 ** 3).toFixed(1)) : null;
    const freeGb = dev?.vram_free ? Number((dev.vram_free / 1024 ** 3).toFixed(1)) : null;
    const tier =
      totalGb && totalGb >= 15.5 ? 'pro_gpu_16gb_plus' : totalGb && totalGb >= 7.5 ? 'mid_gpu_8_12gb' : 'cpu_only';
    return {
      reachable: true,
      baseUrl: base,
      workflowFamily: cfg.workflowFamily,
      vramTotalGb: totalGb,
      vramFreeGb: freeGb,
      deviceName: dev?.name || null,
      recommendedTier: tier,
    };
  } catch {
    return {
      reachable: false,
      baseUrl: base,
      workflowFamily: cfg.workflowFamily,
      vramTotalGb: null,
      vramFreeGb: null,
      deviceName: null,
      recommendedTier: 'cpu_only',
    };
  }
}

export function buildComfyWorkflowPayload(params: {
  prompt: string;
  cameraPresetId: string;
  workflowFamily: ComfyUiConfig['workflowFamily'];
  seed?: number;
  width?: number;
  height?: number;
  frames?: number;
}): Record<string, unknown> {
  const preset = getCameraPresetById(params.cameraPresetId);
  return {
    prompt: {
      meta: {
        engine: 'estudio33-cinema',
        workflowFamily: params.workflowFamily,
        cameraPreset: preset.id,
        motion: preset.comfyParams,
        seed: params.seed ?? 33033,
        width: params.width ?? 832,
        height: params.height ?? 480,
        frames: params.frames ?? 81,
        positivePrompt: `${params.prompt.trim()}, ${preset.promptModifier}`,
      },
    },
  };
}

export async function submitComfyPrompt(
  payload: Record<string, unknown>,
  cfgOverride?: ComfyUiConfig,
): Promise<{ ok: boolean; promptId: string }> {
  const cfg = cfgOverride || loadComfyConfig();
  const base = assertSafeComfyBaseUrl(cfg.baseUrl);
  const res = await fetch(`${base}/prompt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    redirect: 'error',
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`ComfyUI /prompt HTTP ${res.status}`);
  const data = (await res.json()) as { prompt_id?: string };
  const promptId = String(data.prompt_id || '').trim();
  if (!promptId) throw new Error('ComfyUI não retornou prompt_id.');
  return { ok: true, promptId };
}

export async function pollComfyHistory(
  promptId: string,
  cfgOverride?: ComfyUiConfig,
): Promise<{ promptId: string; status: 'pending' | 'completed'; outputs: Array<{ filename: string; subfolder: string; type: string; viewUrl: string }> }> {
  if (!/^[a-zA-Z0-9_-]{6,128}$/.test(promptId)) throw new Error('prompt_id ComfyUI inválido.');
  const cfg = cfgOverride || loadComfyConfig();
  const base = assertSafeComfyBaseUrl(cfg.baseUrl);
  const res = await fetch(`${base}/history/${encodeURIComponent(promptId)}`, {
    redirect: 'error',
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`ComfyUI /history HTTP ${res.status}`);
  const data = (await res.json()) as Record<string, { outputs?: Record<string, { gifs?: Array<{ filename: string; subfolder?: string; type?: string }>; images?: Array<{ filename: string; subfolder?: string; type?: string }>; videos?: Array<{ filename: string; subfolder?: string; type?: string }> }> }>;
  const entry = data[promptId];
  if (!entry || !entry.outputs) return { promptId, status: 'pending', outputs: [] };

  const outputs: Array<{ filename: string; subfolder: string; type: string; viewUrl: string }> = [];
  for (const nodeOut of Object.values(entry.outputs)) {
    const arr = [...(nodeOut.videos || []), ...(nodeOut.gifs || []), ...(nodeOut.images || [])];
    for (const item of arr) {
      if (!item.filename) continue;
      const subfolder = item.subfolder || '';
      const type = item.type || 'output';
      const u = new URL(`${base}/view`);
      u.searchParams.set('filename', item.filename);
      u.searchParams.set('subfolder', subfolder);
      u.searchParams.set('type', type);
      outputs.push({ filename: item.filename, subfolder, type, viewUrl: u.toString() });
    }
  }
  return { promptId, status: 'completed', outputs };
}
