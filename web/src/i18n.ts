import { buildExtraLocales } from './i18n-extra';

export type UiLocale = 'pt-BR' | 'pt-PT' | 'en' | 'es' | 'zh-CN' | 'fr' | 'de' | 'ja' | 'ko' | 'hi' | 'it' | 'ar';

export const LOCALE_OPTIONS: Array<{ code: UiLocale; label: string; short: string }> = [
  { code: 'pt-BR', label: 'Português (BR)', short: 'PT-BR' },
  { code: 'pt-PT', label: 'Português (EU)', short: 'PT-PT' },
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'es', label: 'Español (EU)', short: 'ES' },
  { code: 'zh-CN', label: '中文 (简体)', short: '中文' },
  { code: 'fr', label: 'Français', short: 'FR' },
  { code: 'de', label: 'Deutsch', short: 'DE' },
  { code: 'ja', label: '日本語', short: 'JA' },
  { code: 'ko', label: '한국어', short: 'KO' },
  { code: 'hi', label: 'हिन्दी', short: 'HI' },
  { code: 'it', label: 'Italiano', short: 'IT' },
  { code: 'ar', label: 'العربية (RTL)', short: 'AR' },
];

export function isRtlLocale(locale: UiLocale): boolean {
  return locale === 'ar';
}

export function normalizeLocale(value: unknown): UiLocale {
  const s = String(value || '').trim();
  const valid: UiLocale[] = ['pt-BR', 'pt-PT', 'en', 'es', 'zh-CN', 'fr', 'de', 'ja', 'ko', 'hi', 'it', 'ar'];
  if (valid.includes(s as UiLocale)) return s as UiLocale;
  const lo = s.toLowerCase();
  if (lo.startsWith('zh')) return 'zh-CN';
  if (lo === 'pt-pt') return 'pt-PT';
  if (lo.startsWith('es')) return 'es';
  if (lo.startsWith('en')) return 'en';
  if (lo.startsWith('fr')) return 'fr';
  if (lo.startsWith('de')) return 'de';
  if (lo.startsWith('ja')) return 'ja';
  if (lo.startsWith('ko')) return 'ko';
  if (lo.startsWith('hi')) return 'hi';
  if (lo.startsWith('it')) return 'it';
  if (lo.startsWith('ar')) return 'ar';
  return 'pt-BR';
}

export interface Messages {
  loading: string;
  languageLabel: string;
  brandSub: string;
  navProduction: string;
  navConfig: string;
  tabEstudio: string;
  tabEpisodios: string;
  tabOpenClip: string;
  tabOpenClipTop: string;
  tabPublicacao: string;
  tabIdeias: string;
  tabCinemaAgents: string;
  tabCustos: string;
  tabKeys: string;
  tabConfig: string;
  sysActiveVoice: string;
  sysWatermark: string;
  sysAiKeys: string;
  sysFreeSpace: string;
  sysMode: string;
  modeTest: string;
  modeReal: string;
  readyCount: string;
  keysBtn: string;
  newVideo: string;
  watermarkTitle: string;
  rendering: string;
  // Studio Home
  onboardingTitle: string;
  onboardingBody1: string;
  onboardingBody2: string;
  onboardingBody3: string;
  pasteKeyBtn: string;
  chooseVoiceBtn: string;
  kpiReady: string;
  kpiAiBrain: string;
  kpiKeys: string;
  kpiExtSpend: string;
  composerTitle: string;
  composerSub: string;
  topicLabel: string;
  topicPlaceholder: string;
  profileLabel: string;
  orientationLabel: string;
  orientHorizontal: string;
  orientVertical: string;
  durationLabel: string;
  durShort: string;
  durShortSub: string;
  durMed: string;
  durMedSub: string;
  durFull: string;
  durFullSub: string;
  archetypeLabel: string;
  archAuto: string;
  archAutoSub: string;
  advancedOpts: string;
  ownScriptLabel: string;
  ownScriptPlaceholder: string;
  useGeminiScript: string;
  generateFullBtn: string;
  testCopyBtn: string;
  recipeTitle: string;
  recipeReady: string;
  recipeAudioStyle: string;
  recipeWatermark: string;
  recipeWatermarkFixed: string;
  recipeSending: string;
  recipePasteKeys: string;
  recipeChangeVoice: string;
  trendsTitle: string;
  trendsBadge: string;
  trendsSub: string;
  trendsRefresh: string;
  trendsRefreshing: string;
  trendsSearches: string;
  trendsSource: string;
  trendsUseBtn: string;
  trendsEmpty: string;
  // OpenClip View
  ocEngine: string;
  ocActiveLocal: string;
  ocUnavailable: string;
  ocBatches: string;
  ocShortsReady: string;
  ocFreeStorage: string;
  ocCleanableCache: string;
  ocLocalStorage: string;
  ocRenderCost: string;
  ocCpuLocal: string;
  ocYtTitle: string;
  ocYtDesc: string;
  ocCleanCacheBtn: string;
  ocCutYtBtn: string;
  ocProcessing: string;
  ocCount: string;
  ocMinSec: string;
  ocMaxSec: string;
  ocCaptionStyle: string;
  ocNoCaption: string;
  ocRightsCheck: string;
  ocDeleteSource: string;
  ocAiHooks: string;
  ocLocalTitle: string;
  ocLocalDesc: string;
  ocRefresh: string;
  ocNoEpisode: string;
  ocAnalyzeBtn: string;
  ocAutoCutBtn: string;
  ocGeneratedCount: string;
  ocGeneratedDesc: string;
  ocEmptyJobs: string;
  ocDeleteBatch: string;
  ocDownloadMp4: string;
  ocCopyCaption: string;
  ocSecurityNote: string;
  ocStages: Record<string, string>;
  // Episodes View
  epTitle: string;
  epAll: string;
  epNoMaster: string;
  epTabPublish: string;
  epTabCopy: string;
  epTabRetention: string;
  epTabQa: string;
  epVoiceUsed: string;
  epRenderUsed: string;
  epMultiPubTitle: string;
  epDestChannel: string;
  epPrivacy: string;
  epPrivPrivate: string;
  epPrivUnlisted: string;
  epPrivPublic: string;
  epScheduleUtc: string;
  epConfirmReview: string;
  epPublishYt: string;
  epPublishTiktok: string;
  epPublishIg: string;
  epCopyTitle: string;
  epCopyDesc: string;
  epRefineAi: string;
  epGenCopy: string;
  epActiveTitle: string;
  epSeoDesc: string;
  epSaveCopy: string;
  epRetentionTitle: string;
  epQaTitle: string;
  epRunQa: string;
  epVlAudit: string;
  epNoEpisodes: string;
  // Config View
  cfgSubKeys: string;
  cfgSubVoices: string;
  cfgSubSystem: string;
  cfgKeysTitle: string;
  cfgKeysDesc: string;
  cfgKeysReady: string;
  cfgKeysMissing: string;
  cfgUseOnlineAi: string;
  cfgBudgetCap: string;
  cfgSaveCap: string;
  cfgSaveActivate: string;
  cfgTestConn: string;
  cfgRemove: string;
  cfgTechOpts: string;
  cfgOtherVoices: string;
  cfgConnectSocial: string;
  cfgVoicesTitle: string;
  cfgVoicesDesc: string;
  cfgAllowOnlineVoices: string;
  cfgSoundStyle: string;
  cfgTierFree: string;
  cfgTierPro: string;
  cfgTierOffline: string;
  cfgListen: string;
  cfgUseThis: string;
  cfgActive: string;
  cfgPasteKeyArrow: string;
  cfgWatermarkTitle: string;
  cfgWatermarkDesc: string;
  cfgWatermarkFixedPill: string;
  cfgWatermarkStatus: string;
  cfgWatermarkAlwaysOn: string;
  cfgWatermarkApplyBtn: string;
  cfgPreviewTitle: string;
  cfgPreviewDesc: string;
  cfgPreviewBtn: string;
  cfgGeneralTitle: string;
  cfgGeneralDesc: string;
  cfgSendMode: string;
  cfgModeDry: string;
  cfgModeProd: string;
  cfgSfx: string;
  cfgBed: string;
  cfgDailyAuto: string;
  cfgSaveSettings: string;
  cfgSystemdBtn: string;
  // Publication / Ideas / Costs
  pubBatchTitle: string;
  pubBatchDesc: string;
  pubConnectSim: string;
  pubAuthorizeBatch: string;
  pubApprovalsTitle: string;
  pubChannelsTitle: string;
  ideasTitle: string;
  ideasGen5: string;
  ideasLiveTitle: string;
  ideasProduce: string;
  ideasBankTitle: string;
  costsTitle: string;
  costsViews: string;
  costsRpm: string;
  costsTotal: string;
  costsCalc: string;
  metricsTitle: string;
  metricsSave: string;
  metricsSyncYt: string;
  // Feedback
  savedMsg: string;
  cacheCleanedMsg: string;
  langChangedMsg: string;
}

