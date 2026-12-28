import { z } from 'zod';
import { writeJsonAtomic } from './crypto.ts';
import { SCHEMAS_DIR } from './paths.ts';
import { join } from 'node:path';

export const SCHEMA_VERSION = '1.0.0';

export const EstadoProjetoEnum = z.enum([
  'rascunho',
  'pesquisa',
  'roteiro',
  'cenas',
  'render',
  'verificacao',
  'revisao',
  'autorizado',
  'envio',
  'processando',
  'agendado',
  'publicado',
  'privado',
  'nao_listado',
  'pausado',
  'cancelado',
  'bloqueado',
  'falha_recuperavel',
]);
export type EstadoProjeto = z.infer<typeof EstadoProjetoEnum>;

export const ModoOperacaoEnum = z.enum([
  'referencia_terceiros',
  'reedicao_autorizada',
  'criacao_original',
]);
export type ModoOperacao = z.infer<typeof ModoOperacaoEnum>;

export const PrivacidadeEnum = z.enum(['private', 'unlisted', 'public']);
export type Privacidade = z.infer<typeof PrivacidadeEnum>;

export const IdiomaEnum = z.enum(['pt-BR', 'pt-PT', 'en', 'es', 'zh-CN', 'fr', 'de', 'ja', 'ko', 'hi', 'it', 'ar']);
export type Idioma = z.infer<typeof IdiomaEnum>;

export const PerfilIdEnum = z.enum([
  'consumo',
  'ciencia',
  'negocios',
  'engenharia',
  'economia',
  'historia',
  'misterios',
  'microdrama',
]);
export type PerfilId = z.infer<typeof PerfilIdEnum>;

export const ConfigSchema = z.object({
  locale: IdiomaEnum.default('pt-BR'),
  timezone: z.string().min(1).default('America/Sao_Paulo'),
  currency: z.string().length(3).default('BRL'),
  renderer: z.enum(['hyperframes', 'remotion', 'ffmpeg']).default('hyperframes'),
  alternate_renderer: z.enum(['hyperframes', 'remotion', 'ffmpeg']).default('remotion'),
  finalizer: z.literal('ffmpeg').default('ffmpeg'),
  first_profile: PerfilIdEnum.default('negocios'),
  main_profile: PerfilIdEnum.default('consumo'),
  enabled_profiles: z.array(PerfilIdEnum).min(1),
  routes: z.record(z.string(), z.string()).default({}),
  mode: z.enum(['dry_run', 'production']).default('dry_run'),
  privacy: PrivacidadeEnum.default('private'),
  auto_publish: z.boolean().default(false),
  network_media_import: z.boolean().default(false),
  allowed_download_hosts: z.array(z.string()).default([]),
  allow_external_ai: z.boolean().default(false),
  paid_budget_brl: z.number().min(0).default(0),
  daily_publish_limit_per_channel: z.number().int().min(0).max(10).default(1),
  render_concurrency: z.number().int().min(1).max(2).default(1),
  shots_preview_before_master: z.number().int().min(1).max(10).default(3),
  parallel_uploads: z.number().int().min(1).max(2).default(1),
  real_credentials_in_repo: z.literal(false).default(false),
  scheduler_enabled: z.boolean().default(false),
  scheduler_window_utc: z.string().default('21:00'),
  flow_mcp_enabled: z.boolean().default(false),
  tts_engine: z.enum(["kokoro", "piper", "edge", "elevenlabs", "cartesia", "openai_tts", "fish_audio", "gemini_tts", "espeak"]).default("kokoro"),
  tts_voice: z.string().default("pt-BR-ThalitaMultilingualNeural"),
  tts_rate: z.string().default("+0%"),
  tts_pitch: z.string().default("+0Hz"),
  tts_style_instructions: z.string().default("Locutor brasileiro natural, confiante, dicção clara e ritmo ágil, sem soar robótico."),
  mastering_preset: z.enum(["natural", "documentario", "comercial"]).default("natural"),
  allow_external_tts: z.boolean().default(false),
  elevenlabs_model: z.string().default("eleven_v3"),
  elevenlabs_voice_id: z.string().default(""),
  cartesia_model: z.string().default("sonic-3.6"),
  cartesia_voice_id: z.string().default(""),
  openai_tts_model: z.string().default("gpt-4o-mini-tts"),
  fish_audio_model: z.string().default("s1"),
  fish_audio_voice_id: z.string().default(""),
  gemini_tts_model: z.string().default("gemini-2.5-flash-preview-tts"),
  sfx_enabled: z.boolean().default(true),
  ambient_bed_enabled: z.boolean().default(true),
  loudness_target_lufs: z.number().min(-24).max(-12).default(-14.5),
  ai_provider: z.enum(['open33', 'gemini', 'auto', 'offline']).default('open33'),
  open33_base_url: z.string().default('https://api.open33.tech'),
  open33_model: z.string().default('default'),
  open33_max_cost_brl_per_ep: z.number().min(0).default(1),
  gemini_model: z.string().default('gemini-2.5-flash'),
  gemini_max_cost_brl_per_ep: z.number().min(0).default(1),
  sponsor_intro_enabled: z.boolean().default(false),
  sponsor_intro_brand: z.string().default('open33.tech'),
  sponsor_intro_url: z.string().default('https://api.open33.tech'),
  sponsor_intro_headline: z.string().default('Ainda pagando dólar e IOF em API de IA?'),
  sponsor_intro_subline: z.string().default('Pix em R$ sem IOF • Claude Code, Cursor e VS Code'),
  sponsor_intro_narration: z.string().default('Ainda pagando dólar e IOF em API de IA? Na api ponto open trinta e três ponto tech você paga em reais no Pix e conecta direto no Claude Code, Cursor e VS Code. Link na descrição.'),
});
export type AppConfig = z.infer<typeof ConfigSchema>;

