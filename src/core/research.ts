import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { getPerfilById } from './config.ts';
import { type Ideia, IdeiaSchema, type PerfilId } from './schemas.ts';
import { sanitizeExternalText } from './rights.ts';

/**
 * Fórmula publicada obrigatória:
 * 6 × força da evidência + 5 × curiosidade + 4 × originalidade + 3 × viabilidade visual + 2 × viabilidade de custo
 * Escala: 0 a 100 (cada nota de 0 a 5 → máx: 30 + 25 + 20 + 15 + 10 = 100).
 */
export function computeEditorialScore(notas: {
  forca_evidencia: number;
  curiosidade: number;
  originalidade: number;
  viabilidade_visual: number;
  viabilidade_custo: number;
}): number {
  const clamp = (v: number) => Math.max(0, Math.min(5, Math.round(v)));
  return (
    6 * clamp(notas.forca_evidencia) +
    5 * clamp(notas.curiosidade) +
    4 * clamp(notas.originalidade) +
    3 * clamp(notas.viabilidade_visual) +
    2 * clamp(notas.viabilidade_custo)
  );
}

export interface ProductOfferNormalized {
  codigo: string;
  loja: string;
  variacao: string;
  precoCentavos: number;
  freteCentavos: number;
  quantidadeUnidades: number;
  totalCentavos: number;
  precoUnitarioCentavos: number;
  fotoIdenticaPista: boolean;
  avisoFraude: string;
}

export function normalizeProductOffers(
  offers: Array<{
    codigo: string;
    loja: string;
    variacao: string;
    precoCentavos: number;
    freteCentavos: number;
    quantidadeUnidades: number;
    fotoHash?: string;
  }>,
): ProductOfferNormalized[] {
  const hashCount = new Map<string, number>();
  for (const o of offers) {
    if (o.fotoHash) hashCount.set(o.fotoHash, (hashCount.get(o.fotoHash) || 0) + 1);
  }
  return offers.map((o) => {
    const qtd = Math.max(1, o.quantidadeUnidades);
    const total = Math.max(0, o.precoCentavos) + Math.max(0, o.freteCentavos);
    const mesmaFoto = Boolean(o.fotoHash && (hashCount.get(o.fotoHash) || 0) > 1);
    return {
      codigo: o.codigo,
      loja: o.loja,
      variacao: o.variacao,
      precoCentavos: o.precoCentavos,
      freteCentavos: o.freteCentavos,
      quantidadeUnidades: qtd,
      totalCentavos: total,
      precoUnitarioCentavos: Math.round(total / qtd),
      fotoIdenticaPista: mesmaFoto,
      avisoFraude: mesmaFoto
        ? 'Fotos iguais são apenas pistas; jamais trate semelhança visual como prova de fraude.'
        : 'Sem duplicidade de imagem detectada neste lote.',
    };
  });
}

export function computeCohortMedian(
  samples: Array<{ views: number; periodo: string; idioma: string; formato: string; idadeDias: number }>,
): { amostra: number; medianaViews: number | null; aviso: string } {
  if (samples.length === 0) {
    return { amostra: 0, medianaViews: null, aviso: 'Amostra vazia. Não é possível calcular mediana.' };
  }
  const sorted = samples.map((s) => s.views).sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const med = sorted.length % 2 === 0 ? (sorted[mid - 1]! + sorted[mid]!) / 2 : sorted[mid]!;
  return {
    amostra: sorted.length,
    medianaViews: med,
    aviso: 'Comparação usa mediana e tamanho da amostra (n). Não extrapolar receita a partir do maior vídeo isolado.',
  };
}

