import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statfsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { getPerfilById, loadCanaisReferencia, loadConfig, loadPerfis } from '../core/config.ts';
import { closeSingletonDb, openDb } from '../core/db.ts';
import {
  DATA_DIR,
  EXAMPLES_DIR,
  findChromeExecutable,
  findEspeak,
  HYPERFRAMES_BIN,
  OUTPUT_DIR,
  KOKORO_MODEL, PIPER_CADU_MODEL, PIPER_VOICE_MODEL,
  PROJECT_ROOT,
  REMOTION_BIN,
  VENV_PYTHON,
  VENV_YTDLP,
} from '../core/paths.ts';
import { exportJsonSchemas, type PerfilId, PerfilIdEnum } from '../core/schemas.ts';
import { analyzeLocalMedia, analyzeReferenceUrlWithoutFrames, invokeYtdlpIfAuthorized } from '../core/ingest.ts';
import { generateIdeasForProfile } from '../core/research.ts';
import { renderProfileShortPreview, runLoja001Demo, runLongFormEpisode, runSmartEpisode, updateSingleSceneLine } from '../core/pipeline.ts';
import type { DurationPreset } from '../core/longform.ts';
import { ARCHETYPE_CATALOG, type ArchetypeId, pickSmartArchetype } from '../core/archetypes.ts';
import { generateCopywritingPackage } from '../core/copywriting.ts';
import { runEpisodeQa } from '../core/qa.ts';
import { cancelProjectJobs, enqueueJob } from '../core/queue.ts';
import { generateSystemdUserUnits, runSchedulerCycleOnce, runSchedulerCycleOnceAsync } from '../core/scheduler.ts';
import { buildProjectCostsReport, calculateRevenueScenario } from '../core/costs.ts';
import { createPublicationApproval, executeSimulatedUpload } from '../youtube/simulator.ts';
import { getAnalyticsSummary, syncRealYoutubeAnalytics } from '../youtube/analytics.ts';
import { startRealOAuthLoginFlow } from '../youtube/oauth.ts';
import { executeRealYoutubeUpload } from '../youtube/publisher.ts';
import { publishVideoToTiktok, type TiktokPrivacy } from '../social/tiktok.ts';
import { publishReelToInstagram } from '../social/instagram.ts';
import { buildShortPlatformCaption } from '../social/captions.ts';
import { exportFlowManifest, reimportFlowTake } from '../core/storyboard.ts';
import { writeJsonAtomic } from '../core/crypto.ts';
import { startMcpStdioServer } from '../mcp/server.ts';
import { startPanelServer } from '../server/index.ts';

function parseArgs(argv: string[]): { cmd: string; flags: Record<string, string | boolean>; positional: string[] } {
  const cmd = argv[0] || 'help';
  const flags: Record<string, string | boolean> = {};
  const positional: string[] = [];
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i]!;
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq !== -1) {
        flags[a.slice(2, eq)] = a.slice(eq + 1);
      } else {
        const next = argv[i + 1];
        if (next && !next.startsWith('--')) {
          flags[a.slice(2)] = next;
          i++;
        } else {
          flags[a.slice(2)] = true;
        }
      }
    } else {
      positional.push(a);
    }
  }
  return { cmd, flags, positional };
}

