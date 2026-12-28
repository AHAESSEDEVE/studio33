export interface VoiceItem {
  id: string;
  nome: string;
  descricao_curta: string;
  engine: 'kokoro' | 'piper' | 'edge' | 'elevenlabs' | 'cartesia' | 'openai_tts' | 'fish_audio' | 'gemini_tts' | 'espeak';
  tier: 'estudio_api' | 'neural_gratis' | 'offline_local' | 'contingencia';
  idioma: string;
  genero: string;
  offline: boolean;
  licenca: string;
  qualidade: string;
  recomendada?: boolean;
  disponivel: boolean;
}

export interface ArchetypeItem {
  id: string; nome: string; inspiracao_estrutural: string; descricao: string;
  melhores_perfis: string[]; voz_recomendada: string; intervalo_beat_s: number;
  paleta: { fundo: string; primaria: string; acento: string; alerta: string };
}

export interface TitleOption {
  id: string; formula: string; texto: string; caracteres: number; score_ctr: number;
  breakdown: { clareza: number; curiosidade: number; especificidade: number; anti_cliche: number };
  alertas: string[]; thumb_par: string;
}

export interface CopyPkg {
  tema_limpo: string; perfil: string; arquetipo_id: string; titulo_recomendado: string;
  titulos_opcoes: TitleOption[]; capas_textos: string[]; descricao_gancho: string;
  descricao_completa: string; comentario_fixado: string; tags: string[];
  ganchos_falados: string[]; lint_score: number; lint_alertas: string[]; criterios_copy: string[];
}

export interface RetencaoPkg {
  score: number; hook_s: number; media_beat_s: number;
  checklist: Array<{ item: string; ok: boolean; nota: string }>;
  beats: Array<{ id: string; papel: string; rotulo: string; tempo_alvo: string; metrica_visual: string; sfx: string; descricao_curta: string }>;
}

export interface ProjectItem {
  id: string; perfil: string; titulo: string; estado: string; revisao: number;
  publicavel: number; tipo: string; modo: string; updated_at: string;
  hasMaster: boolean; hasVertical: boolean; hasAudio: boolean; hasVtt: boolean; hasContato: boolean;
  capas: string[];
  qa: {
    aprovado_objetivo: boolean; impede_envio: boolean; motor_render_efetivo: string; motor_tts_efetivo: string;
    loudness_lufs: number | null; true_peak_dbtp: number | null;
    checks: Array<{ codigo: string; nivel: string; passou: boolean; mensagem: string }>;
  } | null;
  recibo: { simulado: boolean; status_final: string; aviso: string } | null;
  youtube: { titulo: string; descricao: string; tags?: string[]; capa_selecionada?: string; capitulos: Array<{ tempo: string; titulo: string }>; divulgacao_comercial?: boolean } | null;
  copywriting?: CopyPkg | null;
  retencao?: RetencaoPkg | null;
  sponsorIntro?: { applied: boolean; brand: string; url: string; durationSec: number } | null;
  custos: {
    total_estimado_centavos: number; total_reservado_centavos: number; total_realizado_centavos: number;
    total_externo_realizado_centavos: number; teto_externo_centavos: number;
    itens: Array<{ id: string; categoria: string; descricao: string; estimado_centavos: number; realizado_centavos: number; externo_pago: boolean }>;
  };
}

