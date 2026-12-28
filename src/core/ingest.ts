import { execFile } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { join, extname } from 'node:path';
import { promisify } from 'node:util';
import type { DatabaseSync } from 'node:sqlite';
import { VENV_PYTHON, VENV_YTDLP, TOOLS_DIR, resolveInside, OUTPUT_DIR, PROJECT_ROOT } from './paths.ts';
import { sha256File, writeJsonAtomic } from './crypto.ts';
import { loadConfig } from './config.ts';
import {
  DireitosArquivoSchema,
  type DireitosArquivo,
  type ModoOperacao,
  type ReferenciaAnalise,
  ReferenciaAnaliseSchema,
  SCHEMA_VERSION,
} from './schemas.ts';
import { sanitizeExternalText } from './rights.ts';
import { logAudit } from './db.ts';

const execFileAsync = promisify(execFile);

const ALLOWED_LOCAL_EXTENSIONS = new Set(['.mp4', '.mov', '.mkv', '.webm', '.wav', '.mp3', '.png', '.jpg', '.jpeg', '.json', '.md', '.txt', '.csv']);
const MAX_DOWNLOAD_BYTES = 100 * 1024 * 1024; // 100 MB
const MAX_DURATION_SECONDS = 3600;
const DOWNLOAD_TIMEOUT_MS = 20_000;

export function isPrivateOrReservedIp(ip: string): boolean {
  const family = isIP(ip);
  if (family === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((p) => Number.isNaN(p))) return true;
    const a = parts[0]!;
    const b = parts[1]!;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // multicast / reserved
    return false;
  }
  if (family === 6) {
    const norm = ip.toLowerCase();
    if (norm === '::' || norm === '::1') return true;
    if (norm.startsWith('fc') || norm.startsWith('fd')) return true; // ULA
    if (norm.startsWith('fe80') || norm.startsWith('fe9') || norm.startsWith('fea') || norm.startsWith('feb')) return true;
    if (norm.startsWith('::ffff:')) {
      return isPrivateOrReservedIp(norm.slice(7));
    }
    return false;
  }
  return true;
}

export interface UrlValidationResult {
  allowed: boolean;
  reason?: string;
  normalizedUrl?: string;
  hostname?: string;
}

export async function validateRemoteUrl(
  rawUrl: string,
  options: {
    allowedHosts: string[];
    networkImportEnabled: boolean;
    skipDnsForOfflineTest?: boolean;
  },
): Promise<UrlValidationResult> {
  if (!options.networkImportEnabled) {
    return { allowed: false, reason: 'Importação remota de mídia está desativada (network_media_import=false).' };
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { allowed: false, reason: 'URL malformada.' };
  }
  if (parsed.protocol !== 'https:') {
    return { allowed: false, reason: `Protocolo bloqueado (${parsed.protocol}). Apenas HTTPS é permitido.` };
  }
  if (parsed.username || parsed.password) {
    return { allowed: false, reason: 'Credenciais embutidas na URL são proibidas.' };
  }
  const hostname = parsed.hostname.toLowerCase();
  if (hostname === 'localhost' || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    return { allowed: false, reason: `Host interno bloqueado (${hostname}).` };
  }
  if (isIP(hostname) && isPrivateOrReservedIp(hostname)) {
    return { allowed: false, reason: `IP privado/reservado bloqueado (${hostname}).` };
  }
  // Verificar lista de hosts explicitamente autorizados
  const allowSet = options.allowedHosts.map((h) => h.trim().toLowerCase()).filter(Boolean);
  if (allowSet.length === 0) {
    return { allowed: false, reason: 'Nenhum host está autorizado em allowed_download_hosts.' };
  }
  const hostAllowed = allowSet.some((h) => hostname === h || hostname.endsWith(`.${h}`));
  if (!hostAllowed) {
    return { allowed: false, reason: `Host "${hostname}" não está na lista allowed_download_hosts.` };
  }
  if (/(private|invite|token=|signature=|auth|login|cookies)/i.test(rawUrl)) {
    return { allowed: false, reason: 'URL parece apontar para conteúdo privado ou autenticado; contorno de bloqueio é proibido.' };
  }

  if (!options.skipDnsForOfflineTest && !isIP(hostname)) {
    try {
      const addrs = await lookup(hostname, { all: true });
      for (const a of addrs) {
        if (isPrivateOrReservedIp(a.address)) {
          return { allowed: false, reason: `DNS de "${hostname}" resolveu para rede interna (${a.address}); bloqueado.` };
        }
      }
    } catch {
      return { allowed: false, reason: `Não foi possível resolver DNS para "${hostname}" (sem rede ou host inválido).` };
    }
  }

  return { allowed: true, normalizedUrl: parsed.toString(), hostname };
}

