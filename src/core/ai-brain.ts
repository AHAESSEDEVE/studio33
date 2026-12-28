import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import type { AppConfig, PerfilId } from './schemas.ts';
import { generateLongFormWithGemini, getGeminiKey, type GeminiLongScript, GeminiLongScriptSchema } from './gemini.ts';
import { callOpen33Json, getOpen33Key } from './open33.ts';
import { sanitizeExternalText } from './rights.ts';

export type ActiveAiProvider = 'open33' | 'gemini' | 'offline';

export function resolveActiveAiProvider(cfg: AppConfig, prefer?: 'open33' | 'gemini' | 'auto' | 'offline'): ActiveAiProvider {
  if (!cfg.allow_external_ai || prefer === 'offline' || cfg.ai_provider === 'offline') return 'offline';
  const mode = prefer || cfg.ai_provider || 'open33';
  const hasO33 = Boolean(getOpen33Key());
  const hasGem = Boolean(getGeminiKey());
  if (mode === 'open33') return hasO33 ? 'open33' : hasGem ? 'gemini' : 'offline';
  if (mode === 'gemini') return hasGem ? 'gemini' : hasO33 ? 'open33' : 'offline';
  return hasO33 ? 'open33' : hasGem ? 'gemini' : 'offline';
}

export const SmartShortScriptSchema = z.object({
  titulo_recomendado: z.string().min(8).max(95),
  capas_textos: z.array(z.string().min(2).max(28)).length(3),
  descricao_gancho: z.string().min(15).max(180),
  comentario_fixado: z.string().min(8).max(240),
  cenas: z.array(z.object({
    papel: z.enum(['gancho', 'loop_aberto', 'escalada', 'payoff', 'proximo_loop']),
    funcao: z.string().min(3).max(80),
    fala: z.string().min(16).max(480),
    tela: z.string().min(2).max(52),
    metrica: z.string().min(1).max(24),
    sub: z.string().min(2).max(70),
    pct: z.number().min(5).max(100),
  })).length(5),
});
export type SmartShortScript = z.infer<typeof SmartShortScriptSchema>;

export const CopyEnhanceSchema = z.object({
  titulo_recomendado: z.string().min(8).max(95),
  titulos_opcoes: z.array(z.object({
    formula: z.string().min(2).max(40),
    texto: z.string().min(8).max(90),
    thumb_par: z.string().min(2).max(28),
  })).min(4).max(6),
  capas_textos: z.array(z.string().min(2).max(28)).length(3),
  descricao_gancho: z.string().min(15).max(180),
  comentario_fixado: z.string().min(8).max(240),
  tags: z.array(z.string()).min(3).max(12),
});
export type CopyEnhanceResult = z.infer<typeof CopyEnhanceSchema>;

const SYSTEM_ROTEIRISTA = [
  'Você é roteirista e estrategista chefe de canais dark em PT-BR (negócios, economia, consumo, ciência e tecnologia) com foco em retenção honesta e monetização segura (ícone verde do YouTube).',
  'PROIBIDO clichês de IA: "não é X, é Y", "mergulhe", "prepare-se", "segredo revelado", "neste vídeo vamos falar sobre", travessões em títulos ou exageros sem base.',
  'Títulos ≤ 62 caracteres, específicos, com curiosidade real e zero difamação ou conselho financeiro individual.',
  'Quando usar números de exemplo, deixe claro que é simulação ilustrativa.',
  'Responda EXCLUSIVAMENTE com JSON válido.',
].join('\n');

export async function generateLongFormWithAI(
  db: DatabaseSync,
  cfg: AppConfig,
  params: { projectId: string; tema: string; perfil: PerfilId; targetMinutes: number; chapterCount: number },
): Promise<{ script: GeminiLongScript; provider: 'open33' | 'gemini'; model: string; tokens: number }> {
  const provider = resolveActiveAiProvider(cfg);
  const wordsPerChapter = Math.max(95, Math.round((params.targetMinutes * 145) / params.chapterCount));
  const ceiling = Math.round(cfg.paid_budget_brl * 100);

  if (provider === 'open33') {
    const prompt = [
      `Tema: "${params.tema}"`,
      `Perfil: "${params.perfil}" | Meta: ${params.targetMinutes} min em exatamente ${params.chapterCount} capítulos (~${wordsPerChapter} palavras faladas por capítulo).`,
      'Varie visual_tipo entre: metric_hero, waterfall, comparison, timeline, checklist, map_flow.',
      'Retorne JSON com: titulo_recomendado, titulos_alternativos (4), capas_textos (3 frases curtas 2-4 palavras), descricao_gancho, comentario_fixado, tags (6-12), fontes_a_verificar (lista de fatos a confirmar), capitulos (cada um com titulo, papel [gancho|contexto|loop_aberto|escalada|comparacao|payoff|aplicacao|proximo_loop], texto_falado, texto_tela, metrica_destaque, sub_destaque, visual_tipo, itens_visuais [{rotulo, valor, exibicao, cor [verde|vermelho|amarelo|azul]}]).',
    ].join('\n');
    const r = await callOpen33Json({
      db,
      projectId: params.projectId,
      baseUrl: cfg.open33_base_url,
      model: cfg.open33_model,
      ceilingCentavos: ceiling,
      estimatedCostCentavos: Math.min(Math.round(cfg.open33_max_cost_brl_per_ep * 100), 15),
      reason: `Roteiro longo Open33 (${cfg.open33_model})`,
      maxTokens: 6000,
      messages: [
        { role: 'system', content: SYSTEM_ROTEIRISTA },
        { role: 'user', content: prompt },
      ],
      schema: GeminiLongScriptSchema,
    });
    return { script: r.data, provider: 'open33', model: r.model, tokens: r.tokens };
  }

  if (provider === 'gemini') {
    const g = await generateLongFormWithGemini(db, {
      projectId: params.projectId,
      tema: params.tema,
      perfil: params.perfil,
      targetMinutes: params.targetMinutes,
      chapterCount: params.chapterCount,
      model: cfg.gemini_model,
      allowExternalAi: cfg.allow_external_ai,
      ceilingCentavos: ceiling,
      estimatedCostCentavos: Math.min(Math.round(cfg.gemini_max_cost_brl_per_ep * 100), cfg.gemini_model.includes('pro') ? 100 : 15),
    });
    return { script: g.script, provider: 'gemini', model: g.model, tokens: g.usageTokens };
  }

  throw new Error('Nenhum provedor de IA externo ativo (salve OPEN33_API_KEY ou GEMINI_API_KEY, ative allow_external_ai e ajuste paid_budget_brl > 0).');
}

