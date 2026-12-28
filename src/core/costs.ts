import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { logAudit, withTransaction } from './db.ts';
import { SCHEMA_VERSION, type CustosArquivoSchema } from './schemas.ts';
import type { z } from 'zod';

export type CustosArquivo = z.infer<typeof CustosArquivoSchema>;

export interface RecordCostInput {
  projectId: string;
  escopo: 'cena' | 'episodio' | 'canal';
  referenciaId: string;
  categoria: 'compra' | 'prestador' | 'licenca' | 'locucao' | 'computacao' | 'horas_proprias' | 'servico_api';
  descricao: string;
  moeda?: string;
  estimadoCentavos: number;
  reservadoCentavos?: number;
  realizadoCentavos?: number;
  externoPago?: boolean;
  dedupKey?: string;
}

export function recordCost(db: DatabaseSync, input: RecordCostInput): { id: string; deduplicated: boolean } {
  return withTransaction(db, () => {
    if (input.dedupKey) {
      const existing = db.prepare('SELECT id FROM costs WHERE dedup_key = ?').get(input.dedupKey) as { id: string } | undefined;
      if (existing) return { id: existing.id, deduplicated: true };
    }
    const id = `cost-${randomUUID().slice(0, 10)}`;
    db.prepare(`
      INSERT INTO costs (id, project_id, escopo, referencia_id, categoria, descricao, moeda, estimado_centavos, reservado_centavos, realizado_centavos, externo_pago, dedup_key, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      input.projectId,
      input.escopo,
      input.referenciaId,
      input.categoria,
      input.descricao,
      input.moeda ?? 'BRL',
      Math.max(0, Math.round(input.estimadoCentavos)),
      Math.max(0, Math.round(input.reservadoCentavos ?? 0)),
      Math.max(0, Math.round(input.realizadoCentavos ?? 0)),
      input.externoPago ? 1 : 0,
      input.dedupKey ?? null,
      new Date().toISOString(),
    );
    return { id, deduplicated: false };
  });
}

export interface BudgetReservationResult {
  allowed: boolean;
  reservationId?: string;
  deduplicated?: boolean;
  motivo?: string;
  alternativaLocal: string;
}

/**
 * Reserva orçamento externo pago de forma transacional antes de qualquer chamada paga.
 * Preço desconhecido (null/undefined/NaN/negativo) ou teto insuficiente pausa/bloqueia a operação paga.
 */
export function reserveExternalBudget(
  db: DatabaseSync,
  params: {
    projectId: string;
    dedupKey: string;
    amountCentavos: number | null | undefined;
    ceilingCentavos: number;
    reason: string;
  },
): BudgetReservationResult {
  if (params.amountCentavos === null || params.amountCentavos === undefined || !Number.isFinite(params.amountCentavos) || params.amountCentavos < 0) {
    return {
      allowed: false,
      motivo: 'Preço desconhecido para operação externa paga; execução bloqueada.',
      alternativaLocal: 'Use provedor local gratuito (Piper TTS / HyperFrames / FFmpeg) ou informe o custo unitário antes de autorizar.',
    };
  }
  const amount = Math.round(params.amountCentavos);
  if (amount === 0) {
    return { allowed: true, motivo: 'Custo zero.', alternativaLocal: 'N/A' };
  }

  return withTransaction(db, () => {
    const existing = db.prepare('SELECT * FROM budget_reservations WHERE dedup_key = ?').get(params.dedupKey) as
      | { id: string; status: string; amount_centavos: number }
      | undefined;
    if (existing) {
      return {
        allowed: true,
        reservationId: existing.id,
        deduplicated: true,
        motivo: 'Reserva já existente (idempotente — sem cobrança duplicada).',
        alternativaLocal: 'N/A',
      };
    }

    const spentRow = db.prepare(`
      SELECT COALESCE(SUM(amount_centavos), 0) AS total
        FROM budget_reservations
       WHERE project_id = ? AND status IN ('reserved', 'committed')
    `).get(params.projectId) as { total: number };

    const projected = spentRow.total + amount;
    if (projected > params.ceilingCentavos) {
      logAudit(db, 'budget_guard', 'budget_blocked', {
        dedupKey: params.dedupKey,
        amount,
        alreadyUsed: spentRow.total,
        ceiling: params.ceilingCentavos,
        reason: params.reason,
      }, params.projectId);
      return {
        allowed: false,
        motivo: `Limite de orçamento externo excedido: tentativa de reservar R$ ${(amount / 100).toFixed(2)} com R$ ${(spentRow.total / 100).toFixed(2)} já comprometidos e teto de R$ ${(params.ceilingCentavos / 100).toFixed(2)}.`,
        alternativaLocal: 'Mantenha o modo local/offline ou aumente explicitamente paid_budget_brl nas configurações.',
      };
    }

    const id = `res-${randomUUID().slice(0, 10)}`;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO budget_reservations (id, project_id, dedup_key, amount_centavos, status, reason, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'reserved', ?, ?, ?)
    `).run(id, params.projectId, params.dedupKey, amount, params.reason, now, now);
    logAudit(db, 'budget_guard', 'budget_reserved', { reservationId: id, amount, dedupKey: params.dedupKey }, params.projectId);
    return { allowed: true, reservationId: id, deduplicated: false, alternativaLocal: 'N/A' };
  });
}

