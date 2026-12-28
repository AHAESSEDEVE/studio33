import { DatabaseSync } from 'node:sqlite';
import { DB_PATH, ensureRuntimeDirs } from './paths.ts';
import { redactSecrets } from './crypto.ts';

let singletonDb: DatabaseSync | null = null;
let singletonDbPath: string | null = null;

export interface Migration {
  version: number;
  name: string;
  sql: string;
}

const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'initial_schema',
    sql: `
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY,
        perfil TEXT NOT NULL,
        idioma TEXT NOT NULL DEFAULT 'pt-BR',
        moeda TEXT NOT NULL DEFAULT 'BRL',
        modo TEXT NOT NULL DEFAULT 'criacao_original',
        tipo TEXT NOT NULL DEFAULT 'simulacao',
        titulo TEXT NOT NULL,
        estado TEXT NOT NULL DEFAULT 'rascunho',
        revisao INTEGER NOT NULL DEFAULT 1,
        publicavel INTEGER NOT NULL DEFAULT 0,
        canal_destino TEXT,
        orcamento_centavos INTEGER NOT NULL DEFAULT 0,
        fonte_entrada TEXT NOT NULL DEFAULT '',
        brief_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS stage_artifacts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id TEXT NOT NULL,
        stage TEXT NOT NULL,
        input_hash TEXT NOT NULL,
        output_path TEXT,
        output_hash TEXT,
        status TEXT NOT NULL DEFAULT 'ok',
        metadata_json TEXT NOT NULL DEFAULT '{}',
        updated_at TEXT NOT NULL,
        UNIQUE(project_id, stage),
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS jobs (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        kind TEXT NOT NULL,
        dedup_key TEXT NOT NULL UNIQUE,
        payload_json TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'queued',
        attempts INTEGER NOT NULL DEFAULT 0,
        max_attempts INTEGER NOT NULL DEFAULT 3,
        next_run_at INTEGER NOT NULL DEFAULT 0,
        lease_owner TEXT,
        lease_expires_at INTEGER,
        last_error TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_jobs_status_run ON jobs(status, next_run_at);

      CREATE TABLE IF NOT EXISTS sources (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        tipo TEXT NOT NULL,
        titulo TEXT NOT NULL,
        url_ou_arquivo TEXT NOT NULL,
        data_consulta TEXT NOT NULL,
        data_fato TEXT,
        trecho_evidencia TEXT NOT NULL,
        depende_gravacao_fisica INTEGER NOT NULL DEFAULT 0,
        data_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS assets_rights (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        origem TEXT NOT NULL,
        titular TEXT NOT NULL,
        licenca TEXT NOT NULL,
        hash_sha256 TEXT NOT NULL,
        status TEXT NOT NULL,
        data_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS trends (
        id TEXT PRIMARY KEY,
        origem TEXT NOT NULL,
        regiao TEXT NOT NULL,
        data_coleta TEXT NOT NULL,
        titulo TEXT NOT NULL,
        perfil TEXT NOT NULL,
        evidencia_json TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'aberta'
      );

      CREATE TABLE IF NOT EXISTS ideas (
        id TEXT PRIMARY KEY,
        perfil TEXT NOT NULL,
        titulo TEXT NOT NULL,
        pontuacao_editorial INTEGER NOT NULL,
        status_evidencia TEXT NOT NULL,
        data_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS costs (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        escopo TEXT NOT NULL,
        referencia_id TEXT NOT NULL,
        categoria TEXT NOT NULL,
        descricao TEXT NOT NULL,
        moeda TEXT NOT NULL DEFAULT 'BRL',
        estimado_centavos INTEGER NOT NULL DEFAULT 0,
        reservado_centavos INTEGER NOT NULL DEFAULT 0,
        realizado_centavos INTEGER NOT NULL DEFAULT 0,
        externo_pago INTEGER NOT NULL DEFAULT 0,
        dedup_key TEXT UNIQUE,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS budget_reservations (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        dedup_key TEXT NOT NULL UNIQUE,
        amount_centavos INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'reserved',
        reason TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS editorial_reviews (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        motivo TEXT NOT NULL,
        risco_nivel TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pendente',
        notas TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        resolved_at TEXT
      );

      CREATE TABLE IF NOT EXISTS approvals (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        revisao INTEGER NOT NULL,
        canal_destino_id TEXT NOT NULL,
        privacidade TEXT NOT NULL,
        publish_at_utc TEXT,
        publico_infantil INTEGER NOT NULL DEFAULT 0,
        conteudo_sintetico_realista INTEGER NOT NULL DEFAULT 0,
        divulgacao_comercial INTEGER NOT NULL DEFAULT 0,
        notificar_inscritos INTEGER NOT NULL DEFAULT 0,
        hash_master TEXT NOT NULL,
        hash_vertical TEXT,
        hash_capa TEXT NOT NULL,
        hash_legenda TEXT NOT NULL,
        hash_metadata TEXT NOT NULL,
        emitido_por TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'ativo',
        motivo_revogacao TEXT,
        created_at TEXT NOT NULL,
        revoked_at TEXT
      );

      CREATE TABLE IF NOT EXISTS uploads (
        id TEXT PRIMARY KEY,
        intent_key TEXT NOT NULL UNIQUE,
        project_id TEXT NOT NULL,
        revisao INTEGER NOT NULL,
        approval_id TEXT NOT NULL,
        canal_destino_id TEXT NOT NULL,
        simulado INTEGER NOT NULL DEFAULT 1,
        estado TEXT NOT NULL,
        session_uri TEXT,
        bytes_enviados INTEGER NOT NULL DEFAULT 0,
        bytes_total INTEGER NOT NULL DEFAULT 0,
        video_remoto_id TEXT,
        capa_enviada INTEGER NOT NULL DEFAULT 0,
        legenda_enviada INTEGER NOT NULL DEFAULT 0,
        processamento_ok INTEGER NOT NULL DEFAULT 0,
        privacidade_remota TEXT,
        publish_at_utc TEXT,
        ultimo_erro TEXT,
        recibo_json TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS metrics (
        id TEXT PRIMARY KEY,
        project_id TEXT,
        canal_id TEXT,
        janela TEXT NOT NULL,
        fonte TEXT NOT NULL,
        idioma TEXT NOT NULL DEFAULT 'pt-BR',
        formato TEXT NOT NULL DEFAULT 'horizontal',
        views INTEGER,
        ctr_pct REAL,
        retencao_media_pct REAL,
        receita_anuncios_centavos INTEGER,
        receita_patrocinio_centavos INTEGER,
        comissao_liquida_centavos INTEGER,
        moeda TEXT NOT NULL DEFAULT 'BRL',
        coletado_em TEXT NOT NULL,
        raw_json TEXT NOT NULL DEFAULT '{}'
      );

      CREATE TABLE IF NOT EXISTS channels (
        id TEXT PRIMARY KEY,
        nome TEXT NOT NULL,
        avatar_url TEXT,
        origem TEXT NOT NULL DEFAULT 'simulado',
        confirmado INTEGER NOT NULL DEFAULT 0,
        escopos_json TEXT NOT NULL DEFAULT '[]',
        conectado_em TEXT NOT NULL,
        revogado_em TEXT
      );

      CREATE TABLE IF NOT EXISTS audit_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id TEXT,
        ator TEXT NOT NULL,
        acao TEXT NOT NULL,
        detalhes_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS scene_lines (
        project_id TEXT NOT NULL,
        scene_id TEXT NOT NULL,
        texto_hash TEXT NOT NULL,
        texto_falado TEXT NOT NULL,
        audio_path TEXT,
        duracao_s REAL NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (project_id, scene_id)
      );
    `,
  },
];

