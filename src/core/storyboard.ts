import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  type Cena,
  CenaSchema,
  FlowManifestSchema,
  type PerfilId,
  type ProjetoBrief,
  SCHEMA_VERSION,
} from './schemas.ts';
import { hashObject, sha256File, writeJsonAtomic } from './crypto.ts';
import type { LojaPilotoCalculo } from './script.ts';
import { formatBRL, formatBRLFull } from './script.ts';

export const FPS = 30;

export function buildLoja001Scenes(
  rawCenas: Array<{ janela: string; locucao: string; visual: string }>,
  calc: LojaPilotoCalculo,
): Cena[] {
  const funcoes = [
    'Abertura: contradição numérica e pergunta central',
    'Faturamento bruto: 100 pedidos × R$ 79,90',
    'Primeiras deduções: mercadoria e tarifas',
    'Deduções operacionais: frete, embalagem e fixos',
    'Pausa e revelação: limite máximo de anúncios por pedido',
    'Comparação na régua: R$ 18,00 vs R$ 16,90',
    'Premissas, limites e pergunta para próxima pauta',
  ];
  const textosTela = [
    `100 pedidos • ${formatBRL(calc.receitaCentavos)} • ${formatBRL(calc.resultadoCentavos)}`,
    `100 × ${formatBRLFull(calc.precoCentavos)} = ${formatBRL(calc.receitaCentavos)}`,
    `− ${formatBRL(calc.mercadoriaCentavos)} − ${formatBRL(calc.tarifasCentavos)} = ${formatBRL(calc.saldoAposFornecedorTarifasCentavos)}`,
    `− ${formatBRL(calc.freteCentavos)} − ${formatBRL(calc.embalagemCentavos)} − ${formatBRL(calc.fixosCentavos)} = ${formatBRL(calc.antesAnunciosCentavos)}`,
    `Limite máximo: ${formatBRLFull(calc.limiteAnunciosPedidoCentavos)} / pedido`,
    `${formatBRLFull(calc.anunciosPedidoCentavos)} − ${formatBRLFull(calc.limiteAnunciosPedidoCentavos)} = +${formatBRLFull(calc.excessoPedidoCentavos)} × 100 = ${formatBRL(calc.resultadoCentavos)}`,
    `Simulação simplificada • Sem impostos e devoluções`,
  ];
  const enquadramentos = [
    'Plano aberto 16:9: grade 10×10 + recibo à direita',
    'Aproximação em 1 pacote + contador animado central',
    'Split recibo esquerda + barra de saldo direita',
    'Placar sequencial vertical de deduções',
    'Régua horizontal central em destaque com pausa visual',
    'Régua ultrapassando marcador + grade 10×10 em alerta',
    'Quadro de conferência final + premissas explícitas',
  ];
  const cameras = [
    'Fixa com zoom suave 1.0 → 1.03',
    'Zoom-in controlado no cartão unitário e retorno',
    'Deslocamento lateral suave acompanhando o recibo',
    'Estática para leitura numérica limpa',
    'Aproximação leve na marca de R$ 16,90',
    'Pequeno recuo revelando as 100 caixas vermelhas',
    'Estática final de conferência',
  ];

  let cursorFrames = 0;
  return rawCenas.map((rc, idx) => {
    const [iniStr, fimStr] = rc.janela.split('–');
    const estDur = Math.max(3, Number(fimStr || 10) - Number(iniStr || 0));
    const durFrames = estDur * FPS;
    const id = `C0${idx + 1}`;
    const cena = CenaSchema.parse({
      id,
      ordem: idx + 1,
      funcao: funcoes[idx] || `Cena ${idx + 1}`,
      janela_estimada: rc.janela,
      inicio_quadros: cursorFrames,
      duracao_quadros: durFrames,
      duracao_audio_s: estDur,
      texto_falado: rc.locucao,
      texto_tela: textosTela[idx] || '',
      ativo: `ativo-autoral-cena-${id}`,
      fonte_id: 'SRC-LOJA-CALC',
      classificacao_numero: 'hipotetico',
      enquadramento: enquadramentos[idx] || 'Plano médio 16:9',
      luz: 'Estúdio digital escuro de alto contraste (fundo #0f172a, texto #f8fafc)',
      estado_inicial: idx === 0 ? '100 pacotes apagados surgindo em grade' : `Continuidade do estado da cena C0${idx}`,
      acao: rc.visual,
      estado_final: `Saldo e rótulo de simulação estáveis antes da transição`,
      camera: cameras[idx] || 'Estática',
      continuidade: 'Recibo animado + régua de custo por venda + rótulo "Exemplo fictício • valores em reais" persistentes',
      transicao: idx === rawCenas.length - 1 ? 'Hold final 15 quadros' : 'Corte limpo com fade curto de conteúdo',
      hash_insumo: hashObject({ id, locucao: rc.locucao, visual: rc.visual }),
      simulacao_rotulo: true,
      gerada_por_ia_hipotese: false,
      visual_spec: { template: 'loja_001', sceneIndex: idx, calc },
    });
    cursorFrames += durFrames;
    return cena;
  });
}

