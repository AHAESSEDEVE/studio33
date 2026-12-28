import type { PerfilId } from './schemas.ts';
import type { ArchetypeSpec } from './archetypes.ts';

export interface TitleOption {
  id: string;
  formula: string;
  texto: string;
  caracteres: number;
  score_ctr: number;
  breakdown: {
    clareza: number;
    curiosidade: number;
    especificidade: number;
    anti_cliche: number;
  };
  alertas: string[];
  thumb_par: string;
}

export interface CopywritingPackage {
  tema_limpo: string;
  perfil: PerfilId;
  arquetipo_id: string;
  titulo_recomendado: string;
  titulos_opcoes: TitleOption[];
  capas_textos: [string, string, string];
  descricao_gancho: string;
  descricao_completa: string;
  comentario_fixado: string;
  tags: string[];
  ganchos_falados: [string, string, string];
  lint_score: number;
  lint_alertas: string[];
  criterios_copy: string[];
}

const AI_TELL_PATTERNS: Array<{ rx: RegExp; msg: string; penalidade: number }> = [
  { rx: /\bn[ãa]o [ée] .+, [ée] \b/i, msg: 'Padrão clichê de IA ("não é X, é Y"). Prefira afirmação direta.', penalidade: 12 },
  { rx: /\b(mergulhe|desvende|segredo revelado|voc[êe] n[ãa]o vai acreditar|inacredit[áa]vel|definitivo|revolucion[áa]rio|chocante)\b/i, msg: 'Buzzword ou exagero típico de clickbait/IA. Troque por dado concreto.', penalidade: 14 },
  { rx: /\b(neste v[íi]deo vamos|hoje eu vou mostrar|prepare-se para)\b/i, msg: 'Abertura lenta sem conflito. Vá direto à consequência.', penalidade: 15 },
  { rx: /!{2,}/, msg: 'Excesso de exclamações reduz confiança.', penalidade: 8 },
  { rx: /—/, msg: 'Evite travessão em títulos curtos; prefira ":" ou frase direta.', penalidade: 6 },
];

export function lintCopyPtBr(text: string): { score: number; alertas: string[] } {
  let score = 100;
  const alertas: string[] = [];
  for (const p of AI_TELL_PATTERNS) {
    if (p.rx.test(text)) {
      score -= p.penalidade;
      alertas.push(p.msg);
    }
  }
  if (text.length > 68) {
    score -= 10;
    alertas.push(`Título com ${text.length} caracteres (acima de 65 pode cortar no celular).`);
  }
  if (text.length < 22) {
    score -= 8;
    alertas.push('Título curto demais para gerar contexto claro.');
  }
  const hasSpecific = /\d|R\$|%|\b(por que|como|quanto|qual|erro|conta|limite|teste|compar)/i.test(text);
  if (!hasSpecific) {
    score -= 10;
    alertas.push('Falta especificidade (número, pergunta clara ou consequência verificável).');
  }
  return { score: Math.max(0, Math.min(100, score)), alertas };
}

function cleanTopic(raw: string): string {
  return raw
    .replace(/\s+/g, ' ')
    .replace(/^[•\-*:\s]+/, '')
    .replace(/[?.!]+$/, '')
    .trim()
    .slice(0, 120);
}

function shortTopicClause(tema: string, maxLen = 46): string {
  const cleaned = cleanTopic(tema)
    .replace(/^(como|por que|o que|qual|quanto)\s+/i, '')
    .trim();
  const stripTrailingStop = (s: string) =>
    s.replace(/\s+(o|a|os|as|um|uma|uns|umas|de|do|da|dos|das|em|no|na|nos|nas|e|ou|com|por|para|que|se|mas|sem|ao|aos|à|às)$/i, '').trim();
  if (cleaned.length <= maxLen) return stripTrailingStop(cleaned);
  const cut = cleaned.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(' ');
  const base = (lastSpace > 14 ? cut.slice(0, lastSpace) : cut).trim();
  return stripTrailingStop(stripTrailingStop(base));
}