export const PerfilSchema = z.object({
  id: PerfilIdEnum,
  nome: z.string().min(1),
  duracao: z.string().min(1),
  estrutura: z.string().min(1),
  direcao: z.string().min(1),
  regra: z.string().min(1),
  pautas: z.array(z.string().min(1)).min(3),
  referencias: z.array(z.string()),
  publico: z.string().optional(),
  proposta_valor: z.string().optional(),
  linguagem: z.string().optional(),
  tipografia: z.string().optional(),
  paleta: z.object({
    fundo: z.string(),
    superficie: z.string(),
    primaria: z.string(),
    acento: z.string(),
    alerta: z.string(),
    texto: z.string(),
    suave: z.string(),
  }).optional(),
  locutor: z.string().optional(),
  ritmo_edicao: z.string().optional(),
  frequencia_semanal: z.number().int().min(0).optional(),
  teto_custo_centavos: z.number().int().min(0).optional(),
  canal_destino: z.string().nullable().optional(),
  orientacao: z.enum(['horizontal', 'vertical']).optional(),
});
export type Perfil = z.infer<typeof PerfilSchema>;

export const CanalReferenciaSchema = z.object({
  id: z.string().min(1),
  nome: z.string().min(1),
  url: z.string().regex(/^https:\/\/www\.youtube\.com\/channel\/UC[A-Za-z0-9_-]{22}$/),
  idioma: z.string().min(2),
  uso: z.literal('referencia_editorial'),
  download: z.literal(false),
  canal_destino: z.literal(false),
});
export type CanalReferencia = z.infer<typeof CanalReferenciaSchema>;

export const PermissoesDireitoSchema = z.object({
  aquisicao: z.boolean(),
  analise: z.boolean(),
  transformacao: z.boolean(),
  processamento_externo: z.boolean(),
  uso_comercial: z.boolean(),
  publicacao: z.boolean(),
  imagem_pessoas: z.boolean().default(false),
  audio_pessoas: z.boolean().default(false),
});

export const DireitosItemSchema = z.object({
  id: z.string().min(1),
  origem: z.string().min(1),
  titular: z.string().min(1),
  licenca: z.string().min(1),
  uso_permitido: PermissoesDireitoSchema,
  comprovante: z.string().min(1),
  exige_credito: z.boolean(),
  texto_credito: z.string().default(''),
  prazo_validade: z.string().nullable().default(null),
  restricoes_territoriais: z.array(z.string()).default([]),
  hash_sha256: z.string().regex(/^[a-f0-9]{64}$/),
  substituido_por: z.string().nullable().default(null),
  status: z.enum(['aprovado', 'somente_analise', 'bloqueado', 'substituido']).default('aprovado'),
});
export type DireitosItem = z.infer<typeof DireitosItemSchema>;

export const DireitosArquivoSchema = z.object({
  schema_version: z.string().default(SCHEMA_VERSION),
  projeto_id: z.string().min(1),
  itens: z.array(DireitosItemSchema),
  pendencias: z.array(z.string()).default([]),
});
export type DireitosArquivo = z.infer<typeof DireitosArquivoSchema>;

