import type { DatabaseSync } from 'node:sqlite';
import { loadConfig } from './config.ts';
import { generateIdeasForProfile, generatePhysicalShotList } from './research.ts';
import { logAudit } from './db.ts';
import { getGeminiStatus } from './gemini.ts';
import { runLongFormEpisode } from './pipeline.ts';

export interface SchedulerCycleResult {
  executed: boolean;
  motivo: string;
  ideiaSelecionada?: string;
  projetoCriadoId?: string;
  masterPath?: string;
  listaTomadas?: ReturnType<typeof generatePhysicalShotList>;
}

/**
 * Rotina de automação real de canal dark (desativada inicialmente: scheduler_enabled=false).
 * Quando ativada pelo operador:
 *   - escolhe a melhor ideia ainda não explorada dentro do teto de custos;
 *   - se houver prova física pendente, gera lista de tomadas e pula para próxima pauta documental;
 *   - se produceReal=true, gera o documentário completo (Gemini API se configurada + opt-in, senão motor local reconciliado) e deixa pronto para aprovação/envio!
 */
export async function runSchedulerCycleOnceAsync(
  db: DatabaseSync,
  options: { forceDryRunCheck?: boolean; produceReal?: boolean; duracao?: 'medio' | 'completo' } = {},
): Promise<SchedulerCycleResult> {
  const cfg = loadConfig();
  if (!cfg.scheduler_enabled && !options.forceDryRunCheck) {
    return { executed: false, motivo: 'Agendador desativado por padrão (scheduler_enabled=false). Ative explicitamente em Vozes & Config.' };
  }

  const explored = new Set(
    (db.prepare('SELECT titulo FROM projects').all() as { titulo: string }[]).map((r) => r.titulo.toLowerCase()),
  );
  const ideas = generateIdeasForProfile(db, cfg.main_profile, 5, !cfg.network_media_import);
  const chosen = ideas.find((i) => !explored.has(i.titulo.toLowerCase()) && i.custo_estimado_centavos <= cfg.paid_budget_brl * 100 && !i.status_evidencia.includes('requer_prova_fisica'));
  const physicalPending = ideas.find((i) => !explored.has(i.titulo.toLowerCase()) && i.status_evidencia === 'requer_prova_fisica');

  if (!chosen) {
    logAudit(db, 'scheduler', 'cycle_no_viable_idea', { profile: cfg.main_profile });
    return {
      executed: true,
      motivo: 'Nenhuma ideia documental viável encontrada dentro do teto neste ciclo. Nenhum conteúdo de preenchimento foi gerado.',
      listaTomadas: physicalPending ? generatePhysicalShotList(`pend-${cfg.main_profile}`, physicalPending.titulo) : undefined,
    };
  }

  if (options.produceReal) {
    const gemini = getGeminiStatus(cfg.allow_external_ai, cfg.gemini_model);
    const ep = await runLongFormEpisode(db, {
      tema: chosen.titulo,
      perfil: cfg.main_profile,
      duracao: options.duracao || 'medio',
      useGemini: gemini.enabled,
    });
    logAudit(db, 'scheduler', 'cycle_produced_episode', { id: ep.id, fonte: ep.fonteRoteiro, duracaoSec: ep.duracaoSec }, ep.id);
    return {
      executed: true,
      motivo: `Ciclo real concluído: episódio ${ep.id} (${ep.capitulos} caps, ${ep.duracaoSec}s, roteiro=${ep.fonteRoteiro}) pronto para revisão/publicação.`,
      ideiaSelecionada: chosen.titulo,
      projetoCriadoId: ep.id,
      masterPath: ep.masterPath,
      listaTomadas: physicalPending ? generatePhysicalShotList(`pend-${cfg.main_profile}`, physicalPending.titulo) : undefined,
    };
  }

  logAudit(db, 'scheduler', 'cycle_selected_idea', { profile: cfg.main_profile, titulo: chosen.titulo });
  return {
    executed: true,
    motivo: `Ideia documental viável selecionada (${chosen.titulo}) dentro do teto de R$ ${cfg.paid_budget_brl.toFixed(2)}.`,
    ideiaSelecionada: chosen.titulo,
    listaTomadas: physicalPending ? generatePhysicalShotList(`pend-${cfg.main_profile}`, physicalPending.titulo) : undefined,
  };
}

/**
 * Wrapper síncrono compatível com testes/CLI legados.
 */
export function runSchedulerCycleOnce(db: DatabaseSync, options: { forceDryRunCheck?: boolean } = {}): SchedulerCycleResult {
  const cfg = loadConfig();
  if (!cfg.scheduler_enabled && !options.forceDryRunCheck) {
    return { executed: false, motivo: 'Agendador desativado por padrão (scheduler_enabled=false). Ative explicitamente nas configurações.' };
  }
  const explored = new Set(
    (db.prepare('SELECT titulo FROM projects').all() as { titulo: string }[]).map((r) => r.titulo.toLowerCase()),
  );
  const ideas = generateIdeasForProfile(db, cfg.main_profile, 5, !cfg.network_media_import);
  const chosen = ideas.find((i) => !explored.has(i.titulo.toLowerCase()) && i.custo_estimado_centavos <= cfg.paid_budget_brl * 100 && !i.status_evidencia.includes('requer_prova_fisica'));
  const physicalPending = ideas.find((i) => !explored.has(i.titulo.toLowerCase()) && i.status_evidencia === 'requer_prova_fisica');
  if (!chosen) {
    return {
      executed: true,
      motivo: 'Nenhuma ideia documental viável encontrada dentro do teto neste ciclo.',
      listaTomadas: physicalPending ? generatePhysicalShotList(`pend-${cfg.main_profile}`, physicalPending.titulo) : undefined,
    };
  }
  return {
    executed: true,
    motivo: `Ideia documental viável selecionada (${chosen.titulo}) dentro do teto de R$ ${cfg.paid_budget_brl.toFixed(2)}.`,
    ideiaSelecionada: chosen.titulo,
    listaTomadas: physicalPending ? generatePhysicalShotList(`pend-${cfg.main_profile}`, physicalPending.titulo) : undefined,
  };
}

export function generateSystemdUserUnits(projectRoot: string): { service: string; timer: string } {
  const service = `[Unit]
Description=EstudioVideo - Automacao real de canal dark (usa config/overrides locais)

[Service]
Type=oneshot
WorkingDirectory=${projectRoot}
ExecStart=${projectRoot}/estudio agendador --produzir
`;
  const timer = `[Unit]
Description=Agenda recorrente do EstudioVideo (segunda e quinta as 09:00)

[Timer]
OnCalendar=Mon,Thu 09:00
Persistent=false

[Install]
WantedBy=timers.target
`;
  return { service, timer };
}
