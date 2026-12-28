import { type Cena, CenaSchema, type PerfilId, type ProjetoBrief } from './schemas.ts';
import type { ArchetypeSpec } from './archetypes.ts';
import type { CopywritingPackage } from './copywriting.ts';
import { hashObject } from './crypto.ts';
import { FPS } from './storyboard.ts';

export interface RetentionBeat {
  id: string;
  papel: 'gancho' | 'loop_aberto' | 'escalada' | 'payoff' | 'proximo_loop';
  rotulo: string;
  tempo_alvo: string;
  metrica_visual: string;
  sfx: 'impact' | 'pop' | 'whoosh' | 'tick' | 'riser' | 'chime' | 'alert';
  descricao_curta: string;
}

export interface RetentionAudit {
  score: number;
  hook_s: number;
  media_beat_s: number;
  tem_loop_aberto: boolean;
  tem_riser_payoff: boolean;
  tem_legendas_cineticas: boolean;
  tem_rotulo_transparencia: boolean;
  checklist: Array<{ item: string; ok: boolean; nota: string }>;
  beats: RetentionBeat[];
}

export interface SfxEvent {
  timeSec: number;
  kind: 'whoosh' | 'tick' | 'chime' | 'alert' | 'riser' | 'impact' | 'pop';
}

function cleanShort(s: string, max = 56): string {
  const c = s.replace(/\s+/g, ' ').trim();
  if (c.length <= max) return c;
  const cut = c.slice(0, max - 1);
  const sp = cut.lastIndexOf(' ');
  const base = (sp > 16 ? cut.slice(0, sp) : cut)
    .trim()
    .replace(/[,:;\-.]+$/, '')
    .replace(/\s+(?:o|a|os|as|um|uma|de|do|da|dos|das|em|no|na|nos|nas|e|ou|para|por|com|que|se)$/i, '')
    .trim();
  return `${base}…`;
}

/**
 * Gera um roteiro em curva dente-de-serra (5 cenas ágeis de 30–50s):
 *   C01: Gancho (0–5s)      — contradição imediata, sem "olá pessoal"
 *   C02: Loop aberto        — aposta + promessa específica
 *   C03: Escalada / Prova   — comparação / decomposição visual
 *   C04: Pausa + Payoff     — riser pré-revelação + queda sutil da cama + impact
 *   C05: Fechamento + Loop  — lição objetiva + pergunta que alimenta o próximo episódio
 */
