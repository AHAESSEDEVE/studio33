import { randomUUID } from 'node:crypto';
import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { assertNotReferenceChannel } from '../core/config.ts';
import { hashObject, sha256File } from '../core/crypto.ts';
import { logAudit, withTransaction } from '../core/db.ts';
import {
  type Privacidade,
  ReciboSchema,
  SCHEMA_VERSION,
  YoutubePackageSchema,
} from '../core/schemas.ts';

export interface ApprovalRecord {
  id: string;
  project_id: string;
  revisao: number;
  canal_destino_id: string;
  privacidade: Privacidade;
  publish_at_utc: string | null;
  publico_infantil: number;
  conteudo_sintetico_realista: number;
  divulgacao_comercial: number;
  notificar_inscritos: number;
  hash_master: string;
  hash_vertical: string | null;
  hash_capa: string;
  hash_legenda: string;
  hash_metadata: string;
  emitido_por: string;
  status: string;
}

export interface CreateApprovalParams {
  projectId: string;
  projectDir: string;
  revisao: number;
  canalDestinoId: string;
  privacidade: Privacidade;
  publishAtUtc: string | null;
  publicoInfantil?: boolean;
  conteudoSinteticoRealista?: boolean;
  divulgacaoComercial?: boolean;
  notificarInscritos?: boolean;
  emitidoPor: 'operador_humano' | 'gerador_automatico';
  titulo: string;
  descricao: string;
}

export function formatUtcToBrt(isoUtc: string | null): string | null {
  if (!isoUtc) return null;
  const d = new Date(isoUtc);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(d) + ' (America/Sao_Paulo)';
}

export function computeBundleHashes(projectDir: string, meta: {
  titulo: string;
  descricao: string;
  privacidade: Privacidade;
  publishAtUtc: string | null;
  publicoInfantil: boolean;
  conteudoSinteticoRealista: boolean;
  divulgacaoComercial: boolean;
  notificarInscritos: boolean;
  canalDestinoId: string;
}) {
  const masterPath = join(projectDir, 'master.mp4');
  const verticalPath = join(projectDir, 'vertical.mp4');
  const capaPath = join(projectDir, 'capas', 'capa-1.jpg');
  const srtPath = join(projectDir, 'legendas.srt');
  if (!existsSync(masterPath)) throw new Error('master.mp4 ausente para aprovação.');
  if (!existsSync(capaPath)) throw new Error('capas/capa-1.jpg ausente para aprovação.');
  if (!existsSync(srtPath)) throw new Error('legendas.srt ausente para aprovação.');
  return {
    hashMaster: sha256File(masterPath),
    hashVertical: existsSync(verticalPath) ? sha256File(verticalPath) : null,
    hashCapa: sha256File(capaPath),
    hashLegenda: sha256File(srtPath),
    hashMetadata: hashObject(meta),
    masterBytes: statSync(masterPath).size,
  };
}

export function createPublicationApproval(db: DatabaseSync, p: CreateApprovalParams): ApprovalRecord {
  if (p.emitidoPor !== 'operador_humano') {
    throw new Error('Autorização rejeitada: o gerador de conteúdo não pode autorizar a própria publicação.');
  }
  assertNotReferenceChannel(p.canalDestinoId);
  if (p.publishAtUtc) {
    const dt = new Date(p.publishAtUtc);
    if (Number.isNaN(dt.getTime())) throw new Error('Data publishAt UTC inválida.');
    if (p.privacidade !== 'private') {
      throw new Error('Agendamento via YouTube Data API exige privacyStatus="private" com publishAt UTC futuro.');
    }
  }
  const hashes = computeBundleHashes(p.projectDir, {
    titulo: p.titulo,
    descricao: p.descricao,
    privacidade: p.privacidade,
    publishAtUtc: p.publishAtUtc,
    publicoInfantil: Boolean(p.publicoInfantil),
    conteudoSinteticoRealista: Boolean(p.conteudoSinteticoRealista),
    divulgacaoComercial: Boolean(p.divulgacaoComercial),
    notificarInscritos: Boolean(p.notificarInscritos),
    canalDestinoId: p.canalDestinoId,
  });

  const id = `apr-${randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO approvals (
      id, project_id, revisao, canal_destino_id, privacidade, publish_at_utc,
      publico_infantil, conteudo_sintetico_realista, divulgacao_comercial, notificar_inscritos,
      hash_master, hash_vertical, hash_capa, hash_legenda, hash_metadata,
      emitido_por, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ativo', ?)
  `).run(
    id, p.projectId, p.revisao, p.canalDestinoId, p.privacidade, p.publishAtUtc,
    p.publicoInfantil ? 1 : 0, p.conteudoSinteticoRealista ? 1 : 0, p.divulgacaoComercial ? 1 : 0, p.notificarInscritos ? 1 : 0,
    hashes.hashMaster, hashes.hashVertical, hashes.hashCapa, hashes.hashLegenda, hashes.hashMetadata,
    p.emitidoPor, now,
  );
  logAudit(db, 'operator', 'approval_created', { approvalId: id, canal: p.canalDestinoId, privacidade: p.privacidade, publishAt: p.publishAtUtc }, p.projectId);
  return db.prepare('SELECT * FROM approvals WHERE id = ?').get(id) as unknown as ApprovalRecord;
}