export const FonteSchema = z.object({
  id: z.string().min(1),
  tipo: z.enum(['primaria', 'secundaria', 'dado_interno', 'simulacao', 'calculo', 'arquivo_local', 'rss', 'csv']),
  titulo: z.string().min(1),
  url_ou_arquivo: z.string().min(1),
  data_consulta: z.string().min(1),
  data_fato: z.string().nullable().default(null),
  trecho_evidencia: z.string().min(1),
  incertezas: z.array(z.string()).default([]),
  limitacoes: z.array(z.string()).default([]),
  depende_gravacao_fisica: z.boolean().default(false),
  hash_conteudo: z.string().optional(),
  sanitizado: z.boolean().default(true),
});
export type Fonte = z.infer<typeof FonteSchema>;

export const NotaEditorialSchema = z.object({
  forca_evidencia: z.number().int().min(0).max(5),
  curiosidade: z.number().int().min(0).max(5),
  originalidade: z.number().int().min(0).max(5),
  viabilidade_visual: z.number().int().min(0).max(5),
  viabilidade_custo: z.number().int().min(0).max(5),
  justificativa: z.string().min(1),
});

export const IdeiaSchema = z.object({
  id: z.string().min(1),
  perfil: PerfilIdEnum,
  titulo: z.string().min(1),
  status_evidencia: z.enum(['verificada', 'hipotese_offline', 'requer_prova_fisica']),
  aberturas: z.tuple([z.string(), z.string(), z.string()]),
  prova_central: z.string().min(1),
  risco: z.string().min(1),
  ativos_necessarios: z.array(z.string()),
  custo_estimado_centavos: z.number().int().min(0),
  tempo_producao_min: z.number().int().min(1),
  notas: NotaEditorialSchema,
  pontuacao_editorial: z.number().int().min(0).max(100),
  direitos_ok: z.boolean(),
  seguranca_ok: z.boolean(),
  veracidade_ok: z.boolean(),
});
export type Ideia = z.infer<typeof IdeiaSchema>;

export const ReferenciaAnaliseSchema = z.object({
  schema_version: z.string().default(SCHEMA_VERSION),
  modo: ModoOperacaoEnum,
  origem: z.string().min(1),
  url_publica: z.string().nullable().default(null),
  analise_visual_disponivel: z.boolean(),
  limitacoes: z.array(z.string()),
  grau_confianca: z.enum(['alto', 'medio', 'baixo']),
  observacoes_estruturais: z.object({
    funcao_abertura: z.string(),
    cadencia_estimada: z.string(),
    tipo_transicao: z.string(),
    proporcao_fala_exemplos: z.string(),
    densidade_texto: z.string(),
    tipo_desfecho: z.string(),
  }),
  quadros_extraidos: z.array(z.object({
    tempo_s: z.number(),
    arquivo: z.string(),
    luminosidade_media: z.number().optional(),
  })).default([]),
  transcricao: z.array(z.object({
    inicio_s: z.number(),
    fim_s: z.number(),
    texto: z.string(),
  })).default([]),
  dados_nao_publicos_aviso: z.string().default('Retenção e RPM de terceiros não são dados públicos e não foram estimados.'),
  alertas_seguranca: z.array(z.string()).default([]),
  criado_em: z.string(),
});
export type ReferenciaAnalise = z.infer<typeof ReferenciaAnaliseSchema>;

export const CenaSchema = z.object({
  id: z.string().min(1),
  ordem: z.number().int().min(1),
  funcao: z.string().min(1),
  janela_estimada: z.string().optional(),
  inicio_quadros: z.number().int().min(0),
  duracao_quadros: z.number().int().min(1),
  duracao_audio_s: z.number().min(0),
  texto_falado: z.string().min(1),
  texto_tela: z.string().default(''),
  ativo: z.string().min(1),
  fonte_id: z.string().min(1),
  classificacao_numero: z.enum(['documentado', 'calculado', 'hipotetico', 'ficcao', 'nao_aplicavel']).default('hipotetico'),
  enquadramento: z.string().min(1),
  luz: z.string().min(1),
  estado_inicial: z.string().min(1),
  acao: z.string().min(1),
  estado_final: z.string().min(1),
  camera: z.string().min(1),
  continuidade: z.string().min(1),
  transicao: z.string().min(1),
  audio_arquivo: z.string().optional(),
  hash_insumo: z.string().optional(),
  simulacao_rotulo: z.boolean().default(false),
  gerada_por_ia_hipotese: z.boolean().default(false),
  visual_spec: z.record(z.string(), z.unknown()).default({}),
});
export type Cena = z.infer<typeof CenaSchema>;