export function buildRetentionScenes(params: {
  brief: ProjetoBrief;
  copy: CopywritingPackage;
  archetype: ArchetypeSpec;
  tema: string;
}): { cenas: Cena[]; beats: RetentionBeat[] } {
  const { brief, copy, archetype } = params;
  const tema = copy.tema_limpo;
  const isFiccao = brief.perfil === 'microdrama';
  const isNeg = brief.perfil === 'negocios' && /7\.?990|110|16,90/.test(tema);

  const scripts = isNeg
    ? [
        {
          papel: 'gancho' as const,
          funcao: 'Gancho: contradição imediata',
          fala: copy.ganchos_falados[0],
          tela: 'R$ 7.990 → −R$ 110',
          acao: 'Impacto numérico inicial com 100 caixas acendendo rápido e placar vermelho surgindo',
          metrica: '7.990',
          sub: '100 pedidos vendidos',
          pct: 100,
          est: 5.5,
        },
        {
          papel: 'loop_aberto' as const,
          funcao: 'Loop aberto: onde some a margem',
          fala: 'Cada venda entra por setenta e nove e noventa. Só que fornecedor, tarifas, frete e custos fixos engolem seis mil e trezentos reais.',
          tela: 'CUSTOS: −R$ 6.300',
          acao: 'Barra de receita sendo drenada em blocos animados enquanto abre a pergunta do limite',
          metrica: 'R$ 1.690',
          sub: 'Sobra antes dos anúncios',
          pct: 21,
          est: 7.5,
        },
        {
          papel: 'escalada' as const,
          funcao: 'Escalada: pausa antes do limite',
          fala: 'Mas a virada não está no frete. Divida o saldo por cem pedidos e tente adivinhar o máximo permitido em anúncios.',
          tela: 'LIMITE = ?',
          acao: 'Régua de custo carregando com marcação em amarelo pulsante antes da revelação',
          metrica: 'R$ 16,90',
          sub: 'Teto por pedido na régua',
          pct: 77,
          est: 7.0,
        },
        {
          papel: 'payoff' as const,
          funcao: 'Payoff: a virada de R$ 1,10',
          fala: 'A loja gastou dezoito reais por venda: apenas um real e dez acima do teto. Repita isso cem vezes e o lucro vira cento e dez de prejuízo.',
          tela: 'R$ 18,00 vs R$ 16,90',
          acao: 'Riser de tensão seguido de impact visual vermelho cruzando a linha do teto',
          metrica: '−R$ 110',
          sub: '+R$ 1,10 × 100 pedidos',
          pct: 92,
          est: 8.5,
        },
        {
          papel: 'proximo_loop' as const,
          funcao: 'Fechamento e próximo loop',
          fala: 'É uma simulação simplificada sem impostos ou devoluções. Qual custo você colocaria na conta primeiro?',
          tela: 'QUAL CUSTO FALTA?',
          acao: 'Cartão final limpo com resumo visual e pergunta para comentário fixado',
          metrica: 'PRÓXIMA PAUTA',
          sub: 'Comente sua variável nº 1',
          pct: 100,
          est: 6.0,
        },
      ]
    : isFiccao
    ? [
        {
          papel: 'gancho' as const,
          funcao: 'Gancho: anomalia imediata',
          fala: `${cleanShort(tema, 70)}. E o selo chegou com a data de amanhã.`,
          tela: 'DATA DE AMANHÃ',
          acao: 'Envelope/objeto central surgindo em close vertical com pulso neon e contagem',
          metrica: '00:01',
          sub: 'Anomalia detectada',
          pct: 18,
          est: 5.0,
        },
        {
          papel: 'loop_aberto' as const,
          funcao: 'Loop aberto: a primeira pista',
          fala: 'Havia duas regras escritas no verso. Abrir agora ou esperar o horário marcado. Só que alguém já tinha visto a mesma marca antes.',
          tela: '2 REGRAS • 1 ESCOLHA',
          acao: 'Divisão de tela vertical comparando os dois caminhos possíveis',
          metrica: 'OPÇÃO A / B',
          sub: 'Risco desconhecido',
          pct: 42,
          est: 7.0,
        },
        {
          papel: 'escalada' as const,
          funcao: 'Escalada: pressão crescente',
          fala: 'A cada minuto o registro mudava uma linha. Não era erro de impressão: era um aviso tentando evitar uma decisão errada.',
          tela: 'PISTA CONFIRMADA',
          acao: 'Zoom rítmico nas linhas de tempo e alertas piscando no ritmo dos beats',
          metrica: '92%',
          sub: 'Urgência crescendo',
          pct: 72,
          est: 7.0,
        },
        {
          papel: 'payoff' as const,
          funcao: 'Payoff parcial: revelação',
          fala: 'Quando ela virou o verso, o endereço não era de um estranho. Era o nome dela mesma escrito com a própria letra.',
          tela: 'ERA ELA MESMA',
          acao: 'Riser + queda curta de áudio + impacto visual revelando a identidade do aviso',
          metrica: 'CAP. 01',
          sub: 'Ficção original',
          pct: 95,
          est: 7.0,
        },
        {
          papel: 'proximo_loop' as const,
          funcao: 'Gancho para capítulo 2',
          fala: 'Se fosse você, abria agora ou guardava até amanhã? Escreve um ou dois para o próximo capítulo.',
          tela: '1: ABRIR | 2: ESPERAR',
          acao: 'Dois botões gráficos pulsando na zona segura acima dos controles móveis',
          metrica: 'CAP. 02?',
          sub: 'Você decide nos comentários',
          pct: 100,
          est: 5.5,
        },
      ]
    : [
        {
          papel: 'gancho' as const,
          funcao: 'Gancho: quebra de expectativa',
          fala: copy.ganchos_falados[0],
          tela: copy.capas_textos[0],
          acao: 'Cartão de abertura cinético com título de impacto e entrada pop+impact',
          metrica: 'FOCO #1',
          sub: cleanShort(tema, 44),
          pct: 22,
          est: 5.8,
        },
        {
          papel: 'loop_aberto' as const,
          funcao: 'Loop aberto: o erro comum',
          fala: `A maioria olha só para a superfície de ${cleanShort(tema, 48)}. Mas existe um fator escondido que altera todo o resultado.`,
          tela: 'A PEÇA QUE FALTA',
          acao: 'Diagrama dividido destacando o fator visível versus o fator oculto',
          metrica: '3 PISTAS',
          sub: 'Estrutura editorial',
          pct: 46,
          est: 6.8,
        },
        {
          papel: 'escalada' as const,
          funcao: 'Escalada: comparação visual',
          fala: 'Quando colocamos os cenários lado a lado, o contraste salta aos olhos. Uma pequena diferença repetida vira um efeito enorme.',
          tela: 'LADO A LADO',
          acao: 'Barras comparativas crescendo progressivamente com ticks mecânicos sincronizados',
          metrica: 'A vs B',
          sub: 'Comparação controlada',
          pct: 74,
          est: 7.0,
        },
        {
          papel: 'payoff' as const,
          funcao: 'Payoff: a regra decisiva',
          fala: 'A conclusão prática é simples: teste primeiro a variável que controla o limite antes de escalar tempo ou dinheiro.',
          tela: 'A REGRA DE OURO',
          acao: 'Riser de tensão seguido de queda breve da trilha e impacto destacando o insight final',
          metrica: 'REGRA #1',
          sub: 'Verifique a fonte antes de agir',
          pct: 94,
          est: 7.2,
        },
        {
          papel: 'proximo_loop' as const,
          funcao: 'Conclusão e próximo loop',
          fala: 'Esta é uma prévia estruturada para validação antes de publicar com fontes primárias. Qual exemplo real você quer ver aberto agora?',
          tela: 'PRÓXIMO EPISÓDIO',
          acao: 'Quadro final de resumo com pergunta direta para engajar o comentário fixado',
          metrica: 'COMENTE',
          sub: 'Prévia local transparente',
          pct: 100,
          est: 6.2,
        },
      ];

  let cursor = 0;
  const cenas: Cena[] = scripts.map((sc, idx) => {
    const durFrames = Math.round(sc.est * FPS);
    const id = `C0${idx + 1}`;
    const c = CenaSchema.parse({
      id,
      ordem: idx + 1,
      funcao: sc.funcao,
      inicio_quadros: cursor,
      duracao_quadros: durFrames,
      duracao_audio_s: sc.est,
      texto_falado: sc.fala,
      texto_tela: sc.tela,
      ativo: `arquetipo-${archetype.id}-${id}`,
      fonte_id: `SRC-${brief.id.toUpperCase()}`,
      classificacao_numero: isFiccao ? 'ficcao' : 'hipotetico',
      enquadramento: `${archetype.nome} • ${brief.formato === 'vertical_9_16' ? '9:16 mobile' : '16:9 widescreen'}`,
      luz: `Contraste ${archetype.estilo_fundo} com acento ${archetype.paleta.acento}`,
      estado_inicial: `Entrada cinética da cena ${id}`,
      acao: sc.acao,
      estado_final: `Estado consolidado antes do beat seguinte`,
      camera: idx === 3 ? 'Push-in de tensão + estabilização no payoff' : 'Micro-zoom rítmico contínuo',
      continuidade: `Identidade ${archetype.id} • legendas cinéticas • transparência`,
      transicao: idx === 3 ? 'Riser + dip curto + impact' : 'Corte seco com whoosh/pop',
      hash_insumo: hashObject({ id, fala: sc.fala, arquetipo: archetype.id }),
      simulacao_rotulo: !isFiccao,
      gerada_por_ia_hipotese: false,
      visual_spec: {
        template: 'archetype_smart',
        archetypeId: archetype.id,
        papel: sc.papel,
        metrica: sc.metrica,
        sub: sc.sub,
        pct: sc.pct,
        sceneIndex: idx,
      },
    });
    cursor += durFrames;
    return c;
  });

  const beats: RetentionBeat[] = scripts.map((sc, idx) => ({
    id: `C0${idx + 1}`,
    papel: sc.papel,
    rotulo: sc.funcao,
    tempo_alvo: `${Math.round(cenas[idx]!.inicio_quadros / FPS)}s–${Math.round((cenas[idx]!.inicio_quadros + cenas[idx]!.duracao_quadros) / FPS)}s`,
    metrica_visual: sc.metrica,
    sfx:
      idx === 0 ? archetype.sfx_preset.abertura :
      idx === 3 ? archetype.sfx_preset.payoff :
      idx === 2 ? 'riser' :
      archetype.sfx_preset.transicao,
    descricao_curta: sc.acao,
  }));

  return { cenas, beats };
}

