import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  type DireitosArquivo,
  QaArquivoSchema,
  type QaArquivoSchema as QaT,
  SCHEMA_VERSION,
} from './schemas.ts';
import {
  detectAudioLevels,
  detectFreezeOrBlack,
  ffprobeJson,
  fullDecodeCheck,
  measureAudioLoudness,
} from '../render/ffmpeg-pipeline.ts';
import type { z } from 'zod';

export type QaArquivo = z.infer<typeof QaT>;

export async function runEpisodeQa(params: {
  projectId: string;
  projectDir: string;
  motorRender?: string;
  motorTts?: string;
  publicavel: boolean;
  direitos: DireitosArquivo;
  reconcileNumbersOk?: boolean;
  allowVerticalMaster?: boolean;
}): Promise<QaArquivo> {
  const checks: QaArquivo['checks'] = [];
  const masterPath = join(params.projectDir, 'master.mp4');
  const verticalPath = join(params.projectDir, 'vertical.mp4');
  const audioPath = join(params.projectDir, 'narracao.wav');
  const srtPath = join(params.projectDir, 'legendas.srt');
  const vttPath = join(params.projectDir, 'legendas.vtt');
  const contactPath = join(params.projectDir, 'contato.jpg');
  const capasDir = join(params.projectDir, 'capas');

  // Preservar motores reais salvos anteriormente quando chamado por ./estudio verificar
  let effectiveRender = params.motorRender;
  let effectiveTts = params.motorTts;
  const prevQaPath = join(params.projectDir, 'qa.json');
  if ((!effectiveRender || effectiveRender === 'preservar') && existsSync(prevQaPath)) {
    try {
      const prev = JSON.parse(readFileSync(prevQaPath, 'utf8'));
      if (prev.motor_render_efetivo && prev.motor_render_efetivo !== 'verificacao_manual') {
        effectiveRender = prev.motor_render_efetivo;
      }
      if ((!effectiveTts || effectiveTts === 'preservar') && prev.motor_tts_efetivo && prev.motor_tts_efetivo !== 'verificacao_manual') {
        effectiveTts = prev.motor_tts_efetivo;
      }
    } catch { /* ignore */ }
  }
  effectiveRender = effectiveRender || 'hyperframes';
  effectiveTts = effectiveTts || 'kokoro_82m_pt_br';

  const requiredFiles = [
    ['brief.json', join(params.projectDir, 'brief.json')],
    ['fontes.json', join(params.projectDir, 'fontes.json')],
    ['direitos.json', join(params.projectDir, 'direitos.json')],
    ['roteiro.md', join(params.projectDir, 'roteiro.md')],
    ['cenas.json', join(params.projectDir, 'cenas.json')],
    ['narracao.wav', audioPath],
    ['master.mp4', masterPath],
    ['legendas.srt', srtPath],
    ['legendas.vtt', vttPath],
    ['contato.jpg', contactPath],
    ['youtube.json', join(params.projectDir, 'youtube.json')],
    ['custos.json', join(params.projectDir, 'custos.json')],
  ] as const;

  for (const [label, p] of requiredFiles) {
    const ok = existsSync(p) && statSync(p).size > 0;
    checks.push({
      codigo: `ARQUIVO_${label.replace(/[^A-Z0-9]/gi, '_').toUpperCase()}`,
      nivel: 'erro',
      passou: ok,
      mensagem: ok ? `Arquivo presente e não vazio: ${label}` : `Arquivo ausente ou vazio: ${label}`,
      falso_positivo_possivel: false,
    });
  }

  let ffMaster: Record<string, unknown> = {};
  let masterDur = 0;
  if (existsSync(masterPath)) {
    ffMaster = await ffprobeJson(masterPath);
    const fmt = (ffMaster.format || {}) as Record<string, unknown>;
    const streams = (ffMaster.streams || []) as Array<Record<string, unknown>>;
    const vStream = streams.find((s) => s.codec_type === 'video');
    const aStream = streams.find((s) => s.codec_type === 'audio');
    masterDur = Number(fmt.duration || 0);
    const vDur = Number(vStream?.duration || masterDur);
    const aDur = Number(aStream?.duration || masterDur);
    const syncDelta = Math.abs(vDur - aDur);

    const decode = await fullDecodeCheck(masterPath);
    checks.push({
      codigo: 'DECODE_MASTER',
      nivel: 'erro',
      passou: decode.ok,
      mensagem: decode.ok ? 'Decodificação integral FFmpeg do master sem erros.' : `Erro ao decodificar master: ${decode.errors}`,
      falso_positivo_possivel: false,
    });

    const codecOk = vStream?.codec_name === 'h264' && vStream?.pix_fmt === 'yuv420p' && aStream?.codec_name === 'aac' && Number(aStream?.sample_rate) === 48000;
    checks.push({
      codigo: 'SPEC_MASTER',
      nivel: 'erro',
      passou: codecOk,
      mensagem: codecOk ? 'Master em H.264, yuv420p, AAC 48 kHz.' : `Especificação fora do alvo: v=${vStream?.codec_name}/${vStream?.pix_fmt} a=${aStream?.codec_name}/${aStream?.sample_rate}`,
      falso_positivo_possivel: false,
    });

    const vw = Number(vStream?.width);
    const vh = Number(vStream?.height);
    const dimsOk = (vw === 1920 && vh === 1080) || (Boolean(params.allowVerticalMaster) && vw === 1080 && vh === 1920);
    checks.push({
      codigo: 'DIMS_MASTER',
      nivel: 'erro',
      passou: dimsOk,
      mensagem: dimsOk ? `Dimensão master ${vw}×${vh} confirmada.` : `Dimensão master inesperada: ${vStream?.width}×${vStream?.height}`,
      falso_positivo_possivel: false,
    });

    checks.push({
      codigo: 'SYNC_AV_MASTER',
      nivel: 'erro',
      passou: syncDelta <= 0.35,
      mensagem: `Diferença A/V: ${syncDelta.toFixed(3)}s (limite 0.35s).`,
      falso_positivo_possivel: false,
    });

    // Verificação real de audibilidade dentro do próprio MP4!
    const levels = await detectAudioLevels(masterPath);
    checks.push({
      codigo: 'AUDIO_AUDIVEL_MASTER',
      nivel: 'erro',
      passou: levels.audible,
      mensagem: levels.audible
        ? `Faixa de áudio audível no MP4 (média ${levels.meanVolumeDb} dB | pico ${levels.maxVolumeDb} dB).`
        : `Áudio silencioso ou muito baixo no MP4 (média ${levels.meanVolumeDb} dB | pico ${levels.maxVolumeDb} dB).`,
      falso_positivo_possivel: false,
    });

    const fz = await detectFreezeOrBlack(masterPath);
    checks.push({
      codigo: 'FREEZE_BLACK',
      nivel: 'info',
      passou: fz.blackSegments === 0,
      mensagem: `Segmentos pretos: ${fz.blackSegments} | Quadros estáticos >6s: ${fz.freezes} (comum em gráficos didáticos com locução ativa).`,
      falso_positivo_possivel: true,
    });
  }

  let ffVertical: Record<string, unknown> | null = null;
  if (existsSync(verticalPath)) {
    ffVertical = await ffprobeJson(verticalPath);
    const streams = (ffVertical.streams || []) as Array<Record<string, unknown>>;
    const vStream = streams.find((s) => s.codec_type === 'video');
    const decV = await fullDecodeCheck(verticalPath);
    const dimsV = Number(vStream?.width) === 1080 && Number(vStream?.height) === 1920;
    const levelsV = await detectAudioLevels(verticalPath);
    checks.push({
      codigo: 'DECODE_VERTICAL',
      nivel: 'erro',
      passou: decV.ok && dimsV && levelsV.audible,
      mensagem: decV.ok && dimsV && levelsV.audible
        ? `Vertical 1080×1920 decodificado e audível (média ${levelsV.meanVolumeDb} dB).`
        : `Falha no vertical: decode=${decV.ok}, dims=${vStream?.width}×${vStream?.height}, audio=${levelsV.meanVolumeDb} dB`,
      falso_positivo_possivel: false,
    });
  }

  const loud = existsSync(masterPath) ? await measureAudioLoudness(masterPath) : { lufs: null, truePeak: null };
  const lufsOk = loud.lufs !== null && loud.lufs >= -17.5 && loud.lufs <= -12.5;
  checks.push({
    codigo: 'LOUDNESS_LUFS',
    nivel: 'aviso',
    passou: lufsOk,
    mensagem: `Loudness medido no MP4: ${loud.lufs ?? 'N/A'} LUFS (alvo YouTube −14,5 LUFS). Pico verdadeiro: ${loud.truePeak ?? 'N/A'} dBFS.`,
    falso_positivo_possivel: false,
  });

  if (existsSync(srtPath) && masterDur > 0) {
    const srtText = readFileSync(srtPath, 'utf8');
    const matches = [...srtText.matchAll(/(\d{2}):(\d{2}):(\d{2}),(\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2}),(\d{3})/g)];
    let overflow = 0;
    let prevEnd = 0;
    let overlaps = 0;
    for (const m of matches) {
      const start = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000;
      const end = Number(m[5]) * 3600 + Number(m[6]) * 60 + Number(m[7]) + Number(m[8]) / 1000;
      if (end > masterDur + 0.5) overflow++;
      if (start < prevEnd - 0.05) overlaps++;
      prevEnd = end;
    }
    checks.push({
      codigo: 'LEGENDAS_TEMPO',
      nivel: 'erro',
      passou: matches.length > 0 && overflow === 0 && overlaps === 0,
      mensagem: `SRT com ${matches.length} blocos | fora da duração: ${overflow} | sobreposições: ${overlaps}.`,
      falso_positivo_possivel: false,
    });
  }

  const capasCount = [1, 2, 3].filter((n) => existsSync(join(capasDir, `capa-${n}.jpg`))).length;
  checks.push({
    codigo: 'CAPAS_3_ORIGINAIS',
    nivel: 'erro',
    passou: capasCount === 3,
    mensagem: `${capasCount}/3 capas originais geradas em capas/.`,
    falso_positivo_possivel: false,
  });

  const blockedAssets = params.direitos.itens.filter((i) => i.status === 'bloqueado' || i.status === 'somente_analise');
  checks.push({
    codigo: 'DIREITOS_GATE',
    nivel: 'erro',
    passou: blockedAssets.length === 0,
    mensagem: blockedAssets.length === 0
      ? `Todos os ${params.direitos.itens.length} ativos liberados para o master.`
      : `${blockedAssets.length} ativo(s) bloqueado(s)/somente análise não devem entrar no master.`,
    falso_positivo_possivel: false,
  });

  if (params.reconcileNumbersOk !== undefined) {
    checks.push({
      codigo: 'RECONCILIACAO_NUMERICA',
      nivel: 'erro',
      passou: params.reconcileNumbersOk,
      mensagem: params.reconcileNumbersOk
        ? 'Números da locução, legendas e gráficos reconciliados em centavos inteiros.'
        : 'Divergência numérica detectada.',
      falso_positivo_possivel: false,
    });
  }

  const hasObjectiveError = checks.some((c) => c.nivel === 'erro' && !c.passou);
  return QaArquivoSchema.parse({
    schema_version: SCHEMA_VERSION,
    projeto_id: params.projectId,
    aprovado_objetivo: !hasObjectiveError,
    impede_envio: hasObjectiveError || !params.publicavel,
    executado_em: new Date().toISOString(),
    motor_render_efetivo: effectiveRender,
    motor_tts_efetivo: effectiveTts,
    ffprobe_master: ffMaster,
    ffprobe_vertical: ffVertical,
    loudness_lufs: loud.lufs,
    true_peak_dbtp: loud.truePeak,
    checks,
  });
}