export function buildVerticalLoja001Scenes(calc: LojaPilotoCalculo): Array<{
  id: string;
  texto_falado: string;
  texto_tela: string;
  sceneIndex: number;
}> {
  return [
    {
      id: 'V01',
      texto_falado: 'Cem pedidos, quase oito mil reais vendidos e cento e dez reais de prejuízo. Onde foi parar o dinheiro?',
      texto_tela: `${formatBRL(calc.receitaCentavos)} → ${formatBRL(calc.resultadoCentavos)}`,
      sceneIndex: 0,
    },
    {
      id: 'V02',
      texto_falado: 'Fornecedor, tarifas, frete, embalagem e fixos deixaram só mil seiscentos e noventa reais.',
      texto_tela: `Restam ${formatBRL(calc.antesAnunciosCentavos)}`,
      sceneIndex: 3,
    },
    {
      id: 'V03',
      texto_falado: 'O limite em anúncios era dezesseis e noventa por venda. Ela gastou dezoito reais: um e dez acima, cem vezes.',
      texto_tela: `${formatBRLFull(calc.anunciosPedidoCentavos)} vs ${formatBRLFull(calc.limiteAnunciosPedidoCentavos)}`,
      sceneIndex: 5,
    },
    {
      id: 'V04',
      texto_falado: 'É uma simulação simplificada, sem impostos e devoluções. Qual custo você colocaria primeiro?',
      texto_tela: `Simulação • Sem impostos`,
      sceneIndex: 6,
    },
  ];
}