export const BriefSchema = z.object({
  schema_version: z.string().default(SCHEMA_VERSION),
  id: z.string().min(1),
  perfil: PerfilIdEnum,
  idioma: IdiomaEnum.default('pt-BR'),
  moeda: z.string().default('BRL'),
  modo: ModoOperacaoEnum.default('criacao_original'),
  tipo: z.enum(['factual', 'simulacao', 'ficcao', 'tutorial']).default('simulacao'),
  rotulo: z.string().min(1),
  publicavel: z.boolean().default(false),
  canal_destino: z.string().nullable().default(null),
  titulo_principal: z.string().min(1),
  titulos_alternativos: z.array(z.string()).min(3),
  capas_conceitos: z.array(z.string()).min(3),
  pergunta_central: z.string().min(1),
  contribuicao_nova: z.string().min(1),
  publico: z.string().min(1),
  risco: z.string().min(1),
  formato: z.enum(['horizontal_16_9', 'vertical_9_16', 'hibrido']).default('hibrido'),
  aviso: z.string().default(''),
  estado: EstadoProjetoEnum.default('rascunho'),
  revisao: z.number().int().min(1).default(1),
  criado_em: z.string(),
  atualizado_em: z.string(),
  fonte_entrada: z.string().default(''),
  orcamento_centavos: z.number().int().min(0).default(0),
});
export type ProjetoBrief = z.infer<typeof BriefSchema>;

export const FlowManifestSchema = z.object({
  schema_version: z.string().default(SCHEMA_VERSION),
  projeto_id: z.string().min(1),
  modo_ativo: z.boolean().default(false),
  mcp_nao_oficial_ativo: z.literal(false).default(false),
  aviso: z.string(),
  cenas: z.array(z.object({
    cena_id: z.string().min(1),
    arquivo_esperado: z.string().min(1),
    prompt_en: z.string().min(1),
    prompt_pt: z.string().min(1),
    guia_continuidade: z.string().min(1),
    identificacao_ia_obrigatoria: z.boolean(),
    reimportado: z.boolean().default(false),
    arquivo_reimportado: z.string().nullable().default(null),
    hash_sha256: z.string().nullable().default(null),
  })),
});

export const ItemCustoSchema = z.object({
  id: z.string().min(1),
  escopo: z.enum(['cena', 'episodio', 'canal']),
  referencia_id: z.string().min(1),
  categoria: z.enum(['compra', 'prestador', 'licenca', 'locucao', 'computacao', 'horas_proprias', 'servico_api']),
  descricao: z.string().min(1),
  moeda: z.string().default('BRL'),
  estimado_centavos: z.number().int().min(0),
  reservado_centavos: z.number().int().min(0),
  realizado_centavos: z.number().int().min(0),
  externo_pago: z.boolean().default(false),
  timestamp: z.string(),
});

export const CustosArquivoSchema = z.object({
  schema_version: z.string().default(SCHEMA_VERSION),
  projeto_id: z.string().min(1),
  moeda: z.string().default('BRL'),
  teto_externo_centavos: z.number().int().min(0),
  total_estimado_centavos: z.number().int().min(0),
  total_reservado_centavos: z.number().int().min(0),
  total_realizado_centavos: z.number().int().min(0),
  total_externo_realizado_centavos: z.number().int().min(0),
  itens: z.array(ItemCustoSchema),
});

export const QaCheckSchema = z.object({
  codigo: z.string().min(1),
  nivel: z.enum(['erro', 'aviso', 'info']),
  passou: z.boolean(),
  mensagem: z.string().min(1),
  evidencia: z.string().optional(),
  falso_positivo_possivel: z.boolean().default(false),
});

export const QaArquivoSchema = z.object({
  schema_version: z.string().default(SCHEMA_VERSION),
  projeto_id: z.string().min(1),
  aprovado_objetivo: z.boolean(),
  impede_envio: z.boolean(),
  executado_em: z.string(),
  motor_render_efetivo: z.string(),
  motor_tts_efetivo: z.string(),
  ffprobe_master: z.record(z.string(), z.unknown()),
  ffprobe_vertical: z.record(z.string(), z.unknown()).nullable(),
  loudness_lufs: z.number().nullable(),
  true_peak_dbtp: z.number().nullable(),
  checks: z.array(QaCheckSchema),
});

