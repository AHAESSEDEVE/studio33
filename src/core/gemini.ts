import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { createSecretVault, hashObject, redactSecrets } from './crypto.ts';
import { commitReservation, recordCost, releaseReservation, reserveExternalBudget } from './costs.ts';
import { logAudit } from './db.ts';
import type { PerfilId } from './schemas.ts';

export const VAULT_GEMINI_KEY = 'gemini_api_key';

export const VisualTipoEnum = z.enum([
  'metric_hero',
  'waterfall',
  'comparison',
  'timeline',
  'checklist',
  'map_flow',
]);
export type VisualTipo = z.infer<typeof VisualTipoEnum>;

export const LongChapterSchema = z.object({
  titulo: z.string().min(2).max(90),
  papel: z.enum(['gancho', 'contexto', 'loop_aberto', 'escalada', 'comparacao', 'payoff', 'aplicacao', 'proximo_loop']),
  texto_falado: z.string().min(20).max(2400),
  texto_tela: z.string().min(2).max(90),
  metrica_destaque: z.string().min(1).max(40),
  sub_destaque: z.string().min(1).max(110),
  visual_tipo: VisualTipoEnum,
  itens_visuais: z.array(z.object({
    rotulo: z.string().min(1).max(48),
    valor: z.number(),
    exibicao: z.string().min(1).max(32),
    cor: z.enum(['verde', 'vermelho', 'amarelo', 'azul']).default('azul'),
  })).min(2).max(7),
});
export type LongChapter = z.infer<typeof LongChapterSchema>;

export const GeminiLongScriptSchema = z.object({
  titulo_recomendado: z.string().min(8).max(95),
  titulos_alternativos: z.array(z.string().min(6).max(95)).min(3).max(6),
  capas_textos: z.array(z.string().min(2).max(32)).length(3),
  descricao_gancho: z.string().min(20).max(160),
  comentario_fixado: z.string().min(10).max(240),
  tags: z.array(z.string()).min(3).max(15),
  fontes_a_verificar: z.array(z.string()).default([]),
  capitulos: z.array(LongChapterSchema).min(4).max(14),
});
export type GeminiLongScript = z.infer<typeof GeminiLongScriptSchema>;

export function getGeminiKey(): string | null {
  const envKey = process.env.GEMINI_API_KEY?.trim();
  if (envKey && envKey.length >= 16) return envKey;
  const vault = createSecretVault();
  const stored = vault.get(VAULT_GEMINI_KEY)?.trim();
  return stored && stored.length >= 16 ? stored : null;
}

export function getGeminiStatus(allowExternalAi: boolean, model = 'gemini-2.5-flash') {
  const key = getGeminiKey();
  const source = process.env.GEMINI_API_KEY?.trim()
    ? 'env'
    : key
    ? 'vault'
    : 'none';
  return {
    configured: Boolean(key),
    source,
    enabled: Boolean(allowExternalAi && key),
    allowExternalAi: Boolean(allowExternalAi),
    model,
    backend: createSecretVault().backend,
  };
}

export function saveGeminiKeyToVault(rawKey: string): { ok: boolean; backend: string } {
  const key = rawKey.trim();
  if (key.length < 16 || key.length > 200) {
    throw new Error('Chave Gemini inválida (verifique se copiou a chave completa do Google AI Studio).');
  }
  const vault = createSecretVault();
  vault.set(VAULT_GEMINI_KEY, key);
  return { ok: true, backend: vault.backend };
}

export function clearGeminiKeyFromVault(): { ok: boolean } {
  const vault = createSecretVault();
  vault.delete(VAULT_GEMINI_KEY);
  return { ok: true };
}