export interface BootstrapData {
  csrfToken: string; globalPaused: boolean; config: Record<string, unknown>;
  oauthStatus: {
    clientIdConfigured: boolean; clientSecretConfigured: boolean; ready?: boolean;
    source?: string; backend?: string; productionMode: boolean;
    flow?: { status: string; authUrl: string | null; channelId: string | null; channelName: string | null; erro: string | null };
  };
  geminiStatus: { configured: boolean; source: string; enabled: boolean; allowExternalAi: boolean; model: string; backend: string };
  open33Status?: {
    configured: boolean; source: string; enabled: boolean; allowExternalAi: boolean;
    baseUrl: string; model: string; capacidades: string[]; notaTts: string; backend: string;
  };
  aiProviderActive?: 'open33' | 'gemini' | 'offline';
  elevenlabsStatus: { configured: boolean; source: string; enabled: boolean; model: string; voiceId: string; backend: string };
  ttsProvidersStatus?: {
    backend: string;
    elevenlabs: { configured: boolean; enabled: boolean; model: string; voiceId: string };
    cartesia: { configured: boolean; enabled: boolean; model: string; voiceId: string };
    openai: { configured: boolean; enabled: boolean; model: string };
    fish: { configured: boolean; enabled: boolean; model: string; voiceId: string };
    gemini: { configured: boolean; enabled: boolean; model: string };
  };
  socialStatus: {
    tiktok: { configured: boolean; canRefresh: boolean; backend: string; notaAuditoria: string };
    instagram: { configured: boolean; userIdConfigured: boolean; tokenConfigured: boolean; graphVersion: string; backend: string; notaVideoUrl: string };
  };
  renderStatus: { running: boolean; projectId: string | null; etapa: string; capituloAtual: number; capitulosTotal: number; ultimoErro: string | null };
  arquetipos: ArchetypeItem[];
  vozes: VoiceItem[];
  perfis: Array<{ id: string; nome: string; duracao: string; estrutura: string; direcao: string; regra: string; pautas: string[]; referencias: string[]; orientacao?: string }>;
  referencias: Array<{ id: string; nome: string; url: string; idioma: string }>;
  projects: ProjectItem[];
  jobs: Array<{ id: string; project_id: string; kind: string; status: string; attempts: number; max_attempts: number; last_error: string | null }>;
  approvals: Array<{ id: string; project_id: string; canal_destino_id: string; privacidade: string; publish_at_utc: string | null; status: string; hash_master: string; motivo_revogacao: string | null }>;
  uploads: Array<{ id: string; project_id: string; canal_destino_id: string; simulado: number; estado: string; video_remoto_id: string | null; publish_at_brt: string | null; ultimo_erro: string | null }>;
  channels: Array<{ id: string; nome: string; origem: string; confirmado: number; revogado_em: string | null }>;
  rights: Array<{ id: string; origem: string; titular: string; licenca: string; status: string; uso_permitido: Record<string, boolean> }>;
  ideas: Array<{ id: string; perfil: string; titulo: string; status_evidencia: string; pontuacao_editorial: number; prova_central: string; custo_estimado_centavos: number; aberturas: string[] }>;
  viralIdeas?: Array<{
    id: string; perfil: string; titulo: string; titulo_original_fonte: string;
    fonte_nome: string; fonte_url: string; publicado_em: string;
    origem_coleta: 'tendencia_real_br' | 'offline_fallback';
    trafego_estimado: string | null; em_alta_agora: boolean;
    arquetipo_sugerido: string; score_viral: number;
    aberturas: string[]; prova_central: string; motivo_viral: string;
    usou_gemini: boolean;
  }>;
  viralMeta?: {
    nicho: 'tec_ia' | 'geral';
    autoRefreshMin: number;
    ultimaAtualizacao: string | null;
    fontes: string[];
    refreshing: boolean;
  };
  openclipStatus?: {
    installed: boolean;
    mediapipeVersion: string | null;
    ytdlp?: string | null;
    models: { blaze_face_short_range: boolean; face_landmarker: boolean };
    captionStyles: Array<{ id: string; name: string; animation: string }>;
    running: boolean;
    runningEpisodeId: string | null;
    lastError: string | null;
  };
  openclipProgress?: {
    running: boolean;
    jobId: string | null;
    source: 'episode' | 'youtube' | null;
    target: string | null;
    stage: string;
    percent: number;
    message: string;
    startedAt: string | null;
    finishedAt: string | null;
    lastError: string | null;
  };
  diskStatus?: {
    available?: boolean;
    freeGb?: number;
    totalGb?: number;
    lowSpace?: boolean;
    ssdFreeGb: number;
    ssdTotalGb: number;
    ssdLow: boolean;
    cacheTempMb: number;
    cacheUvMb: number;
    cacheNpmMb: number;
  };
  openclipJobs?: Array<{
    job_id: string;
    episode_id: string;
    source_type?: 'episode' | 'youtube';
    source_url?: string | null;
    source_channel?: string | null;
    source_title?: string | null;
    transcript_source?: string;
    created_at: string;
    source_duration_sec: number;
    source_dimensions: string;
    layout: { mode?: string; confidence?: number; face_count?: number };
    caption_style: string;
    clips: Array<{
      index: number; filename: string; url: string;
      start_time: number; end_time: number; duration: number; size_bytes: number;
      title: string; reason: string; viral_score: number; face_count: number;
      layout_mode: string; captioned: boolean; caption_style: string;
      caption_warning?: string | null;
      social_caption_tiktok?: string;
      social_caption_instagram?: string;
    }>;
  }>;
  metrics: {
    totalRegistros: number; lacunaAviso: string;
    coorteMediana: { amostra: number; medianaViews: number | null; aviso: string };
    itens: Array<{ id: string; project_id: string | null; janela: string; fonte: string; views: number | null; ctr_pct: number | null; retencao_media_pct: number | null; coletado_em: string }>;
  };
  audit: Array<{ id: number; ator: string; acao: string; detalhes_json: string; created_at: string }>;
  cinemaStatus?: {
    presetCount: number;
    engines: Array<{ id: string; name: string; ready: boolean; costLabel: string; gpuRequired: boolean; baseUrl?: string; workflowFamily?: string }>;
    higgsfield: { configured: boolean; source: string; backend: string; baseUrl: string; webhookSecretConfigured: boolean; maxConcurrencyDefault: number };
    comfyui: { enabled: boolean; baseUrl: string; workflowFamily: string };
  };
  cameraPresets?: Array<{
    id: string; name: string; category: string; lensMm: number; aperture: string; intensity: string; promptModifier: string;
  }>;
  castElements?: Array<{
    id: string; kind: string; name: string; description: string; visual_style: string; seed: number; consent_confirmed: boolean; spec_hash: string; updated_at: string;
  }>;
  agentScenes?: Array<{
    id: string; title: string; orientation: string; duration_sec: number; camera_preset: string; status: string; active_version: number; preview_url: string | null; updated_at: string;
    versions: Array<{ version: number; sha256: string; author: string; audit: { passed: boolean; score: number; bytes: number; findings: Array<{ severity: string; rule: string; message: string }> } }>;
  }>;
  apiKeys?: Array<{
    id: string; label: string; prefix: string; scopes: string[]; created_at: string; last_used_at: string | null; revoked_at: string | null;
  }>;
}
