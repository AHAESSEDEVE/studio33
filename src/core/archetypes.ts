import type { PerfilId } from './schemas.ts';

export type ArchetypeId =
  | 'vox_dossier'
  | 'kurzgesagt_pulse'
  | 'beast_kinetic'
  | 'magnates_noir'
  | 'blueprint_cad'
  | 'microdrama_hook';

export interface ArchetypeSpec {
  id: ArchetypeId;
  nome: string;
  inspiracao_estrutural: string;
  descricao: string;
  melhores_perfis: PerfilId[];
  voz_recomendada: 'pm_alex' | 'pf_dora' | 'pm_santa';
  velocidade_fala: number;
  intervalo_beat_s: number;
  orientacao_preferida: 'horizontal' | 'vertical' | 'ambas';
  paleta: {
    fundo: string;
    fundo2: string;
    superficie: string;
    primaria: string;
    acento: string;
    alerta: string;
    texto: string;
    suave: string;
    grade: string;
  };
  tipografia: string;
  estilo_fundo: 'paper_grid' | 'orbital_glow' | 'kinetic_slash' | 'obsidian_spot' | 'cad_blueprint' | 'vertical_stage';
  sfx_preset: {
    abertura: 'impact' | 'pop' | 'chime';
    transicao: 'whoosh' | 'tick' | 'pop';
    pre_payoff: 'riser';
    payoff: 'impact' | 'chime' | 'alert';
  };
  origem_padrao: string;
}

export const ARCHETYPE_CATALOG: ArchetypeSpec[] = [
  {
    id: 'beast_kinetic',
    nome: 'Choque & Payoff',
    inspiracao_estrutural: 'Ritmo ágil de retenção alta (cortes curtos, placar e payoff)',
    descricao: 'Números gigantes, barra de tensão animada, cortes a cada 3–4 s, legendas cinéticas e riser + impact na virada.',
    melhores_perfis: ['negocios', 'consumo'],
    voz_recomendada: 'pm_alex',
    velocidade_fala: 1.07,
    intervalo_beat_s: 3.5,
    orientacao_preferida: 'ambas',
    paleta: {
      fundo: '#090d16',
      fundo2: '#131d35',
      superficie: '#11192d',
      primaria: '#10b981',
      acento: '#facc15',
      alerta: '#ef4444',
      texto: '#f8fafc',
      suave: '#94a3b8',
      grade: 'rgba(250,204,21,0.06)',
    },
    tipografia: '"Lato", "Noto Sans", sans-serif',
    estilo_fundo: 'kinetic_slash',
    sfx_preset: { abertura: 'impact', transicao: 'pop', pre_payoff: 'riser', payoff: 'impact' },
    origem_padrao: 'Arquetipo original baseado em ritmo dente-de-serra (herk-edit-kit MIT / práticas abertas)',
  },
  {
    id: 'vox_dossier',
    nome: 'Dossiê Editorial',
    inspiracao_estrutural: 'Explicação documental em cartões de evidência e grifos',
    descricao: 'Grade de papel editorial, carimbos de checagem, marca-texto animado e comparações limpas lado a lado.',
    melhores_perfis: ['consumo', 'historia', 'misterios'],
    voz_recomendada: 'pm_alex',
    velocidade_fala: 1.03,
    intervalo_beat_s: 4.5,
    orientacao_preferida: 'horizontal',
    paleta: {
      fundo: '#15130f',
      fundo2: '#231f18',
      superficie: '#1d1a14',
      primaria: '#f59e0b',
      acento: '#38bdf8',
      alerta: '#e11d48',
      texto: '#faf8f2',
      suave: '#b6afa0',
      grade: 'rgba(245,158,11,0.07)',
    },
    tipografia: '"Lato", "Noto Sans", sans-serif',
    estilo_fundo: 'paper_grid',
    sfx_preset: { abertura: 'pop', transicao: 'whoosh', pre_payoff: 'riser', payoff: 'chime' },
    origem_padrao: 'Arquetipo original inspirado em vox-ai-motion-graphics-generator (MIT)',
  },
  {
    id: 'kurzgesagt_pulse',
    nome: 'Infográfico Cinético',
    inspiracao_estrutural: 'Ciência e economia visual com escala geométrica e cor',
    descricao: 'Gradientes vibrantes, nós orbitais em movimento, proporções comparáveis e transições fluídas.',
    melhores_perfis: ['ciencia', 'economia'],
    voz_recomendada: 'pm_alex',
    velocidade_fala: 1.04,
    intervalo_beat_s: 4.2,
    orientacao_preferida: 'horizontal',
    paleta: {
      fundo: '#071426',
      fundo2: '#132a52',
      superficie: '#0e203d',
      primaria: '#22d3ee',
      acento: '#fbbf24',
      alerta: '#f472b6',
      texto: '#f8fafc',
      suave: '#93c5fd',
      grade: 'rgba(34,211,238,0.07)',
    },
    tipografia: '"Lato", "Noto Sans", sans-serif',
    estilo_fundo: 'orbital_glow',
    sfx_preset: { abertura: 'chime', transicao: 'whoosh', pre_payoff: 'riser', payoff: 'chime' },
    origem_padrao: 'Arquetipo vetorial original offline (HyperFrames Apache-2.0)',
  },
  {
    id: 'magnates_noir',
    nome: 'Investigação & Contraste',
    inspiracao_estrutural: 'Narrativa de negócios e mistério em alto contraste dramático',
    descricao: 'Fundo obsidiana, foco dourado/carmesim, linha do tempo de decisões, voz grave e impacto grave na virada.',
    melhores_perfis: ['negocios', 'misterios', 'historia'],
    voz_recomendada: 'pm_santa',
    velocidade_fala: 1.01,
    intervalo_beat_s: 4.8,
    orientacao_preferida: 'horizontal',
    paleta: {
      fundo: '#080709',
      fundo2: '#1e1014',
      superficie: '#131015',
      primaria: '#eab308',
      acento: '#f97316',
      alerta: '#dc2626',
      texto: '#f8fafc',
      suave: '#a1a1aa',
      grade: 'rgba(234,179,8,0.05)',
    },
    tipografia: '"Lato", "FreeSerif", serif',
    estilo_fundo: 'obsidian_spot',
    sfx_preset: { abertura: 'impact', transicao: 'whoosh', pre_payoff: 'riser', payoff: 'impact' },
    origem_padrao: 'Arquetipo documental original em alto contraste (offline)',
  },
  {
    id: 'blueprint_cad',
    nome: 'Engenharia Blueprint',
    inspiracao_estrutural: 'Prancheta técnica com cotas, vetores e telemetria',
    descricao: 'Malha isométrica, dados monoespaçados, comparativo de limites e áudio preciso de ticks mecânicos.',
    melhores_perfis: ['engenharia', 'ciencia'],
    voz_recomendada: 'pm_alex',
    velocidade_fala: 1.04,
    intervalo_beat_s: 4.0,
    orientacao_preferida: 'horizontal',
    paleta: {
      fundo: '#07131e',
      fundo2: '#0f273c',
      superficie: '#0b1d2e',
      primaria: '#38bdf8',
      acento: '#fb923c',
      alerta: '#f43f5e',
      texto: '#f1f5f9',
      suave: '#7dd3fc',
      grade: 'rgba(56,189,248,0.10)',
    },
    tipografia: '"DejaVu Sans Mono", "Lato", monospace',
    estilo_fundo: 'cad_blueprint',
    sfx_preset: { abertura: 'pop', transicao: 'tick', pre_payoff: 'riser', payoff: 'impact' },
    origem_padrao: 'Arquetipo técnico original em SVG/Canvas determinístico',
  },
  {
    id: 'microdrama_hook',
    nome: 'Gancho Vertical 9:16',
    inspiracao_estrutural: 'Ficção curta e ganchos mobile com tensão progressiva',
    descricao: 'Formato vertical seguro para Shorts/Reels, contagem de cena, legendas grandes cinéticas e voz feminina expressiva.',
    melhores_perfis: ['microdrama'],
    voz_recomendada: 'pf_dora',
    velocidade_fala: 1.06,
    intervalo_beat_s: 3.2,
    orientacao_preferida: 'vertical',
    paleta: {
      fundo: '#120a1f',
      fundo2: '#2a1242',
      superficie: '#1a102b',
      primaria: '#f472b6',
      acento: '#fde047',
      alerta: '#fb7185',
      texto: '#fdf4ff',
      suave: '#c4b5fd',
      grade: 'rgba(244,114,182,0.08)',
    },
    tipografia: '"Lato", "Noto Sans", sans-serif',
    estilo_fundo: 'vertical_stage',
    sfx_preset: { abertura: 'impact', transicao: 'whoosh', pre_payoff: 'riser', payoff: 'alert' },
    origem_padrao: 'Arquetipo original de ficção vertical em zona segura 9:16',
  },
];

