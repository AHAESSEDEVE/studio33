import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { createSecretVault, hashObject, redactSecrets } from './crypto.ts';
import { commitReservation, recordCost, releaseReservation, reserveExternalBudget } from './costs.ts';
import { logAudit } from './db.ts';

export const VAULT_OPEN33_KEY = 'open33_api_key';
export const DEFAULT_OPEN33_BASE_URL = 'https://api.open33.tech';
export const DEFAULT_OPEN33_MODEL = process.env.OPEN33_MODEL?.trim() || 'default';

export const VisualQaResultSchema = z.object({
  score_visual: z.number().min(0).max(100),
  legibilidade: z.number().min(0).max(10),
  contraste: z.number().min(0).max(10),
  gancho_visual: z.number().min(0).max(10),
  texto_cortado: z.boolean(),
  quadros_parecem_repetidos: z.boolean(),
  resumo: z.string(),
  problemas: z.array(z.string()).default([]),
  sugestoes: z.array(z.string()).default([]),
});
export type VisualQaResult = z.infer<typeof VisualQaResultSchema>;

export function getOpen33Key(): string | null {
  const envKey = process.env.OPEN33_API_KEY?.trim();
  if (envKey && envKey.length >= 12) return envKey;
  const stored = createSecretVault().get(VAULT_OPEN33_KEY)?.trim();
  return stored && stored.length >= 12 ? stored : null;
}

export function getOpen33Status(
  allowExternalAi = false,
  baseUrl = DEFAULT_OPEN33_BASE_URL,
  model = DEFAULT_OPEN33_MODEL,
) {
  const key = getOpen33Key();
  const source = process.env.OPEN33_API_KEY?.trim() ? 'env' : key ? 'vault' : 'none';
  return {
    configured: Boolean(key),
    source,
    enabled: Boolean(allowExternalAi && key),
    allowExternalAi: Boolean(allowExternalAi),
    baseUrl,
    model,
    capacidades: ['roteiros_longos', 'roteiros_curtos', 'copywriting_ctr', 'curadoria_viral', 'qa_visual_vl'],
    notaTts: 'Modelo VL (texto + visão): não gera áudio TTS diretamente; para voz use Gemini TTS, ElevenLabs, Cartesia, OpenAI, Fish ou Edge Neural.',
    backend: createSecretVault().backend,
  };
}

export function saveOpen33KeyToVault(rawKey: string): { ok: boolean; backend: string } {
  const key = rawKey.trim();
  if (key.length < 12 || key.length > 300) {
    throw new Error('Chave Open33 inválida (copie a API key completa em api.open33.tech).');
  }
  const vault = createSecretVault();
  vault.set(VAULT_OPEN33_KEY, key);
  return { ok: true, backend: vault.backend };
}

export function clearOpen33KeyFromVault(): { ok: boolean } {
  createSecretVault().delete(VAULT_OPEN33_KEY);
  return { ok: true };
}

export function validateOpen33BaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  const u = new URL(trimmed);
  const isLocalTest = u.protocol === 'http:' && u.hostname === '127.0.0.1';
  if (u.protocol !== 'https:' && !isLocalTest) {
    throw new Error(`OPEN33 base URL deve usar HTTPS (recebido: ${u.protocol}//${u.hostname}).`);
  }
  return trimmed;
}

function extractJsonObject(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();
  const first = text.indexOf('{');
  const last = text.lastIndexOf('}');
  if (first >= 0 && last > first) return text.slice(first, last + 1);
  return text.trim();
}