const EXTRA_HIPOTESES: Record<PerfilId, Array<{ titulo: string; requerFisico: boolean; notas: [number, number, number, number, number]; prova: string }>> = {
  consumo: [
    { titulo: 'Comparando peso líquido e preço por 100 g em três embalagens', requerFisico: false, notas: [4, 4, 4, 4, 5], prova: 'Tabela normalizada de rótulos e preços unitários documentados.' },
    { titulo: 'Quando a garantia estendida custa mais que o reparo provável?', requerFisico: false, notas: [4, 5, 4, 4, 5], prova: 'Contrato público de garantia comparado com tabela hipotética claramente rotulada.' },
  ],
  ciencia: [
    { titulo: 'Por que o som parece mudar de altura quando um veículo passa?', requerFisico: false, notas: [5, 4, 3, 5, 5], prova: 'Simulação acústica matemática (Efeito Doppler) identificada como modelo.' },
    { titulo: 'Quantas vezes uma folha de papel precisaria dobrar para chegar à Lua?', requerFisico: false, notas: [5, 4, 3, 4, 5], prova: 'Cálculo exponencial passo a passo com espessura assumida.' },
  ],
  negocios: [
    { titulo: 'Quanto sobra de uma assinatura mensal depois de cancelamentos?', requerFisico: false, notas: [4, 4, 4, 5, 5], prova: 'Planilha reconciliada em centavos inteiros (simulação declarada).' },
    { titulo: 'Desconto de 20% aumenta volume, mas pode reduzir o lucro total?', requerFisico: false, notas: [5, 5, 4, 5, 5], prova: 'Modelo de margem de contribuição reconciliado.' },
  ],
  engenharia: [
    { titulo: 'Como a relação de engrenagens troca velocidade por torque?', requerFisico: false, notas: [5, 4, 4, 5, 5], prova: 'Modelo 3D conceitual em Three.js com equações de redução.' },
    { titulo: 'Por que embalagens cúbicas desperdiçam menos espaço no palete?', requerFisico: false, notas: [4, 4, 5, 5, 5], prova: 'Simulação geométrica de empacotamento 3D.' },
  ],
  economia: [
    { titulo: 'Como uma fila de cinco minutos muda o preço que as pessoas aceitam pagar?', requerFisico: false, notas: [3, 4, 4, 4, 5], prova: 'Modelo didático animado separado de dados reais.' },
    { titulo: 'O que acontece com o estoque de uma cidade quando todo mundo antecipa compras?', requerFisico: false, notas: [3, 5, 4, 4, 5], prova: 'Simulação discreta de estoques com personagem original.' },
  ],
  historia: [
    { titulo: 'Como o padrão de contêineres reduziu o tempo de navios parados no porto?', requerFisico: false, notas: [4, 4, 4, 4, 5], prova: 'Linha do tempo com datas e fontes históricas a confirmar na produção factual.' },
    { titulo: 'Por que fusos horários surgiram com a expansão das ferrovias?', requerFisico: false, notas: [4, 5, 4, 4, 5], prova: 'Cartografia própria datada e comparação de horários solares.' },
  ],
  misterios: [
    { titulo: 'Por que arquivos JPEG perdem nitidez a cada vez que são reenviados?', requerFisico: false, notas: [5, 5, 4, 5, 5], prova: 'Demonstração local reversível de compressão com perdas.' },
    { titulo: 'Como metadados EXIF guardam data e orientação sem mudar os pixels?', requerFisico: false, notas: [5, 4, 4, 4, 5], prova: 'Inspeção local de cabeçalhos anonimizados gerados pelo próprio projeto.' },
  ],
  microdrama: [
    { titulo: 'O elevador parou no andar zero com duas caixas iguais', requerFisico: false, notas: [3, 5, 5, 4, 5], prova: 'Roteiro ficcional original rotulado como ficção.' },
    { titulo: 'A nota fiscal da cafeteria imprimiu o pedido do dia seguinte', requerFisico: false, notas: [3, 5, 5, 4, 5], prova: 'Roteiro ficcional original em 9:16 com desfecho parcial.' },
  ],
};