const GEMINI_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    titulo_recomendado: { type: 'STRING' },
    titulos_alternativos: { type: 'ARRAY', items: { type: 'STRING' } },
    capas_textos: { type: 'ARRAY', items: { type: 'STRING' } },
    descricao_gancho: { type: 'STRING' },
    comentario_fixado: { type: 'STRING' },
    tags: { type: 'ARRAY', items: { type: 'STRING' } },
    fontes_a_verificar: { type: 'ARRAY', items: { type: 'STRING' } },
    capitulos: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          titulo: { type: 'STRING' },
          papel: { type: 'STRING', enum: ['gancho', 'contexto', 'loop_aberto', 'escalada', 'comparacao', 'payoff', 'aplicacao', 'proximo_loop'] },
          texto_falado: { type: 'STRING' },
          texto_tela: { type: 'STRING' },
          metrica_destaque: { type: 'STRING' },
          sub_destaque: { type: 'STRING' },
          visual_tipo: { type: 'STRING', enum: ['metric_hero', 'waterfall', 'comparison', 'timeline', 'checklist', 'map_flow'] },
          itens_visuais: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                rotulo: { type: 'STRING' },
                valor: { type: 'NUMBER' },
                exibicao: { type: 'STRING' },
                cor: { type: 'STRING', enum: ['verde', 'vermelho', 'amarelo', 'azul'] },
              },
              required: ['rotulo', 'valor', 'exibicao', 'cor'],
            },
          },
        },
        required: ['titulo', 'papel', 'texto_falado', 'texto_tela', 'metrica_destaque', 'sub_destaque', 'visual_tipo', 'itens_visuais'],
      },
    },
  },
  required: ['titulo_recomendado', 'titulos_alternativos', 'capas_textos', 'descricao_gancho', 'comentario_fixado', 'tags', 'fontes_a_verificar', 'capitulos'],
};

/**
 * Gera roteiro documental estruturado em capítulos usando a Gemini REST API oficial.
 * Estritamente opt-in: bloqueado se allow_external_ai=false, sem chave, ou acima do teto de orçamento.
 */
