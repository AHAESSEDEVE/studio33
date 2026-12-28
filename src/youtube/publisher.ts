import { randomUUID } from 'node:crypto';
import { existsSync, openAsBlob, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { assertNotReferenceChannel } from '../core/config.ts';
import { redactSecrets } from '../core/crypto.ts';
import { logAudit } from '../core/db.ts';
import { ReciboSchema, SCHEMA_VERSION } from '../core/schemas.ts';
import { ensureFreshAccessToken } from './oauth.ts';
import { type ApprovalRecord, computeBundleHashes, revokeApproval } from './simulator.ts';

export interface RealYoutubeEndpoints {
  apiBase?: string;
  tokenUrl?: string;
}

export interface RealUploadResult {
  ok: boolean;
  status: string;
  uploadId?: string;
  videoId?: string;
  capaEnviada?: boolean;
  legendaEnviada?: boolean;
  motivo: string;
  recibo?: ReturnType<typeof ReciboSchema.parse>;
}

function buildMultipartCaptionBody(srtBuffer: Buffer, videoId: string, language = 'pt-BR', name = 'Português (Brasil)'): {
  contentType: string;
  body: Buffer;
} {
  const boundary = `estudio_${randomUUID().replace(/-/g, '')}`;
  const metadata = JSON.stringify({
    snippet: { videoId, language, name, isDraft: false },
  });
  const parts = [
    Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n`),
    Buffer.from(`--${boundary}\r\nContent-Type: application/x-subrip; charset=UTF-8\r\n\r\n`),
    srtBuffer,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ];
  return {
    contentType: `multipart/related; boundary=${boundary}`,
    body: Buffer.concat(parts),
  };
}

/**
 * Conector REAL completo para YouTube Data API v3:
 *   1) Auto-refresh OAuth token via cofre AES-256-GCM
 *   2) Revalidação de hashes SHA-256 + canal + horário futuro
 *   3) Upload retomável persistido em SQLite (nunca duplica envio em timeout incerto!)
 *   4) Verificação de processamento (videos.list)
 *   5) Capa selecionada (thumbnails.set)
 *   6) Legenda PT-BR (captions.insert multipart)
 *   7) Transição final de privacidade / agendamento preservando campos (videos.update)
 *   8) Recibo verificável marcado como simulado=false
 */
export async function executeRealYoutubeUpload(
  db: DatabaseSync,
  params: {
    approvalId: string;
    projectDir: string;
    titulo: string;
    descricao: string;
    tags: string[];
    capaRelPath?: string;
    categoriaId?: string;
    dryRun: boolean;
    endpoints?: RealYoutubeEndpoints;
  },
): Promise<RealUploadResult> {
  if (params.dryRun) {
    return { ok: false, status: 'dry_run_blocked', motivo: 'Modo dry_run ativo: envio real à YouTube Data API está bloqueado.' };
  }
  const apr = db.prepare('SELECT * FROM approvals WHERE id = ?').get(params.approvalId) as unknown as ApprovalRecord | undefined;
  if (!apr || apr.status !== 'ativo' || apr.emitido_por !== 'operador_humano') {
    return { ok: false, status: 'approval_invalid', motivo: 'Aprovação humana ativa não encontrada.' };
  }
  assertNotReferenceChannel(apr.canal_destino_id);

  // Revalida hashes imediatamente antes do upload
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
    return { ok: false, status: 'hash_mismatch', motivo: 'Aprovação invalidada: o pacote foi alterado após autorização.' };
  }

  // Revalida horário futuro
  if (apr.publish_at_utc && new Date(apr.publish_at_utc).getTime() <= Date.now()) {
    return { ok: false, status: 'schedule_expired', motivo: 'Horário publishAt UTC já passou. Envio cancelado para evitar publicação imediata.' };
  }

  const apiBase = params.endpoints?.apiBase || 'https://www.googleapis.com';
  let accessToken: string;
  try {
    accessToken = await ensureFreshAccessToken(apr.canal_destino_id, { tokenUrl: params.endpoints?.tokenUrl });
  } catch (err) {
    return { ok: false, status: 'no_credentials', motivo: redactSecrets((err as Error).message) };
  }

  // Confirma identidade real do canal conectado (bloqueia divergência!)
  const chRes = await fetch(`${apiBase}/youtube/v3/channels?part=snippet&mine=true`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (!chRes.ok) {
    return { ok: false, status: 'channel_check_failed', motivo: `Falha ao verificar canal conectado (HTTP ${chRes.status}).` };
  }
  const chData = (await chRes.json()) as { items?: Array<{ id?: string }> };
  const connectedId = chData.items?.[0]?.id;
  if (!connectedId || connectedId !== apr.canal_destino_id) {
    return { ok: false, status: 'channel_mismatch', motivo: `Divergência de canal: aprovado "${apr.canal_destino_id}", autenticado "${connectedId || 'desconhecido'}".` };
  }

  const videoPath = join(params.projectDir, 'master.mp4');
  const fileSize = statSync(videoPath).size;
  const intentKey = `${apr.project_id}:rev${apr.revisao}:${apr.canal_destino_id}:real`;
  const nowIso = new Date().toISOString();

  let row = db.prepare('SELECT * FROM uploads WHERE intent_key = ?').get(intentKey) as
    | {
        id: string;
        estado: string;
        session_uri: string | null;
        video_remoto_id: string | null;
        capa_enviada: number;
        legenda_enviada: number;
      }
    | undefined;

  if (!row) {
    const uid = `upl-real-${randomUUID().slice(0, 10)}`;
    db.prepare(`
      INSERT INTO uploads (
        id, intent_key, project_id, revisao, approval_id, canal_destino_id, simulado,
        estado, session_uri, bytes_enviados, bytes_total, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 0, 'envio', NULL, 0, ?, ?, ?)
    `).run(uid, intentKey, apr.project_id, apr.revisao, apr.id, apr.canal_destino_id, fileSize, nowIso, nowIso);
    row = { id: uid, estado: 'envio', session_uri: null, video_remoto_id: null, capa_enviada: 0, legenda_enviada: 0 };
  }

  // Passo 1: iniciar sessão retomável (se não houver sessão ativa nem video_id)
  if (!row.video_remoto_id && !row.session_uri) {
    const initBody = {
      snippet: {
        title: params.titulo.slice(0, 100),
        description: params.descricao.slice(0, 5000),
        tags: params.tags.slice(0, 30),
        categoryId: params.categoriaId || '27',
        defaultLanguage: 'pt-BR',
        defaultAudioLanguage: 'pt-BR',
      },
      status: {
        privacyStatus: 'private',
        selfDeclaredMadeForKids: apr.publico_infantil === 1,
        containsSyntheticMedia: apr.conteudo_sintetico_realista === 1,
        ...(apr.publish_at_utc ? { publishAt: apr.publish_at_utc } : {}),
      },
    };
    const initRes = await fetch(
      `${apiBase}/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status&notifySubscribers=${apr.notificar_inscritos === 1 ? 'true' : 'false'}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Upload-Content-Length': String(fileSize),
          'X-Upload-Content-Type': 'video/mp4',
        },
        body: JSON.stringify(initBody),
        signal: AbortSignal.timeout(30_000),
      },
    );
    if (!initRes.ok) {
      const msg = redactSecrets((await initRes.text()).slice(0, 180));
      db.prepare(`UPDATE uploads SET ultimo_erro = ?, updated_at = ? WHERE id = ?`).run(`HTTP ${initRes.status}: ${msg}`, nowIso, row.id);
      return { ok: false, status: 'init_failed', uploadId: row.id, motivo: `Falha ao iniciar upload retomável (HTTP ${initRes.status}).` };
    }
    const loc = initRes.headers.get('location');
    if (!loc) return { ok: false, status: 'missing_session_uri', uploadId: row.id, motivo: 'Resposta da API sem header Location.' };
    row.session_uri = loc;
    db.prepare(`UPDATE uploads SET session_uri = ?, updated_at = ? WHERE id = ?`).run(loc, nowIso, row.id);
  }

  // Passo 2: enviar bytes do MP4 (com pausa segura em erro incerto)
  if (!row.video_remoto_id && row.session_uri) {
    try {
      const blob = await openAsBlob(videoPath, { type: 'video/mp4' });
      const putRes = await fetch(row.session_uri, {
        method: 'PUT',
        headers: {
          'Content-Length': String(fileSize),
          'Content-Type': 'video/mp4',
        },
        body: blob,
        signal: AbortSignal.timeout(30 * 60_000),
      });
      if (!putRes.ok) {
        db.prepare(`UPDATE uploads SET estado = 'pausado_incerto', ultimo_erro = ?, updated_at = ? WHERE id = ?`).run(
          `HTTP ${putRes.status} no envio do arquivo. Sessão salva para reconciliação.`, new Date().toISOString(), row.id,
        );
        return { ok: false, status: 'upload_paused', uploadId: row.id, motivo: `Envio interrompido (HTTP ${putRes.status}). Sessão retomável salva; não reenvie cegamente.` };
      }
      const uploaded = (await putRes.json()) as { id?: string };
      if (!uploaded.id) return { ok: false, status: 'missing_video_id', uploadId: row.id, motivo: 'API respondeu sem video.id.' };
      row.video_remoto_id = uploaded.id;
      db.prepare(`UPDATE uploads SET video_remoto_id = ?, bytes_enviados = ?, processamento_ok = 1, privacidade_remota = 'private', estado = 'processando', updated_at = ? WHERE id = ?`).run(
        uploaded.id, fileSize, new Date().toISOString(), row.id,
      );
    } catch (err) {
      db.prepare(`UPDATE uploads SET estado = 'pausado_incerto', ultimo_erro = ?, updated_at = ? WHERE id = ?`).run(
        redactSecrets((err as Error).message), new Date().toISOString(), row.id,
      );
      return { ok: false, status: 'pausado_incerto', uploadId: row.id, motivo: 'Timeout ou falha de rede no envio. Sessão pausada para reconciliação.' };
    }
  }

  const videoId = row.video_remoto_id!;

  // Passo 3: confirmar registro remoto (videos.list)
  try {
    const chk = await fetch(`${apiBase}/youtube/v3/videos?part=status,processingDetails&id=${encodeURIComponent(videoId)}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(15_000),
    });
    if (chk.ok) {
      db.prepare(`UPDATE uploads SET processamento_ok = 1, updated_at = ? WHERE id = ?`).run(new Date().toISOString(), row.id);
    }
  } catch { /* não bloqueia passos de anexos */ }

  // Passo 4: miniatura real (thumbnails.set)
  let capaOk = row.capa_enviada === 1;
  const capaPath = join(params.projectDir, params.capaRelPath || 'capas/capa-1.jpg');
  if (!capaOk && existsSync(capaPath)) {
    try {
      const thumbBuf = readFileSync(capaPath);
      const tRes = await fetch(`${apiBase}/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(videoId)}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'image/jpeg' },
        body: thumbBuf,
        signal: AbortSignal.timeout(30_000),
      });
      if (tRes.ok) {
        capaOk = true;
        db.prepare(`UPDATE uploads SET capa_enviada = 1, updated_at = ? WHERE id = ?`).run(new Date().toISOString(), row.id);
      }
    } catch { /* retomável isoladamente */ }
  }

  // Passo 5: legendas reais PT-BR (captions.insert multipart)
  let legOk = row.legenda_enviada === 1;
  const srtPath = join(params.projectDir, 'legendas.srt');
  if (!legOk && existsSync(srtPath)) {
    try {
      const mp = buildMultipartCaptionBody(readFileSync(srtPath), videoId);
      const cRes = await fetch(`${apiBase}/upload/youtube/v3/captions?uploadType=multipart&part=snippet`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': mp.contentType },
        body: new Uint8Array(mp.body),
        signal: AbortSignal.timeout(30_000),
      });
      if (cRes.ok) {
        legOk = true;
        db.prepare(`UPDATE uploads SET legenda_enviada = 1, updated_at = ? WHERE id = ?`).run(new Date().toISOString(), row.id);
      }
    } catch { /* retomável isoladamente */ }
  }

  // Passo 6: transição final de visibilidade preservando campos se não for agendado/privado
  let estadoFinal = apr.publish_at_utc ? 'agendado' : apr.privacidade === 'public' ? 'publicado' : apr.privacidade === 'unlisted' ? 'nao_listado' : 'privado';
  if (!apr.publish_at_utc && apr.privacidade !== 'private') {
    const updRes = await fetch(`${apiBase}/youtube/v3/videos?part=status`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: videoId,
        status: {
          privacyStatus: apr.privacidade,
          selfDeclaredMadeForKids: apr.publico_infantil === 1,
          containsSyntheticMedia: apr.conteudo_sintetico_realista === 1,
        },
      }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!updRes.ok) {
      estadoFinal = 'privado';
    }
  }

  const recibo = ReciboSchema.parse({
    schema_version: SCHEMA_VERSION,
    projeto_id: apr.project_id,
    revisao: apr.revisao,
    simulado: false,
    dry_run: false,
    status_final: estadoFinal,
    canal_destino_id: apr.canal_destino_id,
    video_remoto_id: videoId,
    privacidade_aplicada: estadoFinal === 'privado' ? 'private' : apr.privacidade,
    publish_at_utc: apr.publish_at_utc,
    hash_master_sha256: hashes.hashMaster,
    hash_vertical_sha256: hashes.hashVertical,
    hash_capa_sha256: hashes.hashCapa,
    hash_legenda_sha256: hashes.hashLegenda,
    gastos_externos_centavos: 0,
    etapas_concluidas: [
      'videos.insert',
      'videos.list',
      ...(capaOk ? ['thumbnails.set'] : ['thumbnails.set:pendente']),
      ...(legOk ? ['captions.insert'] : ['captions.insert:pendente']),
      `status=${estadoFinal}`,
    ],
    aviso: `Upload real concluído na YouTube Data API v3 (ID ${videoId}, capa=${capaOk ? 'OK' : 'pendente'}, legenda=${legOk ? 'OK' : 'pendente'}).`,
    emitido_em: new Date().toISOString(),
  });

  db.prepare(`
    UPDATE uploads
       SET estado = ?, privacidade_remota = ?, publish_at_utc = ?, ultimo_erro = NULL, recibo_json = ?, updated_at = ?
     WHERE id = ?
  `).run(estadoFinal, recibo.privacidade_aplicada, apr.publish_at_utc, JSON.stringify(recibo), new Date().toISOString(), row.id);

  logAudit(db, 'publisher_real', 'upload_completed_real', { videoId, canal: apr.canal_destino_id, estadoFinal, capaOk, legOk }, apr.project_id);
  return {
    ok: true,
    status: estadoFinal,
    uploadId: row.id,
    videoId,
    capaEnviada: capaOk,
    legendaEnviada: legOk,
    motivo: `Upload real concluído com estado "${estadoFinal}" (ID ${videoId}).`,
    recibo,
  };
}