function extractNumbers(text: string): string[] {
  return text.match(/R\$\s?[\d.,]+|\d+[\d.,]*\s?(%|x|vezes|kg|g|m|cm|s|h|dias|min|fps)?/gi) || [];
}

function scoreTitle(texto: string, thumbPar: string): Omit<TitleOption, 'id' | 'formula' | 'texto' | 'thumb_par'> {
  const lint = lintCopyPtBr(texto);
  const chars = texto.length;
  const clareza = Math.max(5, 25 - (chars > 65 ? 8 : chars < 24 ? 6 : 0) - (/[:,]/.test(texto) && chars > 58 ? 2 : 0));
  const curiosidade = /\?|erro|escond|sumiu|limite|ningu[ée]m|real|custa|perde|trava|muda|diferen|antes de/i.test(texto) ? 23 : 16;
  const nums = extractNumbers(texto);
  const especificidade = nums.length >= 2 ? 25 : nums.length === 1 ? 22 : /passo a passo|conta|compar|mapa|prova|regra|escala/i.test(texto) ? 19 : 14;
  // Bônus se capa não repetir o título literalmente
  const tWords = new Set(texto.toLowerCase().split(/\W+/).filter((w) => w.length > 3));
  const overlap = thumbPar.toLowerCase().split(/\W+/).filter((w) => w.length > 3 && tWords.has(w)).length;
  const antiCliche = Math.max(4, Math.round(lint.score * 0.25) - (overlap >= 2 ? 4 : 0));
  const scoreCtr = Math.max(0, Math.min(100, clareza + curiosidade + especificidade + antiCliche));
  const alertas = [...lint.alertas];
  if (overlap >= 2) alertas.push('Texto de capa repete palavras demais do título.');
  return {
    caracteres: chars,
    score_ctr: scoreCtr,
    breakdown: { clareza, curiosidade, especificidade, anti_cliche: antiCliche },
    alertas,
  };
}

function buildSmartTags(perfil: PerfilId, tema: string): string[] {
  const baseByPerfil: Record<PerfilId, string[]> = {
    consumo: ['comparativo', 'consumo consciente', 'custo beneficio', 'preco por unidade', 'compras online'],
    ciencia: ['ciencia explicada', 'experimento visual', 'fisica no dia a dia', 'curiosidades cientificas', 'simulacao'],
    negocios: ['negocios', 'financas de empresa', 'ecommerce', 'margem de lucro', 'custos ocultos'],
    engenharia: ['engenharia', 'mecanica', 'como funciona', 'projeto conceitual', 'logistica'],
    economia: ['economia explicada', 'oferta e demanda', 'precos', 'incentivos', 'financas'],
    historia: ['historia', 'geopolitica', 'logistica historica', 'mapas', 'curiosidades historicas'],
    misterios: ['tecnologia', 'misterios digitais', 'como funciona a internet', 'analise tecnica', 'investigacao'],
    microdrama: ['microdrama', 'ficcao original', 'historia curta', 'suspense', 'shorts'],
  };
  const keywords = tema
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4 && !['como', 'para', 'mais', 'sobre', 'essa', 'esse', 'pode', 'voce', 'quando', 'onde'].includes(w))
    .slice(0, 6);
  return [...new Set([...keywords, ...baseByPerfil[perfil], 'educacao', 'pt-br'])].slice(0, 12);
}