export function buildProfilePreviewScene(perfilId: PerfilId, brief: ProjetoBrief): Cena[] {
  const templates: Record<PerfilId, { fala: string; tela: string; enq: string; acao: string }> = {
    consumo: {
      fala: 'Três lojas usam a mesma foto para o mesmo produto. Antes de acreditar no desconto, vamos comparar código, variação e preço por unidade.',
      tela: 'Comparativo por unidade • Sem amostra física não há veredito',
      enq: 'Bancada digital em tela dividida com etiquetas de preço',
      acao: 'Exibir três ofertas hipotéticas com alerta de que foto igual é apenas pista',
    },
    ciencia: {
      fala: 'Se você dobrar o lado de um cubo, a área sobe quatro vezes e o volume sobe oito vezes. Isso é cálculo geométrico, não encenação de laboratório.',
      tela: 'L = 1→2 • Área ×4 • Volume ×8',
      enq: 'Dois controles lado a lado com gráfico progressivo',
      acao: 'Comparar cubo unitário e cubo dobrado com rótulo de simulação matemática',
    },
    negocios: {
      fala: 'Uma loja pode faturar sete mil novecentos e noventa reais e perder cento e dez. O segredo está no custo máximo por venda antes dos anúncios.',
      tela: 'Faturamento R$ 7.990 • Limite R$ 16,90/pedido',
      enq: 'Recibo animado + régua de custo reconciliada',
      acao: 'Subtrair custos em centavos inteiros até revelar a perda de R$ 110',
    },
    engenharia: {
      fala: 'Em um modelo conceitual em escala, uma roda pequena encontra uma fresta com ângulo maior de impacto do que uma roda grande. Projeto conceitual.',
      tela: 'Corte técnico 3D • Roda menor vs maior',
      enq: 'Isométrica técnica com linhas de cota e câmera contínua',
      acao: 'Animar comparação geométrica 3D de raio e altura da fresta (Three.js)',
    },
    economia: {
      fala: 'Nesta cidade ilustrada, três lojas anunciam a mesma última unidade. Quando a regra de reserva muda, o preço e o estoque reagem em cadeia.',
      tela: 'Modelo simplificado • 3 lojas, 1 unidade',
      enq: 'Mapa estilizado próprio com contadores de estoque',
      acao: 'Mover marcadores de pedido sobre as três lojas e destacar exceção',
    },
    historia: {
      fala: 'Quando duas regiões adotam bitolas de ferrovia diferentes, cada carga precisa parar para baldeação. Um detalhe técnico que altera o custo do comércio.',
      tela: 'Cartografia própria • Comparativo de bitolas',
      enq: 'Mapa esquemático datado com ícones de ferrovia',
      acao: 'Animar rota dividida em dois trechos destacando incerteza documental até checagem',
    },
    misterios: {
      fala: 'Por que o mesmo vídeo parece diferente em dois celulares? Separamos três hipóteses técnicas observáveis sem expor nenhum dado pessoal.',
      tela: 'Pistas: codec • brilho HDR • compressão',
      enq: 'Diagrama de evidências com linha do tempo limpa',
      acao: 'Conectar etapas de codificação, tela e recompressão mantendo dúvida residual quando aplicável',
    },
    microdrama: {
      fala: 'A última encomenda chegou na portaria com a data de amanhã. Abrir agora pode mudar o que ainda não aconteceu.',
      tela: 'FICÇÃO ORIGINAL • Capítulo 1',
      enq: 'Vertical 9:16 com zona segura de legendas acima dos controles',
      acao: 'Destacar envelope com selo temporal fictício e desfecho parcial em suspense',
    },
  };

  const t = templates[perfilId];
  return [
    CenaSchema.parse({
      id: 'C01',
      ordem: 1,
      funcao: `Prévia de cena do perfil ${perfilId}`,
      inicio_quadros: 0,
      duracao_quadros: 8 * FPS,
      duracao_audio_s: 8,
      texto_falado: t.fala,
      texto_tela: t.tela,
      ativo: `ativo-autoral-perfil-${perfilId}`,
      fonte_id: `SRC-${brief.id.toUpperCase()}`,
      classificacao_numero: perfilId === 'microdrama' ? 'ficcao' : 'hipotetico',
      enquadramento: t.enq,
      luz: 'Alto contraste editorial calibrado para leitura em tela pequena',
      estado_inicial: 'Cartão de abertura com identificação de perfil e rótulo',
      acao: t.acao,
      estado_final: 'Quadro estável com conclusão e aviso de prévia',
      camera: 'Aproximação leve e controlada',
      continuidade: `Paleta e tipografia próprias do perfil ${perfilId}`,
      transicao: 'Hold final 15 quadros',
      simulacao_rotulo: perfilId !== 'microdrama',
      gerada_por_ia_hipotese: false,
      visual_spec: { template: `perfil_${perfilId}`, title: perfilId === "engenharia" ? "Por que uma roda pequena trava em uma fresta?" : brief.titulo_principal },
    }),
  ];
}

/**
 * Recalcula inicio_quadros e duracao_quadros com base nas durações REAIS do áudio (nunca corta última sílaba!).
 */
