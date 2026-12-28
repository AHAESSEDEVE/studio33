import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import {
  type AppConfig,
  type CanalReferencia,
  CanalReferenciaSchema,
  ConfigSchema,
  type Perfil,
  PerfilSchema,
} from './schemas.ts';
import { CONFIG_DIR, DATA_DIR, ensureRuntimeDirs } from './paths.ts';
import { writeJsonAtomic } from './crypto.ts';

const PERFIL_VISUAL_DEFAULTS: Record<string, Partial<Perfil>> = {
  consumo: {
    publico: 'Compradores brasileiros que comparam ofertas e querem evitar armadilhas de preço.',
    proposta_valor: 'Comparação documentada com preço por unidade e prova explícita.',
    linguagem: 'Direta, cética e didática.',
    tipografia: 'Lato / Noto Sans',
    paleta: { fundo: '#10161d', superficie: '#18222d', primaria: '#22c55e', acento: '#f59e0b', alerta: '#ef4444', texto: '#f8fafc', suave: '#94a3b8' },
    locutor: 'pt-BR-ThalitaMultilingualNeural (Edge Neural) / ElevenLabs / Cartesia',
    ritmo_edicao: 'Cortes de 4–7 s, tela dividida e etiquetas de preço.',
    frequencia_semanal: 1,
    teto_custo_centavos: 0,
    orientacao: 'horizontal',
  },
  ciencia: {
    publico: 'Curiosos por física, computação, imagem e fenômenos mensuráveis.',
    proposta_valor: 'Separação clara entre medição, cálculo e simulação visual.',
    linguagem: 'Precisa, entusiasmada sem exageros.',
    tipografia: 'Lato / DejaVu Sans Mono',
    paleta: { fundo: '#0b1220', superficie: '#142038', primaria: '#38bdf8', acento: '#a78bfa', alerta: '#fb7185', texto: '#f1f5f9', suave: '#94a3b8' },
    locutor: 'pt-BR-ThalitaMultilingualNeural (Edge Neural) / ElevenLabs / Cartesia',
    ritmo_edicao: 'Macro → controle → gráfico progressivo.',
    frequencia_semanal: 1,
    teto_custo_centavos: 0,
    orientacao: 'horizontal',
  },
  negocios: {
    publico: 'Pequenos lojistas, criadores e leitores interessados em finanças de negócios.',
    proposta_valor: 'Contas reconciliadas em centavos inteiros mostrando custos ocultos.',
    linguagem: 'Conversacional, objetiva, em primeira pessoa do plural.',
    tipografia: 'Lato / DejaVu Sans Mono',
    paleta: { fundo: '#0f172a', superficie: '#1e293b', primaria: '#10b981', acento: '#f59e0b', alerta: '#ef4444', texto: '#f8fafc', suave: '#94a3b8' },
    locutor: 'pt-BR-ThalitaMultilingualNeural (Edge Neural) / ElevenLabs / Cartesia',
    ritmo_edicao: 'Recibo animado + régua de custo + pausas antes de revelações.',
    frequencia_semanal: 1,
    teto_custo_centavos: 0,
    orientacao: 'horizontal',
  },
  engenharia: {
    publico: 'Entusiastas de mecânica, logística, fabricação e design técnico.',
    proposta_valor: 'Modelos 3D conceituais em escala com cortes técnicos e limites claros.',
    linguagem: 'Analítica e visual.',
    tipografia: 'DejaVu Sans Mono / Lato',
    paleta: { fundo: '#0c1318', superficie: '#17232c', primaria: '#f97316', acento: '#38bdf8', alerta: '#ef4444', texto: '#f8fafc', suave: '#94a3b8' },
    locutor: 'pt-BR-ThalitaMultilingualNeural (Edge Neural) / ElevenLabs / Cartesia',
    ritmo_edicao: 'Planos de câmera contínua e cotas técnicas.',
    frequencia_semanal: 1,
    teto_custo_centavos: 0,
    orientacao: 'horizontal',
  },
  economia: {
    publico: 'Pessoas que querem entender incentivos, preços e oferta/demanda sem jargão.',
    proposta_valor: 'Modelos simplificados animados separados dos dados reais.',
    linguagem: 'Acessível, narrativa com personagem original.',
    tipografia: 'Noto Sans / Lato',
    paleta: { fundo: '#14171f', superficie: '#1f2533', primaria: '#eab308', acento: '#2dd4bf', alerta: '#f43f5e', texto: '#fafaf9', suave: '#a8a29e' },
    locutor: 'pt-BR-ThalitaMultilingualNeural (Edge Neural) / ElevenLabs / Cartesia',
    ritmo_edicao: 'Animação de cidade própria e contadores de estoque.',
    frequencia_semanal: 1,
    teto_custo_centavos: 0,
    orientacao: 'horizontal',
  },
  historia: {
    publico: 'Interessados em logística histórica, economia e geopolítica com rigor documental.',
    proposta_valor: 'Mapas datados próprios e múltiplas fontes com incertezas declaradas.',
    linguagem: 'Documental, equilibrada, sem sensacionalismo.',
    tipografia: 'FreeSerif / Lato',
    paleta: { fundo: '#171310', superficie: '#261f1a', primaria: '#d97706', acento: '#60a5fa', alerta: '#dc2626', texto: '#fef3c7', suave: '#a8a29e' },
    locutor: 'pt-BR-ThalitaMultilingualNeural (Edge Neural) / ElevenLabs / Cartesia',
    ritmo_edicao: 'Cartografia animada, datas e linhas do tempo.',
    frequencia_semanal: 1,
    teto_custo_centavos: 0,
    orientacao: 'horizontal',
  },
  misterios: {
    publico: 'Audiência curiosa por tecnologia, arquivos digitais e investigações técnicas.',
    proposta_valor: 'Pistas com procedência e hipóteses separadas sem acusar inocentes.',
    linguagem: 'Investigativa, calma e transparente sobre dúvidas residuais.',
    tipografia: 'DejaVu Sans Mono / Noto Sans',
    paleta: { fundo: '#0b0e14', superficie: '#151b26', primaria: '#818cf8', acento: '#22d3ee', alerta: '#f43f5e', texto: '#e2e8f0', suave: '#94a3b8' },
    locutor: 'pt-BR-ThalitaMultilingualNeural (Edge Neural) / ElevenLabs / Cartesia',
    ritmo_edicao: 'Diagramas de fluxo, metadados anonimizados e quadros de evidência.',
    frequencia_semanal: 1,
    teto_custo_centavos: 0,
    orientacao: 'horizontal',
  },
  microdrama: {
    publico: 'Público mobile de ficção curta vertical com gancho imediato.',
    proposta_valor: 'Micro-histórias originais rotuladas como ficção com desfecho parcial por episódio.',
    linguagem: 'Cinematográfica, ritmo rápido em 9:16.',
    tipografia: 'Lato / Noto Sans',
    paleta: { fundo: '#120d1d', superficie: '#221836', primaria: '#f472b6', acento: '#fbbf24', alerta: '#fb7185', texto: '#fdf4ff', suave: '#c4b5fd' },
    locutor: 'pt-BR-ThalitaMultilingualNeural (Edge Neural) / ElevenLabs / Cartesia',
    ritmo_edicao: 'Planos verticais de 3–5 s, legendas na zona segura.',
    frequencia_semanal: 1,
    teto_custo_centavos: 0,
    orientacao: 'vertical',
  },
};