export function commitReservation(db: DatabaseSync, reservationId: string): void {
  db.prepare(`UPDATE budget_reservations SET status = 'committed', updated_at = ? WHERE id = ?`).run(new Date().toISOString(), reservationId);
}

export function releaseReservation(db: DatabaseSync, reservationId: string): void {
  db.prepare(`UPDATE budget_reservations SET status = 'released', updated_at = ? WHERE id = ?`).run(new Date().toISOString(), reservationId);
}

export function buildProjectCostsReport(db: DatabaseSync, projectId: string, ceilingCentavos: number): CustosArquivo {
  const rows = db.prepare('SELECT * FROM costs WHERE project_id = ? ORDER BY created_at ASC').all(projectId) as Array<{
    id: string;
    escopo: 'cena' | 'episodio' | 'canal';
    referencia_id: string;
    categoria: 'compra' | 'prestador' | 'licenca' | 'locucao' | 'computacao' | 'horas_proprias' | 'servico_api';
    descricao: string;
    moeda: string;
    estimado_centavos: number;
    reservado_centavos: number;
    realizado_centavos: number;
    externo_pago: number;
    created_at: string;
  }>;

  const itens = rows.map((r) => ({
    id: r.id,
    escopo: r.escopo,
    referencia_id: r.referencia_id,
    categoria: r.categoria,
    descricao: r.descricao,
    moeda: r.moeda,
    estimado_centavos: r.estimado_centavos,
    reservado_centavos: r.reservado_centavos,
    realizado_centavos: r.realizado_centavos,
    externo_pago: r.externo_pago === 1,
    timestamp: r.created_at,
  }));

  return {
    schema_version: SCHEMA_VERSION,
    projeto_id: projectId,
    moeda: 'BRL',
    teto_externo_centavos: ceilingCentavos,
    total_estimado_centavos: itens.reduce((a, b) => a + b.estimado_centavos, 0),
    total_reservado_centavos: itens.reduce((a, b) => a + b.reservado_centavos, 0),
    total_realizado_centavos: itens.reduce((a, b) => a + b.realizado_centavos, 0),
    total_externo_realizado_centavos: itens.filter((i) => i.externo_pago).reduce((a, b) => a + b.realizado_centavos, 0),
    itens,
  };
}

export interface RevenueScenarioInput {
  moeda: string;
  visualizacoesMonetizadas: number;
  rpmInformadoBrl: number;
  patrocinioLiquidoBrl: number;
  comissaoLiquidaBrl: number;
  custosTotaisBrl: number;
}

export interface RevenueScenarioResult {
  moeda: string;
  receitaAnunciosEstimadaBrl: number;
  receitaTotalSemDuplicidadeBrl: number;
  resultadoAntesImpostosBrl: number;
  pontoEquilibrioViewsAnuncios: number | null;
  avisoPontoEquilibrio: string;
}

export function calculateRevenueScenario(input: RevenueScenarioInput): RevenueScenarioResult {
  const views = Math.max(0, input.visualizacoesMonetizadas);
  const rpm = Math.max(0, input.rpmInformadoBrl);
  const ads = (views * rpm) / 1000;
  const total = ads + Math.max(0, input.patrocinioLiquidoBrl) + Math.max(0, input.comissaoLiquidaBrl);
  const net = total - Math.max(0, input.custosTotaisBrl);
  if (rpm <= 0) {
    return {
      moeda: input.moeda,
      receitaAnunciosEstimadaBrl: 0,
      receitaTotalSemDuplicidadeBrl: Number(total.toFixed(2)),
      resultadoAntesImpostosBrl: Number(net.toFixed(2)),
      pontoEquilibrioViewsAnuncios: null,
      avisoPontoEquilibrio: 'Com contribuição por mil (RPM) igual a zero, o ponto de equilíbrio via anúncios é inalcançável neste cenário.',
    };
  }
  const remainingCosts = Math.max(0, input.custosTotaisBrl - Math.max(0, input.patrocinioLiquidoBrl) - Math.max(0, input.comissaoLiquidaBrl));
  const beViews = Math.ceil((remainingCosts * 1000) / rpm);
  return {
    moeda: input.moeda,
    receitaAnunciosEstimadaBrl: Number(ads.toFixed(2)),
    receitaTotalSemDuplicidadeBrl: Number(total.toFixed(2)),
    resultadoAntesImpostosBrl: Number(net.toFixed(2)),
    pontoEquilibrioViewsAnuncios: beViews,
    avisoPontoEquilibrio: `Estimativa de cenário informada pelo operador (independente da API do YouTube): ~${beViews.toLocaleString('pt-BR')} visualizações monetizadas para cobrir custos restantes via anúncios.`,
  };
}
