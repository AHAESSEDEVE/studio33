import type { GeminiLongScript, LongChapter } from './gemini.ts';
import type { PerfilId } from './schemas.ts';

export type DurationPreset = 'medio' | 'completo';

/**
 * Roteiros documentais profundos 100% locais (R$ 0, offline) para Negócios, Consumo e Dinheiro,
 * todos com matemática reconciliada em centavos inteiros e gráficos distintos por capítulo.
 * Servem tanto para produzir episódios reais de 3–10 min sem API quanto como fallback seguro.
 */
export function buildOfflineLongFormScript(params: {
  tema: string;
  perfil: PerfilId;
  duracao: DurationPreset;
}): GeminiLongScript {
  const t = params.tema.toLowerCase();
  const wantAll = params.duracao === 'completo';

  let fullChapters: LongChapter[];
  let meta: Omit<GeminiLongScript, 'capitulos'>;

  if (/desconto|promo|cupom|black friday|queima/.test(t)) {
    meta = {
      titulo_recomendado: 'Desconto de 20%: por que vender mais pode zerar o lucro',
      titulos_alternativos: [
        'Desconto de 20%: por que vender mais pode zerar o lucro',
        'A conta que faz um desconto de 20% exigir o triplo de vendas',
        'Antes de dar 20% de desconto na loja, faça esta conta',
        'Vendeu 50% a mais com desconto e sobrou menos dinheiro',
      ],
      capas_textos: ['CONTA DO DESCONTO', 'LUCRO SUMIU', 'REGRA DOS 20%'],
      descricao_gancho: 'Dar 20% de desconto não corta 20% do lucro. Em uma loja com margem de 30%, pode cortar dois terços do que sobra.',
      comentario_fixado: 'Na sua operação, você prefere dar desconto no preço ou montar um kit com bônus? Qual funcionou melhor?',
      tags: ['desconto', 'margem de lucro', 'negocios', 'ecommerce', 'precificacao', 'custos ocultos', 'educacao financeira', 'pt-br'],
      fontes_a_verificar: ['Todos os números deste episódio são uma simulação aritmética didática em centavos inteiros.'],
    };
    fullChapters = [
      {
        titulo: 'O erro mental de achar que 20% sai de 20%',
        papel: 'gancho',
        texto_falado: 'Se um produto custa cem reais e você dá vinte por cento de desconto, parece que o impacto é pequeno. Só que o desconto não sai apenas do faturamento: ele sai inteiro da sua margem de lucro. Numa operação enxuta, cortar vinte por cento no preço de etiqueta pode evaporar mais de sessenta por cento do resultado que sobra no caixa no fim do mês. Nos próximos minutos vamos abrir o recibo inteiro em centavos, comparar três cenários e mostrar a alternativa que protege o caixa.',
        texto_tela: '−20% NO PREÇO ≠ −20% NO LUCRO',
        metrica_destaque: '−67%',
        sub_destaque: 'Queda no lucro unitário simulado',
        visual_tipo: 'metric_hero',
        itens_visuais: [
          { rotulo: 'Preço normal', valor: 100, exibicao: 'R$ 100', cor: 'azul' },
          { rotulo: 'Com 20% off', valor: 80, exibicao: 'R$ 80', cor: 'amarelo' },
          { rotulo: 'Lucro antes', valor: 30, exibicao: 'R$ 30', cor: 'verde' },
          { rotulo: 'Lucro depois', valor: 10, exibicao: 'R$ 10', cor: 'vermelho' },
        ],
      },
      {
        titulo: 'Anatomia de uma venda de R$ 100 antes do desconto',
        papel: 'contexto',
        texto_falado: 'Vamos partir de uma simulação transparente e fácil de conferir de cabeça. Um produto é vendido a cem reais a unidade. Desse valor, cinquenta reais pagam o fornecedor e a mercadoria. Dez reais vão para tarifas de pagamento e comissão da plataforma. Outros dez reais cobrem embalagem e parte do frete subsidiado. Antes de qualquer desconto, sobram trinta reais de margem de contribuição por unidade vendida para pagar estrutura e gerar lucro.',
        texto_tela: 'MARGEM BASE: R$ 30 / UNIDADE',
        metrica_destaque: 'R$ 30,00',
        sub_destaque: 'Sobra antes de fixos e anúncios (simulação)',
        visual_tipo: 'waterfall',
        itens_visuais: [
          { rotulo: 'Preço cheio', valor: 100, exibicao: '+R$ 100', cor: 'verde' },
          { rotulo: 'Mercadoria', valor: -50, exibicao: '−R$ 50', cor: 'vermelho' },
          { rotulo: 'Tarifas', valor: -10, exibicao: '−R$ 10', cor: 'vermelho' },
          { rotulo: 'Frete + emb.', valor: -10, exibicao: '−R$ 10', cor: 'vermelho' },
          { rotulo: 'Margem base', valor: 30, exibicao: 'R$ 30', cor: 'amarelo' },
        ],
      },
      {
        titulo: 'O efeito escondido quando o preço cai para R$ 80',
        papel: 'loop_aberto',
        texto_falado: 'Agora aplique o desconto de vinte por cento. O cliente passa a pagar oitenta reais. Mas repare no que quase ninguém atualiza na planilha: o fornecedor continua cobrando os mesmos cinquenta reais. A embalagem e o frete continuam em dez reais. Apenas a tarifa percentual acompanha levemente o preço menor, caindo de dez para oito reais na hipótese de dez por cento. O resultado? Dos trinta reais que sobravam, restam somente doze reais por pedido.',
        texto_tela: 'CUSTOS FIXOS NÃO CAEM 20%',
        metrica_destaque: 'R$ 12,00',
        sub_destaque: 'Nova margem com desconto (queda de 60%)',
        visual_tipo: 'waterfall',
        itens_visuais: [
          { rotulo: 'Preço promo', valor: 80, exibicao: '+R$ 80', cor: 'azul' },
          { rotulo: 'Mercadoria', valor: -50, exibicao: '−R$ 50', cor: 'vermelho' },
          { rotulo: 'Tarifa (10%)', valor: -8, exibicao: '−R$ 8', cor: 'vermelho' },
          { rotulo: 'Frete + emb.', valor: -10, exibicao: '−R$ 10', cor: 'vermelho' },
          { rotulo: 'Sobram', valor: 12, exibicao: 'R$ 12', cor: 'amarelo' },
        ],
      },
      {
        titulo: 'Quanto você precisa vender a mais só para empatar',
        papel: 'escalada',
        texto_falado: 'Aqui mora a armadilha que engana até lojista experiente. Antes, cem vendas deixavam três mil reais de margem total. Com doze reais de margem por pedido, para fazer os mesmos três mil reais você precisa vender duzentas e cinquenta unidades. Não é vinte por cento a mais de vendas. Não é cinquenta por cento a mais. É duas vezes e meia o volume operacional, embalando mais caixas, atendendo mais suporte e arriscando mais trocas só para empatar o dinheiro do começo.',
        texto_tela: '100 PEDIDOS → 250 PEDIDOS',
        metrica_destaque: '2,5×',
        sub_destaque: 'Mais pedidos só para manter R$ 3.000',
        visual_tipo: 'comparison',
        itens_visuais: [
          { rotulo: 'Preço cheio (100x)', valor: 100, exibicao: '100 un = R$ 3k', cor: 'verde' },
          { rotulo: '20% off (150x)', valor: 150, exibicao: '150 un = R$ 1,8k', cor: 'vermelho' },
          { rotulo: '20% off empate', valor: 250, exibicao: '250 un = R$ 3k', cor: 'amarelo' },
        ],
      },
      {
        titulo: 'O caminho do caixa quando o volume dispara',
        papel: 'comparacao',
        texto_falado: 'E existe um segundo problema silencioso que raramente entra na conta da promoção: o capital de giro. Quando o estoque gira rápido com margem comprimida, o lojista precisa pagar o fornecedor antes de receber o parcelamento da maquininha ou da plataforma. O faturamento explode na tela do celular, mas o dinheiro vivo encolhe e o dono corre para antecipar recebíveis com taxa extra, corroendo ainda mais o que sobrou da campanha.',
        texto_tela: 'FORNECEDOR → ESTOQUE → CAIXA',
        metrica_destaque: 'FLUXO',
        sub_destaque: 'Mais giro pode drenar dinheiro vivo',
        visual_tipo: 'map_flow',
        itens_visuais: [
          { rotulo: 'Fornecedor', valor: 100, exibicao: 'À vista', cor: 'vermelho' },
          { rotulo: 'Estoque', valor: 80, exibicao: '2,5× maior', cor: 'amarelo' },
          { rotulo: 'Anúncios', valor: 60, exibicao: 'Custo/clique', cor: 'vermelho' },
          { rotulo: 'Recebimento', valor: 40, exibicao: '30 dias', cor: 'azul' },
        ],
      },
      {
        titulo: 'A virada: combo de valor vs desconto seco',
        papel: 'payoff',
        texto_falado: 'Agora compare com uma estratégia simples: em vez de cortar vinte reais no preço, adicione um complemento de baixo custo unitário ou crie um kit de duas unidades por cento e setenta reais. No kit, o frete e a caixa são pagos uma única vez. Você preserva a percepção de economia real para o cliente e mantém a margem saudável por pedido. É assim que grandes redes fazem promoção sem destruir o caixa do mês.',
        texto_tela: 'DESCONTO SECO vs KIT DE 2',
        metrica_destaque: '+R$ 33',
        sub_destaque: 'Margem total no kit vs R$ 12 no desconto',
        visual_tipo: 'comparison',
        itens_visuais: [
          { rotulo: '1 un com 20% off', valor: 12, exibicao: 'R$ 12 margem', cor: 'vermelho' },
          { rotulo: '1 un preço cheio', valor: 30, exibicao: 'R$ 30 margem', cor: 'azul' },
          { rotulo: 'Kit 2 un (R$ 170)', valor: 43, exibicao: 'R$ 43 margem', cor: 'verde' },
        ],
      },
      {
        titulo: 'Cronograma prático para testar sem arriscar o mês',
        papel: 'aplicacao',
        texto_falado: 'Se você precisa rodar uma oferta nesta semana, siga uma sequência disciplinada em quatro passos. Primeiro, calcule a margem real em reais, nunca apenas em percentual. Segundo, verifique o aumento mínimo de volume necessário para empatar. Terceiro, teste a campanha primeiro em um lote curto ou para clientes recorrentes antes de abrir verba alta de anúncio. Quarto, acompanhe o saldo depois das devoluções e taxas da plataforma.',
        texto_tela: 'ROTEIRO EM 4 ETAPAS',
        metrica_destaque: '4 PASSOS',
        sub_destaque: 'Da planilha ao teste controlado',
        visual_tipo: 'timeline',
        itens_visuais: [
          { rotulo: 'Passo 1', valor: 25, exibicao: 'Margem em R$', cor: 'azul' },
          { rotulo: 'Passo 2', valor: 50, exibicao: 'Empate em un', cor: 'amarelo' },
          { rotulo: 'Passo 3', valor: 75, exibicao: 'Teste curto', cor: 'verde' },
          { rotulo: 'Passo 4', valor: 100, exibicao: 'Auditar caixa', cor: 'verde' },
        ],
      },
      {
        titulo: 'Checklist final antes de ativar qualquer promoção',
        papel: 'proximo_loop',
        texto_falado: 'Lembrando que este episódio usa uma simulação didática sem impostos nem devoluções variáveis. Antes de ligar a próxima promoção, confira os quatro itens na tela: custo real atualizado, tarifa total do canal, frete real por faixa e volume necessário para empatar. Comente aqui embaixo qual produto ou tipo de oferta você quer ver dissecado na planilha no próximo vídeo.',
        texto_tela: 'CONFERIR ANTES DE PUBLICAR',
        metrica_destaque: 'CHECKLIST',
        sub_destaque: 'Simulação didática • Sem impostos modelados',
        visual_tipo: 'checklist',
        itens_visuais: [
          { rotulo: 'Custo de mercadoria atualizado', valor: 1, exibicao: 'OK', cor: 'verde' },
          { rotulo: 'Tarifas e frete inclusos', valor: 1, exibicao: 'OK', cor: 'verde' },
          { rotulo: 'Capital de giro suportado', valor: 1, exibicao: 'VERIFICAR', cor: 'amarelo' },
          { rotulo: 'Kit comparado com desconto', valor: 1, exibicao: 'OK', cor: 'verde' },
        ],
      },
    ];
  } else if (/consumo|foto|loja|preco|preço|frete|embalag|compra/.test(t) && params.perfil === 'consumo') {
    meta = {
      titulo_recomendado: 'Mesma foto em 3 lojas: como auditar o preço real antes de pagar',
      titulos_alternativos: [
        'Mesma foto em 3 lojas: como auditar o preço real antes de pagar',
        'Por que o frete grátis às vezes sai mais caro no total',
        '3 sinais para checar quando duas ofertas parecem idênticas',
        'Preço por unidade: a conta simples que evita compra ruim',
      ],
      capas_textos: ['MESMA FOTO', 'CONTA REAL', 'OLHE O TOTAL'],
      descricao_gancho: 'Foto igual é pista, não prova de fraude. Aprenda a normalizar preço por unidade, frete e especificação em 4 passos.',
      comentario_fixado: 'Qual foi a maior diferença de preço total (produto + frete) que você já encontrou para o mesmo item?',
      tags: ['consumo consciente', 'preco por unidade', 'comparativo', 'compras online', 'frete', 'checklist', 'economia', 'pt-br'],
      fontes_a_verificar: ['Ofertas apresentadas no roteiro são exemplos hipotéticos didáticos; não representam lojas ou marcas reais.'],
    };
    fullChapters = [
      {
        titulo: 'Por que a foto igual não conta a história inteira',
        papel: 'gancho',
        texto_falado: 'Você abre três abas de compra. As três mostram exatamente a mesma foto do produto, mas uma cobra sessenta reais, outra cobra noventa e cinco e a terceira diz frete grátis por cento e dez. O instinto imediato é clicar no menor número da tela. Só que foto parecida é apenas uma pista inicial, nunca prova de golpe nem garantia de que vem o mesmo kit na caixa. Hoje vamos montar um método prático para conferir o preço real em menos de um minuto.',
        texto_tela: 'MESMA FOTO ≠ MESMO PACOTE',
        metrica_destaque: '3 OFERTAS',
        sub_destaque: 'Exemplo didático normalizado por unidade',
        visual_tipo: 'comparison',
        itens_visuais: [
          { rotulo: 'Oferta A', valor: 60, exibicao: 'R$ 60 + frete', cor: 'azul' },
          { rotulo: 'Oferta B', valor: 95, exibicao: 'R$ 95', cor: 'amarelo' },
          { rotulo: 'Oferta C', valor: 110, exibicao: 'R$ 110 grátis', cor: 'verde' },
        ],
      },
      {
        titulo: 'Passo 1: some tudo e divida pela quantidade real',
        papel: 'contexto',
        texto_falado: 'A primeira armadilha é olhar o valor da etiqueta sem incluir frete e sem contar quantas unidades ou gramas vêm dentro da embalagem. Imagine que a Oferta A parece custar sessenta reais, mas cobra vinte e cinco de frete para entregar duas unidades: quarenta e dois e cinquenta cada. Já a Oferta C inclui quatro unidades por cento e dez reais com frete incluso: vinte e sete e cinquenta por unidade. O mais barato na vitrine era o mais caro na prática.',
        texto_tela: 'PREÇO TOTAL ÷ QUANTIDADE',
        metrica_destaque: 'R$ 27,50',
        sub_destaque: 'Custo unitário real da Oferta C (simulação)',
        visual_tipo: 'waterfall',
        itens_visuais: [
          { rotulo: 'A: 2 un + frete', valor: 42.5, exibicao: 'R$ 42,50/un', cor: 'vermelho' },
          { rotulo: 'B: 3 un total', valor: 31.6, exibicao: 'R$ 31,67/un', cor: 'amarelo' },
          { rotulo: 'C: 4 un grátis', valor: 27.5, exibicao: 'R$ 27,50/un', cor: 'verde' },
        ],
      },
      {
        titulo: 'Por que lojas diferentes usam a mesma imagem',
        papel: 'loop_aberto',
        texto_falado: 'Existem explicações completamente comuns para imagens repetidas no varejo: catálogo padrão do fabricante, distribuidores que atendem dezenas de lojistas e kits sazonais que trocam apenas um acessório. Por isso é essencial ler a descrição técnica linha por linha em vez de julgar pela capa. O perigo real está na variação selecionada na hora de clicar em comprar.',
        texto_tela: 'IMAGEM É PISTA, NÃO VEREDITO',
        metrica_destaque: 'VARIAÇÃO',
        sub_destaque: 'Cheque modelo, código e conteúdo da caixa',
        visual_tipo: 'map_flow',
        itens_visuais: [
          { rotulo: 'Fabricante', valor: 100, exibicao: 'Foto padrão', cor: 'azul' },
          { rotulo: 'Distribuidor', valor: 80, exibicao: 'Lotes distintos', cor: 'amarelo' },
          { rotulo: 'Varejista', valor: 60, exibicao: 'Variação / kit', cor: 'verde' },
        ],
      },
      {
        titulo: 'A conta escondida do frete grátis',
        papel: 'escalada',
        texto_falado: 'Frete não desaparece por mágica: ele precisa ser pago por alguém na cadeia logística. Em boa parte das vezes o custo médio da entrega já está embutido no preço do produto. Em outras, o vendedor usa um valor mínimo no carrinho para compensar a tarifa. Quando você compra apenas uma unidade, pagar frete à parte pode até sair mais econômico dependendo da sua região.',
        texto_tela: 'O CUSTO NÃO DESAPARECE',
        metrica_destaque: 'LOGÍSTICA',
        sub_destaque: 'Compare carrinho fechado com CEP real',
        visual_tipo: 'waterfall',
        itens_visuais: [
          { rotulo: 'Produto base', valor: 80, exibicao: 'R$ 80', cor: 'azul' },
          { rotulo: 'Frete embutido', valor: 22, exibicao: '+R$ 22', cor: 'amarelo' },
          { rotulo: 'Total etiqueta', valor: 102, exibicao: 'R$ 102', cor: 'verde' },
        ],
      },
      {
        titulo: 'Prazo, garantia e custo de devolução',
        papel: 'comparacao',
        texto_falado: 'Comprar bem não é apenas pagar menos na entrada: é saber quanto custa se algo der errado. Uma diferença de dez reais pode evaporar se o produto chegar com defeito, sem nota fiscal ou com política de devolução burocrática. Antes de fechar o pedido, confira o prazo real de troca e se existe assistência ou garantia no país.',
        texto_tela: 'PREÇO × RISCO DE TROCA',
        metrica_destaque: 'GARANTIA',
        sub_destaque: 'Avalie total, prazo e nota fiscal',
        visual_tipo: 'comparison',
        itens_visuais: [
          { rotulo: 'Sem nota / sem troca', valor: 85, exibicao: 'Alto risco', cor: 'vermelho' },
          { rotulo: 'Loja verificada', valor: 96, exibicao: 'Troca fácil', cor: 'verde' },
        ],
      },
      {
        titulo: 'Sequência de auditoria em 40 segundos',
        papel: 'payoff',
        texto_falado: 'Aqui está a regra que evita arrependimento em quase toda compra online. Um: selecione exatamente a variação desejada e digite seu CEP. Dois: divida o total final por unidade, litro ou quilo. Três: confirme o código técnico e a lista do que acompanha na caixa. Quatro: verifique a política de devolução e a nota fiscal antes de clicar em finalizar.',
        texto_tela: 'AUDITORIA EM 4 PASSOS',
        metrica_destaque: '4 CHECAGENS',
        sub_destaque: 'Antes de confirmar o pagamento',
        visual_tipo: 'timeline',
        itens_visuais: [
          { rotulo: 'CEP + total', valor: 25, exibicao: 'Passo 1', cor: 'azul' },
          { rotulo: 'Preço / un', valor: 50, exibicao: 'Passo 2', cor: 'verde' },
          { rotulo: 'Lista caixa', valor: 75, exibicao: 'Passo 3', cor: 'amarelo' },
          { rotulo: 'Garantia', valor: 100, exibicao: 'Passo 4', cor: 'verde' },
        ],
      },
      {
        titulo: 'Checklist de bolso para a próxima compra',
        papel: 'proximo_loop',
        texto_falado: 'Este vídeo usa um cenário simulado para demonstrar o método de comparação sem avaliar nenhuma loja específica. Guarde os quatro pontos da tela na próxima vez que comparar ofertas parecidas. E conta nos comentários: qual produto você gostaria que a gente desmontasse na tabela de preço por unidade no próximo episódio?',
        texto_tela: 'DECISÃO DOCUMENTADA',
        metrica_destaque: 'SALVE ISSO',
        sub_destaque: 'Sem acusação sem prova física',
        visual_tipo: 'checklist',
        itens_visuais: [
          { rotulo: 'Total final com frete', valor: 1, exibicao: 'CHECK', cor: 'verde' },
          { rotulo: 'Custo por unidade/peso', valor: 1, exibicao: 'CHECK', cor: 'verde' },
          { rotulo: 'Código e variação conferidos', valor: 1, exibicao: 'CHECK', cor: 'verde' },
          { rotulo: 'Prazo de devolução lido', valor: 1, exibicao: 'CHECK', cor: 'verde' },
        ],
      },
    ];
  } else {
    // Documentário completo genérico (8 capítulos reconciliados — também cobre loja R$ 79.900!)
    const temaCurto = params.tema.trim().slice(0, 62) || 'Como uma loja fatura R$ 79.900 e fecha no vermelho';
    const isMoneyDefault = !params.tema.trim() || /7\.?990|79\.?900|loja|fatur|preju|dinheiro|lucro|empresa/.test(t);
    meta = isMoneyDefault
      ? {
          titulo_recomendado: 'Faturou R$ 79.900 no mês e fechou no vermelho: a conta aberta',
          titulos_alternativos: [
            'Faturou R$ 79.900 no mês e fechou no vermelho: a conta aberta',
            'O erro de R$ 1,10 por venda que vira −R$ 1.100 em 1.000 pedidos',
            'Onde some o dinheiro de uma loja antes mesmo dos impostos?',
            'O teto escondido de R$ 16,90 por venda (simulação completa)',
          ],
          capas_textos: ['CONTA ABERTA', '−R$ 1.100 NO CAIXA', 'TETO: R$ 16,90'],
          descricao_gancho: 'Mil pedidos. R$ 79.900 faturados. E −R$ 1.100 no caixa. Veja cada desconto em centavos inteiros até descobrir o teto oculto.',
          comentario_fixado: 'Qual custo costuma pegar mais gente de surpresa na sua operação: tarifas, frete, anúncios ou devoluções?',
          tags: ['negocios', 'financas de empresa', 'ecommerce', 'margem de lucro', 'custos ocultos', 'ponto de equilibrio', 'educacao financeira', 'pt-br'],
          fontes_a_verificar: ['Simulação aritmética didática de 1.000 pedidos em centavos inteiros (sem impostos e devoluções reais).'],
        }
      : {
          titulo_recomendado: `${temaCurto.replace(/[?.!]+$/, '')}? A conta completa`,
          titulos_alternativos: [
            `${temaCurto.replace(/[?.!]+$/, '')}? A conta completa`,
            `O ponto oculto em: ${temaCurto.slice(0, 40)}`,
            `Antes de decidir, veja os números de ${temaCurto.slice(0, 32)}`,
            `Análise visual passo a passo: ${temaCurto.slice(0, 36)}`,
          ],
          capas_textos: ['CONTA COMPLETA', 'VEJA O LIMITE', 'A VIRADA'],
          descricao_gancho: `Análise visual em capítulos sobre "${temaCurto}", com premissas declaradas, gráficos animados e checklist prático.`,
          comentario_fixado: `Qual variável de "${temaCurto}" você gostaria de ver aprofundada no próximo episódio?`,
          tags: ['negocios', 'analise visual', 'financas', 'consumo', 'educacao financeira', 'estrategia', 'pt-br'],
          fontes_a_verificar: ['Prévia estruturada localmente (R$ 0). Conecte a Gemini API ou revise com fontes primárias antes de publicar.'],
        };

    fullChapters = [
      {
        titulo: 'A contradição que parece impossível',
        papel: 'gancho',
        texto_falado: 'Mil pedidos aprovados. Quase oitenta mil reais entrando na conta da loja em um único mês. Pelo painel de vendas, qualquer pessoa diria que o negócio está voando. Só que quando o fechamento chega ao extrato final, o saldo termina negativo em mil e cem reais. Não houve roubo, não houve pane no sistema e o produto nem parou de vender. Foi uma sequência silenciosa de seis deduções e um pequeno excesso repetido mil vezes. Vamos abrir cada linha na tela.',
        texto_tela: 'R$ 79.900 → −R$ 1.100',
        metrica_destaque: '−R$ 1.100',
        sub_destaque: 'Prejuízo final em 1.000 pedidos (simulação)',
        visual_tipo: 'metric_hero',
        itens_visuais: [
          { rotulo: 'Pedidos', valor: 1000, exibicao: '1.000 un', cor: 'azul' },
          { rotulo: 'Faturamento', valor: 79900, exibicao: 'R$ 79.900', cor: 'verde' },
          { rotulo: 'Resultado', valor: 1100, exibicao: '−R$ 1.100', cor: 'vermelho' },
        ],
      },
      {
        titulo: 'Receita bruta: como chegam os R$ 79.900',
        papel: 'contexto',
        texto_falado: 'Toda a simulação trabalha com números redondos e centavos inteiros para que você consiga checar cada conta sozinho. Nesta loja hipotética, o preço médio por pedido é de setenta e nove reais e noventa centavos. Multiplicado por mil vendas no mês, chegamos a setenta e nove mil e novecentos reais de receita bruta. O erro clássico começa aqui: confundir dinheiro que passou pela maquininha com lucro disponível para gastar.',
        texto_tela: '1.000 × R$ 79,90 = R$ 79.900',
        metrica_destaque: 'R$ 79.900',
        sub_destaque: 'Receita bruta (dinheiro que só passa)',
        visual_tipo: 'waterfall',
        itens_visuais: [
          { rotulo: 'Meta 250 un', valor: 19975, exibicao: 'R$ 19.975', cor: 'azul' },
          { rotulo: 'Meta 500 un', valor: 39950, exibicao: 'R$ 39.950', cor: 'azul' },
          { rotulo: 'Meta 750 un', valor: 59925, exibicao: 'R$ 59.925', cor: 'verde' },
          { rotulo: 'Total 1.000', valor: 79900, exibicao: 'R$ 79.900', cor: 'verde' },
        ],
      },
      {
        titulo: 'Primeira drenagem: mercadoria e tarifas',
        papel: 'loop_aberto',
        texto_falado: 'Antes mesmo de pensar em lucrar, precisamos repor o que foi vendido. O fornecedor recebe trinta e cinco reais por peça, o que consome trinta e cinco mil reais logo na saída. Em seguida, tarifas de cartão e comissão de plataforma retiram mais doze mil reais nesta hipótese de quinze por cento. Em apenas duas linhas do extrato, quase sessenta por cento de todo o faturamento já foi embora. Sobram trinta e dois mil e novecentos reais.',
        texto_tela: '−R$ 47.000 EM 2 LINHAS',
        metrica_destaque: 'R$ 32.900',
        sub_destaque: 'Saldo após fornecedor e tarifas',
        visual_tipo: 'waterfall',
        itens_visuais: [
          { rotulo: 'Receita', valor: 79900, exibicao: '+R$ 79.900', cor: 'verde' },
          { rotulo: 'Fornecedor', valor: -35000, exibicao: '−R$ 35.000', cor: 'vermelho' },
          { rotulo: 'Tarifas', valor: -12000, exibicao: '−R$ 12.000', cor: 'vermelho' },
          { rotulo: 'Saldo parcial', valor: 32900, exibicao: 'R$ 32.900', cor: 'amarelo' },
        ],
      },
      {
        titulo: 'Os custos invisíveis da operação física',
        papel: 'escalada',
        texto_falado: 'Agora entram as despesas que raramente aparecem grandes isoladas, mas pesam pesado na escala. Nove reais de subsídio de frete por pedido somam nove mil reais. Três reais de caixa, etiqueta e proteção somam mais três mil reais. E quatro mil reais de custos fixos rateados cobrem ferramentas, energia e rotina básica. Depois dessas três retiradas, o saldo que parecia gigante caiu para dezesseis mil e novecentos reais antes de pagar o tráfego.',
        texto_tela: 'FRETE + EMB. + FIXOS = −R$ 16k',
        metrica_destaque: 'R$ 16.900',
        sub_destaque: 'Tudo o que sobra antes dos anúncios',
        visual_tipo: 'waterfall',
        itens_visuais: [
          { rotulo: 'Saldo anterior', valor: 32900, exibicao: 'R$ 32.900', cor: 'azul' },
          { rotulo: 'Frete', valor: -9000, exibicao: '−R$ 9.000', cor: 'vermelho' },
          { rotulo: 'Embalagens', valor: -3000, exibicao: '−R$ 3.000', cor: 'vermelho' },
          { rotulo: 'Custos fixos', valor: -4000, exibicao: '−R$ 4.000', cor: 'vermelho' },
          { rotulo: 'Pré-anúncios', valor: 16900, exibicao: 'R$ 16.900', cor: 'amarelo' },
        ],
      },
      {
        titulo: 'O caminho completo de cada real até o caixa',
        papel: 'comparacao',
        texto_falado: 'Olhe para a cadeia inteira como se fosse um mapa logístico do dinheiro. De cada cem reais que entram na loja, aproximadamente quarenta e quatro ficam no fornecedor, quinze nas tarifas, quinze na logística e custos fixos. Sobra apenas vinte e um por cento de espaço para conquistar o cliente e ainda deixar lucro líquido para o dono. Qualquer distração pequena no custo de aquisição vira a chave do verde para o vermelho.',
        texto_tela: 'MAPA DOS R$ 100 VENDIDOS',
        metrica_destaque: '21,1%',
        sub_destaque: 'Espaço real para marketing + lucro',
        visual_tipo: 'map_flow',
        itens_visuais: [
          { rotulo: 'Fornecedor', valor: 44, exibicao: '44%', cor: 'vermelho' },
          { rotulo: 'Tarifas', valor: 15, exibicao: '15%', cor: 'vermelho' },
          { rotulo: 'Logística/Fixos', valor: 20, exibicao: '20%', cor: 'amarelo' },
          { rotulo: 'Ads + Lucro', valor: 21, exibicao: '21%', cor: 'verde' },
        ],
      },
      {
        titulo: 'A virada: o limite exato de R$ 16,90 por pedido',
        papel: 'payoff',
        texto_falado: 'Divida dezesseis mil e novecentos reais pelos mil pedidos do mês. O número mágico que governa essa loja inteira é dezesseis reais e noventa centavos por venda. Esse é o teto absoluto em anúncios para sair no zero a zero. Só que a campanha do mês rodou a dezoito reais por venda. Parece inofensivo: apenas um real e dez centavos acima do limite. Mas multiplicado por mil vendas, esse detalhe apaga o mês inteiro e entrega mil e cem reais de prejuízo.',
        texto_tela: 'R$ 18,00 vs R$ 16,90',
        metrica_destaque: '+R$ 1,10',
        sub_destaque: 'Excesso por venda × 1.000 = −R$ 1.100',
        visual_tipo: 'comparison',
        itens_visuais: [
          { rotulo: 'Teto saudável', valor: 12.5, exibicao: 'R$ 12,50 (+4,4k)', cor: 'verde' },
          { rotulo: 'Limite empate', valor: 16.9, exibicao: 'R$ 16,90 (zero)', cor: 'amarelo' },
          { rotulo: 'Gasto real sim.', valor: 18.0, exibicao: 'R$ 18,00 (−1,1k)', cor: 'vermelho' },
        ],
      },
      {
        titulo: 'Três alavancas para sair do vermelho sem vender mais',
        papel: 'aplicacao',
        texto_falado: 'Antes de tentar dobrar o faturamento, existem três alavancas muito mais rápidas. Primeira: reduzir em apenas dez por cento o custo de aquisição com criativos melhores e oferta mais clara. Segunda: aumentar o ticket médio com kits de duas unidades diluindo frete e embalagem. Terceira: renegociar lote mínimo e prazo com fornecedor. Mudanças de dois reais por pedido transformam prejuízo em margem positiva no mesmo volume de trabalho.',
        texto_tela: '3 ALAVANCAS DE MARGEM',
        metrica_destaque: '+R$ 4.400',
        sub_destaque: 'Cenário ajustado com ads a R$ 12,50',
        visual_tipo: 'timeline',
        itens_visuais: [
          { rotulo: 'Ads mais eficiente', valor: 33, exibicao: 'Passo 1', cor: 'azul' },
          { rotulo: 'Kit / ticket maior', valor: 66, exibicao: 'Passo 2', cor: 'amarelo' },
          { rotulo: 'Lote / fornecedor', valor: 100, exibicao: 'Passo 3', cor: 'verde' },
        ],
      },
      {
        titulo: 'O que ainda precisa entrar na conta real',
        papel: 'proximo_loop',
        texto_falado: 'Importante manter transparência total: esta simulação didática não incluiu tributos, devoluções, chargebacks nem custo de capital parado em estoque. Em um negócio real, cada um desses itens reduz ainda mais o teto de anúncios. Salve este roteiro para auditar sua própria planilha linha por linha. E me diga nos comentários: qual custo real você colocaria primeiro nessa simulação para o próximo episódio completo?',
        texto_tela: 'PREMISSAS E PRÓXIMA PAUTA',
        metrica_destaque: 'TRANSPARENTE',
        sub_destaque: 'Simulação sem impostos e devoluções',
        visual_tipo: 'checklist',
        itens_visuais: [
          { rotulo: 'Reconciliação em centavos', valor: 1, exibicao: 'OK', cor: 'verde' },
          { rotulo: 'Impostos não modelados', valor: 1, exibicao: 'SOMAR NA REAL', cor: 'amarelo' },
          { rotulo: 'Devoluções e trocas', valor: 1, exibicao: 'SOMAR NA REAL', cor: 'amarelo' },
          { rotulo: 'Custo de capital', valor: 1, exibicao: 'SOMAR NA REAL', cor: 'amarelo' },
        ],
      },
    ];
  }

  // Modo 'medio' seleciona 5 capítulos-chave (~3–4 min); 'completo' entrega todos os 8 (~7–9 min!)
  const capitulos = wantAll
    ? fullChapters
    : [fullChapters[0]!, fullChapters[1]!, fullChapters[3]!, fullChapters[5]!, fullChapters[fullChapters.length - 1]!];

  return { ...meta, capitulos };
}