export function openDb(customPath?: string): DatabaseSync {
  const targetPath = customPath || DB_PATH;
  if (!customPath && singletonDb && singletonDbPath === targetPath) {
    return singletonDb;
  }
  if (!customPath) ensureRuntimeDirs();
  const db = new DatabaseSync(targetPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  runMigrations(db);
  if (!customPath) {
    singletonDb = db;
    singletonDbPath = targetPath;
  }
  return db;
}

export function closeSingletonDb(): void {
  if (singletonDb) {
    singletonDb.close();
    singletonDb = null;
    singletonDbPath = null;
  }
}

function runMigrations(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);
  const applied = new Set(
    (db.prepare('SELECT version FROM schema_migrations').all() as { version: number }[]).map((r) => r.version),
  );
  for (const m of MIGRATIONS) {
    if (applied.has(m.version)) continue;
    db.exec('BEGIN IMMEDIATE;');
    try {
      db.exec(m.sql);
      db.prepare('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)').run(
        m.version,
        m.name,
        new Date().toISOString(),
      );
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
  }
}

export function withTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export function logAudit(
  db: DatabaseSync,
  ator: string,
  acao: string,
  detalhes: Record<string, unknown>,
  projectId?: string,
): void {
  const safeDetails = redactSecrets(JSON.stringify(detalhes));
  db.prepare(
    'INSERT INTO audit_log (project_id, ator, acao, detalhes_json, created_at) VALUES (?, ?, ?, ?, ?)',
  ).run(projectId ?? null, ator, acao, safeDetails, new Date().toISOString());
}