export async function callOpen33Chat(params: {
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string | Array<Record<string, unknown>> }>;
  baseUrl?: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
  db?: DatabaseSync;
  projectId?: string;
  ceilingCentavos?: number;
  estimatedCostCentavos?: number;
  reason?: string;
  dedupKey?: string;
}): Promise<{ text: string; model: string; tokens: number; latencyMs: number }> {
  const apiKey = getOpen33Key();
  if (!apiKey) throw new Error('OPEN33_API_KEY não configurada no cofre (Vozes & Config → APIs & Cofre → Open33.tech).');
  const baseUrl = validateOpen33BaseUrl(params.baseUrl || DEFAULT_OPEN33_BASE_URL);
  const model = (params.model || DEFAULT_OPEN33_MODEL).replace(/[^a-zA-Z0-9._/:+-]/g, '');
  const estCentavos = params.estimatedCostCentavos ?? 8;
  const dedupKey = params.dedupKey || `${params.projectId || 'global'}:open33:${hashObject({ model, m: params.messages[0]?.role, len: JSON.stringify(params.messages).length }).slice(0, 14)}:${new Date().toISOString().slice(0, 13)}`;

  let reservationId: string | undefined;
  if (params.db && params.projectId) {
    const resv = reserveExternalBudget(params.db, {
      projectId: params.projectId,
      dedupKey,
      amountCentavos: estCentavos,
      ceilingCentavos: params.ceilingCentavos ?? 0,
      reason: params.reason || `Open33 (${model})`,
    });
    if (!resv.allowed) throw new Error(resv.motivo || 'Orçamento externo bloqueou a chamada Open33.');
    reservationId = resv.reservationId;
  }

  const endpoint = `${baseUrl}/v1/chat/completions`;
  const bodyObj: Record<string, unknown> = {
    model,
    messages: params.messages,
    temperature: params.temperature ?? 0.55,
    max_tokens: params.maxTokens ?? 4096,
  };
  if (params.jsonMode) {
    bodyObj.response_format = { type: 'json_object' };
  }

  const t0 = Date.now();
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(bodyObj),
      redirect: 'error',
      signal: AbortSignal.timeout(90_000),
    });
    if (!res.ok) {
      const errTxt = redactSecrets(await res.text().catch(() => ''));
      if (params.db && reservationId) releaseReservation(params.db, reservationId);
      throw new Error(`Open33 HTTP ${res.status}: ${errTxt.slice(0, 220)}`);
    }
    const payload = (await res.json()) as {
      model?: string;
      choices?: Array<{ message?: { content?: string | Array<{ text?: string }> } }>;
      usage?: { total_tokens?: number };
    };
    const rawContent = payload.choices?.[0]?.message?.content;
    const text = Array.isArray(rawContent)
      ? rawContent.map((p) => p.text || '').join('\n').trim()
      : String(rawContent || '').trim();
    if (!text) {
      if (params.db && reservationId) releaseReservation(params.db, reservationId);
      throw new Error('Open33 retornou resposta vazia.');
    }
    const tokens = Number(payload.usage?.total_tokens || 0);
    if (params.db && params.projectId) {
      if (reservationId) commitReservation(params.db, reservationId);
      recordCost(params.db, {
        projectId: params.projectId,
        escopo: 'episodio',
        referenciaId: params.projectId,
        categoria: 'servico_api',
        descricao: `${params.reason || 'Open33'} (${payload.model || model}, ${tokens} tok)`,
        estimadoCentavos: estCentavos,
        reservadoCentavos: estCentavos,
        realizadoCentavos: estCentavos,
        externoPago: estCentavos > 0,
        dedupKey: `${dedupKey}:cost`,
      });
      logAudit(params.db, 'open33_api', 'chat_completed', { model: payload.model || model, tokens, reason: params.reason }, params.projectId);
    }
    return { text, model: payload.model || model, tokens, latencyMs: Date.now() - t0 };
  } catch (err) {
    if (params.db && reservationId) {
      try { releaseReservation(params.db, reservationId); } catch { /* ignore */ }
    }
    throw new Error(redactSecrets((err as Error).message));
  }
}

export async function callOpen33Json<T>(
  params: Parameters<typeof callOpen33Chat>[0] & { schema: z.ZodType<T> },
): Promise<{ data: T; model: string; tokens: number; latencyMs: number }> {
  const res = await callOpen33Chat({ ...params, jsonMode: true });
  const jsonStr = extractJsonObject(res.text);
  const parsed = params.schema.parse(JSON.parse(jsonStr));
  return { data: parsed, model: res.model, tokens: res.tokens, latencyMs: res.latencyMs };
}