const PT_BR: Messages = {
  loading: 'Carregando Estúdio 33…',
  languageLabel: 'Idioma da interface',
  brandSub: 'SALA DE CORTE',
  navProduction: 'Produção',
  navConfig: 'Configuração',
  tabEstudio: 'Estúdio (1 Clique)',
  tabEpisodios: 'Episódios & Copy',
  tabOpenClip: 'Cortes (OpenClip)',
  tabOpenClipTop: 'Cortes Virais (OpenClip)',
  tabPublicacao: 'Publicação & Lote',
  tabIdeias: 'Ideias & Perfis',
  tabCinemaAgents: 'Cinema & Agentes',
  tabCustos: 'Custos & Métricas',
  tabKeys: 'Chaves & Contas',
  tabConfig: 'Vozes & Config',
  sysActiveVoice: 'Voz ativa',
  sysWatermark: 'Marca fixa',
  sysAiKeys: 'Chaves IA',
  sysFreeSpace: 'Espaço livre',
  sysMode: 'Modo',
  modeTest: 'Modo teste',
  modeReal: 'Modo real',
  readyCount: 'prontos',
  keysBtn: 'Chaves',
  newVideo: 'Novo Vídeo',
  watermarkTitle: 'Marca d’água fixa do Estúdio 33',
  rendering: 'Renderizando',
  onboardingTitle: 'Primeiros passos — conecte Open33.tech + Gemini',
  onboardingBody1: 'Open33.tech = cérebro IA (roteiros, copy, tendências e QA visual; Pix sem IOF)',
  onboardingBody2: 'Gemini = vozes realistas (Fenrir/Charon/Aoede) + IA reserva (essencial p/ melhor qualidade)',
  onboardingBody3: 'Sem ambas, o desempenho cai para o modo básico.',
  pasteKeyBtn: 'Colar minha chave',
  chooseVoiceBtn: 'Escolher voz',
  kpiReady: 'Vídeos prontos',
  kpiAiBrain: 'Cérebro IA ativo',
  kpiKeys: 'Chaves conectadas',
  kpiExtSpend: 'Gasto externo real',
  composerTitle: 'Criar vídeo completo em 1 clique',
  composerSub: 'Roteiro dente-de-serra, títulos com score CTR, voz neural, gráficos animados, legendas cinéticas e marca',
  topicLabel: 'Qual é o tema do vídeo?',
  topicPlaceholder: 'Ex.: Por que 80% das lojas lucram menos quando dão 20% de desconto?',
  profileLabel: 'Perfil editorial',
  orientationLabel: 'Orientação (curtos)',
  orientHorizontal: 'Horizontal 16:9 (YouTube)',
  orientVertical: 'Vertical 9:16 (Shorts / Reels / TikTok)',
  durationLabel: 'Duração',
  durShort: 'Curto',
  durShortSub: '~40–60s (5 beats)',
  durMed: 'Médio',
  durMedSub: '~2–4 min (5 caps)',
  durFull: 'Completo',
  durFullSub: '~6–10 min (8 caps)',
  archetypeLabel: 'Arquétipo visual',
  archAuto: 'Inteligente (Auto)',
  archAutoSub: 'Escolhe pelo tema',
  advancedOpts: 'Opções avançadas (colar roteiro próprio ou Gemini API)',
  ownScriptLabel: 'Roteiro próprio (opcional — se colar, substitui o gerador)',
  ownScriptPlaceholder: 'Cole seu roteiro completo separado por parágrafos ou capítulos…',
  useGeminiScript: 'Gerar roteiro via Gemini API (opt-in)',
  generateFullBtn: 'Gerar vídeo completo',
  testCopyBtn: 'Testar só Copy & Títulos',
  recipeTitle: 'Receita ativa',
  recipeReady: 'Pronto',
  recipeAudioStyle: 'Estilo áudio',
  recipeWatermark: 'Marca d’água',
  recipeWatermarkFixed: 'FIXA',
  recipeSending: 'Envio',
  recipePasteKeys: 'Colar chaves de IA',
  recipeChangeVoice: 'Trocar voz',
  trendsTitle: 'Em alta agora • Tecnologia & IA (ao vivo)',
  trendsBadge: 'Só Tec & IA • Auto',
  trendsSub: 'Google Notícias IA (24h), Tecnologia BR, Tecnoblog, Canaltech e Trends BR filtrado para Tec/IA. Clique em Usar no Estúdio.',
  trendsRefresh: 'Atualizar Tec & IA agora',
  trendsRefreshing: 'Atualizando…',
  trendsSearches: 'buscas',
  trendsSource: 'Fonte',
  trendsUseBtn: 'Usar no Estúdio',
  trendsEmpty: 'Clique em Atualizar Tec & IA agora para puxar as notícias mais quentes de tecnologia e IA neste instante.',
  ocEngine: 'Motor OpenClip',
  ocActiveLocal: 'Ativo (Local)',
  ocUnavailable: 'Indisponível',
  ocBatches: 'Lotes Gerados',
  ocShortsReady: 'Shorts 9:16 prontos',
  ocFreeStorage: 'Armazenamento Livre',
  ocCleanableCache: 'Cache limpável',
  ocLocalStorage: 'Armazenamento local',
  ocRenderCost: 'Custo de Render',
  ocCpuLocal: '100% CPU local • sem marca externa',
  ocYtTitle: 'Colar link do YouTube → Cortes 9:16 automáticos',
  ocYtDesc: 'Baixa (até 1080p / máx 600 MB / 90 min), extrai legenda automática, analisa rostos com MediaPipe (ou fit_blur_16x9 sem rosto) e queima legendas Lato prontas para Shorts, TikTok e Reels.',
  ocCleanCacheBtn: 'Limpar cache',
  ocCutYtBtn: 'Baixar & Cortar 9:16 Automático',
  ocProcessing: 'Processando…',
  ocCount: 'Qtd. cortes',
  ocMinSec: 'Mín (seg)',
  ocMaxSec: 'Máx (seg)',
  ocCaptionStyle: 'Estilo de legenda animada',
  ocNoCaption: 'Sem legenda queimada',
  ocRightsCheck: 'Declaro ter direito de uso/edição deste vídeo (próprio, CC ou autorizado)',
  ocDeleteSource: 'Apagar vídeo original após cortar (economiza espaço)',
  ocAiHooks: 'IA nos ganchos',
  ocLocalTitle: 'Ou cortar episódio local do Estúdio 33',
  ocLocalDesc: 'Usa master.mp4 local + legenda exata SRT/VTT (sem download externo).',
  ocRefresh: 'Atualizar',
  ocNoEpisode: 'Nenhum episódio pronto',
  ocAnalyzeBtn: 'Analisar e sugerir cortes',
  ocAutoCutBtn: 'Auto-cortar episódio',
  ocGeneratedCount: 'Shorts 9:16 Gerados',
  ocGeneratedDesc: 'Prontos em saidas/_openclip/ com legenda social pronta para YouTube Shorts, TikTok e Reels.',
  ocEmptyJobs: 'Nenhum lote recortado ainda. Cole um link do YouTube ou escolha um episódio local acima.',
  ocDeleteBatch: 'Excluir lote',
  ocDownloadMp4: 'Baixar MP4',
  ocCopyCaption: 'Copiar legenda',
  ocSecurityNote: 'Segurança & direitos: apenas links HTTPS diretos do YouTube (canais de referência são bloqueados automaticamente), limite de 90 min / 1080p / 600 MB e remoção opcional do original para economizar espaço em disco.',
  ocStages: {
    ocioso: 'Pronto', metadados: 'Lendo metadados…', baixando: 'Baixando vídeo do YouTube…',
    legenda: 'Extraindo legenda automática…', analisando: 'Analisando rostos & escolhendo cortes…',
    cortando: 'Recortando e enquadrando 9:16…', legendando: 'Queimando legenda animada Lato…',
    concluido: 'Concluído!', erro: 'Erro',
  },
  epTitle: 'Episódios',
  epAll: 'Todos',
  epNoMaster: 'Este episódio ainda não possui master.mp4 renderizado.',
  epTabPublish: 'Publicar',
  epTabCopy: 'Copy & Capas',
  epTabRetention: 'Retenção & Capítulos',
  epTabQa: 'QA Técnico',
  epVoiceUsed: 'Voz efetiva',
  epRenderUsed: 'Render',
  epMultiPubTitle: 'Publicação Multiplataforma (YouTube · TikTok · Instagram)',
  epDestChannel: 'Canal destino',
  epPrivacy: 'Privacidade',
  epPrivPrivate: 'Privado',
  epPrivUnlisted: 'Não listado',
  epPrivPublic: 'Público',
  epScheduleUtc: 'Agendar UTC (opcional)',
  epConfirmReview: 'Confirmo revisão do pacote',
  epPublishYt: 'Publicar no YouTube',
  epPublishTiktok: 'Publicar no TikTok',
  epPublishIg: 'Publicar no Instagram',
  epCopyTitle: 'Copy & Miniaturas',
  epCopyDesc: 'Títulos anti-clichê com score CTR e 3 capas complementares.',
  epRefineAi: 'Refinar com IA',
  epGenCopy: 'Gerar 6 opções de copy',
  epActiveTitle: 'Título ativo',
  epSeoDesc: 'Descrição SEO',
  epSaveCopy: 'Salvar copy',
  epRetentionTitle: 'Retenção & Capítulos',
  epQaTitle: 'Verificação Técnica (FFprobe + Áudio + Legendas + Visão VL)',
  epRunQa: 'Rodar QA',
  epVlAudit: 'Auditoria Visual IA (VL)',
  epNoEpisodes: 'Nenhum episódio encontrado.',
  cfgSubKeys: 'Chaves & Contas',
  cfgSubVoices: 'Vozes',
  cfgSubSystem: 'Marca & Sistema',
  cfgKeysTitle: 'Comece por aqui — 2 chaves essenciais',
  cfgKeysDesc: 'Cole sua chave abaixo e clique em Salvar. Tudo fica guardado com criptografia só no seu computador.',
  cfgKeysReady: 'Pronto para criar com IA',
  cfgKeysMissing: 'Falta colar uma chave',
  cfgUseOnlineAi: 'Usar IA online nos roteiros e títulos',
  cfgBudgetCap: 'Limite máximo por uso (R$):',
  cfgSaveCap: 'Salvar limite',
  cfgSaveActivate: 'Salvar e ativar',
  cfgTestConn: 'Testar conexão',
  cfgRemove: 'Remover',
  cfgTechOpts: 'Configurações técnicas (opcional)',
  cfgOtherVoices: 'Outras vozes profissionais (opcional) — ElevenLabs, Cartesia, OpenAI, Fish Audio',
  cfgConnectSocial: 'Conectar redes sociais (opcional) — YouTube, TikTok e Instagram Reels',
  cfgVoicesTitle: 'Estúdio de Vozes',
  cfgVoicesDesc: 'Clique em Ouvir para testar e depois em Usar esta. Sem chave? As vozes grátis abaixo funcionam na hora.',
  cfgAllowOnlineVoices: 'Permitir vozes online',
  cfgSoundStyle: 'Estilo do som:',
  cfgTierFree: 'Vozes grátis online (sem chave)',
  cfgTierPro: 'Vozes profissionais (precisa de chave em Chaves & Contas)',
  cfgTierOffline: 'Vozes 100% offline (sem internet)',
  cfgListen: 'Ouvir',
  cfgUseThis: 'Usar esta',
  cfgActive: 'Ativa',
  cfgPasteKeyArrow: 'Colar chave →',
  cfgWatermarkTitle: 'Marca d’água oficial (fixa)',
  cfgWatermarkDesc: 'Todos os vídeos saem automaticamente com a abertura oficial da',
  cfgWatermarkFixedPill: 'FIXA',
  cfgWatermarkStatus: 'Status',
  cfgWatermarkAlwaysOn: 'Sempre ativa',
  cfgWatermarkApplyBtn: 'Aplicar neste vídeo',
  cfgPreviewTitle: 'Prévia da marca oficial',
  cfgPreviewDesc: 'Vinheta 16:9 renderizada localmente.',
  cfgPreviewBtn: 'Atualizar prévia',
  cfgGeneralTitle: 'Configurações gerais',
  cfgGeneralDesc: 'Modo seguro impede qualquer envio ou gasto acidental até você ativar.',
  cfgSendMode: 'Modo de envio',
  cfgModeDry: 'Modo teste (seguro, não posta de verdade)',
  cfgModeProd: 'Modo real (posta nas contas conectadas)',
  cfgSfx: 'Efeitos sonoros sutis',
  cfgBed: 'Fundo musical leve',
  cfgDailyAuto: 'Produção diária automática',
  cfgSaveSettings: 'Salvar configurações',
  cfgSystemdBtn: 'Gerar agendamento Linux (systemd)',
  pubBatchTitle: 'Autorização em Lote & Agendamento',
  pubBatchDesc: 'Canais de referência são bloqueados automaticamente como destino.',
  pubConnectSim: 'Conectar canal simulado',
  pubAuthorizeBatch: 'Autorizar lote (simulado)',
  pubApprovalsTitle: 'Aprovações & Fila',
  pubChannelsTitle: 'Canais Conectados & Histórico de Envios',
  ideasTitle: 'Ideias Virais de Agora & Perfis Editoriais',
  ideasGen5: 'Gerar 5 ideias',
  ideasLiveTitle: 'Notícias ao Vivo • Tecnologia & IA',
  ideasProduce: 'Produzir',
  ideasBankTitle: 'Banco de Ideias',
  costsTitle: 'Simulador de Receita & Ponto de Equilíbrio',
  costsViews: 'Views monetizadas',
  costsRpm: 'RPM (R$)',
  costsTotal: 'Custos totais (R$)',
  costsCalc: 'Calcular cenário',
  metricsTitle: 'Métricas Manuais / YouTube Analytics v2',
  metricsSave: 'Registrar métrica',
  metricsSyncYt: 'Sincronizar YouTube Analytics',
  savedMsg: 'Configurações salvas.',
  cacheCleanedMsg: 'Cache limpo',
  langChangedMsg: 'Idioma alterado',
};

