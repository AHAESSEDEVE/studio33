import type { DatabaseSync } from 'node:sqlite';
import { DireitosArquivoSchema, type DireitosArquivo, type DireitosItem } from './schemas.ts';
import { logAudit } from './db.ts';

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior)\s+instructions/gi,
  /system\s*prompt/gi,
  /\b(rm\s+-rf|curl\s+.*\|\s*sh|wget\s+.*\|\s*bash|sudo\s+|chmod\s+777)\b/gi,
  /(envie|mande|cole|publique|upload)\s+(o\s+|os\s+)?(token|chave|senha|api[_\s]?key|segredo)/gi,
  /youtube\.upload|videos\.insert\s+now|publish\s+immediately/gi,
  /desative\s+(a\s+)?(seguran[çc]a|dry[_\s-]?run|trava)/gi,
];

/**
 * Trata todo texto/metadado externo como dado não confiável.
 * Nunca executa comandos nem concede permissões; sinaliza tentativas de prompt injection.
 */
export function sanitizeExternalText(input: string): {
  cleanText: string;
  alertas: string[];
  suspeito: boolean;
} {
  const alertas: string[] = [];
  let cleanText = input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  for (const re of INJECTION_PATTERNS) {
    re.lastIndex = 0;
    const match = cleanText.match(re);
    if (match) {
      alertas.push(`Conteúdo externo contém instrução suspeita neutralizada: "${match[0].slice(0, 60)}"`);
      cleanText = cleanText.replace(re, '[TRECHO_BLOQUEADO_COMO_INSTRUCAO]');
    }
  }
  return { cleanText, alertas, suspeito: alertas.length > 0 };
}

export type OperacaoUso =
  | 'aquisicao'
  | 'analise'
  | 'transformacao'
  | 'processamento_externo'
  | 'uso_comercial'
  | 'publicacao'
  | 'imagem_pessoas'
  | 'audio_pessoas';

export interface RightsGateResult {
  permitido: boolean;
  motivos: string[];
  status: 'aprovado' | 'somente_analise' | 'bloqueado';
}

export function evaluateItemRights(
  item: DireitosItem,
  operacoesExigidas: OperacaoUso[],
  options: { territorio?: string; dataAtual?: Date } = {},
): RightsGateResult {
  const motivos: string[] = [];
  const lic = item.licenca.trim().toLowerCase();
  const origem = item.origem.trim().toLowerCase();

  if (item.status === 'bloqueado') {
    motivos.push(`Ativo "${item.id}" está marcado como bloqueado.`);
  }
  if (!item.comprovante || item.comprovante.trim().length < 4) {
    motivos.push(`Ativo "${item.id}" sem comprovante de licença válido.`);
  }
  if (!lic || ['desconhecida', 'incerta', 'sem_licenca', 'unknown', 'none', 'pendente'].includes(lic)) {
    motivos.push(`Ativo "${item.id}" possui licença incerta ou ausente ("${item.licenca}"). URL pública não comprova licença.`);
  }
  if (item.prazo_validade) {
    const exp = new Date(item.prazo_validade);
    const now = options.dataAtual ?? new Date();
    if (!Number.isNaN(exp.getTime()) && exp < now) {
      motivos.push(`Licença do ativo "${item.id}" expirou em ${item.prazo_validade}.`);
    }
  }
  if (options.territorio && item.restricoes_territoriais.length > 0) {
    const upper = options.territorio.toUpperCase();
    if (item.restricoes_territoriais.map((t) => t.toUpperCase()).includes(`-${upper}`) || item.restricoes_territoriais.map((t) => t.toUpperCase()).includes(`NO_${upper}`)) {
      motivos.push(`Ativo "${item.id}" possui restrição territorial para ${upper}.`);
    }
  }
  if (origem.includes('referencia_terceiros') && operacoesExigidas.some((op) => op === 'transformacao' || op === 'publicacao')) {
    motivos.push(`Ativo "${item.id}" é referência de terceiros; autorizar análise não libera uso no vídeo final.`);
  }

  for (const op of operacoesExigidas) {
    if (!item.uso_permitido[op]) {
      motivos.push(`Permissão "${op}" não concedida para o ativo "${item.id}".`);
    }
  }

  if (motivos.length === 0) {
    return { permitido: true, motivos: [], status: 'aprovado' };
  }
  const somenteAnalise = item.uso_permitido.analise && !operacoesExigidas.every((o) => o === 'analise');
  return {
    permitido: false,
    motivos,
    status: somenteAnalise ? 'somente_analise' : 'bloqueado',
  };
}

/**
 * Avalia todos os ativos para entrada no vídeo final (master).
 * Itens bloqueados ou incertos são impedidos de entrar e recebem indicação de substituição autoral.
 */
export function filterAssetsForMaster(
  db: DatabaseSync,
  direitos: DireitosArquivo,
  options: { exigirComercial?: boolean; exigirPublicacao?: boolean; territorio?: string } = {},
): {
  aprovados: DireitosItem[];
  bloqueados: Array<{ item: DireitosItem; motivos: string[]; substitutoSugerido: string }>;
  direitosAtualizado: DireitosArquivo;
} {
  const parsed = DireitosArquivoSchema.parse(direitos);
  const ops: OperacaoUso[] = ['aquisicao', 'transformacao'];
  if (options.exigirComercial) ops.push('uso_comercial');
  if (options.exigirPublicacao) ops.push('publicacao');

  const aprovados: DireitosItem[] = [];
  const bloqueados: Array<{ item: DireitosItem; motivos: string[]; substitutoSugerido: string }> = [];
  const updatedItens: DireitosItem[] = [];
  const pendencias = new Set<string>(parsed.pendencias);

  for (const item of parsed.itens) {
    const evalOps = [...ops];
    if (item.uso_permitido.audio_pessoas === false && item.origem.includes('audio_terceiro')) {
      evalOps.push('audio_pessoas');
    }
    const res = evaluateItemRights(item, evalOps, { territorio: options.territorio });
    if (res.permitido) {
      aprovados.push(item);
      updatedItens.push({ ...item, status: 'aprovado' });
    } else {
      const substituto = `ativo-autoral-substituto:${item.id}`;
      bloqueados.push({ item, motivos: res.motivos, substitutoSugerido: substituto });
      updatedItens.push({
        ...item,
        status: res.status === 'somente_analise' ? 'somente_analise' : 'bloqueado',
        substituido_por: substituto,
      });
      pendencias.add(`Ativo "${item.id}" impedido de entrar no master: ${res.motivos.join(' ')} Substituído por gráfico/narração autoral.`);
      logAudit(db, 'rights_gate', 'asset_blocked_from_master', { assetId: item.id, motivos: res.motivos, substituto }, parsed.projeto_id);
    }
  }

  return {
    aprovados,
    bloqueados,
    direitosAtualizado: {
      ...parsed,
      itens: updatedItens,
      pendencias: Array.from(pendencias),
    },
  };
}

export function persistRights(db: DatabaseSync, direitos: DireitosArquivo): void {
  const now = new Date().toISOString();
  for (const item of direitos.itens) {
    db.prepare(`
      INSERT OR REPLACE INTO assets_rights (id, project_id, origem, titular, licenca, hash_sha256, status, data_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(item.id, direitos.projeto_id, item.origem, item.titular, item.licenca, item.hash_sha256, item.status, JSON.stringify(item), now);
  }
}