/**
 * Baixador controlado HTTPS (ou adaptador local para testes em ambiente controlado).
 * Sem shell interpolation, valida redirecionamentos, MIME, tamanho e tempo.
 */
export async function fetchAuthorizedHttpsMedia(
  rawUrl: string,
  destPath: string,
  options: { allowedHosts?: string[]; networkImportEnabled?: boolean; maxBytes?: number; allowLoopbackForTestServer?: boolean } = {},
): Promise<{ path: string; sha256: string; bytes: number; contentType: string }> {
  const cfg = loadConfig();
  const allowedHosts = options.allowedHosts ?? cfg.allowed_download_hosts;
  const networkImportEnabled = options.networkImportEnabled ?? cfg.network_media_import;
  const maxBytes = Math.min(options.maxBytes ?? MAX_DOWNLOAD_BYTES, MAX_DOWNLOAD_BYTES);

  if (!options.allowLoopbackForTestServer) {
    const check = await validateRemoteUrl(rawUrl, { allowedHosts, networkImportEnabled });
    if (!check.allowed) throw new Error(check.reason);
  } else {
    const u = new URL(rawUrl);
    if (!['127.0.0.1', 'localhost'].includes(u.hostname)) {
      throw new Error('Modo de teste controlado aceita apenas servidor loopback local.');
    }
    if (!networkImportEnabled) throw new Error('Importação remota está desativada.');
  }

  let currentUrl = rawUrl;
  let redirects = 0;
  let response: Response | null = null;
  while (redirects < 4) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), DOWNLOAD_TIMEOUT_MS);
    try {
      const res = await fetch(currentUrl, { method: 'GET', redirect: 'manual', signal: ctrl.signal });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        if (!loc) throw new Error('Redirecionamento sem cabeçalho Location.');
        const nextUrl = new URL(loc, currentUrl).toString();
        if (!options.allowLoopbackForTestServer) {
          const checkNext = await validateRemoteUrl(nextUrl, { allowedHosts, networkImportEnabled });
          if (!checkNext.allowed) throw new Error(`Redirecionamento bloqueado: ${checkNext.reason}`);
        }
        currentUrl = nextUrl;
        redirects++;
        continue;
      }
      if (res.status === 401 || res.status === 403) {
        throw new Error(`Acesso negado pela origem (HTTP ${res.status}). Link privado ou sem permissão.`);
      }
      if (!res.ok) throw new Error(`Falha no download (HTTP ${res.status}).`);
      response = res;
      break;
    } finally {
      clearTimeout(timer);
    }
  }
  if (!response) throw new Error('Muitos redirecionamentos na origem.');

  const ct = (response.headers.get('content-type') || '').toLowerCase();
  if (!/(video\/|audio\/|image\/|application\/octet-stream|text\/plain|application\/json)/.test(ct)) {
    throw new Error(`MIME não permitido: "${ct || 'desconhecido'}".`);
  }
  const lenHeader = Number(response.headers.get('content-length') || 0);
  if (lenHeader > maxBytes) {
    throw new Error(`Arquivo excede limite permitido de ${maxBytes} bytes.`);
  }
  const buf = Buffer.from(await response.arrayBuffer());
  if (buf.byteLength > maxBytes) {
    throw new Error(`Arquivo baixado excede limite de ${maxBytes} bytes.`);
  }
  const { writeFileAtomic } = await import('./crypto.ts');
  writeFileAtomic(destPath, buf);
  return { path: destPath, sha256: sha256File(destPath), bytes: buf.byteLength, contentType: ct };
}

/**
 * Executa yt-dlp de forma isolada somente após validação explícita de origem e direitos.
 * Nunca usa cookies pessoais, playlists ou configurações ambientais.
 */
export async function invokeYtdlpIfAuthorized(
  url: string,
  outputDir: string,
  rightsConfirmed: boolean,
): Promise<{ ok: boolean; path?: string; motivo?: string }> {
  const cfg = loadConfig();
  if (!rightsConfirmed) {
    return { ok: false, motivo: 'Direitos de aquisição não confirmados; yt-dlp não foi executado.' };
  }
  const check = await validateRemoteUrl(url, {
    allowedHosts: cfg.allowed_download_hosts,
    networkImportEnabled: cfg.network_media_import,
  });
  if (!check.allowed) {
    return { ok: false, motivo: check.reason };
  }
  if (!existsSync(VENV_YTDLP)) {
    return { ok: false, motivo: 'yt-dlp não está instalado no ambiente virtual local (.venv).' };
  }
  // Sem shell interpolation; flags restritivas obrigatórias
  const args = [
    '--ignore-config',
    '--no-playlist',
    '--no-cookies',
    '--no-cookies-from-browser',
    '--restrict-filenames',
    '--max-filesize', '100M',
    '--socket-timeout', '15',
    '--match-filter', `duration <= ${MAX_DURATION_SECONDS}`,
    '-o', join(outputDir, '%(id)s.%(ext)s'),
    check.normalizedUrl!,
  ];
  await execFileAsync(VENV_YTDLP, args, { timeout: 60_000, env: { PATH: process.env.PATH || '/usr/bin:/bin', HOME: outputDir } });
  return { ok: true };
}

