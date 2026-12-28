import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { computeCohortMedian } from '../core/research.ts';
import { redactSecrets } from '../core/crypto.ts';
import { logAudit } from '../core/db.ts';
import { ensureFreshAccessToken } from './oauth.ts';

export interface MetricSnapshotInput {
  projectId?: string;
  canalId?: string;
  janela: '48h' | '7d' | '28d';
  fonte: 'youtube_analytics_api' | 'manual' | 'importacao_csv';
  idioma?: string;
  formato?: string;
  views?: number | null;
  ctrPct?: number | null;
  retencaoMediaPct?: number | null;
  receitaAnunciosCentavos?: number | null;
  receitaPatrocinioCentavos?: number | null;
  comissaoLiquidaCentavos?: number | null;
  moeda?: string;
}

/**
 * Grava snapshot de métricas preservando NULL como ausente (nunca converte ausente em zero).
 */
export function recordMetricSnapshot(db: DatabaseSync, input: MetricSnapshotInput): string {
  const id = `met-${randomUUID().slice(0, 10)}`;
  db.prepare(`
    INSERT INTO metrics (
      id, project_id, canal_id, janela, fonte, idioma, formato,
      views, ctr_pct, retencao_media_pct,
      receita_anuncios_centavos, receita_patrocinio_centavos, comissao_liquida_centavos,
      moeda, coletado_em, raw_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    input.projectId ?? null,
    input.canalId ?? null,
    input.janela,
    input.fonte,
    input.idioma ?? 'pt-BR',
    input.formato ?? 'horizontal',
    input.views ?? null,
    input.ctrPct ?? null,
    input.retencaoMediaPct ?? null,
    input.receitaAnunciosCentavos ?? null,
    input.receitaPatrocinioCentavos ?? null,
    input.comissaoLiquidaCentavos ?? null,
    input.moeda ?? 'BRL',
    new Date().toISOString(),
    JSON.stringify(input),
  );
  return id;
}

function isoDateDaysAgo(days: number): string {
  return new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
}

/**
 * Consulta REAL à YouTube Analytics API v2 para as janelas 48h, 7d e 28d.
 * Nunca transforma valor ausente em zero.
 */
export async function syncRealYoutubeAnalytics(
  db: DatabaseSync,
  params: {
    canalId: string;
    analyticsBase?: string;
    tokenUrl?: string;
  },
): Promise<{ ok: boolean; janelasSincronizadas: number; detalhe: string }> {
  const base = params.analyticsBase || 'https://youtubeanalytics.googleapis.com';
  let token: string;
  try {
    token = await ensureFreshAccessToken(params.canalId, { tokenUrl: params.tokenUrl });
  } catch (err) {
    return { ok: false, janelasSincronizadas: 0, detalhe: redactSecrets((err as Error).message) };
  }

  const endDate = isoDateDaysAgo(0);
  const windows: Array<{ janela: '48h' | '7d' | '28d'; days: number }> = [
    { janela: '48h', days: 2 },
    { janela: '7d', days: 7 },
    { janela: '28d', days: 28 },
  ];

  let count = 0;
  for (const w of windows) {
    const startDate = isoDateDaysAgo(w.days);
    const qs = new URLSearchParams({
      ids: `channel==${params.canalId}`,
      startDate,
      endDate,
      metrics: 'views,estimatedMinutesWatched,averageViewPercentage,likes,subscribersGained',
    });
    const res = await fetch(`${base}/v2/reports?${qs.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      const msg = redactSecrets((await res.text()).slice(0, 160));
      return {
        ok: false,
        janelasSincronizadas: count,
        detalhe: `YouTube Analytics API respondeu HTTP ${res.status} (${w.janela}): ${msg}`,
      };
    }
    const payload = (await res.json()) as {
      columnHeaders?: Array<{ name: string }>;
      rows?: Array<Array<number | null>>;
    };
    const row = payload.rows?.[0];
    const headers = payload.columnHeaders?.map((h) => h.name) || [];
    const pick = (name: string): number | null => {
      const idx = headers.indexOf(name);
      if (idx < 0 || !row) return null;
      const v = row[idx];
      return typeof v === 'number' && Number.isFinite(v) ? v : null;
    };
    recordMetricSnapshot(db, {
      canalId: params.canalId,
      janela: w.janela,
      fonte: 'youtube_analytics_api',
      views: pick('views'),
      ctrPct: null, // YouTube Analytics v2 não expõe CTR diretamente via reports públicos
      retencaoMediaPct: pick('averageViewPercentage'),
      receitaAnunciosCentavos: null,
    });
    count++;
  }
  logAudit(db, 'analytics_real', 'synced_youtube_windows', { canalId: params.canalId, count });
  return { ok: true, janelasSincronizadas: count, detalhe: `${count} janelas (48h/7d/28d) sincronizadas da YouTube Analytics API.` };
}

export function getAnalyticsSummary(db: DatabaseSync) {
  const rows = db.prepare('SELECT * FROM metrics ORDER BY coletado_em DESC LIMIT 100').all() as Array<{
    id: string;
    project_id: string | null;
    janela: string;
    fonte: string;
    idioma: string;
    formato: string;
    views: number | null;
    ctr_pct: number | null;
    retencao_media_pct: number | null;
    receita_anuncios_centavos: number | null;
    receita_patrocinio_centavos: number | null;
    comissao_liquida_centavos: number | null;
    coletado_em: string;
  }>;
  const viewSamples = rows.filter((r) => r.views !== null).map((r) => ({
    views: r.views!,
    periodo: r.janela,
    idioma: r.idioma,
    formato: r.formato,
    idadeDias: r.janela === '48h' ? 2 : r.janela === '7d' ? 7 : 28,
  }));
  return {
    totalRegistros: rows.length,
    lacunaAviso: rows.length === 0 ? 'Nenhum dado oficial da YouTube Analytics API sincronizado ainda. Lacunas permanecem como null (não zero).' : 'Métricas ausentes são exibidas como "—", nunca como zero.',
    coorteMediana: computeCohortMedian(viewSamples),
    itens: rows,
  };
}