export function generateIdeasForProfile(
  db: DatabaseSync,
  perfilId: PerfilId,
  quantidade = 5,
  offline = true,
): Ideia[] {
  const perfil = getPerfilById(perfilId);
  const qtd = Math.max(1, Math.min(20, quantidade));
  const baseCandidates: Array<{ titulo: string; requerFisico: boolean; notas: [number, number, number, number, number]; prova: string }> = [
    ...perfil.pautas.map((pauta, idx) => ({
      titulo: pauta,
      requerFisico: /comprei|abri|testei|microfones|três lojas usam/i.test(pauta) && idx === 2,
      notas: (idx === 0 ? [4, 5, 4, 5, 5] : idx === 1 ? [4, 4, 4, 4, 5] : [3, 4, 4, 4, 4]) as [number, number, number, number, number],
      prova: /microfone/i.test(pauta)
        ? 'Requer gravação humana própria com amostras físicas identificadas; gerar lista de tomadas.'
        : `Demonstração/cálculo documental alinhado à estrutura: ${perfil.estrutura}.`,
    })),
    ...EXTRA_HIPOTESES[perfilId],
  ];

  const selected = baseCandidates.slice(0, qtd);
  const results: Ideia[] = [];
  for (let i = 0; i < selected.length; i++) {
    const c = selected[i]!;
    const notas = {
      forca_evidencia: c.notas[0],
      curiosidade: c.notas[1],
      originalidade: c.notas[2],
      viabilidade_visual: c.notas[3],
      viabilidade_custo: c.notas[4],
      justificativa: offline
        ? 'Pontuação editorial interna preliminar (modo sem rede: tratada como hipótese editorial, não tendência atual).'
        : 'Pontuação baseada nas fontes configuradas.',
    };
    const safeTitle = sanitizeExternalText(c.titulo).cleanText;
    const ideia = IdeiaSchema.parse({
      id: `ideia-${perfilId}-${i + 1}-${randomUUID().slice(0, 6)}`,
      perfil: perfilId,
      titulo: safeTitle,
      status_evidencia: c.requerFisico ? 'requer_prova_fisica' : offline ? 'hipotese_offline' : 'verificada',
      aberturas: [
        `E se a primeira impressão sobre "${safeTitle}" estiver escondendo o custo ou regra principal?`,
        `Mostre o resultado numérico ou visual primeiro e pergunte: o que explica essa diferença?`,
        `Comece pela restrição concreta do espectador comum e abra o quadro de evidências.`,
      ],
      prova_central: c.prova,
      risco: c.requerFisico
        ? 'Sem amostra física real, não afirmar "comprei/abri/testei"; produzir apenas lista de tomadas ou trocar por pauta documental.'
        : 'Evitar afirmações factuais sem fonte consultada; rotular simulações claramente.',
      ativos_necessarios: c.requerFisico
        ? ['gravacao_bancada_01.mp4', 'etiqueta_preco_02.jpg', 'comprovante_compra_03.pdf']
        : ['roteiro_estruturado.json', 'composicao_hyperframes', 'narracao_local_wav', 'quadro_fontes.json'],
      custo_estimado_centavos: 0,
      tempo_producao_min: perfilId === 'microdrama' ? 15 : 45,
      notas,
      pontuacao_editorial: computeEditorialScore(notas),
      direitos_ok: true,
      seguranca_ok: true,
      veracidade_ok: !c.requerFisico,
    });

    db.prepare(`
      INSERT INTO ideas (id, perfil, titulo, pontuacao_editorial, status_evidencia, data_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(ideia.id, ideia.perfil, ideia.titulo, ideia.pontuacao_editorial, ideia.status_evidencia, JSON.stringify(ideia), new Date().toISOString());
    results.push(ideia);
  }
  return results.sort((a, b) => b.pontuacao_editorial - a.pontuacao_editorial);
}

export function generatePhysicalShotList(projectId: string, titulo: string): {
  projectId: string;
  titulo: string;
  tomadasEsperadas: Array<{ arquivo: string; descricao: string; enquadramento: string }>;
} {
  return {
    projectId,
    titulo,
    tomadasEsperadas: [
      { arquivo: `${projectId}-tomada-01-embalagem.mp4`, descricao: 'Abrir embalagem lacrada mostrando nota fiscal com dados pessoais ocultos.', enquadramento: 'Plongée de bancada 16:9' },
      { arquivo: `${projectId}-tomada-02-etiqueta.jpg`, descricao: 'Foto nítida da etiqueta/especificação técnica e código do produto.', enquadramento: 'Macro com iluminação neutra' },
      { arquivo: `${projectId}-tomada-03-teste-controle.mp4`, descricao: 'Comparação controlada lado a lado com unidade de referência.', enquadramento: 'Plano médio fixo em tripé' },
    ],
  };
}