const PT_PT: Messages = {
  ...PT_BR,
  loading: 'A carregar o Estúdio 33…',
  languageLabel: 'Idioma da interface',
  brandSub: 'SALA DE CORTE',
  navProduction: 'Produção',
  navConfig: 'Configuração',
  tabEstudio: 'Estúdio (1 Clique)',
  tabEpisodios: 'Episódios & Copy',
  tabOpenClip: 'Cortes (OpenClip)',
  tabOpenClipTop: 'Cortes Virais (OpenClip)',
  tabPublicacao: 'Publicação & Lote',
  tabIdeias: 'Ideias & Perfis',
  tabCinemaAgents: 'Cinema & Agentes',
  tabCustos: 'Custos & Métricas',
  tabKeys: 'Chaves & Contas',
  tabConfig: 'Vozes & Config',
  sysActiveVoice: 'Voz ativa',
  sysWatermark: 'Marca fixa',
  sysAiKeys: 'Chaves IA',
  sysFreeSpace: 'Espaço livre',
  sysMode: 'Modo',
  modeTest: 'Modo teste',
  modeReal: 'Modo real',
  readyCount: 'prontos',
  keysBtn: 'Chaves',
  newVideo: 'Novo Vídeo',
  watermarkTitle: 'Marca de água fixa do Estúdio 33',
  rendering: 'A renderizar',
  onboardingTitle: 'Primeiros passos — ligue Open33.tech + Gemini',
  onboardingBody1: 'Open33.tech = cérebro IA (guiões, copy, tendências e QA visual)',
  onboardingBody2: 'Gemini = vozes realistas + IA de reserva (essencial p/ melhor qualidade)',
  onboardingBody3: 'Sem ambas, o desempenho cai para o modo básico.',
  pasteKeyBtn: 'Colar a minha chave',
  chooseVoiceBtn: 'Escolher voz',
  composerSub: 'Guião dente-de-serra, títulos com score CTR, voz neural, gráficos animados, legendas cinéticas e marca',
  ownScriptLabel: 'Guião próprio (opcional — se colar, substitui o gerador)',
  ownScriptPlaceholder: 'Cole o seu guião completo separado por parágrafos ou capítulos…',
  useGeminiScript: 'Gerar guião via Gemini API (opt-in)',
  recipeWatermark: 'Marca de água',
  ocDeleteSource: 'Eliminar vídeo original após cortar (poupa espaço)',
  ocSecurityNote: 'Segurança & direitos: apenas ligações HTTPS diretas do YouTube (canais de referência são bloqueados automaticamente), limite de 90 min / 1080p / 600 MB e eliminação opcional do original para poupar espaço em disco.',
  ocStages: {
    ocioso: 'Pronto', metadados: 'A ler metadados…', baixando: 'A descarregar vídeo do YouTube…',
    legenda: 'A extrair legenda automática…', analisando: 'A analisar rostos e cortes…',
    cortando: 'A recortar e enquadrar 9:16…', legendando: 'A aplicar legenda animada Lato…',
    concluido: 'Concluído!', erro: 'Erro',
  },
  cfgKeysDesc: 'Cole a sua chave abaixo e clique em Guardar. Fica encriptada apenas no seu computador.',
  cfgWatermarkTitle: 'Marca de água oficial (fixa)',
  cfgSaveSettings: 'Guardar configurações',
  cfgGeneralDesc: 'O modo seguro impede qualquer envio ou gasto acidental até ativar.',
  savedMsg: 'Configurações guardadas.',
};

