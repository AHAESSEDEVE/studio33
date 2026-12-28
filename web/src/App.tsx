import React, { useEffect, useState } from 'react';
import {
  IconBulb, IconChart, IconCheck, IconFilm, IconKey, IconMic,
  IconPlus, IconRefresh, IconScissors, IconSend, IconSliders, IconSparkles,
} from './components/Icons';
import { ConfigView, type ConfigSubTab } from './components/ConfigView';
import { EpisodesView } from './components/EpisodesView';
import { OpenClipView } from './components/OpenClipView';
import { CinemaAgentsView } from './components/CinemaAgentsView';
import { formatTimeLocale, I18N, isRtlLocale, LOCALE_OPTIONS, normalizeLocale, type UiLocale } from './i18n';
import type { BootstrapData, ProjectItem } from './types';

type TabKey = 'estudio' | 'episodios' | 'openclip' | 'cinema' | 'publicacao' | 'ideias' | 'custos' | 'config';

function getCsrf(boot: BootstrapData | null): string {
  return boot?.csrfToken || document.querySelector('meta[name="estudio-csrf"]')?.getAttribute('content') || '';
}

export const App: React.FC = () => {
  const [tab, setTab] = useState<TabKey>('estudio');
  const [cfgSubTab, setCfgSubTab] = useState<ConfigSubTab>('apis');
  const [locale, setLocale] = useState<UiLocale>(() => {
    try { return normalizeLocale(window.localStorage.getItem('estudio_locale') || 'pt-BR'); } catch { return 'pt-BR'; }
  });
  const [data, setData] = useState<BootstrapData | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [toast, setToast] = useState<{ msg: string; err?: boolean } | null>(null);
  const [loading, setLoading] = useState(false);
  const [mediaVersion, setMediaVersion] = useState(Date.now());

  // Studio composer
  const [smartTema, setSmartTema] = useState('');
  const [smartPerfil, setSmartPerfil] = useState('negocios');
  const [smartArq, setSmartArq] = useState('auto');
  const [smartOrientacao, setSmartOrientacao] = useState<'horizontal' | 'vertical'>('horizontal');
  const [smartDuracao, setSmartDuracao] = useState<'curto' | 'medio' | 'completo'>('completo');
  const [smartScript, setSmartScript] = useState('');
  const [smartUseGemini, setSmartUseGemini] = useState(false);

  // Voice + mastering + APIs + Ad state
  const [selVoiceId, setSelVoiceId] = useState('pt-BR-ThalitaMultilingualNeural');
  const [cfgTtsRate, setCfgTtsRate] = useState('+0%');
  const [cfgTtsPitch, setCfgTtsPitch] = useState('+0Hz');
  const [cfgStyleInstr, setCfgStyleInstr] = useState('Locutor brasileiro natural, confiante, dicção clara e ritmo ágil, sem soar robótico.');
  const [cfgMastering, setCfgMastering] = useState<'natural' | 'documentario' | 'comercial'>('natural');
  const [cfgBudget, setCfgBudget] = useState(0);
  const [cfgSfx, setCfgSfx] = useState(true);
  const [cfgBed, setCfgBed] = useState(true);
  const [cfgAllowExtTts, setCfgAllowExtTts] = useState(true);
  const [cfgLufs, setCfgLufs] = useState(-14.5);
  const [cfgAllowAi, setCfgAllowAi] = useState(false);
  const [cfgAiProvider, setCfgAiProvider] = useState<'open33' | 'gemini' | 'auto' | 'offline'>('open33');
  const [cfgO33Base, setCfgO33Base] = useState('https://api.open33.tech');
  const [cfgO33Model, setCfgO33Model] = useState('default');
  const [cfgGeminiModel, setCfgGeminiModel] = useState('gemini-2.5-flash');
  const [cfgGeminiMaxBrl, setCfgGeminiMaxBrl] = useState(1);
  const [cfgMode, setCfgMode] = useState<'dry_run' | 'production'>('dry_run');
  const [cfgScheduler, setCfgScheduler] = useState(false);
  const [elModel, setElModel] = useState('eleven_v3');
  const [elVoiceId, setElVoiceId] = useState('');
  const [ctModel, setCtModel] = useState('sonic-3.6');
  const [ctVoiceId, setCtVoiceId] = useState('');
  const [oaModel, setOaModel] = useState('gpt-4o-mini-tts');
  const [faModel, setFaModel] = useState('s1');
  const [faVoiceId, setFaVoiceId] = useState('');
  const [gmTtsModel, setGmTtsModel] = useState('gemini-2.5-flash-preview-tts');

  const [adBrand, setAdBrand] = useState('open33.tech');
  const [adUrl, setAdUrl] = useState('https://api.open33.tech');

  // Publish / Ideas / Costs state
  const [oneClickCanal, setOneClickCanal] = useState('UC_MEU_CANAL_SIMULADO_01');
  const [oneClickPriv, setOneClickPriv] = useState<'private' | 'unlisted' | 'public'>('private');
  const [oneClickUtc, setOneClickUtc] = useState('');
  const [oneClickOk, setOneClickOk] = useState(true);

  const [ideiaPerfil, setIdeiaPerfil] = useState('negocios');
  const [viralUseGemini, setViralUseGemini] = useState(false);
  const [viralBusy, setViralBusy] = useState(false);
  const [pubProjId, setPubProjId] = useState('');
  const [pubCanal, setPubCanal] = useState('UC_MEU_CANAL_SIMULADO_01');
  const [pubPrivacidade, setPubPrivacidade] = useState<'private' | 'unlisted' | 'public'>('private');
  const [pubDataUtc, setPubDataUtc] = useState('');
  const [pubConsent, setPubConsent] = useState(false);

  const [cenViews, setCenViews] = useState(10000);
  const [cenRpm, setCenRpm] = useState(0);
  const [cenCustos, setCenCustos] = useState(200);
  const [cenRes, setCenRes] = useState<{ receitaAnunciosEstimadaBrl: number; resultadoAntesImpostosBrl: number; avisoPontoEquilibrio: string } | null>(null);
  const [metJanela, setMetJanela] = useState<'48h' | '7d' | '28d'>('7d');
  const [metViews, setMetViews] = useState('');
  const [metCtr, setMetCtr] = useState('');
  const [metRet, setMetRet] = useState('');

  async function refresh() {
    const res = await fetch('/api/bootstrap');
    const json = (await res.json()) as BootstrapData;
    setData(json);
    const chosenId = selectedProjectId && json.projects.some((p) => p.id === selectedProjectId)
      ? selectedProjectId
      : json.projects.find((p) => p.id === 'doc-loja-79k')?.id || json.projects[0]?.id || '';
    if (chosenId) setSelectedProjectId(chosenId);
    if (!pubProjId && chosenId) setPubProjId(chosenId);

    const c = json.config;
    if (c.locale) {
      const serverLoc = normalizeLocale(c.locale);
      setLocale(serverLoc);
      try { window.localStorage.setItem('estudio_locale', serverLoc); } catch { /* ignore */ }
      document.documentElement.lang = serverLoc;
    }
    setSelVoiceId(String(c.tts_voice || 'pt-BR-ThalitaMultilingualNeural'));
    setCfgTtsRate(String(c.tts_rate || '+0%'));
    setCfgTtsPitch(String(c.tts_pitch || '+0Hz'));
    setCfgStyleInstr(String(c.tts_style_instructions || 'Locutor brasileiro natural, confiante, dicção clara e ritmo ágil, sem soar robótico.'));
    setCfgMastering((c.mastering_preset === 'documentario' || c.mastering_preset === 'comercial') ? c.mastering_preset : 'natural');
    setElModel(String(c.elevenlabs_model || 'eleven_v3'));
    setElVoiceId(String(c.elevenlabs_voice_id || ''));
    setCtModel(String(c.cartesia_model || 'sonic-3.6'));
    setCtVoiceId(String(c.cartesia_voice_id || ''));
    setOaModel(String(c.openai_tts_model || 'gpt-4o-mini-tts'));
    setFaModel(String(c.fish_audio_model || 's1'));
    setFaVoiceId(String(c.fish_audio_voice_id || ''));
    setGmTtsModel(String(c.gemini_tts_model || 'gemini-2.5-flash-preview-tts'));
    setCfgBudget(Number(c.paid_budget_brl ?? 0));
    setCfgSfx(c.sfx_enabled !== false);
    setCfgBed(c.ambient_bed_enabled !== false);
    setCfgAllowExtTts(Boolean(c.allow_external_tts));
    setCfgLufs(Number(c.loudness_target_lufs ?? -14.5));
    setCfgAllowAi(Boolean(c.allow_external_ai));
    setCfgAiProvider((c.ai_provider === 'gemini' || c.ai_provider === 'auto' || c.ai_provider === 'offline') ? c.ai_provider : 'open33');
    setCfgO33Base(String(c.open33_base_url || 'https://api.open33.tech'));
    setCfgO33Model(String(c.open33_model || 'default'));
    setCfgGeminiModel(String(c.gemini_model || 'gemini-2.5-flash'));
    setCfgGeminiMaxBrl(Number(c.gemini_max_cost_brl_per_ep ?? 1));
    setCfgMode(c.mode === 'production' ? 'production' : 'dry_run');
    setCfgScheduler(Boolean(c.scheduler_enabled));
    setAdBrand(String(c.sponsor_intro_brand || 'open33.tech'));
    setAdUrl(String(c.sponsor_intro_url || 'https://api.open33.tech'));
  }

  useEffect(() => { refresh().catch((e) => setToast({ msg: String(e), err: true })); }, []);
  useEffect(() => {
    if (!data?.renderStatus?.running) return;
    const id = window.setInterval(() => { refresh().catch(() => {}); }, 3000);
    return () => window.clearInterval(id);
  }, [data?.renderStatus?.running]);
  useEffect(() => {
    const id = window.setInterval(async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const res = await fetch('/api/virais/ultimas');
        if (!res.ok) return;
        const j = await res.json();
        if (j?.ok && Array.isArray(j.ideias)) {
          setData((prev) => (prev ? { ...prev, viralIdeas: j.ideias, viralMeta: j.meta || prev.viralMeta } : prev));
        }
      } catch { /* silent background poll */ }
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  async function postJson(path: string, body: Record<string, unknown>) {
    setLoading(true);
    try {
      const res = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Estudio-Token': getCsrf(data) },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) {
        setToast({ msg: json.error || json.motivo || 'Operação bloqueada', err: true });
        return json;
      }
      await refresh();
      return json;
    } catch (e) {
      setToast({ msg: String(e), err: true });
      return null;
    } finally {
      setLoading(false);
    }
  }

  async function gerarEpisodioInteligente() {
    if (!smartTema.trim() && smartScript.trim().length < 80) {
      setToast({ msg: 'Escreva um tema (ou cole um roteiro) para gerar.', err: true });
      return;
    }
    if (smartDuracao === 'curto') {
      const r = await postJson('/api/estudio/gerar-tudo', {
        tema: smartTema.trim(), perfil: smartPerfil, arquetipo: smartArq,
        orientacao: smartPerfil === 'microdrama' ? 'vertical' : smartOrientacao, voice: selVoiceId,
      });
      if (r?.ok) { setSelectedProjectId(r.id); setMediaVersion(Date.now()); setTab('episodios'); setToast({ msg: `Vídeo criado: ${r.id} (${r.lufs ?? '—'} LUFS).` }); }
      return;
    }
    const r = await postJson('/api/estudio/gerar-completo', {
      tema: smartTema.trim(), perfil: smartPerfil, duracao: smartDuracao, arquetipo: smartArq,
      voice: selVoiceId, scriptPasted: smartScript.trim() || undefined, useGemini: smartUseGemini,
    });
    if (r?.ok) setToast({ msg: `Produção ${smartDuracao} iniciada (${r.id}).` });
  }

  async function publicarEmUmClique(proj: ProjectItem, overrideTitle?: string, overrideDesc?: string) {
    const r = await postJson('/api/publicar/um-clique', {
      projectId: proj.id, canalDestinoId: oneClickCanal, privacidade: oneClickPriv,
      publishAtUtc: oneClickUtc || null,
      titulo: overrideTitle || proj.youtube?.titulo || proj.titulo,
      descricao: overrideDesc || proj.youtube?.descricao || '',
      consentimentoExpresso: oneClickOk, executarReal: false,
    });
    if (r?.ok) setToast({ msg: `Publicação registrada (${r.status}).` });
  }

  async function changeLocale(next: UiLocale) {
    setLocale(next);
    document.documentElement.lang = next;
    document.documentElement.dir = isRtlLocale(next) ? 'rtl' : 'ltr';
    try { window.localStorage.setItem('estudio_locale', next); } catch { /* ignore */ }
    setToast({ msg: `${I18N[next].langChangedMsg}: ${LOCALE_OPTIONS.find((l) => l.code === next)?.label || next}` });
    try {
      await fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Estudio-Token': getCsrf(data) },
        body: JSON.stringify({ locale: next }),
      });
    } catch { /* ignore transient error */ }
  }

  const t = I18N[locale];

  if (!data) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#8b8b96', fontSize: 14 }}>
        {t.loading}
      </div>
    );
  }

  const pageMeta: Record<TabKey, string> = {
    estudio: t.tabEstudio,
    episodios: t.tabEpisodios,
    openclip: t.tabOpenClipTop,
    cinema: t.tabCinemaAgents,
    publicacao: t.tabPublicacao,
    ideias: t.tabIdeias,
    custos: t.tabCustos,
    config: t.tabConfig,
  };

  const activeVoiceName = data.vozes.find((v) => v.id === selVoiceId)?.nome || selVoiceId;
  const openConfig = (sub: ConfigSubTab) => { setCfgSubTab(sub); setTab('config'); };
  const readyCount = data.projects.filter((p) => p.qa?.aprovado_objetivo).length;
  const totalExtBrl = (data.projects.reduce((acc, p) => acc + (p.custos?.total_externo_realizado_centavos || 0), 0) / 100).toFixed(2).replace('.', ',');
  const aiLabel = data.aiProviderActive === 'open33' ? 'Open33 VL' : data.aiProviderActive === 'gemini' ? 'Gemini' : 'Offline';
  const keysSavedCount = (data.open33Status?.configured ? 1 : 0) + (data.geminiStatus?.configured ? 1 : 0);
  const modeHuman = cfgMode === 'production' ? t.modeReal : t.modeTest;
  const freeDiskGb = data.diskStatus?.freeGb ?? data.diskStatus?.ssdFreeGb ?? 0;
  const lowDisk = Boolean(data.diskStatus?.lowSpace ?? data.diskStatus?.ssdLow);
  const diskVisible = Boolean(data.diskStatus && data.diskStatus.available !== false);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-row">
          <div className="brand-mark">33</div>
          <div>
            <div className="brand-name">Estúdio 33</div>
            <div className="brand-sub">{t.brandSub}</div>
          </div>
        </div>

        <div className="nav-group">
          <div className="nav-label">{t.navProduction}</div>
          <button className={`nav-item ${tab === 'estudio' ? 'active' : ''}`} onClick={() => setTab('estudio')}>
            <IconSparkles size={17} /> {t.tabEstudio}
          </button>
          <button className={`nav-item ${tab === 'episodios' ? 'active' : ''}`} onClick={() => setTab('episodios')}>
            <IconFilm size={17} /> {t.tabEpisodios}
            <span className="nav-badge">{data.projects.length}</span>
          </button>
          <button className={`nav-item ${tab === 'openclip' ? 'active' : ''}`} onClick={() => setTab('openclip')}>
            <IconScissors size={17} /> {t.tabOpenClip}
            {data.openclipJobs && data.openclipJobs.length > 0 && (
              <span className="nav-badge">{data.openclipJobs.reduce((a, j) => a + j.clips.length, 0)}</span>
            )}
          </button>
          <button className={`nav-item ${tab === 'cinema' ? 'active' : ''}`} onClick={() => setTab('cinema')}>
            <IconSparkles size={17} /> {t.tabCinemaAgents}
            {data.agentScenes && data.agentScenes.length > 0 && (
              <span className="nav-badge">{data.agentScenes.length}</span>
            )}
          </button>
          <button className={`nav-item ${tab === 'publicacao' ? 'active' : ''}`} onClick={() => setTab('publicacao')}>
            <IconSend size={17} /> {t.tabPublicacao}
          </button>
          <button className={`nav-item ${tab === 'ideias' ? 'active' : ''}`} onClick={() => setTab('ideias')}>
            <IconBulb size={17} /> {t.tabIdeias}
          </button>
        </div>

        <div className="nav-group">
          <div className="nav-label">{t.navConfig}</div>
          <button className={`nav-item ${tab === 'config' && cfgSubTab === 'apis' ? 'active' : ''}`} onClick={() => openConfig('apis')}>
            <IconKey size={17} /> {t.tabKeys}
            <span className="nav-badge" style={{ color: keysSavedCount > 0 ? '#2ee59d' : '#f6d58f' }}>{keysSavedCount}/2</span>
          </button>
          <button className={`nav-item ${tab === 'custos' ? 'active' : ''}`} onClick={() => setTab('custos')}>
            <IconChart size={17} /> {t.tabCustos}
          </button>
          <button className={`nav-item ${tab === 'config' && cfgSubTab !== 'apis' ? 'active' : ''}`} onClick={() => openConfig('vozes')}>
            <IconSliders size={17} /> {t.tabConfig}
          </button>
        </div>

        <div className="sys-card">
          <div className="sys-row"><span>{t.sysActiveVoice}</span><span className="sys-val" title={activeVoiceName}>{activeVoiceName}</span></div>
          <div className="sys-row"><span>{t.sysWatermark}</span><span className="sys-val" style={{ color: '#e8b85a' }}>{adBrand}</span></div>
          <div className="sys-row"><span>{t.sysAiKeys}</span><span className="sys-val" style={{ color: keysSavedCount > 0 ? '#2ee59d' : '#e8b85a' }}>{keysSavedCount}/2</span></div>
          {diskVisible && (
            <div className="sys-row">
              <span>{t.sysFreeSpace}</span>
              <span className="sys-val" style={{ color: lowDisk ? '#e8b85a' : '#2ee59d' }}>
                {freeDiskGb} GB
              </span>
            </div>
          )}
          <div className="sys-row"><span>{t.sysMode}</span><span className="sys-val" style={{ color: cfgMode === 'production' ? '#2ee59d' : '#e8b85a' }}>{modeHuman}</span></div>
        </div>
      </aside>

      <div className="content">
        <header className="topbar">
          <div className="topbar-title">
            <h1>{pageMeta[tab]}</h1>
            <span className="pill green"><span className="dot green" />{readyCount} {t.readyCount}</span>
          </div>
          <div className="topbar-chips">
            <select
              className="lang-select"
              aria-label={t.languageLabel}
              value={locale}
              onChange={(e) => void changeLocale(normalizeLocale(e.target.value))}
            >
              {LOCALE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>{opt.label}</option>
              ))}
            </select>
            <button className="chip-btn" onClick={() => openConfig('apis')}>
              <span className={`dot ${keysSavedCount > 0 ? 'green' : 'amber'}`} />
              <IconKey size={13} /> {t.keysBtn} ({keysSavedCount}/2)
            </button>
            <button className="chip-btn" onClick={() => openConfig('vozes')}><IconMic size={13} /> {activeVoiceName}</button>
            <span className="pill ad" title={t.watermarkTitle}>● {adBrand}</span>
            <button className="btn primary sm" onClick={() => setTab('estudio')}><IconPlus size={14} /> {t.newVideo}</button>
          </div>
        </header>

        <main className="page">
          {data.renderStatus?.running && (
            <div className="banner live">
              <IconRefresh size={15} />
              <strong>{t.rendering} {data.renderStatus.projectId}</strong> — {data.renderStatus.etapa.replace(/_/g, ' ')}
              {data.renderStatus.capitulosTotal > 0 ? ` (${data.renderStatus.capituloAtual}/${data.renderStatus.capitulosTotal})` : ''}
            </div>
          )}

          {tab === 'estudio' && (
            <div>
              {keysSavedCount < 2 && (
                <div className="panel" style={{ marginBottom: 16, borderColor: 'rgba(232,184,90,0.48)', background: 'linear-gradient(90deg, rgba(232,184,90,0.10), rgba(255,91,55,0.07))' }}>
                  <div className="row-between" style={{ gap: 14, flexWrap: 'wrap' }}>
                    <div style={{ flex: '1 1 420px' }}>
                      <div style={{ fontSize: 14.5, fontWeight: 800, color: '#f6d58f', marginBottom: 6 }}>
                        {t.onboardingTitle} ({keysSavedCount}/2)
                      </div>
                      <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                        <span className={`pill ${data.open33Status?.configured ? 'green' : 'amber'}`}>
                          {data.open33Status?.configured ? '✓' : '1.'} Open33.tech API (AI Brain)
                        </span>
                        <span className={`pill ${data.geminiStatus?.configured ? 'green' : 'amber'}`}>
                          {data.geminiStatus?.configured ? '✓' : '2.'} Gemini API (Voice + AI Backup)
                        </span>
                      </div>
                      <div className="muted" style={{ color: '#cfc9bc', fontSize: 12 }}>
                        {t.onboardingBody1} · {t.onboardingBody2} · {t.onboardingBody3}
                      </div>
                    </div>
                    <div className="row" style={{ flexWrap: 'wrap' }}>
                      <a className="btn sm" href="https://open33.tech" target="_blank" rel="noopener noreferrer">open33.tech ↗</a>
                      <button className="btn emerald sm" onClick={() => openConfig('apis')}><IconKey size={13} /> {t.pasteKeyBtn}</button>
                      <button className="btn sm" onClick={() => openConfig('vozes')}><IconMic size={13} /> {t.chooseVoiceBtn}</button>
                    </div>
                  </div>
                </div>
              )}

              <div className="kpi-grid">
                <div className="kpi-tile"><div className="kpi-label">{t.kpiReady}</div><div className="kpi-num" style={{ color: '#2ee59d' }}>{readyCount}</div></div>
                <div className="kpi-tile"><div className="kpi-label">{t.kpiAiBrain}</div><div className="kpi-num" style={{ fontSize: 16, paddingTop: 6 }}>{aiLabel}</div></div>
                <div className="kpi-tile"><div className="kpi-label">{t.kpiKeys}</div><div className="kpi-num" style={{ fontSize: 18, paddingTop: 4, color: keysSavedCount > 0 ? '#2ee59d' : '#e8b85a' }}>{keysSavedCount}/2</div></div>
                <div className="kpi-tile"><div className="kpi-label">{t.kpiExtSpend}</div><div className="kpi-num" style={{ color: '#2ee59d' }}>R$ {totalExtBrl}</div></div>
              </div>

              <div className="studio-grid">
                <div className="composer-hero">
                  <div className="panel-head">
                    <div>
                      <h2 style={{ fontSize: 19 }}>{t.composerTitle}</h2>
                      <p>{t.composerSub} {adBrand}.</p>
                    </div>
                  </div>

                  <div className="field" style={{ marginBottom: 14 }}>
                    <label>{t.topicLabel}</label>
                    <input
                      className="composer-input"
                      value={smartTema}
                      onChange={(e) => setSmartTema(e.target.value)}
                      placeholder={t.topicPlaceholder}
                    />
                  </div>

                  <div className="form-grid" style={{ marginBottom: 14 }}>
                    <div className="field">
                      <label>{t.profileLabel}</label>
                      <select value={smartPerfil} onChange={(e) => setSmartPerfil(e.target.value)}>
                        {data.perfis.map((pf) => <option key={pf.id} value={pf.id}>{pf.nome}</option>)}
                      </select>
                    </div>
                    <div className="field">
                      <label>{t.orientationLabel}</label>
                      <select value={smartOrientacao} onChange={(e) => setSmartOrientacao(e.target.value as 'horizontal' | 'vertical')}>
                        <option value="horizontal">{t.orientHorizontal}</option>
                        <option value="vertical">{t.orientVertical}</option>
                      </select>
                    </div>
                  </div>

                  <div className="field" style={{ marginBottom: 14 }}>
                    <label>{t.durationLabel}</label>
                    <div className="dur-pills">
                      <button type="button" className={`dur-btn ${smartDuracao === 'curto' ? 'active' : ''}`} onClick={() => setSmartDuracao('curto')}><strong>{t.durShort}</strong><small>{t.durShortSub}</small></button>
                      <button type="button" className={`dur-btn ${smartDuracao === 'medio' ? 'active' : ''}`} onClick={() => setSmartDuracao('medio')}><strong>{t.durMed}</strong><small>{t.durMedSub}</small></button>
                      <button type="button" className={`dur-btn ${smartDuracao === 'completo' ? 'active' : ''}`} onClick={() => setSmartDuracao('completo')}><strong>{t.durFull}</strong><small>{t.durFullSub}</small></button>
                    </div>
                  </div>

                  <div className="field" style={{ marginBottom: 14 }}>
                    <label>{t.archetypeLabel}</label>
                    <div className="arch-grid">
                      <button type="button" className={`arch-card ${smartArq === 'auto' ? 'active' : ''}`} onClick={() => setSmartArq('auto')}>
                        <div className="arch-swatch" style={{ background: 'linear-gradient(90deg,#ff5b37,#e8b85a,#2ee59d)' }} />
                        <strong>{t.archAuto}</strong><small>{t.archAutoSub}</small>
                      </button>
                      {data.arquetipos.map((a) => (
                        <button key={a.id} type="button" className={`arch-card ${smartArq === a.id ? 'active' : ''}`} onClick={() => setSmartArq(a.id)}>
                          <div className="arch-swatch" style={{ background: `linear-gradient(90deg,${a.paleta.primaria},${a.paleta.acento})` }} />
                          <strong>{a.nome}</strong><small>{a.intervalo_beat_s}s/beat</small>
                        </button>
                      ))}
                    </div>
                  </div>

                  <details style={{ marginBottom: 16 }}>
                    <summary className="muted" style={{ cursor: 'pointer', fontWeight: 600 }}>{t.advancedOpts}</summary>
                    <div className="field" style={{ marginTop: 10 }}>
                      <label>{t.ownScriptLabel}</label>
                      <textarea rows={4} value={smartScript} onChange={(e) => setSmartScript(e.target.value)} placeholder={t.ownScriptPlaceholder} />
                    </div>
                    <label className="switch" style={{ marginTop: 10 }}>
                      <input type="checkbox" checked={smartUseGemini} onChange={(e) => setSmartUseGemini(e.target.checked)} />
                      <span className="switch-track" /> {t.useGeminiScript}
                    </label>
                  </details>

                  <div className="row">
                    <button className="btn primary lg" disabled={loading || data.renderStatus?.running} onClick={() => gerarEpisodioInteligente()}>
                      <IconSparkles size={16} /> {t.generateFullBtn}
                    </button>
                    <button className="btn" disabled={loading || !smartTema.trim()} onClick={async () => {
                      const r = await postJson('/api/copywriting/gerar', { tema: smartTema, perfil: smartPerfil, arquetipo: smartArq });
                      const cw = r?.copywriting;
                      if (r?.ok && cw) setToast({ msg: `${cw.titulos_opcoes[0]?.score_ctr}/100: ${cw.titulo_recomendado}` });
                    }}>
                      {t.testCopyBtn}
                    </button>
                  </div>
                </div>

                <div className="panel recipe-card">
                  <div className="panel-head"><h2>{t.recipeTitle}</h2><span className="pill green">{t.recipeReady}</span></div>
                  <div className="recipe-line"><span className="muted">{t.kpiAiBrain}</span><strong>{aiLabel}</strong></div>
                  <div className="recipe-line"><span className="muted">{t.sysActiveVoice}</span><strong>{activeVoiceName}</strong></div>
                  <div className="recipe-line"><span className="muted">{t.recipeAudioStyle}</span><code>{cfgMastering}</code></div>
                  <div className="recipe-line"><span className="muted">{t.recipeWatermark}</span><span className="pill ad">{t.recipeWatermarkFixed} · {adBrand}</span></div>
                  <div className="recipe-line"><span className="muted">{t.recipeSending}</span><span className="pill amber">{modeHuman}</span></div>
                  <div className="row" style={{ marginTop: 14 }}>
                    <button className="btn sm emerald block" onClick={() => openConfig('apis')}><IconKey size={13} /> {t.recipePasteKeys}</button>
                    <button className="btn sm block" onClick={() => openConfig('vozes')}><IconMic size={13} /> {t.recipeChangeVoice}</button>
                  </div>
                </div>
              </div>

              <div className="panel" style={{ marginTop: 18 }}>
                <div className="row-between" style={{ marginBottom: 12, flexWrap: 'wrap', gap: 10 }}>
                  <div>
                    <div className="row" style={{ gap: 8, marginBottom: 4 }}>
                      <h2 style={{ fontSize: 15, margin: 0 }}>{t.trendsTitle}</h2>
                      <span className="pill green" style={{ fontSize: 10.5 }}>
                        ● {t.trendsBadge} {data.viralMeta?.autoRefreshMin ?? 15} min
                        {data.viralMeta?.ultimaAtualizacao
                          ? ` • ${formatTimeLocale(data.viralMeta.ultimaAtualizacao, locale)}`
                          : ''}
                      </span>
                    </div>
                    <p className="muted">{t.trendsSub}</p>
                  </div>
                  <button
                    className="btn primary sm"
                    disabled={loading || viralBusy}
                    onClick={async () => {
                      setViralBusy(true);
                      try {
                        const r = await postJson('/api/virais/gerar', { perfil: 'engenharia', quantidade: 6, apenasTecIa: true, usarGemini: viralUseGemini && cfgAllowAi });
                        if (r?.ok) {
                          setToast({ msg: `${r.ideias.length} (${r.total_analisadas})` });
                        }
                      } finally { setViralBusy(false); }
                    }}
                  >
                    <IconSparkles size={13} /> {viralBusy ? t.trendsRefreshing : t.trendsRefresh}
                  </button>
                </div>
                {(data.viralIdeas && data.viralIdeas.length > 0) ? (
                  <div className="voice-grid">
                    {data.viralIdeas.slice(0, 6).map((v) => (
                      <div key={v.id} className="voice-card" style={{ gap: 8 }}>
                        <div className="row-between">
                          <span className="pill green">{v.score_viral}/100</span>
                          {v.trafego_estimado
                            ? <span className="pill amber">{v.trafego_estimado} {t.trendsSearches}</span>
                            : <span className="pill">{v.fonte_nome}</span>}
                        </div>
                        <div style={{ fontSize: 13.5, fontWeight: 750, lineHeight: 1.3 }}>{v.titulo}</div>
                        <div className="muted" style={{ fontSize: 11.5 }}>{v.motivo_viral}</div>
                        <div className="row" style={{ marginTop: 'auto', justifyContent: 'space-between' }}>
                          <a className="muted" href={v.fonte_url} target="_blank" rel="noopener noreferrer" style={{ fontSize: 11, textDecoration: 'underline' }}>{t.trendsSource} ↗</a>
                          <button
                            className="btn sm emerald"
                            onClick={() => {
                              setSmartTema(v.titulo);
                              setSmartPerfil(v.perfil);
                              setSmartArq(v.arquetipo_sugerido || 'auto');
                              setToast({ msg: v.titulo });
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                          >
                            {t.trendsUseBtn}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="muted">{t.trendsEmpty}</div>
                )}
              </div>
            </div>
          )}

          {tab === 'openclip' && (
            <OpenClipView
              data={data}
              loading={loading}
              postJson={postJson}
              setToast={setToast}
              refresh={refresh}
              t={t}
            />
          )}

          {tab === 'cinema' && (
            <CinemaAgentsView
              data={data}
              loading={loading}
              postJson={postJson}
              setToast={setToast}
              refresh={refresh}
              locale={locale}
              t={t}
            />
          )}

          {tab === 'episodios' && (
            <EpisodesView
              data={data}
              selectedProjectId={selectedProjectId}
              setSelectedProjectId={setSelectedProjectId}
              mediaVersion={mediaVersion}
              loading={loading}
              postJson={postJson}
              setToast={setToast}
              oneClickCanal={oneClickCanal} setOneClickCanal={setOneClickCanal}
              oneClickPriv={oneClickPriv} setOneClickPriv={setOneClickPriv}
              oneClickUtc={oneClickUtc} setOneClickUtc={setOneClickUtc}
              oneClickOk={oneClickOk} setOneClickOk={setOneClickOk}
              publicarEmUmClique={publicarEmUmClique}
              t={t}
            />
          )}

          {tab === 'publicacao' && (
            <div>
              <div className="panel">
                <div className="panel-head">
                  <div><h2>{t.pubBatchTitle}</h2><p>{t.pubBatchDesc}</p></div>
                  <button className="btn primary sm" disabled={loading} onClick={() => postJson('/api/canal/simular', { channelId: pubCanal }).then((r) => r?.ok && setToast({ msg: t.savedMsg }))}>
                    {t.pubConnectSim}
                  </button>
                </div>
                <div className="form-grid" style={{ marginBottom: 12 }}>
                  <div className="field"><label>{t.epTitle}</label>
                    <select value={pubProjId} onChange={(e) => setPubProjId(e.target.value)} aria-label={t.epTitle}>
                      {data.projects.map((p) => <option key={p.id} value={p.id}>{p.id} — {p.titulo.slice(0, 36)}</option>)}
                    </select>
                  </div>
                  <div className="field"><label>{t.epDestChannel}</label><input value={pubCanal} onChange={(e) => setPubCanal(e.target.value)} /></div>
                  <div className="field"><label>{t.epPrivacy}</label>
                    <select value={pubPrivacidade} onChange={(e) => setPubPrivacidade(e.target.value as 'private' | 'unlisted' | 'public')}>
                      <option value="private">{t.epPrivPrivate}</option><option value="unlisted">{t.epPrivUnlisted}</option><option value="public">{t.epPrivPublic}</option>
                    </select>
                  </div>
                  <div className="field"><label>{t.epScheduleUtc}</label><input value={pubDataUtc} onChange={(e) => setPubDataUtc(e.target.value)} placeholder="2027-01-15T21:00:00Z" /></div>
                </div>
                <div className="row-between">
                  <label className="switch"><input type="checkbox" checked={pubConsent} onChange={(e) => setPubConsent(e.target.checked)} /><span className="switch-track" />{t.epConfirmReview}</label>
                  <button className="btn emerald" disabled={loading} onClick={() => postJson('/api/autorizar-lote', { projectId: pubProjId, canalDestinoId: pubCanal, privacidade: pubPrivacidade, publishAtUtc: pubDataUtc || null, consentimentoExpresso: pubConsent }).then((r) => r?.ok && setToast({ msg: t.savedMsg }))}>
                    {t.pubAuthorizeBatch}
                  </button>
                </div>
              </div>

              <div className="panel">
                <div className="panel-head"><h2>{t.pubApprovalsTitle} ({data.approvals.length})</h2></div>
                <table>
                  <thead><tr><th>Episódio</th><th>Canal</th><th>Privacidade</th><th>Status</th><th>Ações</th></tr></thead>
                  <tbody>
                    {data.approvals.map((a) => (
                      <tr key={a.id}>
                        <td><code>{a.project_id}</code></td><td className="muted">{a.canal_destino_id}</td><td>{a.privacidade}</td>
                        <td><span className={`pill ${a.status === 'aprovada' ? 'green' : 'amber'}`}>{a.status}</span></td>
                        <td className="row">
                          {a.status === 'aprovada' && (
                            <>
                              <button className="btn sm primary" onClick={() => postJson('/api/executar-fila', { approvalId: a.id }).then((r) => r?.ok && setToast({ msg: 'Fila executada.' }))}>Executar fila</button>
                              <button className="btn sm danger" onClick={() => postJson('/api/aprovar/revogar', { approvalId: a.id }).then((r) => r?.ok && setToast({ msg: 'Revogado.' }))}>Revogar</button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="panel" style={{ marginTop: 16 }}>
                <div className="panel-head"><h2>{t.pubChannelsTitle} ({data.channels.length} / {data.uploads.length})</h2></div>
                <table>
                  <thead><tr><th>Canal / Envio</th><th>Origem</th><th>Status</th></tr></thead>
                  <tbody>
                    {data.channels.map((ch) => (
                      <tr key={ch.id}><td><strong>{ch.nome}</strong><div className="muted" style={{ fontSize: 11 }}>{ch.id}</div></td><td><code>{ch.origem}</code></td><td><span className={`pill ${ch.revogado_em ? 'red' : 'green'}`}>{ch.revogado_em ? 'Revogado' : 'Ativo'}</span></td></tr>
                    ))}
                    {data.uploads.slice(0, 10).map((u) => (
                      <tr key={u.id}><td><code>{u.project_id}</code> → {u.video_remoto_id || '—'}</td><td>{u.simulado ? 'Simulado' : 'Real API'}</td><td><span className="pill">{u.estado}</span></td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'ideias' && (
            <div>
              <div className="panel" style={{ marginBottom: 16 }}>
                <div className="row-between">
                  <div>
                    <h2>{t.ideasTitle}</h2>
                    <p className="muted">{data.perfis.length} · {data.referencias.length}</p>
                  </div>
                  <div className="row">
                    <select value={ideiaPerfil} onChange={(e) => setIdeiaPerfil(e.target.value)} aria-label={t.profileLabel}>
                      {data.perfis.map((pf) => <option key={pf.id} value={pf.id}>{pf.nome}</option>)}
                    </select>
                    {cfgAllowAi && (
                      <label className="switch"><input type="checkbox" checked={viralUseGemini} onChange={(e) => setViralUseGemini(e.target.checked)} /><span className="switch-track" />Gemini</label>
                    )}
                    <button
                      className="btn emerald"
                      disabled={loading || viralBusy}
                      onClick={async () => {
                        setViralBusy(true);
                        try {
                          const r = await postJson('/api/virais/gerar', { perfil: 'engenharia', quantidade: 8, apenasTecIa: true, usarGemini: viralUseGemini && cfgAllowAi });
                          if (r?.ok) setToast({ msg: `${r.ideias.length}` });
                        } finally { setViralBusy(false); }
                      }}
                    >
                      <IconSparkles size={14} /> {viralBusy ? t.trendsRefreshing : t.trendsRefresh}
                    </button>
                    <button className="btn primary" disabled={loading} onClick={() => postJson('/api/ideias', { perfil: ideiaPerfil, quantidade: 5 }).then((r) => r?.ok && setToast({ msg: t.savedMsg }))}>
                      {t.ideasGen5}
                    </button>
                  </div>
                </div>
              </div>

              {data.viralIdeas && data.viralIdeas.length > 0 && (
                <div className="panel" style={{ marginBottom: 16 }}>
                  <div className="panel-head">
                    <div>
                      <h2>{t.ideasLiveTitle} ({data.viralIdeas.length})</h2>
                      <p>{t.trendsBadge} {data.viralMeta?.autoRefreshMin ?? 15} min</p>
                    </div>
                  </div>
                  <table>
                    <thead><tr><th>Score</th><th>{t.trendsSource}</th><th>{t.profileLabel}</th><th></th></tr></thead>
                    <tbody>
                      {data.viralIdeas.map((v) => (
                        <tr key={v.id}>
                          <td><span className="pill green">{v.score_viral}/100</span></td>
                          <td>
                            <strong>{v.titulo}</strong>
                            <div className="muted" style={{ fontSize: 11.5 }}>{v.motivo_viral} • <a href={v.fonte_url} target="_blank" rel="noopener noreferrer" style={{ color: '#e8b85a' }}>{v.fonte_nome} ↗</a></div>
                            {v.aberturas?.[0] && <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>“{v.aberturas[0]}”</div>}
                          </td>
                          <td><span className="pill">{v.perfil}</span><div className="muted" style={{ fontSize: 11, marginTop: 4 }}>{v.arquetipo_sugerido}</div></td>
                          <td>
                            <button className="btn sm emerald" onClick={() => { setSmartTema(v.titulo); setSmartPerfil(v.perfil); setSmartArq(v.arquetipo_sugerido || 'auto'); setTab('estudio'); setToast({ msg: v.titulo }); }}>
                              {t.ideasProduce}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="panel">
                <div className="panel-head"><h2>{t.ideasBankTitle} ({data.ideas.length})</h2></div>
                <table>
                  <thead><tr><th>Score</th><th>Título</th><th>Perfil</th><th>Evidência</th></tr></thead>
                  <tbody>
                    {data.ideas.slice(0, 15).map((i) => (
                      <tr key={i.id}>
                        <td><span className="pill green">{i.pontuacao_editorial}/100</span></td>
                        <td><strong>{i.titulo}</strong><div className="muted" style={{ fontSize: 11.5 }}>{i.prova_central}</div></td>
                        <td>{i.perfil}</td>
                        <td><span className="pill">{i.status_evidencia}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'custos' && (
            <div>
              <div className="panel">
                <div className="panel-head"><h2>{t.costsTitle}</h2></div>
                <div className="form-grid" style={{ marginBottom: 12 }}>
                  <div className="field"><label>{t.costsViews}</label><input type="number" value={cenViews} onChange={(e) => setCenViews(Number(e.target.value))} /></div>
                  <div className="field"><label>{t.costsRpm}</label><input type="number" value={cenRpm} onChange={(e) => setCenRpm(Number(e.target.value))} /></div>
                  <div className="field"><label>{t.costsTotal}</label><input type="number" value={cenCustos} onChange={(e) => setCenCustos(Number(e.target.value))} /></div>
                </div>
                <button className="btn primary" onClick={() => postJson('/api/cenario-receita', { views: cenViews, rpm: cenRpm, custos: cenCustos }).then((r) => r && setCenRes(r))}>
                  {t.costsCalc}
                </button>
                {cenRes && (
                  <div className="banner" style={{ marginTop: 14 }}>
                    <span><strong>R$ {cenRes.receitaAnunciosEstimadaBrl}</strong> • <strong>R$ {cenRes.resultadoAntesImpostosBrl}</strong> — {cenRes.avisoPontoEquilibrio}</span>
                  </div>
                )}
              </div>

              <div className="panel">
                <div className="panel-head"><h2>{t.metricsTitle}</h2></div>
                <div className="form-grid" style={{ marginBottom: 12 }}>
                  <div className="field"><label>Window</label><select value={metJanela} onChange={(e) => setMetJanela(e.target.value as '48h' | '7d' | '28d')}><option value="48h">48h</option><option value="7d">7d</option><option value="28d">28d</option></select></div>
                  <div className="field"><label>Views</label><input value={metViews} onChange={(e) => setMetViews(e.target.value)} /></div>
                  <div className="field"><label>CTR (%)</label><input value={metCtr} onChange={(e) => setMetCtr(e.target.value)} /></div>
                  <div className="field"><label>Retention (%)</label><input value={metRet} onChange={(e) => setMetRet(e.target.value)} /></div>
                </div>
                <div className="row">
                  <button className="btn sm" onClick={() => postJson('/api/metricas', { janela: metJanela, views: metViews, ctrPct: metCtr, retencaoMediaPct: metRet }).then((r) => r?.ok && setToast({ msg: t.savedMsg }))}>{t.metricsSave}</button>
                  <button className="btn sm primary" disabled={loading} onClick={() => postJson('/api/youtube/analytics/sync', { canalId: oneClickCanal }).then((r) => r?.ok && setToast({ msg: t.savedMsg }))}>{t.metricsSyncYt}</button>
                </div>
                {data.metrics.itens.length > 0 && (
                  <table style={{ marginTop: 14 }}>
                    <thead><tr><th>Janela</th><th>Fonte</th><th>Views</th><th>CTR</th><th>Retenção</th></tr></thead>
                    <tbody>
                      {data.metrics.itens.slice(0, 12).map((m) => (
                        <tr key={m.id}><td><code>{m.janela}</code></td><td className="muted">{m.fonte}</td><td>{m.views ?? '—'}</td><td>{m.ctr_pct ?? '—'}</td><td>{m.retencao_media_pct ?? '—'}</td></tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {tab === 'config' && (
            <ConfigView
              data={data} loading={loading} postJson={postJson} setToast={setToast} setMediaVersion={setMediaVersion}
              activeSubTab={cfgSubTab} setActiveSubTab={setCfgSubTab}
              selVoiceId={selVoiceId} setSelVoiceId={setSelVoiceId}
              cfgTtsRate={cfgTtsRate} setCfgTtsRate={setCfgTtsRate}
              cfgTtsPitch={cfgTtsPitch} setCfgTtsPitch={setCfgTtsPitch}
              cfgStyleInstr={cfgStyleInstr} setCfgStyleInstr={setCfgStyleInstr}
              cfgMastering={cfgMastering} setCfgMastering={setCfgMastering}
              cfgBudget={cfgBudget} setCfgBudget={setCfgBudget}
              cfgSfx={cfgSfx} setCfgSfx={setCfgSfx}
              cfgBed={cfgBed} setCfgBed={setCfgBed}
              cfgAllowExtTts={cfgAllowExtTts} setCfgAllowExtTts={setCfgAllowExtTts}
              cfgLufs={cfgLufs} setCfgLufs={setCfgLufs}
              cfgAllowAi={cfgAllowAi} setCfgAllowAi={setCfgAllowAi}
              cfgAiProvider={cfgAiProvider} setCfgAiProvider={setCfgAiProvider}
              cfgO33Base={cfgO33Base} setCfgO33Base={setCfgO33Base}
              cfgO33Model={cfgO33Model} setCfgO33Model={setCfgO33Model}
              cfgGeminiModel={cfgGeminiModel} setCfgGeminiModel={setCfgGeminiModel}
              cfgGeminiMaxBrl={cfgGeminiMaxBrl} setCfgGeminiMaxBrl={setCfgGeminiMaxBrl}
              cfgMode={cfgMode} setCfgMode={setCfgMode}
              cfgScheduler={cfgScheduler} setCfgScheduler={setCfgScheduler}
              elModel={elModel} setElModel={setElModel}
              elVoiceId={elVoiceId} setElVoiceId={setElVoiceId}
              ctModel={ctModel} setCtModel={setCtModel}
              ctVoiceId={ctVoiceId} setCtVoiceId={setCtVoiceId}
              oaModel={oaModel} setOaModel={setOaModel}
              faModel={faModel} setFaModel={setFaModel}
              faVoiceId={faVoiceId} setFaVoiceId={setFaVoiceId}
              gmTtsModel={gmTtsModel} setGmTtsModel={setGmTtsModel}
              adBrand={adBrand}
              adUrl={adUrl}
              locale={locale}
              onChangeLocale={changeLocale}
              t={t}
            />
          )}
        </main>
      </div>

      {toast && (
        <div className={`toast ${toast.err ? 'err' : ''}`} role="status">
          <IconCheck size={16} />
          <span style={{ flex: 1 }}>{toast.msg}</span>
          <button className="btn ghost sm" onClick={() => setToast(null)} style={{ padding: '2px 6px' }}>×</button>
        </div>
      )}
    </div>
  );
};