export const YoutubePackageSchema = z.object({
  schema_version: z.string().default(SCHEMA_VERSION),
  projeto_id: z.string().min(1),
  publicavel: z.boolean(),
  titulo: z.string().min(1).max(100),
  descricao: z.string().min(1).max(5000),
  tags: z.array(z.string()),
  categoria_id: z.string().default('27'),
  idioma_padrao: z.string().default('pt-BR'),
  capitulos: z.array(z.object({ tempo: z.string(), titulo: z.string() })),
  creditos: z.array(z.string()),
  divulgacao_comercial: z.boolean().default(false),
  publico_infantil: z.boolean().default(false),
  conteudo_sintetico_realista: z.boolean().default(false),
  notificar_inscritos: z.boolean().default(false),
  privacidade: PrivacidadeEnum.default('private'),
  publish_at_utc: z.string().nullable().default(null),
  publish_at_brt: z.string().nullable().default(null),
  canal_destino_id: z.string().nullable().default(null),
  capas_opcoes: z.array(z.string()),
  capa_selecionada: z.string(),
  texto_acessibilidade: z.string(),
  aviso_teste_ab: z.string().default('Teste A/B real depende do YouTube Studio; três miniaturas originais exportadas prontas.'),
});

export const ReciboSchema = z.object({
  schema_version: z.string().default(SCHEMA_VERSION),
  projeto_id: z.string().min(1),
  revisao: z.number().int().min(1),
  simulado: z.boolean(),
  dry_run: z.boolean(),
  status_final: z.string(),
  canal_destino_id: z.string().nullable(),
  video_remoto_id: z.string().nullable(),
  privacidade_aplicada: PrivacidadeEnum,
  publish_at_utc: z.string().nullable(),
  hash_master_sha256: z.string().nullable(),
  hash_vertical_sha256: z.string().nullable(),
  hash_capa_sha256: z.string().nullable(),
  hash_legenda_sha256: z.string().nullable(),
  gastos_externos_centavos: z.number().int().min(0),
  etapas_concluidas: z.array(z.string()),
  aviso: z.string(),
  emitido_em: z.string(),
});

export const LojaPilotoSchema = z.object({
  id: z.string().min(1),
  perfil: PerfilIdEnum,
  tipo: z.literal('simulacao'),
  rotulo: z.string().min(1),
  publicavel: z.literal(false),
  duracao_alvo_segundos: z.number().int().min(30),
  moeda: z.literal('BRL'),
  unidades: z.number().int().positive(),
  preco_centavos: z.number().int().positive(),
  custos_centavos: z.object({
    mercadoria: z.number().int().min(0),
    tarifas: z.number().int().min(0),
    frete: z.number().int().min(0),
    embalagem: z.number().int().min(0),
    fixos: z.number().int().min(0),
    anuncios: z.number().int().min(0),
  }),
  checagem: z.object({
    receita_centavos: z.number().int(),
    antes_anuncios_centavos: z.number().int(),
    resultado_centavos: z.number().int(),
    limite_anuncios_pedido_centavos: z.number().int(),
  }),
  titulo: z.string().min(1),
  aviso: z.string().min(1),
  cenas: z.array(z.object({
    janela: z.string().min(1),
    locucao: z.string().min(1),
    visual: z.string().min(1),
  })).min(1),
});

export function exportJsonSchemas(): void {
  const map: Record<string, z.ZodType> = {
    config: ConfigSchema,
    perfil: PerfilSchema,
    canal_referencia: CanalReferenciaSchema,
    brief: BriefSchema,
    fonte: FonteSchema,
    direitos: DireitosArquivoSchema,
    cena: CenaSchema,
    flow_manifest: FlowManifestSchema,
    custos: CustosArquivoSchema,
    qa: QaArquivoSchema,
    youtube: YoutubePackageSchema,
    recibo: ReciboSchema,
    referencia: ReferenciaAnaliseSchema,
    ideia: IdeiaSchema,
  };
  for (const [name, schema] of Object.entries(map)) {
    const jsonSchema = z.toJSONSchema(schema, { io: 'input' });
    writeJsonAtomic(join(SCHEMAS_DIR, `${name}.schema.json`), jsonSchema);
  }
}
