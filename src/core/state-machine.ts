import type { EstadoProjeto } from './schemas.ts';

export const FLUXO_PRINCIPAL: EstadoProjeto[] = [
  'rascunho',
  'pesquisa',
  'roteiro',
  'cenas',
  'render',
  'verificacao',
  'revisao',
  'autorizado',
  'envio',
  'processando',
  'agendado',
  'publicado',
];

const TRANSICOES_VALIDAS: Record<EstadoProjeto, EstadoProjeto[]> = {
  rascunho: ['pesquisa', 'roteiro', 'pausado', 'cancelado', 'bloqueado'],
  pesquisa: ['roteiro', 'bloqueado', 'pausado', 'cancelado', 'falha_recuperavel'],
  roteiro: ['cenas', 'pesquisa', 'bloqueado', 'pausado', 'cancelado', 'falha_recuperavel'],
  cenas: ['render', 'roteiro', 'bloqueado', 'pausado', 'cancelado', 'falha_recuperavel'],
  render: ['verificacao', 'cenas', 'pausado', 'cancelado', 'falha_recuperavel', 'bloqueado'],
  verificacao: ['revisao', 'cenas', 'render', 'bloqueado', 'pausado', 'cancelado'],
  revisao: ['autorizado', 'roteiro', 'cenas', 'render', 'pausado', 'cancelado', 'bloqueado'],
  autorizado: ['envio', 'revisao', 'pausado', 'cancelado', 'bloqueado'],
  envio: ['processando', 'privado', 'pausado', 'bloqueado', 'falha_recuperavel', 'cancelado'],
  processando: ['agendado', 'publicado', 'privado', 'nao_listado', 'pausado', 'falha_recuperavel', 'bloqueado'],
  agendado: ['publicado', 'privado', 'nao_listado', 'pausado', 'cancelado'],
  publicado: ['privado', 'nao_listado'],
  privado: ['agendado', 'nao_listado', 'publicado', 'autorizado', 'cancelado', 'pausado'],
  nao_listado: ['privado', 'publicado', 'pausado'],
  pausado: ['rascunho', 'pesquisa', 'roteiro', 'cenas', 'render', 'verificacao', 'revisao', 'autorizado', 'envio', 'processando', 'cancelado'],
  cancelado: ['rascunho'],
  bloqueado: ['rascunho', 'pesquisa', 'roteiro', 'cenas', 'revisao', 'cancelado'],
  falha_recuperavel: ['pesquisa', 'roteiro', 'cenas', 'render', 'verificacao', 'envio', 'processando', 'pausado', 'cancelado'],
};

export function canTransition(from: EstadoProjeto, to: EstadoProjeto): boolean {
  if (from === to) return true;
  return TRANSICOES_VALIDAS[from]?.includes(to) ?? false;
}

export function assertTransition(from: EstadoProjeto, to: EstadoProjeto): void {
  if (!canTransition(from, to)) {
    throw new Error(`Transição de estado inválida: "${from}" → "${to}".`);
  }
}

export const DEPENDENCIAS_AO_MUDAR_FALA = [
  'voz_cena',
  'legendas',
  'planos_dependentes',
  'mixagem',
  'render_master',
  'verificacao',
  'aprovacao',
] as const;

export function getInvalidatedStagesForLineChange(sceneId: string): {
  sceneId: string;
  invalidated: string[];
  preserved: string[];
} {
  return {
    sceneId,
    invalidated: [
      `voz:${sceneId}`,
      'legendas',
      `plano:${sceneId}`,
      'mixagem',
      'render_master',
      'verificacao',
      'aprovacao',
    ],
    preserved: [
      'pesquisa',
      'fontes',
      'direitos_outros_ativos',
      'voz_demais_cenas',
      'planos_demais_cenas',
    ],
  };
}