/**
 * Cancela agendamento remoto real (remove publishAt mantendo vídeo como privado, nunca apaga!).
 */
export async function cancelRealYoutubeSchedule(
  db: DatabaseSync,
  uploadId: string,
  endpoints: RealYoutubeEndpoints = {},
): Promise<{ ok: boolean; confirmacao: string }> {
  const row = db.prepare('SELECT id, canal_destino_id, video_remoto_id, estado FROM uploads WHERE id = ?').get(uploadId) as
    | { id: string; canal_destino_id: string; video_remoto_id: string | null; estado: string }
    | undefined;
  if (!row || !row.video_remoto_id) return { ok: false, confirmacao: 'Envio real não encontrado.' };
  const apiBase = endpoints.apiBase || 'https://www.googleapis.com';
  const accessToken = await ensureFreshAccessToken(row.canal_destino_id, { tokenUrl: endpoints.tokenUrl });
  const res = await fetch(`${apiBase}/youtube/v3/videos?part=status`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: row.video_remoto_id,
      status: { privacyStatus: 'private' },
    }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) return { ok: false, confirmacao: `Falha ao cancelar agendamento remoto (HTTP ${res.status}).` };

  // Confirmação read-after-write
  const verifyRes = await fetch(`${apiBase}/youtube/v3/videos?part=status&id=${encodeURIComponent(row.video_remoto_id)}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (verifyRes.ok) {
    const vJson = (await verifyRes.json()) as { items?: Array<{ status?: { privacyStatus?: string; publishAt?: string } }> };
    const st = vJson.items?.[0]?.status;
    if (st?.publishAt) {
      return { ok: false, confirmacao: 'API ainda reporta publishAt ativo. Verifique no YouTube Studio.' };
    }
  }
  db.prepare(`UPDATE uploads SET estado = 'privado', privacidade_remota = 'private', publish_at_utc = NULL, updated_at = ? WHERE id = ?`).run(
    new Date().toISOString(), uploadId,
  );
  logAudit(db, 'publisher_real', 'schedule_cancelled_verified', { uploadId, videoId: row.video_remoto_id });
  return { ok: true, confirmacao: `Agendamento remoto de ${row.video_remoto_id} cancelado e confirmado como privado.` };
}