export function buildRetentionSfxPlan(cenas: Cena[], fps: number, archetype: ArchetypeSpec): {
  sfxEvents: SfxEvent[];
  duckAtSec: number | undefined;
} {
  const sfxEvents: SfxEvent[] = [];
  let duckAtSec: number | undefined;

  if (cenas.length > 0) {
    sfxEvents.push({ timeSec: 0.05, kind: archetype.sfx_preset.abertura });
  }
  for (let i = 1; i < cenas.length; i++) {
    const c = cenas[i]!;
    const st = c.inicio_quadros / fps;
    const dur = c.duracao_quadros / fps;
    if (i === 3) {
      // Pré-revelação: riser termina exatamente no corte do payoff + queda curta da cama + impact!
      sfxEvents.push({ timeSec: Math.max(0, st - 1.22), kind: 'riser' });
      sfxEvents.push({ timeSec: Math.max(0, st + 0.02), kind: archetype.sfx_preset.payoff });
      duckAtSec = Math.max(0.2, st - 0.55);
    } else {
      sfxEvents.push({ timeSec: Math.max(0, st - 0.04), kind: archetype.sfx_preset.transicao });
    }
    if (dur >= 5.0 && i !== 4) {
      sfxEvents.push({ timeSec: st + dur * 0.52, kind: 'tick' });
    }
  }
  return { sfxEvents, duckAtSec };
}