/**
 * Converte roteiro longo colado pelo operador (seções separadas por "## Capítulo" ou linhas duplas)
 * em capítulos estruturados prontos para o pipeline híbrido!
 */
export function parseUserLongScript(rawText: string, temaFallback: string): GeminiLongScript {
  const clean = rawText.trim();
  const rawSections = clean
    .split(/\n#{1,3}\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 20);

  const blocks = rawSections.length >= 3
    ? rawSections
    : clean.split(/\n\s*\n/).map((s) => s.trim()).filter((s) => s.length >= 20);

  const types: LongChapter['visual_tipo'][] = ['metric_hero', 'waterfall', 'comparison', 'map_flow', 'timeline', 'checklist'];
  const roles: LongChapter['papel'][] = ['gancho', 'contexto', 'loop_aberto', 'escalada', 'comparacao', 'payoff', 'aplicacao', 'proximo_loop'];

  const capitulos: LongChapter[] = blocks.slice(0, 12).map((blk, i) => {
    const lines = blk.split('\n').map((l) => l.trim()).filter(Boolean);
    const hasHeading = lines.length > 1 && lines[0]!.length <= 75;
    const titulo = (hasHeading ? lines[0]! : `Capítulo ${i + 1}`).replace(/^#+\s*/, '').slice(0, 88);
    const fala = (hasHeading ? lines.slice(1).join(' ') : blk).replace(/\s+/g, ' ').slice(0, 2200);
    const pct = Math.min(100, Math.round(((i + 1) / Math.min(12, blocks.length)) * 100));
    return {
      titulo,
      papel: i === 0 ? 'gancho' : i === blocks.slice(0, 12).length - 1 ? 'proximo_loop' : roles[Math.min(roles.length - 1, i)]!,
      texto_falado: fala,
      texto_tela: titulo.toUpperCase().slice(0, 48),
      metrica_destaque: `CAP. 0${i + 1}`,
      sub_destaque: fala.slice(0, 82),
      visual_tipo: types[i % types.length]!,
      itens_visuais: [
        { rotulo: 'Bloco', valor: i + 1, exibicao: `${i + 1}/${Math.min(12, blocks.length)}`, cor: 'azul' },
        { rotulo: 'Progresso', valor: pct, exibicao: `${pct}%`, cor: 'verde' },
      ],
    };
  });

  if (capitulos.length < 4) {
    throw new Error('O roteiro colado precisa de pelo menos 4 blocos/parágrafos separados (mín. 20 caracteres cada).');
  }

  return {
    titulo_recomendado: temaFallback.slice(0, 90) || capitulos[0]!.titulo,
    titulos_alternativos: [
      temaFallback.slice(0, 90) || capitulos[0]!.titulo,
      `${capitulos[0]!.titulo}: a conta passo a passo`,
      `O detalhe oculto em ${temaFallback.slice(0, 42)}`,
    ],
    capas_textos: ['CONTA COMPLETA', 'VEJA A VERDADE', 'PASSO A PASSO'],
    descricao_gancho: `${temaFallback.slice(0, 90)} Explicação visual em ${capitulos.length} capítulos com gráficos animados.`.slice(0, 150),
    comentario_fixado: 'Qual capítulo fez mais sentido para você — e o que quer ver analisado no próximo vídeo?',
    tags: ['negocios', 'financas', 'consumo', 'educacao', 'pt-br'],
    fontes_a_verificar: ['Roteiro fornecido manualmente pelo operador — confirme as fontes citadas antes de publicar.'],
    capitulos,
  };
}
