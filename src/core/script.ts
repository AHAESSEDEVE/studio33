import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { getPerfilById } from './config.ts';
import {
  BriefSchema,
  type Fonte,
  FonteSchema,
  LojaPilotoSchema,
  type PerfilId,
  type ProjetoBrief,
  SCHEMA_VERSION,
} from './schemas.ts';
import { sanitizeExternalText } from './rights.ts';

export interface LojaPilotoCalculo {
  unidades: number;
  precoCentavos: number;
  receitaCentavos: number;
  mercadoriaCentavos: number;
  tarifasCentavos: number;
  saldoAposFornecedorTarifasCentavos: number;
  freteCentavos: number;
  embalagemCentavos: number;
  fixosCentavos: number;
  antesAnunciosCentavos: number;
  limiteAnunciosPedidoCentavos: number;
  anunciosTotalCentavos: number;
  anunciosPedidoCentavos: number;
  excessoPedidoCentavos: number;
  resultadoCentavos: number;
}

export function reconcileLoja001(raw: unknown): {
  piloto: ReturnType<typeof LojaPilotoSchema.parse>;
  calc: LojaPilotoCalculo;
} {
  const piloto = LojaPilotoSchema.parse(raw);
  const c = piloto.custos_centavos;
  const receita = piloto.unidades * piloto.preco_centavos;
  const saldoParcial = receita - c.mercadoria - c.tarifas;
  const antesAnuncios = saldoParcial - c.frete - c.embalagem - c.fixos;
  const limitePedido = Math.trunc(antesAnuncios / piloto.unidades);
  const anunciosPedido = Math.trunc(c.anuncios / piloto.unidades);
  const excessoPedido = anunciosPedido - limitePedido;
  const resultado = antesAnuncios - c.anuncios;

  if (receita !== piloto.checagem.receita_centavos) {
    throw new Error(`Reconciliação falhou (receita): ${receita} != ${piloto.checagem.receita_centavos}`);
  }
  if (antesAnuncios !== piloto.checagem.antes_anuncios_centavos) {
    throw new Error(`Reconciliação falhou (antes_anuncios): ${antesAnuncios} != ${piloto.checagem.antes_anuncios_centavos}`);
  }
  if (resultado !== piloto.checagem.resultado_centavos) {
    throw new Error(`Reconciliação falhou (resultado): ${resultado} != ${piloto.checagem.resultado_centavos}`);
  }
  if (limitePedido !== piloto.checagem.limite_anuncios_pedido_centavos) {
    throw new Error(`Reconciliação falhou (limite_anuncios): ${limitePedido} != ${piloto.checagem.limite_anuncios_pedido_centavos}`);
  }

  return {
    piloto,
    calc: {
      unidades: piloto.unidades,
      precoCentavos: piloto.preco_centavos,
      receitaCentavos: receita,
      mercadoriaCentavos: c.mercadoria,
      tarifasCentavos: c.tarifas,
      saldoAposFornecedorTarifasCentavos: saldoParcial,
      freteCentavos: c.frete,
      embalagemCentavos: c.embalagem,
      fixosCentavos: c.fixos,
      antesAnunciosCentavos: antesAnuncios,
      limiteAnunciosPedidoCentavos: limitePedido,
      anunciosTotalCentavos: c.anuncios,
      anunciosPedidoCentavos: anunciosPedido,
      excessoPedidoCentavos: excessoPedido,
      resultadoCentavos: resultado,
    },
  };
}

export function formatBRL(centavos: number): string {
  const neg = centavos < 0;
  const abs = Math.abs(centavos);
  const reais = Math.floor(abs / 100);
  const cents = abs % 100;
  const reaisStr = reais.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const suffix = cents === 0 ? '' : `,${cents.toString().padStart(2, '0')}`;
  return `${neg ? '−' : ''}R$ ${reaisStr}${suffix}`;
}