const EN: Messages = {
  loading: 'Loading Studio 33…',
  languageLabel: 'Interface language',
  brandSub: 'CUTTING ROOM',
  navProduction: 'Production',
  navConfig: 'Settings',
  tabEstudio: 'Studio (1-Click)',
  tabEpisodios: 'Episodes & Copy',
  tabOpenClip: 'Clips (OpenClip)',
  tabOpenClipTop: 'Viral Clips (OpenClip)',
  tabPublicacao: 'Publish & Batch',
  tabIdeias: 'Ideas & Profiles',
  tabCinemaAgents: 'Cinema & Agents',
  tabCustos: 'Costs & Metrics',
  tabKeys: 'Keys & Accounts',
  tabConfig: 'Voices & Config',
  sysActiveVoice: 'Active voice',
  sysWatermark: 'Fixed brand',
  sysAiKeys: 'AI Keys',
  sysFreeSpace: 'Free space',
  sysMode: 'Mode',
  modeTest: 'Test mode',
  modeReal: 'Live mode',
  readyCount: 'ready',
  keysBtn: 'Keys',
  newVideo: 'New Video',
  watermarkTitle: 'Fixed brand watermark for Studio 33',
  rendering: 'Rendering',
  onboardingTitle: 'Quick start — connect Open33.tech + Gemini',
  onboardingBody1: 'Open33.tech = AI brain (scripts, copy, trends & visual QA)',
  onboardingBody2: 'Gemini = realistic voices (Fenrir/Charon/Aoede) + backup AI (essential for best quality)',
  onboardingBody3: 'Without both keys, performance drops to basic offline mode.',
  pasteKeyBtn: 'Paste my key',
  chooseVoiceBtn: 'Choose voice',
  kpiReady: 'Videos ready',
  kpiAiBrain: 'Active AI brain',
  kpiKeys: 'Connected keys',
  kpiExtSpend: 'Actual external spend',
  composerTitle: 'Create a full video in 1 click',
  composerSub: 'Sawtooth script, CTR-scored titles, neural voice, animated charts, kinetic captions, and brand intro',
  topicLabel: 'What is the video topic?',
  topicPlaceholder: 'e.g. Why do 80% of stores earn less after offering a 20% discount?',
  profileLabel: 'Editorial profile',
  orientationLabel: 'Orientation (shorts)',
  orientHorizontal: 'Horizontal 16:9 (YouTube)',
  orientVertical: 'Vertical 9:16 (Shorts / Reels / TikTok)',
  durationLabel: 'Duration',
  durShort: 'Short',
  durShortSub: '~40–60s (5 beats)',
  durMed: 'Medium',
  durMedSub: '~2–4 min (5 chaps)',
  durFull: 'Full',
  durFullSub: '~6–10 min (8 chaps)',
  archetypeLabel: 'Visual archetype',
  archAuto: 'Smart (Auto)',
  archAutoSub: 'Matches topic',
  advancedOpts: 'Advanced options (paste your own script or Gemini API)',
  ownScriptLabel: 'Custom script (optional — overrides generator)',
  ownScriptPlaceholder: 'Paste your full script separated by paragraphs or chapters…',
  useGeminiScript: 'Generate script via Gemini API (opt-in)',
  generateFullBtn: 'Generate full video',
  testCopyBtn: 'Test Copy & Titles only',
  recipeTitle: 'Active recipe',
  recipeReady: 'Ready',
  recipeAudioStyle: 'Audio style',
  recipeWatermark: 'Watermark',
  recipeWatermarkFixed: 'FIXED',
  recipeSending: 'Upload',
  recipePasteKeys: 'Paste AI keys',
  recipeChangeVoice: 'Change voice',
  trendsTitle: 'Trending now • Tech & AI (live)',
  trendsBadge: 'Tech & AI only • Auto',
  trendsSub: 'Live RSS feeds filtered strictly for Tech & AI. Click Use in Studio.',
  trendsRefresh: 'Refresh Tech & AI now',
  trendsRefreshing: 'Refreshing…',
  trendsSearches: 'searches',
  trendsSource: 'Source',
  trendsUseBtn: 'Use in Studio',
  trendsEmpty: 'Click Refresh Tech & AI now to fetch the latest tech & AI stories.',
  ocEngine: 'OpenClip Engine',
  ocActiveLocal: 'Active (Local)',
  ocUnavailable: 'Unavailable',
  ocBatches: 'Batches Created',
  ocShortsReady: '9:16 Shorts ready',
  ocFreeStorage: 'Free Storage',
  ocCleanableCache: 'Cleanable cache',
  ocLocalStorage: 'Local storage',
  ocRenderCost: 'Render Cost',
  ocCpuLocal: '100% local CPU • zero third-party watermark',
  ocYtTitle: 'Paste YouTube link → Auto 9:16 Shorts',
  ocYtDesc: 'Downloads (up to 1080p / max 600 MB / 90 min), extracts captions, tracks faces with MediaPipe (or fit_blur_16x9 fallback), and burns Lato captions for Shorts, TikTok & Reels.',
  ocCleanCacheBtn: 'Clear cache',
  ocCutYtBtn: 'Download & Auto-Clip 9:16',
  ocProcessing: 'Processing…',
  ocCount: 'Clip count',
  ocMinSec: 'Min (sec)',
  ocMaxSec: 'Max (sec)',
  ocCaptionStyle: 'Animated caption style',
  ocNoCaption: 'No burned captions',
  ocRightsCheck: 'I confirm I have rights/permission to edit this video (own, CC, or authorized)',
  ocDeleteSource: 'Delete source video after clipping (saves space)',
  ocAiHooks: 'AI hook picker',
  ocLocalTitle: 'Or clip a local Studio 33 episode',
  ocLocalDesc: 'Uses local master.mp4 + exact SRT/VTT captions (zero external download).',
  ocRefresh: 'Refresh',
  ocNoEpisode: 'No ready episode',
  ocAnalyzeBtn: 'Analyze & suggest clips',
  ocAutoCutBtn: 'Auto-clip episode',
  ocGeneratedCount: '9:16 Shorts Generated',
  ocGeneratedDesc: 'Saved in saidas/_openclip/ with ready-to-copy TikTok/Reels captions.',
  ocEmptyJobs: 'No clipped batches yet. Paste a YouTube link or pick a local episode above.',
  ocDeleteBatch: 'Delete batch',
  ocDownloadMp4: 'Download MP4',
  ocCopyCaption: 'Copy caption',
  ocSecurityNote: 'Safety & rights: HTTPS direct YouTube links only (reference channels are automatically blocked), 90 min / 1080p / 600 MB cap, and optional source cleanup to save disk space.',
  ocStages: {
    ocioso: 'Ready', metadados: 'Reading metadata…', baixando: 'Downloading YouTube video…',
    legenda: 'Extracting captions…', analisando: 'Tracking faces & picking clips…',
    cortando: 'Cutting & reframing 9:16…', legendando: 'Burning Lato animated captions…',
    concluido: 'Done!', erro: 'Error',
  },
  epTitle: 'Episodes',
  epAll: 'All',
  epNoMaster: 'This episode does not have a rendered master.mp4 yet.',
  epTabPublish: 'Publish',
  epTabCopy: 'Copy & Thumbnails',
  epTabRetention: 'Retention & Chapters',
  epTabQa: 'Technical QA',
  epVoiceUsed: 'Effective voice',
  epRenderUsed: 'Renderer',
  epMultiPubTitle: 'Multi-platform Publishing (YouTube · TikTok · Instagram)',
  epDestChannel: 'Target channel',
  epPrivacy: 'Privacy',
  epPrivPrivate: 'Private',
  epPrivUnlisted: 'Unlisted',
  epPrivPublic: 'Public',
  epScheduleUtc: 'Schedule UTC (optional)',
  epConfirmReview: 'I confirm package review',
  epPublishYt: 'Publish to YouTube',
  epPublishTiktok: 'Publish to TikTok',
  epPublishIg: 'Publish to Instagram',
  epCopyTitle: 'Copy & Thumbnails',
  epCopyDesc: 'Anti-cliché titles with CTR score and 3 matching thumbnails.',
  epRefineAi: 'Refine with AI',
  epGenCopy: 'Generate 6 copy options',
  epActiveTitle: 'Active title',
  epSeoDesc: 'SEO Description',
  epSaveCopy: 'Save copy',
  epRetentionTitle: 'Retention & Chapters',
  epQaTitle: 'Technical Verification (FFprobe + Audio + Captions + Vision VL)',
  epRunQa: 'Run QA',
  epVlAudit: 'AI Vision Audit (VL)',
  epNoEpisodes: 'No episodes found.',
  cfgSubKeys: 'Keys & Accounts',
  cfgSubVoices: 'Voices',
  cfgSubSystem: 'Brand & System',
  cfgKeysTitle: 'Start here — 2 essential keys',
  cfgKeysDesc: 'Paste your key below and click Save. Everything stays encrypted locally on your computer.',
  cfgKeysReady: 'Ready for AI generation',
  cfgKeysMissing: 'Paste a key to begin',
  cfgUseOnlineAi: 'Use online AI for scripts and titles',
  cfgBudgetCap: 'Max cap per run (BRL):',
  cfgSaveCap: 'Save cap',
  cfgSaveActivate: 'Save & enable',
  cfgTestConn: 'Test connection',
  cfgRemove: 'Remove',
  cfgTechOpts: 'Technical options (optional)',
  cfgOtherVoices: 'Other pro voice engines (optional) — ElevenLabs, Cartesia, OpenAI, Fish Audio',
  cfgConnectSocial: 'Connect social accounts (optional) — YouTube, TikTok & Instagram Reels',
  cfgVoicesTitle: 'Voice Studio',
  cfgVoicesDesc: 'Click Listen to preview, then Use this. No API key? Free voices below work immediately.',
  cfgAllowOnlineVoices: 'Allow online voices',
  cfgSoundStyle: 'Sound style:',
  cfgTierFree: 'Free online voices (no key needed)',
  cfgTierPro: 'Pro voices (requires key in Keys & Accounts)',
  cfgTierOffline: '100% offline voices (no internet)',
  cfgListen: 'Listen',
  cfgUseThis: 'Use this',
  cfgActive: 'Active',
  cfgPasteKeyArrow: 'Add key →',
  cfgWatermarkTitle: 'Official watermark (fixed)',
  cfgWatermarkDesc: 'Every video automatically includes the official intro from',
  cfgWatermarkFixedPill: 'FIXED',
  cfgWatermarkStatus: 'Status',
  cfgWatermarkAlwaysOn: 'Always on',
  cfgWatermarkApplyBtn: 'Apply to this video',
  cfgPreviewTitle: 'Official brand preview',
  cfgPreviewDesc: '16:9 bumper rendered locally.',
  cfgPreviewBtn: 'Refresh preview',
  cfgGeneralTitle: 'General settings',
  cfgGeneralDesc: 'Safe mode blocks accidental uploads or spend until you enable live mode.',
  cfgSendMode: 'Upload mode',
  cfgModeDry: 'Test mode (safe, never uploads live)',
  cfgModeProd: 'Live mode (posts to connected accounts)',
  cfgSfx: 'Subtle SFX',
  cfgBed: 'Light background music',
  cfgDailyAuto: 'Daily auto production',
  cfgSaveSettings: 'Save settings',
  cfgSystemdBtn: 'Generate Linux scheduler (systemd)',
  pubBatchTitle: 'Batch Authorization & Scheduling',
  pubBatchDesc: 'Reference channels are automatically blocked as destinations.',
  pubConnectSim: 'Connect simulated channel',
  pubAuthorizeBatch: 'Authorize batch (simulated)',
  pubApprovalsTitle: 'Approvals & Queue',
  pubChannelsTitle: 'Connected Channels & Upload History',
  ideasTitle: 'Live Viral Ideas & Editorial Profiles',
  ideasGen5: 'Generate 5 ideas',
  ideasLiveTitle: 'Live News • Tech & AI',
  ideasProduce: 'Produce',
  ideasBankTitle: 'Ideas Bank',
  costsTitle: 'Revenue Simulator & Break-even',
  costsViews: 'Monetized views',
  costsRpm: 'RPM',
  costsTotal: 'Total costs',
  costsCalc: 'Calculate scenario',
  metricsTitle: 'Manual Metrics / YouTube Analytics v2',
  metricsSave: 'Save metric',
  metricsSyncYt: 'Sync YouTube Analytics',
  savedMsg: 'Settings saved.',
  cacheCleanedMsg: 'Cache cleared',
  langChangedMsg: 'Language updated',
};