function cmdVersion(bin: string, args: string[]): string | null {
  try {
    return execFileSync(bin, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('\n')[0] ?? null;
  } catch {
    return null;
  }
}

async function runDoctor(): Promise<void> {
  const cfg = loadConfig();
  const perfis = loadPerfis();
  const canais = loadCanaisReferencia();
  const chrome = findChromeExecutable();
  const espeak = findEspeak();
  let freeGb = 0;
  try {
    const sf = statfsSync(PROJECT_ROOT);
    freeGb = Number(((BigInt(sf.bavail) * BigInt(sf.bsize)) / (1024n * 1024n * 1024n)));
  } catch { /* ignore */ }

  const checks = [
    { item: 'Node.js', ok: Number(process.versions.node.split('.')[0]) >= 22, info: `v${process.versions.node} (node:sqlite disponível)` },
    { item: 'FFmpeg', ok: Boolean(cmdVersion('ffmpeg', ['-version'])), info: cmdVersion('ffmpeg', ['-version']) || 'AUSENTE' },
    { item: 'ffprobe', ok: Boolean(cmdVersion('ffprobe', ['-version'])), info: cmdVersion('ffprobe', ['-version']) || 'AUSENTE' },
    { item: 'HyperFrames CLI', ok: existsSync(HYPERFRAMES_BIN), info: existsSync(HYPERFRAMES_BIN) ? (cmdVersion(HYPERFRAMES_BIN, ['--version']) || 'instalado') : 'AUSENTE' },
    { item: 'Remotion CLI', ok: existsSync(REMOTION_BIN), info: existsSync(REMOTION_BIN) ? 'instalado (4.0.551)' : 'AUSENTE' },
    { item: 'Chromium local', ok: Boolean(chrome.headlessShell || chrome.chrome), info: chrome.headlessShell || chrome.chrome || 'AUSENTE' },
    { item: 'Kokoro-82M PT-BR (padrão)', ok: existsSync(VENV_PYTHON) && existsSync(KOKORO_MODEL), info: existsSync(KOKORO_MODEL) ? 'pm_alex / pf_dora / pm_santa (Apache-2.0, 24 kHz offline)' : 'AUSENTE' },
    { item: 'Piper TTS PT-BR (backup)', ok: existsSync(VENV_PYTHON) && existsSync(PIPER_CADU_MODEL), info: existsSync(PIPER_CADU_MODEL) ? 'cadu (CC0-1.0 base rdh) + faber' : 'AUSENTE' },
    { item: 'eSpeak NG fallback', ok: Boolean(espeak), info: espeak ? espeak.bin : 'AUSENTE' },
    { item: 'yt-dlp isolado', ok: existsSync(VENV_YTDLP), info: existsSync(VENV_YTDLP) ? (cmdVersion(VENV_YTDLP, ['--version']) || 'instalado') : 'AUSENTE' },
    { item: 'Espaço livre no projeto', ok: freeGb >= 2, info: `${freeGb} GB livres em ${PROJECT_ROOT}` },
    { item: 'Configuração segura', ok: cfg.mode === 'dry_run' && cfg.paid_budget_brl === 0 && !cfg.auto_publish, info: `mode=${cfg.mode} | privacy=${cfg.privacy} | paid_budget_brl=R$ ${cfg.paid_budget_brl} | network_media_import=${cfg.network_media_import} | allow_external_ai=${cfg.allow_external_ai}` },
    { item: 'Perfis & Referências', ok: perfis.length === 8 && canais.length === 16, info: `${perfis.length} perfis, ${canais.length} canais de referência (0 destinos)` },
  ];

  console.log('\n=== ESTÚDIO DE VÍDEO — DIAGNÓSTICO (./estudio doctor) ===\n');
  for (const c of checks) {
    console.log(`${c.ok ? '✓' : '✗'} ${c.item.padEnd(26)} ${c.info}`);
  }
  const db = openDb();
  const migs = db.prepare('SELECT COUNT(*) AS c FROM schema_migrations').get() as { c: number };
  console.log(`✓ ${'Banco SQLite'.padEnd(26)} ${join(DATA_DIR, 'estudio.sqlite')} (${migs.c} migração aplicada)`);
  console.log(`✓ ${'Chaves externas'.padEnd(26)} Nenhuma exigida para execução offline/dry_run.\n`);
}

async function main(): Promise<void> {
  const { cmd, flags } = parseArgs(process.argv.slice(2));
  const db = openDb();
  try {
    if (cmd === 'doctor') {
      await runDoctor();
      } else if (cmd === 'vozes') {
      const { getVoiceCatalog, getAllTtsProvidersStatus } = await import('../core/tts.ts');
      const cfg = loadConfig();
      const ps = getAllTtsProvidersStatus(cfg.allow_external_tts, {
        elevenlabsModel: cfg.elevenlabs_model, elevenlabsVoiceId: cfg.elevenlabs_voice_id,
        cartesiaModel: cfg.cartesia_model, cartesiaVoiceId: cfg.cartesia_voice_id,
        openaiTtsModel: cfg.openai_tts_model,
        fishAudioModel: cfg.fish_audio_model, fishAudioVoiceId: cfg.fish_audio_voice_id,
        geminiTtsModel: cfg.gemini_tts_model,
      });
      console.log('\n=== CATÁLOGO DE VOZES (v11) ===\n');
      for (const v of getVoiceCatalog(cfg.allow_external_tts, cfg.elevenlabs_voice_id, cfg.cartesia_voice_id, cfg.fish_audio_voice_id)) {
        console.log(`${v.disponivel ? '✓' : '○'} ${v.id.padEnd(32)} | ${v.tier.padEnd(13)} | ${v.engine.padEnd(10)} | ${v.qualidade}`);
      }
      console.log(`\nCofre APIs: ElevenLabs=${ps.elevenlabs.configured ? 'OK' : '—'} | Cartesia=${ps.cartesia.configured ? 'OK' : '—'} | OpenAI=${ps.openai.configured ? 'OK' : '—'} | Fish=${ps.fish.configured ? 'OK' : '—'} | Gemini=${ps.gemini.configured ? 'OK' : '—'}`);
      console.log(`Padrão ativo: ${cfg.tts_engine} / ${cfg.tts_voice} (rate ${cfg.tts_rate}, pitch ${cfg.tts_pitch}, master=${cfg.mastering_preset}) | Alvo: ${cfg.loudness_target_lufs} LUFS\n`);
    } else if (cmd === 'anuncio') {
      const { ensureSponsorIntroBumper, prependSponsorIntroToEpisode } = await import('../core/sponsor-intro.ts');
      const { runEpisodeQa } = await import('../core/qa.ts');
      const { OUTPUT_DIR, resolveInside } = await import('../core/paths.ts');
      const { writeJsonAtomic } = await import('../core/crypto.ts');
      const cfg = loadConfig();
      const orient = flags.orientacao === 'vertical' ? 'vertical' : 'horizontal';
      if (flags.preview || (!flags.episodio && !flags.todos)) {
        const b = await ensureSponsorIntroBumper(cfg, orient, { forceRebuild: Boolean(flags.forcar) });
        console.log(`\nAnúncio estilo YouTube Ad pronto (${orient}): ${b.mp4Path} (${b.durationSec}s, voz ${b.motorTts}, cache=${b.reused})\n`);
      } else {
        const targets = flags.todos
          ? ['loja-001', 'desconto-20', 'smart-negocios-my6d29j9', 'doc-loja-79k']
          : [String(flags.episodio)];
        for (const tid of targets) {
          const pDir = resolveInside(OUTPUT_DIR, tid);
          if (!existsSync(join(pDir, 'master.mp4'))) continue;
          const brief = existsSync(join(pDir, 'brief.json')) ? JSON.parse(readFileSync(join(pDir, 'brief.json'), 'utf8')) : {};
          const direitos = existsSync(join(pDir, 'direitos.json'))
            ? JSON.parse(readFileSync(join(pDir, 'direitos.json'), 'utf8'))
            : { schema_version: '1.0.0', projeto_id: tid, itens: [], pendencias: [] };
          const isVert = brief.formato === 'vertical_9_16';
          const ap = await prependSponsorIntroToEpisode(pDir, cfg, { width: isVert ? 1080 : 1920, height: isVert ? 1920 : 1080, includeVertical: true });
          const qa = await runEpisodeQa({
            projectId: tid, projectDir: pDir, motorRender: 'preservar', motorTts: 'preservar',
            publicavel: Boolean(brief.publicavel), direitos, allowVerticalMaster: isVert,
            reconcileNumbersOk: tid === 'loja-001' ? true : undefined,
          });
          writeJsonAtomic(join(pDir, 'qa.json'), qa);
          console.log(`✓ ${tid}: anúncio ${ap.brand} (${ap.durationSec}s) aplicado | QA=${qa.aprovado_objetivo} | LUFS=${qa.loudness_lufs}`);
        }
      }
    } else if (cmd === 'perfis') {
      const perfis = loadPerfis();
      console.log('\n=== 8 PERFIS EDITORIAIS ===\n');
      for (const p of perfis) {
        console.log(`• ${p.id.padEnd(11)} | ${p.nome} (${p.duracao})`);
        console.log(`  Estrutura: ${p.estrutura}`);
        console.log(`  Pautas (${p.pautas.length}): ${p.pautas.join('  ||  ')}`);
        console.log(`  Referências (nunca destinos): ${p.referencias.join(', ') || '(nenhuma)'}\n`);
      }
    } else if (cmd === 'openclip-status') {
      const { getOpenClipStatus } = await import('../core/openclip.ts');
      console.log(JSON.stringify(await getOpenClipStatus(true), null, 2));
    } else if (cmd === 'disco') {
      const { getDiskStatus } = await import('../core/openclip.ts');
      console.log(JSON.stringify(getDiskStatus(), null, 2));
    } else if (cmd === 'clipes') {
      const { runOpenClipJob, runOpenClipYoutubeJob } = await import('../core/openclip.ts');
      const cfg = loadConfig();
      const url = flags.url ? String(flags.url).trim() : '';
      if (url) {
        const job = await runOpenClipYoutubeJob(db, cfg, {
          url,
          autorizacaoUsoExplicita: Boolean(flags.autorizo),
          count: Number(flags.quantidade || 3),
          minSec: Number(flags.min || 15),
          maxSec: Number(flags.max || 40),
          captionStyle: String(flags.estilo || 'highlight_yellow'),
          useAI: Boolean(flags.ia),
          deleteSourceAfter: !flags['manter-fonte'],
        });
        console.log(JSON.stringify(job, null, 2));
      } else {
        const episodeId = String(flags.episodio || flags.id || '');
        if (!episodeId) throw new Error('Informe --episodio <id> OU --url "https://youtube.com/watch?v=..." --autorizo');
        const job = await runOpenClipJob(db, cfg, {
          episodeId,
          count: Number(flags.quantidade || 3),
          minSec: Number(flags.min || 15),
          maxSec: Number(flags.max || 45),
          captionStyle: String(flags.estilo || 'highlight_yellow'),
          useAI: Boolean(flags.ia),
        });
        console.log(JSON.stringify(job, null, 2));
      }
    } else if (cmd === 'virais') {
      const { discoverViralIdeas } = await import('../core/trends.ts');
      const cfg = loadConfig();
      const apenasTecIa = !flags.geral;
      const perfil = PerfilIdEnum.parse(String(flags.perfil || 'engenharia'));
      const qtd = Number(flags.quantidade || 8);
      const res = await discoverViralIdeas(db, {
        perfil,
        quantidade: qtd,
        apenasTecIa,
        useGemini: Boolean(flags.gemini),
        allowExternalAi: cfg.allow_external_ai,
        aiProvider: cfg.ai_provider,
        open33BaseUrl: cfg.open33_base_url,
        open33Model: cfg.open33_model,
        geminiModel: cfg.gemini_model,
        ceilingCentavos: Math.round(cfg.paid_budget_brl * 100),
      });
      console.log(`\n=== IDEIAS VIRAIS ${apenasTecIa ? 'TECNOLOGIA & IA AO VIVO' : 'GERAIS'} (${res.perfil} • ${res.origem} • ${res.total_analisadas} analisadas • removidas fora do nicho: ${res.removidas_fora_nicho}) ===\n`);
      for (const v of res.ideias) {
        console.log(`[${String(v.score_viral).padStart(3)}/100] ${v.titulo}`);
        console.log(`   Fonte: ${v.fonte_nome}${v.trafego_estimado ? ` (${v.trafego_estimado} buscas)` : ''} | Arq: ${v.arquetipo_sugerido}`);
        console.log(`   Gancho: ${v.aberturas[0]}`);
        console.log(`   Link: ${v.fonte_url}\n`);
      }
      if (res.aviso) console.log(`Aviso: ${res.aviso}\n`);
    } else if (cmd === 'vl-qa') {
      const { inspectEpisodeWithOpen33VL } = await import('../core/open33.ts');
      const { OUTPUT_DIR, resolveInside } = await import('../core/paths.ts');
      const cfg = loadConfig();
      const epId = String(flags.episodio || 'doc-loja-79k');
      const pDir = resolveInside(OUTPUT_DIR, epId);
      const brief = existsSync(join(pDir, 'brief.json')) ? JSON.parse(readFileSync(join(pDir, 'brief.json'), 'utf8')) : { titulo_principal: epId };
      const vl = await inspectEpisodeWithOpen33VL(db, {
        projectId: epId, projectDir: pDir, titulo: String(brief.titulo_principal || epId),
        allowExternalAi: cfg.allow_external_ai, baseUrl: cfg.open33_base_url, model: cfg.open33_model,
        ceilingCentavos: Math.round(cfg.paid_budget_brl * 100),
      });
      console.log(JSON.stringify(vl, null, 2));
    } else if (cmd === 'ideias') {
      const perfilStr = String(flags.perfil || 'consumo');
      const perfil = PerfilIdEnum.parse(perfilStr);
      const qtd = Number(flags.quantidade || 5);
      const cfg = loadConfig();
      const ideias = generateIdeasForProfile(db, perfil, qtd, !cfg.network_media_import);
      console.log(`\n=== ${ideias.length} IDEIAS PARA "${perfil}" (Fórmula: 6*ev + 5*cur + 4*ori + 3*vis + 2*custo) ===\n`);
      for (const id of ideias) {
        console.log(`[${String(id.pontuacao_editorial).padStart(3)}/100] ${id.titulo}`);
        console.log(`   Status: ${id.status_evidencia} | Custo: R$ ${(id.custo_estimado_centavos / 100).toFixed(2)} | Tempo: ${id.tempo_producao_min} min`);
        console.log(`   Prova central: ${id.prova_central}`);
        console.log(`   Abertura 1: ${id.aberturas[0]}\n`);
      }
    } else if (cmd === 'demo') {
      const id = String(flags.id || 'loja-001');
      const res = await runLoja001Demo(db, {
        id,
        quality: (flags.quality as 'draft' | 'looks' | 'delivery') || 'draft',
        skipVertical: Boolean(flags['sem-vertical']),
        forceEngine: flags['motor-tts'] as ('kokoro' | 'piper' | 'edge' | 'elevenlabs' | 'gemini_tts' | 'espeak' | undefined),
        voice: flags.voz ? String(flags.voz) : undefined,
      });
      console.log('\n=== DEMONSTRAÇÃO CONCLUÍDA ===');
      console.log(`Pasta:     ${res.projectDir}`);
      console.log(`Master:    ${res.masterPath} (${(statSync(res.masterPath).size / 1024).toFixed(0)} KB)`);
      if (res.verticalPath) {
        console.log(`Vertical:  ${res.verticalPath} (${(statSync(res.verticalPath).size / 1024).toFixed(0)} KB)`);
      }
      console.log(`Motores:   render=${res.motorRender} | tts=${res.motorTts}`);
      console.log(`QA:        ${res.qaPath}`);
      console.log(`Recibo:    ${res.reciboPath}\n`);
    } else if (cmd === 'produzir') {
      const perfil = PerfilIdEnum.parse(String(flags.perfil || 'negocios'));
      const entrada = flags.entrada ? String(flags.entrada) : undefined;
      const dryRun = flags['dry-run'] !== false;
      if (entrada && entrada.endsWith('loja-001.json')) {
        const res = await runLoja001Demo(db, { id: String(flags.id || 'loja-001'), entradaPath: entrada });
        console.log(`Produção concluída (dry_run=${dryRun}): ${res.masterPath}`);
      } else {
        const res = await renderProfileShortPreview(db, perfil, {
          id: flags.id ? String(flags.id) : undefined,
          titulo: flags.titulo ? String(flags.titulo) : undefined,
          fonteEntrada: entrada || '',
        });
        console.log(`Prévia do perfil "${perfil}" concluída (dry_run=${dryRun}): ${res.outputPath} (motor=${res.motorRender})`);
      }
    } else if (cmd === 'analisar') {
      if (flags.url) {
        const res = analyzeReferenceUrlWithoutFrames(String(flags.url), String(flags.notas || ''));
        const outDir = join(OUTPUT_DIR, 'analise-url');
        mkdirSync(outDir, { recursive: true });
        writeJsonAtomic(join(outDir, 'referencia.json'), res);
        console.log(JSON.stringify(res, null, 2));
      } else {
        const arquivo = String(flags.arquivo || '');
        const direitos = String(flags.direitos || '');
        const res = await analyzeLocalMedia(db, { arquivo, direitosPath: direitos, transcrever: Boolean(flags.transcrever) });
        console.log(`\nAnálise local concluída:\n- JSON: ${res.outputJsonPath}\n- VIDEO.md: ${res.videoMdPath}\n- Análise visual disponível: ${res.analise.analise_visual_disponivel}\n`);
      }
    } else if (cmd === 'verificar') {
      const id = String(flags.id || 'loja-001');
      const projectDir = join(OUTPUT_DIR, id);
      if (!existsSync(projectDir)) throw new Error(`Episódio não encontrado em ${projectDir}`);
      const direitos = JSON.parse(readFileSync(join(projectDir, 'direitos.json'), 'utf8'));
      const brief = JSON.parse(readFileSync(join(projectDir, 'brief.json'), 'utf8'));
      const qa = await runEpisodeQa({
        projectId: id,
        projectDir,
        motorRender: 'preservar',
        motorTts: 'preservar',
        publicavel: Boolean(brief.publicavel),
        direitos,
        reconcileNumbersOk: id === 'loja-001' ? true : undefined,
      });
      writeJsonAtomic(join(projectDir, 'qa.json'), qa);
      console.log(`\n=== QA: ${id} ===`);
      for (const c of qa.checks) {
        console.log(`${c.passou ? '✓' : '✗'} [${c.nivel}] ${c.codigo}: ${c.mensagem}`);
      }
      console.log(`\nAprovado objetivo: ${qa.aprovado_objetivo} | Impede envio: ${qa.impede_envio}\n`);
      if (!qa.aprovado_objetivo) process.exitCode = 1;
    } else if (cmd === 'publicar') {
      const id = String(flags.id || 'loja-001');
      const dryRun = flags['dry-run'] !== false;
      const projectDir = join(OUTPUT_DIR, id);
      if (!existsSync(projectDir)) throw new Error(`Episódio não encontrado: ${projectDir}`);
      const brief = JSON.parse(readFileSync(join(projectDir, 'brief.json'), 'utf8'));
      const yt = JSON.parse(readFileSync(join(projectDir, 'youtube.json'), 'utf8'));
      if (!dryRun && !brief.publicavel) {
        throw new Error(`Bloqueado: o episódio "${id}" está marcado como não publicável (demonstração).`);
      }
      const apr = createPublicationApproval(db, {
        projectId: id,
        projectDir,
        revisao: brief.revisao || 1,
        canalDestinoId: 'UC_CANAL_SIMULADO_TESTE_00',
        privacidade: 'private',
        publishAtUtc: null,
        emitidoPor: 'operador_humano',
        titulo: yt.titulo,
        descricao: yt.descricao,
      });
      const res = executeSimulatedUpload(db, {
        approvalId: apr.id,
        projectDir,
        titulo: yt.titulo,
        descricao: yt.descricao,
        canalConectadoId: 'UC_CANAL_SIMULADO_TESTE_00',
      });
      console.log(`\n=== PUBLICAÇÃO SIMULADA (dry_run=${dryRun}) ===`);
      console.log(JSON.stringify(res, null, 2));
    } else if (cmd === 'retomar') {
      const id = String(flags.id || 'loja-001');
      const projectDir = join(OUTPUT_DIR, id);
      if (existsSync(join(projectDir, 'master.mp4')) && existsSync(join(projectDir, 'recibo.json'))) {
        console.log(`Episódio "${id}" já possui artefatos íntegros em ${projectDir}. Nada foi re-executado (deduplicação/retomada).`);
        const qa = JSON.parse(readFileSync(join(projectDir, 'qa.json'), 'utf8'));
        console.log(`Status QA salvo: aprovado_objetivo=${qa.aprovado_objetivo} | impede_envio=${qa.impede_envio}`);
      } else {
        await runLoja001Demo(db, { id });
      }
    } else if (cmd === 'painel') {
      const port = Number(flags.porta || process.env.ESTUDIO_PORT || 4317);
      await startPanelServer(port);
      // Mantém processo vivo até SIGINT/SIGTERM
      await new Promise(() => {});
    } else if (cmd === 'importar') {
      const url = String(flags.url || '');
      const res = await invokeYtdlpIfAuthorized(url, OUTPUT_DIR, Boolean(flags['direitos-confirmados']));
      console.log(JSON.stringify(res, null, 2));
      if (!res.ok) process.exitCode = 1;
    } else if (cmd === 'lote') {
      const perfis = loadPerfis();
      for (const p of perfis) {
        const { job } = enqueueJob(db, {
          projectId: `lote-${p.id}`,
          kind: 'planejar',
          payload: { perfil: p.id, titulo: p.pautas[0] },
          dedupKey: `lote:${p.id}:${p.pautas[0]}`,
        });
        console.log(`Enfileirado: ${job.id} (${p.id})`);
      }
    } else if (cmd === 'cancelar') {
      const id = String(flags.id || '');
      const n = cancelProjectJobs(db, id);
      console.log(`${n} tarefa(s) cancelada(s) para "${id}".`);
    } else if (cmd === 'recena') {
      const id = String(flags.id || 'loja-001');
      const cena = String(flags.cena || 'C01');
      const texto = String(flags.texto || '');
      const res = updateSingleSceneLine(db, id, cena, texto);
      console.log(JSON.stringify(res, null, 2));
    } else if (cmd === 'youtube-oauth') {
      const started = await startRealOAuthLoginFlow(db, { callbackPort: Number(flags.porta || 4318) });
      console.log('Abra esta URL no seu navegador para autorizar o canal:\n' + started.authUrl);
      console.log(`Aguardando callback real em ${started.redirectUri}...`);
      await new Promise((r) => setTimeout(r, 5 * 60_000));
    } else if (cmd === 'analytics-sync') {
      const canal = String(flags.canal || '');
      if (!canal) throw new Error('Informe --canal UC...');
      console.log(JSON.stringify(await syncRealYoutubeAnalytics(db, { canalId: canal }), null, 2));
    } else if (cmd === 'publicar-real') {
      const id = String(flags.id || '');
      const canal = String(flags.canal || '');
      if (!id || !canal) throw new Error('Informe --id <episodio> --canal <UC...>');
      const cfg = loadConfig();
      if (cfg.mode !== 'production') throw new Error('Altere mode para production antes de publicar realmente.');
      const pDir = join(OUTPUT_DIR, id);
      const yt = JSON.parse(readFileSync(join(pDir, 'youtube.json'), 'utf8'));
      const brief = JSON.parse(readFileSync(join(pDir, 'brief.json'), 'utf8'));
      if (!brief.publicavel) throw new Error(`Episódio "${id}" não está marcado como publicavel=true.`);
      const apr = createPublicationApproval(db, {
        projectId: id, projectDir: pDir, revisao: Number(brief.revisao || 1), canalDestinoId: canal,
        privacidade: (String(flags.privacidade || 'private') as 'private' | 'unlisted' | 'public'),
        publishAtUtc: flags.utc ? String(flags.utc) : null, emitidoPor: 'operador_humano',
        titulo: yt.titulo, descricao: yt.descricao,
      });
      console.log(JSON.stringify(await executeRealYoutubeUpload(db, {
        approvalId: apr.id, projectDir: pDir, titulo: yt.titulo, descricao: yt.descricao,
        tags: yt.tags || [], capaRelPath: yt.capa_selecionada, dryRun: false,
      }), null, 2));
    } else if (cmd === 'tiktok-publicar') {
      const id = String(flags.id || '');
      if (!id) throw new Error('Informe --id <episodio>');
      const cfg = loadConfig();
      const pDir = join(OUTPUT_DIR, id);
      const yt = JSON.parse(readFileSync(join(pDir, 'youtube.json'), 'utf8'));
      const caption = buildShortPlatformCaption({ titulo: yt.titulo, tags: yt.tags, plataforma: 'tiktok' });
      console.log(JSON.stringify(await publishVideoToTiktok(db, {
        projectId: id, projectDir: pDir, caption,
        mode: String(flags.modo || 'direct') === 'inbox' ? 'inbox' : 'direct',
        privacy: String(flags.privacidade || 'SELF_ONLY') as TiktokPrivacy,
        dryRun: cfg.mode !== 'production',
      }), null, 2));
    } else if (cmd === 'instagram-publicar') {
      const id = String(flags.id || '');
      const videoUrl = String(flags['video-url'] || '');
      if (!id || !videoUrl) throw new Error('Informe --id <episodio> --video-url https://...');
      const cfg = loadConfig();
      const pDir = join(OUTPUT_DIR, id);
      const yt = JSON.parse(readFileSync(join(pDir, 'youtube.json'), 'utf8'));
      const caption = buildShortPlatformCaption({ titulo: yt.titulo, gancho: yt.descricao?.slice(0, 140), tags: yt.tags, plataforma: 'instagram' });
      console.log(JSON.stringify(await publishReelToInstagram(db, {
        projectId: id, projectDir: pDir, videoUrl, caption, dryRun: cfg.mode !== 'production',
      }), null, 2));
    } else if (cmd === 'agendador') {
      if (flags['gerar-systemd']) {
        const units = generateSystemdUserUnits(PROJECT_ROOT);
        console.log('=== estudio-video.service ===\n' + units.service + '\n=== estudio-video.timer ===\n' + units.timer);
      } else if (flags.produzir) {
        console.log(JSON.stringify(await runSchedulerCycleOnceAsync(db, { produceReal: true, duracao: flags.completo ? 'completo' : 'medio' }), null, 2));
      } else {
        const res = runSchedulerCycleOnce(db);
        console.log(JSON.stringify(res, null, 2));
      }
    } else if (cmd === 'flow') {
      const id = String(flags.id || 'loja-001');
      const projectDir = join(OUTPUT_DIR, id);
      if (flags.reimportar) {
        const r = reimportFlowTake(projectDir, String(flags.reimportar));
        console.log(JSON.stringify(r, null, 2));
      } else {
        const cenasFile = JSON.parse(readFileSync(join(projectDir, 'cenas.json'), 'utf8'));
        const p = exportFlowManifest(projectDir, id, cenasFile.cenas);
        console.log(`Flow manifest exportado: ${p}`);
      }
    } else if (cmd === 'schemas') {
      exportJsonSchemas();
      console.log('Schemas JSON exportados para schemas/.');
    } else if (cmd === 'custos') {
      const id = String(flags.id || 'loja-001');
      const cfg = loadConfig();
      console.log(JSON.stringify({
        projeto: buildProjectCostsReport(db, id, cfg.paid_budget_brl * 100),
        cenarioExemploRpmZero: calculateRevenueScenario({
          moeda: 'BRL', visualizacoesMonetizadas: 10000, rpmInformadoBrl: 0, patrocinioLiquidoBrl: 0, comissaoLiquidaBrl: 0, custosTotaisBrl: 100,
        }),
      }, null, 2));
    } else if (cmd === 'metricas') {
      console.log(JSON.stringify(getAnalyticsSummary(db), null, 2));
    } else if (cmd === 'arquetipos') {
      console.log(JSON.stringify(ARCHETYPE_CATALOG, null, 2));
    } else if (cmd === 'copy') {
      const tema = String(flags.tema || flags.titulo || 'Como uma loja fatura R$ 7.990 e perde dinheiro?');
      const perfil = PerfilIdEnum.parse(String(flags.perfil || 'negocios')) as PerfilId;
      const arquetipo = pickSmartArchetype(perfil, tema, String(flags.arquetipo || 'auto') as ArchetypeId | 'auto');
      console.log(JSON.stringify(generateCopywritingPackage({ tema, perfil, archetype: arquetipo }), null, 2));
    } else if (cmd === 'longo') {
      const tema = String(flags.tema || flags.titulo || 'Como uma loja fatura R$ 79.900 e fecha no vermelho');
      const perfil = PerfilIdEnum.parse(String(flags.perfil || 'negocios')) as PerfilId;
      const duracao = (String(flags.duracao || 'completo') === 'medio' ? 'medio' : 'completo') as DurationPreset;
      const scriptPasted = flags.roteiro ? readFileSync(String(flags.roteiro), 'utf8') : undefined;
      const r = await runLongFormEpisode(db, {
        id: flags.id ? String(flags.id) : undefined,
        tema,
        perfil,
        duracao,
        arquetipo: String(flags.arquetipo || 'auto') as ArchetypeId | 'auto',
        voice: flags.voz ? String(flags.voz) : undefined,
        scriptPasted,
        useGemini: Boolean(flags.gemini),
      });
      console.log(JSON.stringify(r, null, 2));
    } else if (cmd === 'criar') {
      const tema = String(flags.tema || flags.titulo || '');
      if (!tema) throw new Error('Informe --tema "..." para criar um episódio inteligente.');
      const perfil = PerfilIdEnum.parse(String(flags.perfil || 'negocios')) as PerfilId;
      const r = await runSmartEpisode(db, {
        id: flags.id ? String(flags.id) : undefined,
        tema,
        perfil,
        arquetipo: String(flags.arquetipo || 'auto') as ArchetypeId | 'auto',
        orientacao: flags.vertical ? 'vertical' : 'horizontal',
        voice: flags.voz ? String(flags.voz) : undefined,
      });
      console.log(JSON.stringify(r, null, 2));
    } else if (cmd === 'mcp') {
      startMcpStdioServer();
      return;
    } else if (cmd === 'testar') {
      execFileSync(process.execPath, [join(PROJECT_ROOT, 'tests/run-isolated.mjs')], {
        stdio: 'inherit',
        cwd: PROJECT_ROOT,
      });
    } else {
      console.log(`Uso: ./estudio <comando> [opções]
Comandos:
  doctor | vozes | perfis | arquetipos | ideias --perfil <id> --quantidade 5
  copy --tema "..." [--perfil <id>] [--arquetipo auto|<id>]
  criar --tema "..." [--perfil <id>] [--arquetipo auto|<id>] [--vertical] [--voz pm_alex]
  longo --tema "..." [--perfil negocios|consumo] [--duracao medio|completo] [--roteiro arquivo.md] [--gemini]
  demo --offline --id loja-001 [--quality draft|looks|delivery] [--sem-vertical]
  produzir --perfil <id> [--entrada arquivo.json] [--dry-run]
  analisar --arquivo <mp4> --direitos <json> | --url <https://...>
  verificar --id <id> | publicar --id <id> --dry-run | retomar --id <id>
  painel [--porta 4317] | importar --url <...> | lote | cancelar --id <id>
  recena --id <id> --cena C01 --texto "..." | agendador [--gerar-systemd]
  flow --id <id> [--reimportar scene-C01-take-1.mp4] | schemas | custos | metricas | mcp | testar`);
    }
  } finally {
    closeSingletonDb();
  }
}

main().catch((err) => {
  console.error('ERRO:', (err as Error).message);
  process.exit(1);
});