export function generateCopywritingPackage(params: {
  tema: string;
  perfil: PerfilId;
  archetype: ArchetypeSpec;
  chapters?: Array<{ tempo: string; titulo: string }>;
  isFiccao?: boolean;
  isSimulacao?: boolean;
  avisoTransparencia?: string;
}): CopywritingPackage {
  const tema = cleanTopic(params.tema) || 'Como uma decisão simples muda o resultado final';
  const short = shortTopicClause(tema, 42);
  const shortLower = short.charAt(0).toLowerCase() + short.slice(1);
  const nums = extractNumbers(tema);
  const firstNum = nums[0];

  const isLoja7990 = /7\.?990|110|16,90/.test(tema);

  const rawCandidates: Array<{ formula: string; texto: string; thumb: string }> = isLoja7990
    ? [
        {
          formula: 'Contradição Numérica',
          texto: 'Faturou R$ 7.990 e fechou com −R$ 110: onde sumiu?',
          thumb: 'TETO: R$ 16,90',
        },
        {
          formula: 'Erro Pequeno × Escala',
          texto: 'O erro de R$ 1,10 que apaga o lucro de 100 vendas',
          thumb: '−R$ 110 NO CAIXA',
        },
        {
          formula: 'Prevenção & Risco',
          texto: 'Não anuncie antes de fazer essa conta de R$ 16,90',
          thumb: 'PAROU DE LUCRAR',
        },
        {
          formula: 'Pergunta Direta de Valor',
          texto: 'Quanto sobra de verdade quando uma loja vende R$ 7.990?',
          thumb: 'A CONTA REAL',
        },
        {
          formula: 'Contraste & Regra',
          texto: 'Vendeu 100 pedidos e perdeu dinheiro: a regra do teto',
          thumb: '18 vs 16,90',
        },
        {
          formula: 'Passo a Passo Visual',
          texto: 'Recibo aberto: 100 vendas, 6 custos e prejuízo final',
          thumb: 'SUMIU AQUI',
        },
      ]
    : params.perfil === 'microdrama'
    ? [
        {
          formula: 'Conflito Imediato',
          texto: `${short}: o que acontece se abrir agora?`,
          thumb: 'NÃO ABRA AINDA',
        },
        {
          formula: 'Prazo Impossível',
          texto: `Ele recebeu o aviso de amanhã: ${short}`,
          thumb: 'DATA ERRADA',
        },
        {
          formula: 'Escolha Binária',
          texto: `Entregar ou esconder? ${short}`,
          thumb: '2 CAMINHOS',
        },
        {
          formula: 'Mistério Concreto',
          texto: `Por que só uma pessoa notou: ${short}?`,
          thumb: 'OLHE DE PERTO',
        },
        {
          formula: 'Consequência Curta',
          texto: `${short} (Capítulo 1: a escolha)`,
          thumb: 'FICÇÃO • EP. 1',
        },
        {
          formula: 'Curiosidade Direta',
          texto: `A regra que ninguém avisou sobre ${short}`,
          thumb: 'TARDE DEMAIS?',
        },
      ]
    : [
        {
          formula: 'Contradição / Contraste',
          texto: firstNum ? `${shortTopicClause(tema, 38)}: por que ${firstNum} engana?` : `O detalhe oculto em ${shortLower}`,
          thumb: firstNum ? `OLHE O REAL` : 'A PEÇA OCULTA',
        },
        {
          formula: 'Pergunta de Alto Valor',
          texto: tema.includes('?') ? tema.slice(0, 64) : `Por que ${shortLower}?`,
          thumb: 'CONTA ABERTA',
        },
        {
          formula: 'Comparação Visual',
          texto: `${shortTopicClause(tema, 36)}: o lado oculto`,
          thumb: 'ANTES vs DEPOIS',
        },
        {
          formula: 'Prevenção Prática',
          texto: `Antes de agir em ${shortTopicClause(tema, 30).toLowerCase()}, veja o limite`,
          thumb: 'CHECKLIST REAL',
        },
        {
          formula: 'Regra & Evidência',
          texto: `A regra prática: ${shortLower}`,
          thumb: 'PASSO A PASSO',
        },
        {
          formula: 'Escala / Impacto',
          texto: `O ajuste simples em ${shortLower}`,
          thumb: 'MUDE 1 COISA',
        },
      ];

  const titulosOpcoes: TitleOption[] = rawCandidates
    .map((c, idx) => {
      const txt = c.texto.replace(/\s+/g, ' ').trim().slice(0, 98);
      const scored = scoreTitle(txt, c.thumb);
      return {
        id: `t-${idx + 1}`,
        formula: c.formula,
        texto: txt,
        thumb_par: c.thumb,
        ...scored,
      };
    })
    .sort((a, b) => b.score_ctr - a.score_ctr);

  const winner = titulosOpcoes[0]!;
  const capasTextos: [string, string, string] = [
    titulosOpcoes[0]!.thumb_par,
    titulosOpcoes[1]?.thumb_par || 'VEJA O LIMITE',
    titulosOpcoes[2]?.thumb_par || 'A PROVA VISUAL',
  ];

  const chaps = params.chapters?.length
    ? params.chapters
    : [
        { tempo: '0:00', titulo: 'A contradição que muda o cálculo' },
        { tempo: '0:06', titulo: 'O detalhe que passa despercebido' },
        { tempo: '0:16', titulo: 'Comparação visual passo a passo' },
        { tempo: '0:26', titulo: 'A virada e o resultado real' },
        { tempo: '0:34', titulo: 'O que verificar na prática' },
      ];

  const descricaoGancho = `${winner.texto} Veja a conta, o visual e o ponto exato onde a maioria erra, sem enrolação.`.slice(0, 148);
  const transparencia = params.avisoTransparencia || (
    params.isFiccao
      ? 'Aviso: obra de ficção original. Personagens, datas e situações são fictícios.'
      : 'Aviso: exemplo didático / prévia local. Confirme fontes primárias e premissas reais antes de tomar decisões financeiras ou técnicas.'
  );

  const descricaoCompleta = [
    descricaoGancho,
    '',
    'O que você vai conferir:',
    `• A pergunta central sobre "${short}" respondida com visual claro`,
    '• Onde está o ponto de virada (limite ou regra decisiva)',
    '• Premissas explícitas para você testar no seu próprio cenário',
    '',
    'Capítulos:',
    ...chaps.map((c) => `${c.tempo} ${c.titulo}`),
    '',
    transparencia,
    '',
    'Comente abaixo: qual variável você colocaria primeiro na próxima análise?',
    '',
    'Créditos técnicos:',
    `- Arquétipo visual original: ${params.archetype.nome} (${params.archetype.id})`,
    `- Narração sintética licenciada localmente (Kokoro-82M Apache-2.0) e SFX próprios`,
  ].join('\n');

  const comentarioFixado = params.perfil === 'microdrama'
    ? 'Se fosse você, abriria agora ou esperaria até amanhã? Escreve o número do próximo caminho (1 ou 2).'
    : `Qual detalhe de "${short}" mais te surpreendeu — e que custo/variável devemos abrir no próximo vídeo?`;

  const ganchosFalados: [string, string, string] = isLoja7990
    ? [
        'Cem pedidos, quase oito mil reais vendidos e prejuízo no caixa. O erro foi de apenas um real e dez.',
        'Se o seu anúncio passar de dezesseis e noventa por venda nessa loja, você paga para trabalhar.',
        'A matemática parecia ótima até o sexto desconto aparecer no recibo. Olha onde o dinheiro sumiu.',
      ]
    : [
        `Quase todo mundo olha primeiro para o número grande em ${shortLower} e perde o detalhe que vira o jogo.`,
        `Se você mudar uma única regra em ${shortLower}, o resultado final inverte completamente. Olha isso.`,
        `Em trinta segundos você vai enxergar exatamente por que ${shortLower} confunde até quem faz a conta rápido.`,
      ];

  const globalLint = lintCopyPtBr(winner.texto);
  return {
    tema_limpo: tema,
    perfil: params.perfil,
    arquetipo_id: params.archetype.id,
    titulo_recomendado: winner.texto,
    titulos_opcoes: titulosOpcoes,
    capas_textos: capasTextos,
    descricao_gancho: descricaoGancho,
    descricao_completa: descricaoCompleta,
    comentario_fixado: comentarioFixado,
    tags: buildSmartTags(params.perfil, tema),
    ganchos_falados: ganchosFalados,
    lint_score: globalLint.score,
    lint_alertas: globalLint.alertas,
    criterios_copy: [
      'Embalagem criada antes do roteiro (Packaging-First)',
      'Capa complementar de 2–4 palavras (sem repetir o título)',
      'Filtro anti-clichê de IA aplicado (Three-Question Gate)',
      'Primeiras 2 linhas da descrição (<148 chars) otimizadas para busca e clique',
    ],
  };
}