export async function generateSmartShortWithAI(
  db: DatabaseSync,
  cfg: AppConfig,
  params: { projectId: string; tema: string; perfil: PerfilId },
): Promise<{ script: SmartShortScript; provider: 'open33' | 'gemini'; model: string; tokens: number } | null> {
  const provider = resolveActiveAiProvider(cfg);
  if (provider === 'offline') return null;
  const ceiling = Math.round(cfg.paid_budget_brl * 100);
  const prompt = [
    `Crie um roteiro curto viral de 5 beats (35–50s) sobre: "${params.tema}" (perfil: ${params.perfil}).`,
    'Os 5 papéis em ordem exata: gancho, loop_aberto, escalada, payoff, proximo_loop.',
    'Cada fala deve soar humana e natural (sem "olá pessoal"), 22 a 38 palavras por beat.',
    'JSON esperado: { titulo_recomendado, capas_textos: [3 curtas], descricao_gancho, comentario_fixado, cenas: [{ papel, funcao, fala, tela, metrica, sub, pct }] }',
  ].join('\n');

  try {
    if (provider === 'open33') {
      const r = await callOpen33Json({
        db,
        projectId: params.projectId,
        baseUrl: cfg.open33_base_url,
        model: cfg.open33_model,
        ceilingCentavos: ceiling,
        estimatedCostCentavos: 6,
        reason: `Roteiro curto Open33 (${cfg.open33_model})`,
        maxTokens: 2048,
        messages: [
          { role: 'system', content: SYSTEM_ROTEIRISTA },
          { role: 'user', content: prompt },
        ],
        schema: SmartShortScriptSchema,
      });
      return { script: r.data, provider: 'open33', model: r.model, tokens: r.tokens };
    }
    const apiKey = getGeminiKey();
    if (!apiKey) return null;
    const model = cfg.gemini_model.replace(/[^a-zA-Z0-9._-]/g, '');
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `${SYSTEM_ROTEIRISTA}\n\n${prompt}` }] }],
        generationConfig: { temperature: 0.65, responseMimeType: 'application/json' },
      }),
      signal: AbortSignal.timeout(45_000),
    });
    if (!res.ok) return null;
    const p = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>; usageMetadata?: { totalTokenCount?: number } };
    const txt = p.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!txt) return null;
    return { script: SmartShortScriptSchema.parse(JSON.parse(txt)), provider: 'gemini', model, tokens: Number(p.usageMetadata?.totalTokenCount || 0) };
  } catch {
    return null;
  }
}

export async function enhanceCopywritingWithAI(
  db: DatabaseSync,
  cfg: AppConfig,
  params: { projectId: string; tema: string; perfil: PerfilId },
): Promise<{ data: CopyEnhanceResult; provider: 'open33' | 'gemini'; model: string } | null> {
  const provider = resolveActiveAiProvider(cfg);
  if (provider === 'offline') return null;
  const prompt = [
    `Gere um pacote de copywriting de altíssimo CTR para YouTube Brasil sobre: "${sanitizeExternalText(params.tema).cleanText}" (perfil: ${params.perfil}).`,
    'Regras: 6 títulos únicos (≤ 60 chars, fórmulas diferentes, zero clichês/travessões), 3 textos curtos de capa (2–4 palavras) que COMPLEMENTEM sem repetir o título, gancho de descrição (≤ 155 chars), comentário fixado que gere debate e até 10 tags.',
    'JSON: { titulo_recomendado, titulos_opcoes: [{ formula, texto, thumb_par }], capas_textos: [3], descricao_gancho, comentario_fixado, tags: [] }',
  ].join('\n');

  try {
    if (provider === 'open33') {
      const r = await callOpen33Json({
        db,
        projectId: params.projectId,
        baseUrl: cfg.open33_base_url,
        model: cfg.open33_model,
        ceilingCentavos: Math.round(cfg.paid_budget_brl * 100),
        estimatedCostCentavos: 4,
        reason: 'Refino Copy CTR Open33',
        maxTokens: 1500,
        messages: [
          { role: 'system', content: SYSTEM_ROTEIRISTA },
          { role: 'user', content: prompt },
        ],
        schema: CopyEnhanceSchema,
      });
      return { data: r.data, provider: 'open33', model: r.model };
    }
    return null;
  } catch {
    return null;
  }
}