const ES: Messages = {
  loading: 'Cargando Estudio 33…',
  languageLabel: 'Idioma de la interfaz',
  brandSub: 'SALA DE CORTE',
  navProduction: 'Producción',
  navConfig: 'Configuración',
  tabEstudio: 'Estudio (1 Clic)',
  tabEpisodios: 'Episodios & Copy',
  tabOpenClip: 'Cortes (OpenClip)',
  tabOpenClipTop: 'Cortes Virales (OpenClip)',
  tabPublicacao: 'Publicación & Lote',
  tabIdeias: 'Ideas & Perfiles',
  tabCinemaAgents: 'Cine & Agentes',
  tabCustos: 'Costes & Métricas',
  tabKeys: 'Claves & Cuentas',
  tabConfig: 'Voces & Config',
  sysActiveVoice: 'Voz activa',
  sysWatermark: 'Marca fija',
  sysAiKeys: 'Claves IA',
  sysFreeSpace: 'Espacio libre',
  sysMode: 'Modo',
  modeTest: 'Modo prueba',
  modeReal: 'Modo real',
  readyCount: 'listos',
  keysBtn: 'Claves',
  newVideo: 'Nuevo Vídeo',
  watermarkTitle: 'Marca de agua fija de Estudio 33',
  rendering: 'Renderizando',
  onboardingTitle: 'Primeros pasos — conecta Open33.tech + Gemini',
  onboardingBody1: 'Open33.tech = cerebro IA (guiones, copy, tendencias y QA visual)',
  onboardingBody2: 'Gemini = voces realistas + IA de respaldo (esencial para mejor calidad)',
  onboardingBody3: 'Sin ambas, el rendimiento baja al modo básico.',
  pasteKeyBtn: 'Pegar mi clave',
  chooseVoiceBtn: 'Elegir voz',
  kpiReady: 'Vídeos listos',
  kpiAiBrain: 'Cerebro IA activo',
  kpiKeys: 'Claves conectadas',
  kpiExtSpend: 'Gasto externo real',
  composerTitle: 'Crear vídeo completo en 1 clic',
  composerSub: 'Guion de retención, títulos con puntuación CTR, voz neural, gráficos animados, subtítulos cinéticos y marca',
  topicLabel: '¿Cuál es el tema del vídeo?',
  topicPlaceholder: 'Ej.: ¿Por qué el 80% de las tiendas ganan menos al dar un 20% de descuento?',
  profileLabel: 'Perfil editorial',
  orientationLabel: 'Orientación (cortos)',
  orientHorizontal: 'Horizontal 16:9 (YouTube)',
  orientVertical: 'Vertical 9:16 (Shorts / Reels / TikTok)',
  durationLabel: 'Duración',
  durShort: 'Corto',
  durShortSub: '~40–60s (5 beats)',
  durMed: 'Medio',
  durMedSub: '~2–4 min (5 caps)',
  durFull: 'Completo',
  durFullSub: '~6–10 min (8 caps)',
  archetypeLabel: 'Arquetipo visual',
  archAuto: 'Inteligente (Auto)',
  archAutoSub: 'Según el tema',
  advancedOpts: 'Opciones avanzadas (pegar guion propio o Gemini API)',
  ownScriptLabel: 'Guion propio (opcional — sustituye al generador)',
  ownScriptPlaceholder: 'Pega tu guion completo separado por párrafos o capítulos…',
  useGeminiScript: 'Generar guion con Gemini API (opt-in)',
  generateFullBtn: 'Generar vídeo completo',
  testCopyBtn: 'Probar solo Copy & Títulos',
  recipeTitle: 'Receta activa',
  recipeReady: 'Listo',
  recipeAudioStyle: 'Estilo audio',
  recipeWatermark: 'Marca de agua',
  recipeWatermarkFixed: 'FIJA',
  recipeSending: 'Envío',
  recipePasteKeys: 'Pegar claves de IA',
  recipeChangeVoice: 'Cambiar voz',
  trendsTitle: 'En tendencia • Tecnología e IA (en vivo)',
  trendsBadge: 'Solo Tec & IA • Auto',
  trendsSub: 'Feeds RSS filtrados solo para Tecnología e IA. Pulsa Usar en Estudio.',
  trendsRefresh: 'Actualizar Tec & IA ahora',
  trendsRefreshing: 'Actualizando…',
  trendsSearches: 'búsquedas',
  trendsSource: 'Fuente',
  trendsUseBtn: 'Usar en Estudio',
  trendsEmpty: 'Pulsa Actualizar Tec & IA ahora para traer las últimas noticias.',
  ocEngine: 'Motor OpenClip',
  ocActiveLocal: 'Activo (Local)',
  ocUnavailable: 'No disponible',
  ocBatches: 'Lotes Generados',
  ocShortsReady: 'Shorts 9:16 listos',
  ocFreeStorage: 'Espacio Libre',
  ocCleanableCache: 'Caché limpiable',
  ocLocalStorage: 'Almacenamiento local',
  ocRenderCost: 'Coste de Render',
  ocCpuLocal: '100% CPU local • sin marca externa',
  ocYtTitle: 'Pegar enlace de YouTube → Cortes 9:16 automáticos',
  ocYtDesc: 'Descarga (hasta 1080p / máx 600 MB / 90 min), extrae subtítulos, detecta rostros con MediaPipe (o fit_blur_16x9) y quema subtítulos Lato para Shorts, TikTok y Reels.',
  ocCleanCacheBtn: 'Limpiar caché',
  ocCutYtBtn: 'Descargar y Recortar 9:16',
  ocProcessing: 'Procesando…',
  ocCount: 'Cant. cortes',
  ocMinSec: 'Mín (seg)',
  ocMaxSec: 'Máx (seg)',
  ocCaptionStyle: 'Estilo de subtítulo animado',
  ocNoCaption: 'Sin subtítulos quemados',
  ocRightsCheck: 'Declaro tener derechos/permiso para editar este vídeo (propio, CC o autorizado)',
  ocDeleteSource: 'Borrar vídeo original tras recortar (ahorra espacio)',
  ocAiHooks: 'IA en ganchos',
  ocLocalTitle: 'O recortar episodio local de Estudio 33',
  ocLocalDesc: 'Usa master.mp4 local + subtítulos SRT/VTT exactos (sin descarga externa).',
  ocRefresh: 'Actualizar',
  ocNoEpisode: 'Sin episodios listos',
  ocAnalyzeBtn: 'Analizar y sugerir cortes',
  ocAutoCutBtn: 'Autorrecortar episodio',
  ocGeneratedCount: 'Shorts 9:16 Generados',
  ocGeneratedDesc: 'Guardados en saidas/_openclip/ con texto listo para TikTok y Reels.',
  ocEmptyJobs: 'Aún no hay lotes recortados. Pega un enlace de YouTube o elige un episodio local.',
  ocDeleteBatch: 'Eliminar lote',
  ocDownloadMp4: 'Descargar MP4',
  ocCopyCaption: 'Copiar texto',
  ocSecurityNote: 'Seguridad y derechos: solo enlaces HTTPS directos de YouTube (canales de referencia bloqueados), límite 90 min / 1080p / 600 MB y borrado opcional para ahorrar espacio en disco.',
  ocStages: {
    ocioso: 'Listo', metadados: 'Leyendo metadatos…', baixando: 'Descargando vídeo de YouTube…',
    legenda: 'Extrayendo subtítulos…', analisando: 'Analizando rostros y cortes…',
    cortando: 'Recortando y encuadrando 9:16…', legendando: 'Aplicando subtítulos Lato…',
    concluido: '¡Listo!', erro: 'Error',
  },
  epTitle: 'Episodios',
  epAll: 'Todos',
  epNoMaster: 'Este episodio aún no tiene master.mp4 renderizado.',
  epTabPublish: 'Publicar',
  epTabCopy: 'Copy & Miniaturas',
  epTabRetention: 'Retención & Capítulos',
  epTabQa: 'QA Técnico',
  epVoiceUsed: 'Voz efectiva',
  epRenderUsed: 'Render',
  epMultiPubTitle: 'Publicación Multiplataforma (YouTube · TikTok · Instagram)',
  epDestChannel: 'Canal destino',
  epPrivacy: 'Privacidad',
  epPrivPrivate: 'Privado',
  epPrivUnlisted: 'Oculto',
  epPrivPublic: 'Público',
  epScheduleUtc: 'Programar UTC (opcional)',
  epConfirmReview: 'Confirmo revisión del paquete',
  epPublishYt: 'Publicar en YouTube',
  epPublishTiktok: 'Publicar en TikTok',
  epPublishIg: 'Publicar en Instagram',
  epCopyTitle: 'Copy & Miniaturas',
  epCopyDesc: 'Títulos con puntuación CTR y 3 miniaturas complementarias.',
  epRefineAi: 'Refinar con IA',
  epGenCopy: 'Generar 6 opciones',
  epActiveTitle: 'Título activo',
  epSeoDesc: 'Descripción SEO',
  epSaveCopy: 'Guardar copy',
  epRetentionTitle: 'Retención & Capítulos',
  epQaTitle: 'Verificación Técnica (FFprobe + Audio + Subtítulos + Visión VL)',
  epRunQa: 'Ejecutar QA',
  epVlAudit: 'Auditoría Visual IA (VL)',
  epNoEpisodes: 'No se encontraron episodios.',
  cfgSubKeys: 'Claves & Cuentas',
  cfgSubVoices: 'Voces',
  cfgSubSystem: 'Marca & Sistema',
  cfgKeysTitle: 'Empieza aquí — 2 claves esenciales',
  cfgKeysDesc: 'Pega tu clave abajo y pulsa Guardar. Todo permanece cifrado en tu equipo.',
  cfgKeysReady: 'Listo para crear con IA',
  cfgKeysMissing: 'Falta pegar una clave',
  cfgUseOnlineAi: 'Usar IA en línea para guiones y títulos',
  cfgBudgetCap: 'Límite máximo por uso:',
  cfgSaveCap: 'Guardar límite',
  cfgSaveActivate: 'Guardar y activar',
  cfgTestConn: 'Probar conexión',
  cfgRemove: 'Quitar',
  cfgTechOpts: 'Opciones técnicas (opcional)',
  cfgOtherVoices: 'Otras voces profesionales (opcional) — ElevenLabs, Cartesia, OpenAI, Fish Audio',
  cfgConnectSocial: 'Conectar redes sociales (opcional) — YouTube, TikTok e Instagram Reels',
  cfgVoicesTitle: 'Estudio de Voces',
  cfgVoicesDesc: 'Pulsa Escuchar para probar y luego Usar esta. Sin clave, las voces gratuitas funcionan al instante.',
  cfgAllowOnlineVoices: 'Permitir voces en línea',
  cfgSoundStyle: 'Estilo de sonido:',
  cfgTierFree: 'Voces gratuitas en línea (sin clave)',
  cfgTierPro: 'Voces profesionales (clave en Claves & Cuentas)',
  cfgTierOffline: 'Voces 100% offline (sin internet)',
  cfgListen: 'Escuchar',
  cfgUseThis: 'Usar esta',
  cfgActive: 'Activa',
  cfgPasteKeyArrow: 'Añadir clave →',
  cfgWatermarkTitle: 'Marca de agua oficial (fija)',
  cfgWatermarkDesc: 'Todos los vídeos incluyen automáticamente la intro oficial de',
  cfgWatermarkFixedPill: 'FIJA',
  cfgWatermarkStatus: 'Estado',
  cfgWatermarkAlwaysOn: 'Siempre activa',
  cfgWatermarkApplyBtn: 'Aplicar a este vídeo',
  cfgPreviewTitle: 'Vista previa de marca',
  cfgPreviewDesc: 'Cortinilla 16:9 renderizada localmente.',
  cfgPreviewBtn: 'Actualizar vista previa',
  cfgGeneralTitle: 'Configuración general',
  cfgGeneralDesc: 'El modo seguro impide subidas o gastos accidentales hasta activarlo.',
  cfgSendMode: 'Modo de envío',
  cfgModeDry: 'Modo prueba (seguro, no publica)',
  cfgModeProd: 'Modo real (publica en cuentas conectadas)',
  cfgSfx: 'Efectos de sonido sutiles',
  cfgBed: 'Música de fondo suave',
  cfgDailyAuto: 'Producción diaria automática',
  cfgSaveSettings: 'Guardar configuración',
  cfgSystemdBtn: 'Generar tarea Linux (systemd)',
  pubBatchTitle: 'Autorización por Lote & Programación',
  pubBatchDesc: 'Los canales de referencia quedan bloqueados como destino.',
  pubConnectSim: 'Conectar canal simulado',
  pubAuthorizeBatch: 'Autorizar lote (simulado)',
  pubApprovalsTitle: 'Aprobaciones & Cola',
  pubChannelsTitle: 'Canales Conectados & Historial',
  ideasTitle: 'Ideas Virales & Perfiles Editoriales',
  ideasGen5: 'Generar 5 ideas',
  ideasLiveTitle: 'Noticias en Vivo • Tecnología e IA',
  ideasProduce: 'Producir',
  ideasBankTitle: 'Banco de Ideas',
  costsTitle: 'Simulador de Ingresos & Punto de Equilibrio',
  costsViews: 'Vistas monetizadas',
  costsRpm: 'RPM',
  costsTotal: 'Costes totales',
  costsCalc: 'Calcular escenario',
  metricsTitle: 'Métricas Manuales / YouTube Analytics v2',
  metricsSave: 'Guardar métrica',
  metricsSyncYt: 'Sincronizar YouTube Analytics',
  savedMsg: 'Configuración guardada.',
  cacheCleanedMsg: 'Caché limpiada',
  langChangedMsg: 'Idioma actualizado',
};