export function formatBRLFull(centavos: number): string {
  const neg = centavos < 0;
  const abs = Math.abs(centavos);
  const reais = Math.floor(abs / 100);
  const cents = abs % 100;
  const reaisStr = reais.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${neg ? '−' : ''}R$ ${reaisStr},${cents.toString().padStart(2, '0')}`;
}

const SENSITIVE_TERMS = /\b(fraude comprovada|golpista|criminoso|estelionat[aá]rio|acusad[oa]|cpf|endere[çc]o residencial|telefone pessoal|conselho de investimento|compre a a[çc][ãa]o)\b/i;

export function checkEditorialReviewNeed(
  db: DatabaseSync,
  projectId: string,
  text: string,
): { required: boolean; reviewId?: string; motivo?: string } {
  if (!SENSITIVE_TERMS.test(text)) return { required: false };
  const match = text.match(SENSITIVE_TERMS)?.[0] ?? 'termo sensível';
  const id = `rev-${randomUUID().slice(0, 8)}`;
  const motivo = `Revisão editorial obrigatória disparada por termo sensível/acusação/privacidade: "${match}".`;
  db.prepare(`
    INSERT INTO editorial_reviews (id, project_id, motivo, risco_nivel, status, created_at)
    VALUES (?, ?, ?, 'alto', 'pendente', ?)
  `).run(id, projectId, motivo, new Date().toISOString());
  return { required: true, reviewId: id, motivo };
}

export function createBriefFromLojaPiloto(raw: unknown, idOverride?: string): {
  brief: ProjetoBrief;
  fontes: Fonte[];
  calc: LojaPilotoCalculo;
  piloto: ReturnType<typeof LojaPilotoSchema.parse>;
} {
  const { piloto, calc } = reconcileLoja001(raw);
  const now = new Date().toISOString();
  const id = idOverride || piloto.id;
  const brief = BriefSchema.parse({
    schema_version: SCHEMA_VERSION,
    id,
    perfil: piloto.perfil,
    idioma: 'pt-BR',
    moeda: piloto.moeda,
    modo: 'criacao_original',
    tipo: 'simulacao',
    rotulo: piloto.rotulo,
    publicavel: false,
    canal_destino: null,
    titulo_principal: piloto.titulo,
    titulos_alternativos: [
      piloto.titulo,
      'Faturou R$ 7.990 e fechou no prejuízo: a conta passo a passo',
      'O limite oculto de R$ 16,90 por pedido (simulação didática)',
    ],
    capas_conceitos: [
      'Recibo dividido: R$ 7.990 vendido vs −R$ 110 resultado (simulação)',
      'Régua de custo por venda cruzando o limite de R$ 16,90 até R$ 18,00',
      'Grade de 100 caixas com barra vermelha de excesso de R$ 1,10 por pedido',
    ],
    pergunta_central: 'Onde foram parar os R$ 7.990 faturados para o resultado terminar em −R$ 110?',
    contribuicao_nova: 'Decomposição visual reconciliada em centavos inteiros com régua de custo máximo por pedido.',
    publico: 'Pequenos lojistas e iniciantes em e-commerce.',
    risco: 'Baixo (simulação didática explicitamente rotulada; sem nomes de plataformas ou empresas reais).',
    formato: 'hibrido',
    aviso: piloto.aviso,
    estado: 'rascunho',
    revisao: 1,
    criado_em: now,
    atualizado_em: now,
    fonte_entrada: 'exemplos/loja-001.json',
    orcamento_centavos: 0,
  });

  const fontes: Fonte[] = [
    FonteSchema.parse({
      id: 'SRC-LOJA-CALC',
      tipo: 'simulacao',
      titulo: 'Simulação aritmética didática de 100 pedidos (centavos inteiros)',
      url_ou_arquivo: 'exemplos/loja-001.json',
      data_consulta: now.slice(0, 10),
      data_fato: null,
      trecho_evidencia: `100 × R$ 79,90 = R$ 7.990; − R$ 3.500 (mercadoria) − R$ 1.200 (tarifas) = R$ 3.290; − R$ 900 (frete) − R$ 300 (embalagem) − R$ 400 (fixos) = R$ 1.690; limite = R$ 16,90/pedido; − R$ 1.800 (anúncios) = −R$ 110.`,
      incertezas: ['Tributos, devoluções, chargebacks e custo de capital não estão modelados.'],
      limitacoes: ['Exemplo fictício não publicável; não representa loja ou plataforma real.'],
      depende_gravacao_fisica: false,
      sanitizado: true,
    }),
  ];

  return { brief, fontes, calc, piloto };
}

export function createGenericBriefForProfile(
  perfilId: PerfilId,
  id: string,
  tituloRaw: string,
  fonteEntrada = '',
): { brief: ProjetoBrief; fontes: Fonte[] } {
  const perfil = getPerfilById(perfilId);
  const titulo = sanitizeExternalText(tituloRaw).cleanText;
  const now = new Date().toISOString();
  const isFiccao = perfilId === 'microdrama';
  const brief = BriefSchema.parse({
    schema_version: SCHEMA_VERSION,
    id,
    perfil: perfilId,
    idioma: 'pt-BR',
    moeda: 'BRL',
    modo: 'criacao_original',
    tipo: isFiccao ? 'ficcao' : 'simulacao',
    rotulo: isFiccao ? 'Ficção original • prévia local' : 'Prévia editorial local • verificar fontes antes de publicar',
    publicavel: false,
    canal_destino: null,
    titulo_principal: titulo,
    titulos_alternativos: [
      titulo,
      `${perfil.nome}: ${titulo}`,
      `Análise visual: ${titulo}`,
    ],
    capas_conceitos: [
      `Capa A — Contraste direto da pergunta central (${perfil.nome})`,
      `Capa B — Diagrama/quadro técnico de evidência`,
      `Capa C — Comparativo numérico/estado antes e depois`,
    ],
    pergunta_central: titulo,
    contribuicao_nova: perfil.proposta_valor || perfil.estrutura,
    publico: perfil.publico || 'Audiência geral em PT-BR',
    risco: perfil.regra,
    formato: perfil.orientacao === 'vertical' ? 'vertical_9_16' : 'horizontal_16_9',
    aviso: isFiccao
      ? 'Obra de ficção original criada para demonstração local. Personagens e situações são fictícios.'
      : 'Prévia local determinística gerada sem IA externa. Confirme fontes primárias antes de publicar.',
    estado: 'rascunho',
    revisao: 1,
    criado_em: now,
    atualizado_em: now,
    fonte_entrada: sanitizeExternalText(fonteEntrada).cleanText,
    orcamento_centavos: 0,
  });

  const fontes: Fonte[] = [
    FonteSchema.parse({
      id: `SRC-${id.toUpperCase()}`,
      tipo: isFiccao ? 'simulacao' : 'dado_interno',
      titulo: isFiccao ? 'Roteiro ficcional original' : 'Nota editorial interna / hipótese inicial',
      url_ou_arquivo: fonteEntrada || `config/perfis.json#${perfilId}`,
      data_consulta: now.slice(0, 10),
      data_fato: null,
      trecho_evidencia: `Pauta baseada no perfil "${perfil.nome}" com estrutura "${perfil.estrutura}".`,
      incertezas: isFiccao ? [] : ['Aguardando validação documental primária para publicação factual.'],
      limitacoes: ['Produção offline em dry_run; não alega testes físicos nem acesso a fontes externas não consultadas.'],
      depende_gravacao_fisica: false,
      sanitizado: true,
    }),
  ];

  return { brief, fontes };
}