export function getArchetypeById(id: string): ArchetypeSpec {
  return ARCHETYPE_CATALOG.find((a) => a.id === id) ?? ARCHETYPE_CATALOG[0]!;
}

export function pickSmartArchetype(
  perfil: PerfilId,
  tema = '',
  requested: ArchetypeId | 'auto' = 'auto',
  orientacao?: 'horizontal' | 'vertical',
): ArchetypeSpec {
  if (requested && requested !== 'auto') {
    return getArchetypeById(requested);
  }
  const t = tema.toLowerCase();
  if (perfil === 'microdrama') return getArchetypeById('microdrama_hook');
  if (orientacao === 'vertical' && (perfil === 'consumo' || perfil === 'negocios')) {
    return getArchetypeById('beast_kinetic');
  }
  if (/fraude|golpe|mister|ocult|sumiu|crime|investig|desaparec/.test(t)) {
    return getArchetypeById('magnates_noir');
  }
  if (/roda|motor|ponte|engrenag|aviao|avião|fresta|caixa|van|maquin|máquin|3d/.test(t)) {
    return getArchetypeById('blueprint_cad');
  }
  if (/r\$|lucro|preju|preço|preco|fatur|desconto|dinheiro|anuncio|anúncio|estoque|juros/.test(t)) {
    return perfil === 'economia' ? getArchetypeById('kurzgesagt_pulse') : getArchetypeById('beast_kinetic');
  }
  const map: Record<PerfilId, ArchetypeId> = {
    consumo: 'vox_dossier',
    ciencia: 'kurzgesagt_pulse',
    negocios: 'beast_kinetic',
    engenharia: 'blueprint_cad',
    economia: 'kurzgesagt_pulse',
    historia: 'vox_dossier',
    misterios: 'magnates_noir',
    microdrama: 'microdrama_hook',
  };
  return getArchetypeById(map[perfil] || 'beast_kinetic');
}