export function revokeApproval(db: DatabaseSync, approvalId: string, motivo: string): void {
  db.prepare(`
    UPDATE approvals SET status = 'revogado', motivo_revogacao = ?, revoked_at = ? WHERE id = ?
  `).run(motivo, new Date().toISOString(), approvalId);
  logAudit(db, 'operator', 'approval_revoked', { approvalId, motivo });
}

export interface SimulateUploadFaults {
  tokenRevogado?: boolean;
  canalRemotoDivergente?: string;
  falhaCapa?: boolean;
  falhaLegenda?: boolean;
  timeoutUltimoBloco?: boolean;
  reconciliarRemotoEncontradoId?: string | null;
  nowMs?: number;
}

export interface UploadExecutionResult {
  ok: boolean;
  estado: 'enviado' | 'processando' | 'agendado' | 'privado' | 'nao_listado' | 'publicado' | 'pausado_incerto' | 'bloqueado' | 'falha_parcial';
  simulado: boolean;
  uploadId: string;
  videoRemotoId: string | null;
  motivo: string;
  recibo?: ReturnType<typeof ReciboSchema.parse>;
}

/**
 * Conector local simulado completo para testar todas as garantias de publicação sem upload real.
 */
export function executeSimulatedUpload(
  db: DatabaseSync,
  params: {
    approvalId: string;
    projectDir: string;
    titulo: string;
    descricao: string;
    canalConectadoId: string;
    faults?: SimulateUploadFaults;
  },
): UploadExecutionResult {
  const faults = params.faults ?? {};
  const nowMs = faults.nowMs ?? Date.now();
  const apr = db.prepare('SELECT * FROM approvals WHERE id = ?').get(params.approvalId) as unknown as ApprovalRecord | undefined;
  if (!apr) {
    return { ok: false, estado: 'bloqueado', simulado: true, uploadId: '', videoRemotoId: null, motivo: 'Aprovação não encontrada.' };
  }
  if (apr.status !== 'ativo') {
    return { ok: false, estado: 'bloqueado', simulado: true, uploadId: '', videoRemotoId: null, motivo: `Aprovação inativa (${apr.status}).` };
  }
  if (apr.emitido_por !== 'operador_humano') {
    return { ok: false, estado: 'bloqueado', simulado: true, uploadId: '', videoRemotoId: null, motivo: 'Autorização emitida pelo gerador é inválida.' };
  }
  assertNotReferenceChannel(apr.canal_destino_id);
  if (faults.tokenRevogado) {
    return { ok: false, estado: 'bloqueado', simulado: true, uploadId: '', videoRemotoId: null, motivo: 'Credencial OAuth expirada ou revogada. Reconecte o canal.' };
  }
  const effectiveRemoteChannel = faults.canalRemotoDivergente ?? params.canalConectadoId;
  if (effectiveRemoteChannel !== apr.canal_destino_id) {
    return {
      ok: false, estado: 'bloqueado', simulado: true, uploadId: '', videoRemotoId: null,
      motivo: `Divergência de canal: aprovado para "${apr.canal_destino_id}", conectado a "${effectiveRemoteChannel}".`,
    };
  }

  // Revalidar hashes do pacote antes do envio (invalida se arquivo mudou após aprovação!)
  const hashes = computeBundleHashes(params.projectDir, {
    titulo: params.titulo,
    descricao: params.descricao,
    privacidade: apr.privacidade,
    publishAtUtc: apr.publish_at_utc,
    publicoInfantil: apr.publico_infantil === 1,
    conteudoSinteticoRealista: apr.conteudo_sintetico_realista === 1,
    divulgacaoComercial: apr.divulgacao_comercial === 1,
    notificarInscritos: apr.notificar_inscritos === 1,
    canalDestinoId: apr.canal_destino_id,
  });
  if (
    hashes.hashMaster !== apr.hash_master ||
    hashes.hashCapa !== apr.hash_capa ||
    hashes.hashLegenda !== apr.hash_legenda ||
    hashes.hashVertical !== apr.hash_vertical ||
    hashes.hashMetadata !== apr.hash_metadata
  ) {
    revokeApproval(db, apr.id, 'Arquivo ou metadados alterados após a aprovação.');
    return {
      ok: false, estado: 'bloqueado', simulado: true, uploadId: '', videoRemotoId: null,
      motivo: 'Permissão invalidada: arquivo de vídeo, capa, legenda ou metadados foi modificado após a aprovação.',
    };
  }

  // Revalidar horário de agendamento imediatamente antes de enviar
  if (apr.publish_at_utc) {
    const pubMs = new Date(apr.publish_at_utc).getTime();
    if (pubMs <= nowMs) {
      return {
        ok: false, estado: 'bloqueado', simulado: true, uploadId: '', videoRemotoId: null,
        motivo: `Horário agendado (${apr.publish_at_utc}) já passou. O sistema NÃO publica imediatamente sem nova autorização.`,
      };
    }
  }

  const intentKey = `${apr.project_id}:rev${apr.revisao}:${apr.canal_destino_id}`;
  return withTransaction(db, () => {
    let row = db.prepare('SELECT * FROM uploads WHERE intent_key = ?').get(intentKey) as
      | {
          id: string;
          estado: string;
          video_remoto_id: string | null;
          capa_enviada: number;
          legenda_enviada: number;
          processamento_ok: number;
        }
      | undefined;

    const nowIso = new Date(nowMs).toISOString();
    if (!row) {
      const uid = `upl-sim-${randomUUID().slice(0, 10)}`;
      db.prepare(`
        INSERT INTO uploads (
          id, intent_key, project_id, revisao, approval_id, canal_destino_id, simulado,
          estado, session_uri, bytes_enviados, bytes_total, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 1, 'envio', ?, 0, ?, ?, ?)
      `).run(uid, intentKey, apr.project_id, apr.revisao, apr.id, apr.canal_destino_id, `sim://resumable/${uid}`, hashes.masterBytes, nowIso, nowIso);
      row = { id: uid, estado: 'envio', video_remoto_id: null, capa_enviada: 0, legenda_enviada: 0, processamento_ok: 0 };
    }

    // Se já houve timeout incerto no último bloco, reconciliar antes de qualquer reenvio!
    if (row.estado === 'pausado_incerto' && !row.video_remoto_id) {
      if (faults.reconciliarRemotoEncontradoId) {
        row.video_remoto_id = faults.reconciliarRemotoEncontradoId;
        db.prepare('UPDATE uploads SET video_remoto_id = ?, estado = ?, updated_at = ? WHERE id = ?').run(
          row.video_remoto_id, 'processando', nowIso, row.id,
        );
      } else {
        return {
          ok: false, estado: 'pausado_incerto', simulado: true, uploadId: row.id, videoRemotoId: null,
          motivo: 'Resultado incerto de envio anterior. Reenvio cego bloqueado; reconcilie a sessão remota primeiro.',
        };
      }
    }

    // Upload do vídeo (só executa se ainda não tiver video_remoto_id — evita duplicação!)
    if (!row.video_remoto_id) {
      if (faults.timeoutUltimoBloco) {
        db.prepare(`UPDATE uploads SET estado = 'pausado_incerto', bytes_enviados = ?, ultimo_erro = ?, updated_at = ? WHERE id = ?`).run(
          hashes.masterBytes, 'Timeout simulado após o último bloco. Reconciliação obrigatória.', nowIso, row.id,
        );
        logAudit(db, 'publisher_sim', 'upload_timeout_uncertain', { uploadId: row.id, intentKey }, apr.project_id);
        return {
          ok: false, estado: 'pausado_incerto', simulado: true, uploadId: row.id, videoRemotoId: null,
          motivo: 'Timeout após último bloco: estado pausado como incerto. Nenhum segundo envio foi feito.',
        };
      }
      row.video_remoto_id = `SIMVID_${randomUUID().slice(0, 11)}`;
      db.prepare(`UPDATE uploads SET video_remoto_id = ?, bytes_enviados = ?, processamento_ok = 1, privacidade_remota = 'private', estado = 'processando', updated_at = ? WHERE id = ?`).run(
        row.video_remoto_id, hashes.masterBytes, nowIso, row.id,
      );
      row.processamento_ok = 1;
    }

    // Capa (retomável independentemente sem reenviar vídeo)
    if (row.capa_enviada === 0) {
      if (faults.falhaCapa) {
        db.prepare(`UPDATE uploads SET ultimo_erro = ?, updated_at = ? WHERE id = ?`).run('Falha simulada em thumbnails.set (vídeo mantido privado).', nowIso, row.id);
        return {
          ok: false, estado: 'falha_parcial', simulado: true, uploadId: row.id, videoRemotoId: row.video_remoto_id,
          motivo: 'Vídeo enviado e mantido privado; falha ao enviar capa. Retomada reenviará somente a capa.',
        };
      }
      row.capa_enviada = 1;
      db.prepare('UPDATE uploads SET capa_enviada = 1, updated_at = ? WHERE id = ?').run(nowIso, row.id);
    }

    // Legenda (retomável independentemente sem reenviar vídeo nem capa)
    if (row.legenda_enviada === 0) {
      if (faults.falhaLegenda) {
        db.prepare(`UPDATE uploads SET ultimo_erro = ?, updated_at = ? WHERE id = ?`).run('Falha simulada em captions.insert (vídeo mantido privado).', nowIso, row.id);
        return {
          ok: false, estado: 'falha_parcial', simulado: true, uploadId: row.id, videoRemotoId: row.video_remoto_id,
          motivo: 'Vídeo e capa prontos; falha na legenda. Retomada reenviará somente a legenda.',
        };
      }
      row.legenda_enviada = 1;
      db.prepare('UPDATE uploads SET legenda_enviada = 1, updated_at = ? WHERE id = ?').run(nowIso, row.id);
    }

    // Transição final conforme consentimento
    let estadoFinal: UploadExecutionResult['estado'] = 'privado';
    if (apr.publish_at_utc) {
      estadoFinal = 'agendado';
    } else if (apr.privacidade === 'public') {
      estadoFinal = 'publicado';
    } else if (apr.privacidade === 'unlisted') {
      estadoFinal = 'nao_listado';
    }

    const recibo = ReciboSchema.parse({
      schema_version: SCHEMA_VERSION,
      projeto_id: apr.project_id,
      revisao: apr.revisao,
      simulado: true,
      dry_run: true,
      status_final: estadoFinal,
      canal_destino_id: apr.canal_destino_id,
      video_remoto_id: row.video_remoto_id,
      privacidade_aplicada: apr.privacidade,
      publish_at_utc: apr.publish_at_utc,
      hash_master_sha256: hashes.hashMaster,
      hash_vertical_sha256: hashes.hashVertical,
      hash_capa_sha256: hashes.hashCapa,
      hash_legenda_sha256: hashes.hashLegenda,
      gastos_externos_centavos: 0,
      etapas_concluidas: ['videos.insert (simulado)', 'processing (simulado)', 'thumbnails.set (simulado)', 'captions.insert (simulado)', `status=${estadoFinal}`],
      aviso: 'RECIBO SIMULADO — Nenhum dado foi enviado ao YouTube. Nenhum custo externo foi incorrido.',
      emitido_em: nowIso,
    });

    db.prepare(`
      UPDATE uploads
         SET estado = ?, privacidade_remota = ?, publish_at_utc = ?, ultimo_erro = NULL, recibo_json = ?, updated_at = ?
       WHERE id = ?
    `).run(estadoFinal, apr.privacidade, apr.publish_at_utc, JSON.stringify(recibo), nowIso, row.id);

    logAudit(db, 'publisher_sim', 'upload_completed_sim', { uploadId: row.id, videoRemotoId: row.video_remoto_id, estadoFinal }, apr.project_id);
    return {
      ok: true,
      estado: estadoFinal,
      simulado: true,
      uploadId: row.id,
      videoRemotoId: row.video_remoto_id,
      motivo: `Envio simulado concluído com estado "${estadoFinal}".`,
      recibo,
    };
  });
}

export function cancelSimulatedSchedule(db: DatabaseSync, uploadId: string): { ok: boolean; confirmacao: string } {
  const row = db.prepare('SELECT id, estado, video_remoto_id FROM uploads WHERE id = ?').get(uploadId) as
    | { id: string; estado: string; video_remoto_id: string | null }
    | undefined;
  if (!row) return { ok: false, confirmacao: 'Envio não encontrado.' };
  if (row.estado !== 'agendado') return { ok: false, confirmacao: `Envio não está agendado (estado atual: ${row.estado}).` };
  db.prepare(`UPDATE uploads SET estado = 'privado', publish_at_utc = NULL, updated_at = ? WHERE id = ?`).run(new Date().toISOString(), uploadId);
  return { ok: true, confirmacao: `Agendamento remoto simulado de ${row.video_remoto_id} cancelado e confirmado como privado (nenhum vídeo foi apagado).` };
}

export { YoutubePackageSchema };