export async function listOpen33Models(baseUrl = DEFAULT_OPEN33_BASE_URL): Promise<Array<{ id: string; owned_by?: string }>> {
  const apiKey = getOpen33Key();
  if (!apiKey) throw new Error('Salve OPEN33_API_KEY no cofre antes de listar modelos.');
  const base = validateOpen33BaseUrl(baseUrl);
  const res = await fetch(`${base}/v1/models`, {
    headers: { Authorization: `Bearer ${apiKey}` },
    redirect: 'error',
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Open33 HTTP ${res.status}: ${redactSecrets((await res.text().catch(() => '')).slice(0, 180))}`);
  const j = (await res.json()) as { data?: Array<{ id: string; owned_by?: string }> };
  return (j.data || []).map((m) => ({ id: m.id, owned_by: m.owned_by }));
}

export async function pingOpen33Api(allowExternalAi: boolean, baseUrl = DEFAULT_OPEN33_BASE_URL, model = DEFAULT_OPEN33_MODEL): Promise<{ ok: boolean; model: string; latencyMs?: number; resposta?: string; erro?: string }> {
  if (!allowExternalAi) return { ok: false, model, erro: 'Ative allow_external_ai antes de testar a API externa.' };
  if (!getOpen33Key()) return { ok: false, model, erro: 'Nenhuma chave OPEN33_API_KEY salva no cofre.' };
  try {
    const r = await callOpen33Chat({
      baseUrl,
      model,
      temperature: 0,
      maxTokens: 16,
      messages: [{ role: 'user', content: 'Responda apenas: OK' }],
    });
    return { ok: true, model: r.model, latencyMs: r.latencyMs, resposta: r.text.slice(0, 40) };
  } catch (err) {
    return { ok: false, model, erro: redactSecrets((err as Error).message) };
  }
}

/**
 * Auditoria visual real via api.open33.tech!
 * Envia capas/capa-1.jpg e contato.jpg (quando existentes) em base64 data URL.
 */
export async function inspectEpisodeWithOpen33VL(
  db: DatabaseSync,
  params: {
    projectId: string;
    projectDir: string;
    titulo: string;
    allowExternalAi: boolean;
    baseUrl?: string;
    model?: string;
    ceilingCentavos?: number;
  },
): Promise<{ ok: boolean; model: string; tokens: number; resultado: VisualQaResult; imagensEnviadas: string[] }> {
  if (!params.allowExternalAi) {
    throw new Error('Ative allow_external_ai para executar auditoria visual com Open33 VL.');
  }
  const candidates = ['contato.jpg', join('capas', 'capa-1.jpg')];
  const contentParts: Array<Record<string, unknown>> = [
    {
      type: 'text',
      text: [
        `Você é diretor de arte e QA sênior de canais dark do YouTube Brasil. Analise as imagens anexas do episódio "${params.titulo}".`,
        'Avalie rigorosamente: legibilidade no celular, contraste, se algum texto/gráfico está cortado ou quebrado no meio da palavra, se os quadros do contato parecem repetidos/estáticos, e força do gancho visual.',
        'Responda ESTRITAMENTE em JSON válido com as chaves:',
        '{ "score_visual": 0-100, "legibilidade": 0-10, "contraste": 0-10, "gancho_visual": 0-10, "texto_cortado": boolean, "quadros_parecem_repetidos": boolean, "resumo": string, "problemas": string[], "sugestoes": string[] }',
      ].join('\n'),
    },
  ];
  const imagensEnviadas: string[] = [];
  for (const rel of candidates) {
    const fp = join(params.projectDir, rel);
    if (!existsSync(fp)) continue;
    const buf = readFileSync(fp);
    if (buf.byteLength > 4_000_000) continue;
    contentParts.push({
      type: 'image_url',
      image_url: { url: `data:image/jpeg;base64,${buf.toString('base64')}` },
    });
    imagensEnviadas.push(rel);
  }
  if (imagensEnviadas.length === 0) {
    throw new Error('Nenhuma imagem (contato.jpg / capas/capa-1.jpg) encontrada para análise VL.');
  }

  const res = await callOpen33Json({
    db,
    projectId: params.projectId,
    baseUrl: params.baseUrl,
    model: params.model,
    ceilingCentavos: params.ceilingCentavos ?? 0,
    estimatedCostCentavos: 6,
    temperature: 0.2,
    maxTokens: 1200,
    reason: 'Auditoria visual VL (Open33)',
    messages: [{ role: 'user', content: contentParts }],
    schema: VisualQaResultSchema,
  });
  return { ok: true, model: res.model, tokens: res.tokens, resultado: res.data, imagensEnviadas };
}