export async function analyzeLocalMedia(
  db: DatabaseSync,
  options: {
    arquivo: string;
    direitosPath?: string;
    outputDir?: string;
    modo?: ModoOperacao;
    notas?: string;
    transcrever?: boolean;
  },
): Promise<{ analise: ReferenciaAnalise; outputJsonPath: string; videoMdPath: string }> {
  const absFile = resolveInside(PROJECT_ROOT, options.arquivo);
  if (!existsSync(absFile)) {
    throw new Error(`Arquivo não encontrado: ${options.arquivo}`);
  }
  const ext = extname(absFile).toLowerCase();
  if (!ALLOWED_LOCAL_EXTENSIONS.has(ext)) {
    throw new Error(`Extensão não permitida para análise: ${ext}`);
  }
  const stat = statSync(absFile);
  if (stat.size > MAX_DOWNLOAD_BYTES) {
    throw new Error(`Arquivo excede limite local de ${MAX_DOWNLOAD_BYTES} bytes.`);
  }
  const fileHash = sha256File(absFile);

  let direitos: DireitosArquivo | null = null;
  if (options.direitosPath) {
    const absDireitos = resolveInside(PROJECT_ROOT, options.direitosPath);
    const raw = JSON.parse((await import('node:fs')).readFileSync(absDireitos, 'utf8'));
    direitos = DireitosArquivoSchema.parse(raw);
    const hasAnalise = direitos.itens.some((i) => i.uso_permitido.analise);
    if (!hasAnalise) {
      throw new Error('Arquivo de direitos não autoriza análise deste material.');
    }
  } else {
    throw new Error('Informe --direitos com o arquivo de procedência e permissão de análise.');
  }

  const outDir = options.outputDir || resolveInside(OUTPUT_DIR, `analise-${fileHash.slice(0, 10)}`);
  const { mkdirSync, readFileSync } = await import('node:fs');
  mkdirSync(outDir, { recursive: true });
  const framesDir = join(outDir, 'quadros');
  mkdirSync(framesDir, { recursive: true });

  // Executar script Python local de extração de quadros + VIDEO.md (estilo Watch/REA local)
  const scriptPath = join(TOOLS_DIR, 'analisar_video.py');
  const { stdout } = await execFileAsync(
    existsSync(VENV_PYTHON) ? VENV_PYTHON : 'python3',
    [scriptPath, '--arquivo', absFile, '--saida', outDir, ...(options.transcrever ? ['--transcrever'] : [])],
    { timeout: 120_000 },
  );
  const pyResult = JSON.parse(stdout) as {
    duration_s: number;
    width: number;
    height: number;
    fps: number;
    quadros: Array<{ tempo_s: number; arquivo: string; luminosidade_media?: number }>;
    transcricao: Array<{ inicio_s: number; fim_s: number; texto: string }>;
    cortes_detectados: number;
    observacao_transcricao: string;
  };

  const alertas: string[] = [];
  let notasClean = '';
  if (options.notas) {
    const s = sanitizeExternalText(options.notas);
    notasClean = s.cleanText;
    alertas.push(...s.alertas);
  }
  const transcricaoClean = pyResult.transcricao.map((seg) => {
    const s = sanitizeExternalText(seg.texto);
    alertas.push(...s.alertas);
    return { ...seg, texto: s.cleanText };
  });

  const visualOk = pyResult.quadros.length > 0;
  const modo: ModoOperacao = options.modo ?? (direitos.itens.some((i) => i.uso_permitido.transformacao) ? 'reedicao_autorizada' : 'referencia_terceiros');
  const cadencia = pyResult.duration_s > 0
    ? `${(pyResult.cortes_detectados / Math.max(pyResult.duration_s / 60, 0.1)).toFixed(1)} mudanças de plano/min (${pyResult.cortes_detectados} detectadas em ${pyResult.duration_s.toFixed(1)}s)`
    : 'Não mensurável';

  const analise = ReferenciaAnaliseSchema.parse({
    schema_version: SCHEMA_VERSION,
    modo,
    origem: options.arquivo,
    url_publica: null,
    analise_visual_disponivel: visualOk,
    limitacoes: [
      pyResult.observacao_transcricao,
      'Análise local não copia falas, trilhas, vozes nem cenas para vídeos finais.',
      'Autorizar análise não libera uso comercial ou publicação no master.',
      ...(notasClean ? [`Notas sanitizadas: ${notasClean}`] : []),
    ],
    grau_confianca: visualOk ? 'medio' : 'baixo',
    observacoes_estruturais: {
      funcao_abertura: visualOk ? 'Apresentação visual direta do tema/objeto nos primeiros segundos.' : 'Indisponível sem quadros.',
      cadencia_estimada: cadencia,
      tipo_transicao: pyResult.cortes_detectados > 1 ? 'Corte seco predominante' : 'Plano contínuo ou transição suave',
      proporcao_fala_exemplos: transcricaoClean.length > 0 ? `${transcricaoClean.length} segmentos falados detectados` : 'Sem transcrição automática disponível offline neste ciclo',
      densidade_texto: 'Moderada (requer revisão humana dos quadros-chave)',
      tipo_desfecho: 'Encerramento de conferência/resumo',
    },
    quadros_extraidos: pyResult.quadros,
    transcricao: transcricaoClean,
    alertas_seguranca: alertas,
    criado_em: new Date().toISOString(),
  });

  const outputJsonPath = join(outDir, 'referencia.json');
  writeJsonAtomic(outputJsonPath, analise);
  const videoMdPath = join(outDir, 'VIDEO.md');
  if (!existsSync(videoMdPath)) {
    const md = [
      `# Análise Audiovisual (VIDEO.md)`,
      `- Arquivo: \`${options.arquivo}\``,
      `- SHA-256: \`${fileHash}\``,
      `- Modo: \`${modo}\``,
      `- Duração: ${pyResult.duration_s.toFixed(2)}s | Resolução: ${pyResult.width}×${pyResult.height} | FPS: ${pyResult.fps}`,
      `- Quadros extraídos: ${pyResult.quadros.length}`,
      `- Alertas de segurança: ${alertas.length}`,
      ``,
      `## Limitações`,
      ...analise.limitacoes.map((l) => `- ${l}`),
    ].join('\n');
    (await import('./crypto.ts')).writeFileAtomic(videoMdPath, md + '\n');
  } else if (alertas.length > 0) {
    const cur = readFileSync(videoMdPath, 'utf8');
    (await import('./crypto.ts')).writeFileAtomic(videoMdPath, cur + `\n## Alertas de Segurança\n${alertas.map((a) => `- ${a}`).join('\n')}\n`);
  }

  logAudit(db, 'ingest', 'local_media_analyzed', { arquivo: options.arquivo, modo, visualOk, alertas: alertas.length, fileHash });
  return { analise, outputJsonPath, videoMdPath };
}