export function loadConfig(): AppConfig {
  const raw = JSON.parse(readFileSync(join(CONFIG_DIR, 'padrao.json'), 'utf8'));
  const overridePath = join(DATA_DIR, 'config-overrides.json');
  const overrides = existsSync(overridePath)
    ? JSON.parse(readFileSync(overridePath, 'utf8'))
    : {};
  const merged = { ...raw, ...overrides, real_credentials_in_repo: false };
  return ConfigSchema.parse(merged);
}

export function saveConfigOverrides(patch: Partial<AppConfig>): AppConfig {
  ensureRuntimeDirs();
  const current = loadConfig();
  const next = ConfigSchema.parse({ ...current, ...patch, real_credentials_in_repo: false });
  // Preserva config/padrao.json original do kit; grava alterações do operador em dados/config-overrides.json
  writeJsonAtomic(join(DATA_DIR, 'config-overrides.json'), next);
  return next;
}

export function loadPerfis(): Perfil[] {
  const raw = JSON.parse(readFileSync(join(CONFIG_DIR, 'perfis.json'), 'utf8')) as Record<string, unknown>[];
  const overridePath = join(DATA_DIR, 'perfis-overrides.json');
  const overrides: Record<string, Partial<Perfil>> = existsSync(overridePath)
    ? JSON.parse(readFileSync(overridePath, 'utf8'))
    : {};
  return z.array(PerfilSchema).parse(
    raw.map((p) => {
      const id = String(p.id);
      return {
        ...PERFIL_VISUAL_DEFAULTS[id],
        ...p,
        ...(overrides[id] || {}),
      };
    }),
  );
}

export function getPerfilById(id: string): Perfil {
  const perfil = loadPerfis().find((p) => p.id === id);
  if (!perfil) throw new Error(`Perfil editorial desconhecido: "${id}".`);
  return perfil;
}

export function savePerfilOverride(id: string, patch: Partial<Perfil>): Perfil {
  ensureRuntimeDirs();
  const existing = getPerfilById(id);
  const overridePath = join(DATA_DIR, 'perfis-overrides.json');
  const overrides: Record<string, Partial<Perfil>> = existsSync(overridePath)
    ? JSON.parse(readFileSync(overridePath, 'utf8'))
    : {};
  const updated = PerfilSchema.parse({ ...existing, ...patch, id: existing.id });
  overrides[existing.id] = { ...(overrides[existing.id] || {}), ...patch };
  writeJsonAtomic(overridePath, overrides);
  return updated;
}

export function loadCanaisReferencia(): CanalReferencia[] {
  const raw = JSON.parse(readFileSync(join(CONFIG_DIR, 'canais.json'), 'utf8'));
  return z.array(CanalReferenciaSchema).parse(raw);
}

export function assertNotReferenceChannel(channelIdOrUrl: string): void {
  const refs = loadCanaisReferencia();
  const needle = channelIdOrUrl.trim().toLowerCase();
  for (const r of refs) {
    const ucMatch = r.url.match(/channel\/(UC[A-Za-z0-9_-]{22})/);
    const ucId = ucMatch?.[1]?.toLowerCase() ?? '';
    if (needle === r.id.toLowerCase() || needle === r.url.toLowerCase() || (ucId && needle === ucId)) {
      throw new Error(`Bloqueado: "${r.nome}" é um canal de referência editorial e NUNCA pode ser usado como destino de upload ou fonte de download.`);
    }
  }
}