export async function generateLongFormWithGemini(
  db: DatabaseSync,
  params: {
    projectId: string;
    tema: string;
    perfil: PerfilId;
    targetMinutes: number;
    chapterCount: number;
    model?: string;
    allowExternalAi: boolean;
    ceilingCentavos: number;
    estimatedCostCentavos?: number;
  },
): Promise<{ script: GeminiLongScript; model: string; usageTokens: number }> {
  if (!params.allowExternalAi) {
    throw new Error('IA externa (Gemini API) está desativada. Ative allow_external_ai em Vozes & Config.');
  }
  const apiKey = getGeminiKey();
  if (!apiKey) {
    throw new Error('Chave Gemini API não configurada no cofre seguro nem em GEMINI_API_KEY.');
  }
  const model = (params.model || 'gemini-2.5-flash').replace(/[^a-zA-Z0-9._-]/g, '');
  // Estimativa conservadora para 1 chamada JSON (ex.: ~10–15 centavos BRL no Flash, 100 centavos no Pro)
  const estCentavos = params.estimatedCostCentavos ?? (model.includes('pro') ? 100 : 15);
  const dedupKey = `${params.projectId}:gemini:${hashObject({ tema: params.tema, perfil: params.perfil, model, mins: params.targetMinutes, ch: params.chapterCount }).slice(0, 16)}`;

  const reservation = reserveExternalBudget(db, {
    projectId: params.projectId,
    dedupKey,
    amountCentavos: estCentavos,
    ceilingCentavos: params.ceilingCentavos,
    reason: `Geração de roteiro longo Gemini (${model})`,
  });
  if (!reservation.allowed) {
    throw new Error(reservation.motivo || 'Orçamento externo bloqueou a chamada Gemini API.');
  }

  const wordsPerChapter = Math.max(95, Math.round((params.targetMinutes * 145) / params.chapterCount));
  const prompt = [
    'Você é um roteirista sênior de documentários de negócios, consumo e dinheiro em português do Brasil (PT-BR), focado em alta retenção honesta e monetização segura (ícone verde do YouTube).',
    `Tema: "${params.tema}"`,
    `Perfil editorial: "${params.perfil}"`,
    `Meta de duração: ${params.targetMinutes} minutos distribuídos em exatamente ${params.chapterCount} capítulos (~${wordsPerChapter} palavras faladas por capítulo).`,
    'Regras obrigatórias de copywriting (Three-Question Gate + Anti-IA):',
    '- ZERO clichês de IA: proibido "não é X, é Y", "mergulhe", "prepare-se", "segredo revelado", "neste vídeo vamos falar sobre", travessões em títulos ou exageros sem prova.',
    '- Títulos ≤ 62 caracteres, claros, específicos e com curiosidade honesta.',
    '- capas_textos: exatamente 3 frases curtas (2 a 4 palavras) que COMPLEMENTAM o título sem repeti-lo.',
    '- Gancho imediato nos primeiros 5 segundos (sem "olá pessoal").',
    '- Use exemplos numéricos coerentes em reais (R$) e sempre declare quando um exemplo for simulação hipotética.',
    '- Nunca dê conselho financeiro individual nem faça acusações criminais/difamação a empresas reais.',
    '- Varie visual_tipo entre metric_hero, waterfall, comparison, timeline, checklist e map_flow para cada capítulo ter um gráfico animado próprio.',
    '- itens_visuais deve ter de 2 a 6 itens reais coerentes com o texto falado daquele capítulo.',
    '- Em fontes_a_verificar, liste afirmações factuais que o editor humano deve confirmar antes de publicar.',
  ].join('\n');

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.65,
          responseMimeType: 'application/json',
          responseSchema: GEMINI_RESPONSE_SCHEMA,
        },
      }),
      signal: AbortSignal.timeout(90_000),
    });
    if (!res.ok) {
      const errTxt = redactSecrets(await res.text().catch(() => ''));
      if (reservation.reservationId) releaseReservation(db, reservation.reservationId);
      throw new Error(`Gemini API retornou HTTP ${res.status}: ${errTxt.slice(0, 220)}`);
    }
    const payload = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      usageMetadata?: { totalTokenCount?: number };
    };
    const jsonText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!jsonText) {
      if (reservation.reservationId) releaseReservation(db, reservation.reservationId);
      throw new Error('Gemini API respondeu sem conteúdo JSON.');
    }
    const parsed = GeminiLongScriptSchema.parse(JSON.parse(jsonText));
    const usageTokens = Number(payload.usageMetadata?.totalTokenCount || 0);
    if (reservation.reservationId) commitReservation(db, reservation.reservationId);
    recordCost(db, {
      projectId: params.projectId,
      escopo: 'episodio',
      referenciaId: params.projectId,
      categoria: 'servico_api',
      descricao: `Gemini API (${model}, ${usageTokens} tokens)`,
      estimadoCentavos: estCentavos,
      reservadoCentavos: estCentavos,
      realizadoCentavos: estCentavos,
      externoPago: estCentavos > 0,
      dedupKey: `${dedupKey}:cost`,
    });
    logAudit(db, 'gemini_api', 'long_script_generated', { model, usageTokens, capitulos: parsed.capitulos.length }, params.projectId);
    return { script: parsed, model, usageTokens };
  } catch (err) {
    if (reservation.reservationId) {
      try { releaseReservation(db, reservation.reservationId); } catch { /* ignore */ }
    }
    throw new Error(redactSecrets((err as Error).message));
  }
}

export async function pingGeminiApi(allowExternalAi: boolean, model = 'gemini-2.5-flash'): Promise<{ ok: boolean; model: string; resposta?: string; erro?: string }> {
  if (!allowExternalAi) {
    return { ok: false, model, erro: 'Ative allow_external_ai antes de testar a API externa.' };
  }
  const apiKey = getGeminiKey();
  if (!apiKey) {
    return { ok: false, model, erro: 'Nenhuma chave Gemini salva no cofre.' };
  }
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: [{ parts: [{ text: 'Responda apenas: OK' }] }],
        generationConfig: { maxOutputTokens: 8, temperature: 0 },
      }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      return { ok: false, model, erro: `HTTP ${res.status}: ${redactSecrets((await res.text()).slice(0, 140))}` };
    }
    const payload = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
    return { ok: true, model, resposta: (payload.candidates?.[0]?.content?.parts?.[0]?.text || 'OK').trim() };
  } catch (err) {
    return { ok: false, model, erro: redactSecrets((err as Error).message) };
  }
}