/**
 * Analisa uma URL pública de referência SEM baixar vídeo quando o serviço oficial de visão não está habilitado.
 * Declara explicitamente que a análise visual está indisponível.
 */
export function analyzeReferenceUrlWithoutFrames(
  url: string,
  notas = '',
): ReferenciaAnalise {
  const safeNotas = sanitizeExternalText(notas);
  const safeUrl = sanitizeExternalText(url);
  return ReferenciaAnaliseSchema.parse({
    schema_version: SCHEMA_VERSION,
    modo: 'referencia_terceiros',
    origem: safeUrl.cleanText,
    url_publica: url,
    analise_visual_disponivel: false,
    limitacoes: [
      'Análise visual indisponível: sem acesso autorizado aos quadros e compreensao de vídeo externa desativada (allow_external_ai=false).',
      'Retenção e RPM de terceiros não são dados públicos.',
      'Use anotações fornecidas pelo operador ou ative explicitamente um adaptador oficial autorizado.',
      ...(safeNotas.cleanText ? [`Anotações do operador: ${safeNotas.cleanText}`] : []),
    ],
    grau_confianca: 'baixo',
    observacoes_estruturais: {
      funcao_abertura: 'Não observado sem quadros; basear-se apenas nas notas do operador.',
      cadencia_estimada: 'Indisponível sem vídeo/quadros.',
      tipo_transicao: 'Indisponível sem vídeo/quadros.',
      proporcao_fala_exemplos: 'Indisponível sem transcrição autorizada.',
      densidade_texto: 'Indisponível sem quadros.',
      tipo_desfecho: 'Indisponível sem vídeo/quadros.',
    },
    quadros_extraidos: [],
    transcricao: [],
    alertas_seguranca: [...safeUrl.alertas, ...safeNotas.alertas],
    criado_em: new Date().toISOString(),
  });
}