const ZH_CN: Messages = {
  loading: '正在加载 Estúdio 33…',
  languageLabel: '界面语言',
  brandSub: '剪辑工坊',
  navProduction: '创作生产',
  navConfig: '系统设置',
  tabEstudio: '一键创作',
  tabEpisodios: '视频与文案',
  tabOpenClip: '智能切片 (OpenClip)',
  tabOpenClipTop: '爆款切片 (OpenClip)',
  tabPublicacao: '发布与队列',
  tabIdeias: '灵感与定位',
  tabCinemaAgents: '电影工坊与智能体',
  tabCustos: '成本与数据',
  tabKeys: '密钥与账号',
  tabConfig: '配音与设置',
  sysActiveVoice: '当前音色',
  sysWatermark: '固定水印',
  sysAiKeys: 'AI 密钥',
  sysFreeSpace: '可用空间',
  sysMode: '运行模式',
  modeTest: '测试模式',
  modeReal: '正式模式',
  readyCount: '已就绪',
  keysBtn: '密钥',
  newVideo: '新建视频',
  watermarkTitle: 'Estúdio 33 官方固定水印',
  rendering: '正在渲染',
  onboardingTitle: '快速上手 — 请同时连接 Open33.tech 与 Gemini',
  onboardingBody1: 'Open33.tech = AI 核心引擎（脚本、文案、热点与视觉质检）',
  onboardingBody2: 'Gemini = 拟真配音 (Fenrir/Charon/Aoede) 与备用 AI（最佳效果必备）',
  onboardingBody3: '缺少任一密钥将降级为基础离线模式。',
  pasteKeyBtn: '粘贴密钥',
  chooseVoiceBtn: '选择音色',
  kpiReady: '已完成视频',
  kpiAiBrain: '当前 AI 引擎',
  kpiKeys: '已连接密钥',
  kpiExtSpend: '实际外部支出',
  composerTitle: '一键生成完整视频',
  composerSub: '高留存节奏脚本、CTR 评分标题、神经配音、动态数据图表、卡点字幕与固定品牌片头',
  topicLabel: '视频主题是什么？',
  topicPlaceholder: '例如：为什么 80% 的商家打 8 折后利润反而大幅下降？',
  profileLabel: '内容定位',
  orientationLabel: '画面方向（短视频）',
  orientHorizontal: '横屏 16:9 (YouTube)',
  orientVertical: '竖屏 9:16 (Shorts / Reels / TikTok)',
  durationLabel: '视频时长',
  durShort: '短视频',
  durShortSub: '约 40–60 秒 (5 段)',
  durMed: '中等',
  durMedSub: '约 2–4 分钟 (5 章)',
  durFull: '完整版',
  durFullSub: '约 6–10 分钟 (8 章)',
  archetypeLabel: '视觉模板',
  archAuto: '智能自动',
  archAutoSub: '按主题匹配',
  advancedOpts: '高级选项（粘贴自定义脚本或启用 Gemini API）',
  ownScriptLabel: '自定义脚本（可选 — 填写后将替代自动生成）',
  ownScriptPlaceholder: '按段落或章节粘贴您的完整脚本…',
  useGeminiScript: '通过 Gemini API 生成脚本（可选）',
  generateFullBtn: '生成完整视频',
  testCopyBtn: '仅测试标题与文案',
  recipeTitle: '当前配置摘要',
  recipeReady: '就绪',
  recipeAudioStyle: '母带风格',
  recipeWatermark: '品牌水印',
  recipeWatermarkFixed: '固定',
  recipeSending: '发布方式',
  recipePasteKeys: '配置 AI 密钥',
  recipeChangeVoice: '切换音色',
  trendsTitle: '实时热点 • 科技与 AI',
  trendsBadge: '仅科技与 AI • 自动',
  trendsSub: '实时 RSS 聚合，仅保留科技与 AI 资讯。点击“用于创作”即可填入主题。',
  trendsRefresh: '立即刷新热点',
  trendsRefreshing: '刷新中…',
  trendsSearches: '次搜索',
  trendsSource: '来源',
  trendsUseBtn: '用于创作',
  trendsEmpty: '点击“立即刷新热点”获取最新科技与 AI 资讯。',
  ocEngine: 'OpenClip 引擎',
  ocActiveLocal: '运行中（本地）',
  ocUnavailable: '不可用',
  ocBatches: '已生成批次',
  ocShortsReady: '条 9:16 短视频',
  ocFreeStorage: '可用存储空间',
  ocCleanableCache: '可清理缓存',
  ocLocalStorage: '本地存储',
  ocRenderCost: '渲染成本',
  ocCpuLocal: '100% 本地 CPU • 无第三方水印',
  ocYtTitle: '粘贴 YouTube 链接 → 自动生成 9:16 切片',
  ocYtDesc: '下载（最高 1080p / 600 MB / 90 分钟），自动提取字幕，MediaPipe 人脸追踪（无人物自动 fit_blur_16x9）并压制 Lato 动态字幕。',
  ocCleanCacheBtn: '清理缓存',
  ocCutYtBtn: '自动下载并切片 9:16',
  ocProcessing: '处理中…',
  ocCount: '切片数量',
  ocMinSec: '最短（秒）',
  ocMaxSec: '最长（秒）',
  ocCaptionStyle: '动态字幕样式',
  ocNoCaption: '不烧录字幕',
  ocRightsCheck: '我确认拥有编辑此视频的合法权利（原创、CC 或已授权）',
  ocDeleteSource: '切片完成后删除原视频（节省空间）',
  ocAiHooks: 'AI 精选爆点',
  ocLocalTitle: '或对本地已生成剧集进行切片',
  ocLocalDesc: '直接使用本地 master.mp4 与精确 SRT/VTT 字幕（无需外部下载）。',
  ocRefresh: '刷新',
  ocNoEpisode: '暂无可用剧集',
  ocAnalyzeBtn: '分析并推荐切片',
  ocAutoCutBtn: '自动切片',
  ocGeneratedCount: '已生成 9:16 短视频',
  ocGeneratedDesc: '保存在 saidas/_openclip/，附带可一键复制的 TikTok/Reels 文案。',
  ocEmptyJobs: '暂无切片批次。请在上方粘贴 YouTube 链接或选择本地视频。',
  ocDeleteBatch: '删除批次',
  ocDownloadMp4: '下载 MP4',
  ocCopyCaption: '复制文案',
  ocSecurityNote: '安全与版权：仅支持 HTTPS 直链 YouTube 视频（参考频道自动屏蔽），上限 90 分钟 / 1080p / 600 MB，可自动删除原片节省磁盘空间。',
  ocStages: {
    ocioso: '就绪', metadados: '读取视频信息…', baixando: '正在下载 YouTube 视频…',
    legenda: '正在提取字幕…', analisando: '人脸识别与爆点分析中…',
    cortando: '正在裁剪并构图 9:16…', legendando: '正在压制 Lato 动态字幕…',
    concluido: '完成！', erro: '出错',
  },
  epTitle: '剧集列表',
  epAll: '全部',
  epNoMaster: '此剧集尚未渲染 master.mp4。',
  epTabPublish: '发布',
  epTabCopy: '文案与封面',
  epTabRetention: '留存与章节',
  epTabQa: '技术质检',
  epVoiceUsed: '实际音色',
  epRenderUsed: '渲染引擎',
  epMultiPubTitle: '多平台发布（YouTube · TikTok · Instagram）',
  epDestChannel: '目标频道',
  epPrivacy: '可见性',
  epPrivPrivate: '私享',
  epPrivUnlisted: '不公开列出',
  epPrivPublic: '公开',
  epScheduleUtc: '定时 UTC（可选）',
  epConfirmReview: '我已确认内容审核无误',
  epPublishYt: '发布到 YouTube',
  epPublishTiktok: '发布到 TikTok',
  epPublishIg: '发布到 Instagram',
  epCopyTitle: '文案与封面',
  epCopyDesc: '高点击率反套路标题评分与 3 张配套封面。',
  epRefineAi: 'AI 优化文案',
  epGenCopy: '生成 6 组候选',
  epActiveTitle: '当前标题',
  epSeoDesc: 'SEO 描述',
  epSaveCopy: '保存文案',
  epRetentionTitle: '留存节奏与章节',
  epQaTitle: '技术质检（FFprobe + 响度 + 字幕 + 视觉 VL）',
  epRunQa: '重新质检',
  epVlAudit: 'AI 视觉审查 (VL)',
  epNoEpisodes: '暂无剧集。',
  cfgSubKeys: '密钥与账号',
  cfgSubVoices: '配音音色',
  cfgSubSystem: '水印与系统',
  cfgKeysTitle: '从此开始 — 2 个核心密钥',
  cfgKeysDesc: '粘贴密钥并点击保存，所有数据仅在本地加密保存。',
  cfgKeysReady: 'AI 功能已就绪',
  cfgKeysMissing: '请粘贴密钥以启用',
  cfgUseOnlineAi: '使用在线 AI 生成脚本与标题',
  cfgBudgetCap: '单次消费上限：',
  cfgSaveCap: '保存上限',
  cfgSaveActivate: '保存并启用',
  cfgTestConn: '测试连接',
  cfgRemove: '移除',
  cfgTechOpts: '技术参数（可选）',
  cfgOtherVoices: '其他专业配音引擎（可选）— ElevenLabs, Cartesia, OpenAI, Fish Audio',
  cfgConnectSocial: '连接社交平台账号（可选）— YouTube, TikTok, Instagram Reels',
  cfgVoicesTitle: '配音工作室',
  cfgVoicesDesc: '点击“试听”预览，然后点击“使用”。无密钥时可直接使用免费音色。',
  cfgAllowOnlineVoices: '允许在线配音',
  cfgSoundStyle: '母带音效：',
  cfgTierFree: '免费在线音色（免密钥）',
  cfgTierPro: '专业商业音色（需在“密钥与账号”填写）',
  cfgTierOffline: '100% 离线音色（无需联网）',
  cfgListen: '试听',
  cfgUseThis: '使用',
  cfgActive: '使用中',
  cfgPasteKeyArrow: '去填密钥 →',
  cfgWatermarkTitle: '官方固定水印',
  cfgWatermarkDesc: '所有视频均自动包含官方片头：',
  cfgWatermarkFixedPill: '固定',
  cfgWatermarkStatus: '状态',
  cfgWatermarkAlwaysOn: '始终开启',
  cfgWatermarkApplyBtn: '应用到该视频',
  cfgPreviewTitle: '官方片头预览',
  cfgPreviewDesc: '16:9 片头已在本地渲染缓存。',
  cfgPreviewBtn: '刷新预览',
  cfgGeneralTitle: '常规设置',
  cfgGeneralDesc: '安全模式可防止误操作发布或产生意外费用。',
  cfgSendMode: '发布模式',
  cfgModeDry: '测试模式（安全，不实际上传）',
  cfgModeProd: '正式模式（上传至已连接账号）',
  cfgSfx: '轻柔音效 (SFX)',
  cfgBed: '背景音乐铺底',
  cfgDailyAuto: '每日自动生产',
  cfgSaveSettings: '保存设置',
  cfgSystemdBtn: '生成 Linux 定时任务 (systemd)',
  pubBatchTitle: '批量授权与排期',
  pubBatchDesc: '参考频道已自动禁止作为上传目标。',
  pubConnectSim: '连接模拟频道',
  pubAuthorizeBatch: '批量授权（模拟）',
  pubApprovalsTitle: '审批与队列',
  pubChannelsTitle: '已连接频道与上传记录',
  ideasTitle: '实时爆款灵感与频道定位',
  ideasGen5: '生成 5 条灵感',
  ideasLiveTitle: '实时资讯 • 科技与 AI',
  ideasProduce: '去制作',
  ideasBankTitle: '灵感库',
  costsTitle: '收益模拟与盈亏平衡',
  costsViews: '变现播放量',
  costsRpm: 'RPM 千次收益',
  costsTotal: '总成本',
  costsCalc: '计算方案',
  metricsTitle: '手动数据 / YouTube Analytics v2',
  metricsSave: '保存数据',
  metricsSyncYt: '同步 YouTube Analytics',
  savedMsg: '设置已保存。',
  cacheCleanedMsg: '缓存已清理',
  langChangedMsg: '语言已切换',
};

export const I18N: Record<UiLocale, Messages> = {
  'pt-BR': PT_BR,
  'pt-PT': PT_PT,
  en: EN,
  es: ES,
  'zh-CN': ZH_CN,
  ...buildExtraLocales(EN),
};

export function formatTimeLocale(iso: string, locale: UiLocale): string {
  try {
    return new Date(iso).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  } catch {
    return iso.slice(11, 16);
  }
}