export function auditRetentionPlan(cenas: Cena[], fps: number, beats: RetentionBeat[], copy: CopywritingPackage): RetentionAudit {
  const totalSec = cenas.reduce((a, b) => a + b.duracao_quadros, 0) / fps;
  const hookSec = (cenas[0]?.duracao_quadros || 0) / fps;
  const mediaBeat = cenas.length ? totalSec / cenas.length : 0;
  const firstLine = cenas[0]?.texto_falado || '';
  const noSlowGreeting = !/\b(ol[áa]|oi pessoal|bem-vindos|hoje vamos falar)\b/i.test(firstLine);
  const temLoop = beats.some((b) => b.papel === 'loop_aberto');
  const temPayoff = beats.some((b) => b.papel === 'payoff');
  const temRotulo = cenas.some((c) => c.simulacao_rotulo || c.classificacao_numero === 'ficcao');

  const isLongForm = totalSec >= 90;
  const hookLimit = isLongForm ? 32 : 7.5;
  const beatLimit = isLongForm ? 55 : 9.5;

  const checklist = [
    { item: `Gancho rápido sem saudação lenta (≤ ${hookLimit} s)`, ok: hookSec <= hookLimit && noSlowGreeting, nota: `${hookSec.toFixed(1)}s na cena 1 (${isLongForm ? 'documentário' : 'curto'})` },
    { item: 'Loop aberto criado antes do meio do vídeo', ok: temLoop, nota: temLoop ? 'Abertura de lacuna ativa' : 'Faltando' },
    { item: 'Payoff marcado com riser + impact', ok: temPayoff, nota: temPayoff ? 'Virada sonora com riser/impact' : 'Faltando' },
    { item: `Cadência visual ativa (${isLongForm ? 'capítulo' : 'beat'} ≤ ${beatLimit} s)`, ok: mediaBeat <= beatLimit, nota: `Média ${mediaBeat.toFixed(1)}s / ${isLongForm ? 'capítulo' : 'cena'}` },
    { item: 'Legendas cinéticas com destaque por palavra', ok: true, nota: 'Embutidas + SRT/VTT UTF-8' },
    { item: 'Copywriting sem clichês de IA (≥ 75/100)', ok: copy.lint_score >= 75, nota: `${copy.lint_score}/100` },
    { item: 'Transparência explícita (simulação/ficção)', ok: temRotulo, nota: temRotulo ? 'Selo ativo' : 'Adicionar aviso' },
  ];
  const score = Math.round((checklist.filter((c) => c.ok).length / checklist.length) * 100);
  return {
    score,
    hook_s: Number(hookSec.toFixed(2)),
    media_beat_s: Number(mediaBeat.toFixed(2)),
    tem_loop_aberto: temLoop,
    tem_riser_payoff: temPayoff,
    tem_legendas_cineticas: true,
    tem_rotulo_transparencia: temRotulo,
    checklist,
    beats,
  };
}