export function applyRealAudioTimings(cenas: Cena[], audioDurationsSec: number[], padTailSec = 0.45): Cena[] {
  let cursor = 0;
  return cenas.map((c, idx) => {
    const durAudio = audioDurationsSec[idx] ?? c.duracao_audio_s;
    const durTotalSec = Math.max(2.0, durAudio + padTailSec);
    const durFrames = Math.ceil(durTotalSec * FPS);
    const updated: Cena = {
      ...c,
      inicio_quadros: cursor,
      duracao_quadros: durFrames,
      duracao_audio_s: Number(durAudio.toFixed(3)),
    };
    cursor += durFrames;
    return updated;
  });
}

export function exportFlowManifest(projectDir: string, projectId: string, cenas: Cena[]): string {
  const flowDir = join(projectDir, 'flow');
  mkdirSync(flowDir, { recursive: true });
  const manifest = FlowManifestSchema.parse({
    schema_version: SCHEMA_VERSION,
    projeto_id: projectId,
    modo_ativo: false,
    mcp_nao_oficial_ativo: false,
    aviso: 'Google Flow é opcional. O Flow MCP não oficial permanece desligado no Ubuntu. Qualquer vídeo gerado por IA para representar hipótese deve exibir aviso visível.',
    cenas: cenas.map((c) => ({
      cena_id: c.id,
      arquivo_esperado: `scene-${c.id}-take-1.mp4`,
      prompt_en: `Clean editorial motion graphic illustrating: ${c.acao}. Framing: ${c.enquadramento}. Lighting: ${c.luz}. No real people impersonation, no copyrighted logos.`,
      prompt_pt: `Gráfico editorial limpo ilustrando: ${c.acao}. Enquadramento: ${c.enquadramento}. Luz: ${c.luz}. Sem imitar pessoas reais ou marcas protegidas.`,
      guia_continuidade: c.continuidade,
      identificacao_ia_obrigatoria: c.simulacao_rotulo || c.gerada_por_ia_hipotese,
      reimportado: false,
      arquivo_reimportado: null,
      hash_sha256: null,
    })),
  });
  const manifestPath = join(flowDir, 'manifest.json');
  writeJsonAtomic(manifestPath, manifest);
  for (const item of manifest.cenas) {
    writeFileSync(
      join(flowDir, `${item.cena_id}-prompt.txt`),
      `[CENA ${item.cena_id}]\nArquivo esperado: ${item.arquivo_esperado}\nContinuidade: ${item.guia_continuidade}\n\nPT-BR:\n${item.prompt_pt}\n\nEN:\n${item.prompt_en}\n`,
    );
  }
  return manifestPath;
}

export function reimportFlowTake(projectDir: string, filePath: string): {
  matched: boolean;
  cenaId?: string;
  take?: number;
  sha256?: string;
  motivo?: string;
} {
  const name = filePath.split(/[\\/]/).pop() || '';
  const m = name.match(/^scene-([A-Za-z0-9_-]+)-take-(\d+)\.mp4$/i);
  if (!m) {
    return { matched: false, motivo: 'Nome de arquivo não segue o padrão esperado scene-<id>-take-<n>.mp4.' };
  }
  if (!existsSync(filePath)) {
    return { matched: false, motivo: `Arquivo não encontrado: ${filePath}` };
  }
  const cenaId = m[1]!;
  const take = Number(m[2]!);
  const hash = sha256File(filePath);
  const manifestPath = join(projectDir, 'flow', 'manifest.json');
  if (existsSync(manifestPath)) {
    const manifest = FlowManifestSchema.parse(JSON.parse((require_fs_read(manifestPath))));
    const entry = manifest.cenas.find((c) => c.cena_id.toLowerCase() === cenaId.toLowerCase());
    if (!entry) return { matched: false, motivo: `Cena "${cenaId}" não encontrada no manifest.json.` };
    entry.reimportado = true;
    entry.arquivo_reimportado = name;
    entry.hash_sha256 = hash;
    writeJsonAtomic(manifestPath, manifest);
  }
  return { matched: true, cenaId, take, sha256: hash };
}

import { readFileSync } from 'node:fs';
function require_fs_read(p: string): string {
  return readFileSync(p, 'utf8');
}
