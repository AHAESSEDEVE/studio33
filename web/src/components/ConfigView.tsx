import React, { useEffect, useState } from 'react';
import { IconCheck, IconKey, IconMegaphone, IconMic, IconPlay, IconRefresh, IconShield, IconSliders } from './Icons';
import { LOCALE_OPTIONS, normalizeLocale, type Messages, type UiLocale } from '../i18n';
import type { BootstrapData, VoiceItem } from '../types';

export type ConfigSubTab = 'vozes' | 'apis' | 'sistema';

interface Props {
  data: BootstrapData;
  loading: boolean;
  postJson: (path: string, body: Record<string, unknown>) => Promise<any>;
  setToast: (t: { msg: string; err?: boolean } | null) => void;
  setMediaVersion: (n: number) => void;
  activeSubTab: ConfigSubTab;
  setActiveSubTab: (s: ConfigSubTab) => void;
  selVoiceId: string;
  setSelVoiceId: (id: string) => void;
  cfgTtsRate: string; setCfgTtsRate: (s: string) => void;
  cfgTtsPitch: string; setCfgTtsPitch: (s: string) => void;
  cfgStyleInstr: string; setCfgStyleInstr: (s: string) => void;
  cfgMastering: 'natural' | 'documentario' | 'comercial'; setCfgMastering: (m: 'natural' | 'documentario' | 'comercial') => void;
  cfgBudget: number; setCfgBudget: (n: number) => void;
  cfgSfx: boolean; setCfgSfx: (b: boolean) => void;
  cfgBed: boolean; setCfgBed: (b: boolean) => void;
  cfgAllowExtTts: boolean; setCfgAllowExtTts: (b: boolean) => void;
  cfgLufs: number; setCfgLufs: (n: number) => void;
  cfgAllowAi: boolean; setCfgAllowAi: (b: boolean) => void;
  cfgAiProvider: 'open33' | 'gemini' | 'auto' | 'offline'; setCfgAiProvider: (p: 'open33' | 'gemini' | 'auto' | 'offline') => void;
  cfgO33Base: string; setCfgO33Base: (s: string) => void;
  cfgO33Model: string; setCfgO33Model: (s: string) => void;
  cfgGeminiModel: string; setCfgGeminiModel: (s: string) => void;
  cfgGeminiMaxBrl: number; setCfgGeminiMaxBrl: (n: number) => void;
  cfgMode: 'dry_run' | 'production'; setCfgMode: (m: 'dry_run' | 'production') => void;
  cfgScheduler: boolean; setCfgScheduler: (b: boolean) => void;
  elModel: string; setElModel: (s: string) => void;
  elVoiceId: string; setElVoiceId: (s: string) => void;
  ctModel: string; setCtModel: (s: string) => void;
  ctVoiceId: string; setCtVoiceId: (s: string) => void;
  oaModel: string; setOaModel: (s: string) => void;
  faModel: string; setFaModel: (s: string) => void;
  faVoiceId: string; setFaVoiceId: (s: string) => void;
  gmTtsModel: string; setGmTtsModel: (s: string) => void;
  adBrand: string;
  adUrl: string;
  locale: UiLocale;
  onChangeLocale: (next: UiLocale) => Promise<void>;
  t: Messages;
}

export const ConfigView: React.FC<Props> = (p) => {
  const sub = p.activeSubTab;
  const setSub = p.setActiveSubTab;
  const [auditionUrl, setAuditionUrl] = useState<string | null>(null);
  const [auditionLabel, setAuditionLabel] = useState('');
  const [applyVoiceProjId, setApplyVoiceProjId] = useState(p.data.projects.find((x) => x.hasMaster)?.id || '');
  const [adPreviewUrl, setAdPreviewUrl] = useState<string | null>('/media/_bumpers/open33-intro-horizontal.mp4');
  const [adTargetProjId, setAdTargetProjId] = useState(p.data.projects.find((x) => x.hasMaster)?.id || '');
  const [systemdText, setSystemdText] = useState<string | null>(null);

  // Inputs locais (nunca ficam persistidos no frontend após salvar)
  const [elKey, setElKey] = useState('');
  const [ctKey, setCtKey] = useState('');
  const [oaKey, setOaKey] = useState('');
  const [faKey, setFaKey] = useState('');
  const [gmKey, setGmKey] = useState('');
  const [o33Key, setO33Key] = useState('');
  const [o33Models, setO33Models] = useState<Array<{ id: string }>>([]);
  const [ytCid, setYtCid] = useState('');
  const [ytSec, setYtSec] = useState('');
  const [ttTok, setTtTok] = useState('');
  const [ttRef, setTtRef] = useState('');
  const [ttKey, setTtKey] = useState('');
  const [ttSec, setTtSec] = useState('');
  const [igUid, setIgUid] = useState('');
  const [igTok, setIgTok] = useState('');
  const [elVoices, setElVoices] = useState<Array<{ voice_id: string; name: string; category: string }>>([]);

  useEffect(() => {
    const firstMaster = p.data.projects.find((x) => x.hasMaster)?.id || '';
    if (!applyVoiceProjId && firstMaster) setApplyVoiceProjId(firstMaster);
    if (!adTargetProjId && firstMaster) setAdTargetProjId(firstMaster);
  }, [p.data.projects.length]);

  const selectedVoiceObj = p.data.vozes.find((v) => v.id === p.selVoiceId) || p.data.vozes[0];
  const ps = p.data.ttsProvidersStatus;
  const o33Ready = Boolean(p.data.open33Status?.configured);
  const gmReady = Boolean(p.data.geminiStatus?.configured);

  const saveAllConfig = (overrides: Record<string, unknown> = {}) =>
    p.postJson('/api/config', {
      tts_engine: selectedVoiceObj?.engine || 'edge',
      tts_voice: p.selVoiceId,
      tts_rate: p.cfgTtsRate,
      tts_pitch: p.cfgTtsPitch,
      tts_style_instructions: p.cfgStyleInstr,
      mastering_preset: p.cfgMastering,
      elevenlabs_model: p.elModel,
      elevenlabs_voice_id: p.elVoiceId.trim(),
      cartesia_model: p.ctModel,
      cartesia_voice_id: p.ctVoiceId.trim(),
      openai_tts_model: p.oaModel,
      fish_audio_model: p.faModel,
      fish_audio_voice_id: p.faVoiceId.trim(),
      gemini_tts_model: p.gmTtsModel.trim() || 'gemini-2.5-flash-preview-tts',
      paid_budget_brl: p.cfgBudget,
      sfx_enabled: p.cfgSfx,
      ambient_bed_enabled: p.cfgBed,
      allow_external_tts: p.cfgAllowExtTts,
      allow_external_ai: p.cfgAllowAi,
      ai_provider: p.cfgAiProvider,
      open33_base_url: p.cfgO33Base.trim() || 'https://api.open33.tech',
      open33_model: p.cfgO33Model.trim() || 'default',
      gemini_model: p.cfgGeminiModel,
      gemini_max_cost_brl_per_ep: p.cfgGeminiMaxBrl,
      mode: p.cfgMode,
      scheduler_enabled: p.cfgScheduler,
      loudness_target_lufs: p.cfgLufs,
      ...overrides,
    });

  const renderVoiceCard = (v: VoiceItem) => {
    const isSel = p.selVoiceId === v.id;
    const avatarCls = v.tier === 'estudio_api' ? 'api' : v.tier === 'neural_gratis' ? 'free' : 'local';
    const initials = v.nome.split(/[\s·]/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('');
    return (
      <div key={`${v.engine}:${v.id}`} className={`voice-card ${isSel ? 'selected' : ''}`}>
        <div className="row-between" style={{ alignItems: 'flex-start' }}>
          <div className="row" style={{ gap: 10 }}>
            <div className={`voice-avatar ${avatarCls}`}>{initials || 'AI'}</div>
            <div>
              <div style={{ fontSize: 13.5, fontWeight: 700, lineHeight: 1.2 }}>{v.nome}</div>
              <div className="muted" style={{ fontSize: 11.5 }}>{v.genero === 'F' ? 'Feminina' : v.genero === 'M' ? 'Masculina' : 'Flexível'}</div>
            </div>
          </div>
          {v.recomendada && <span className="pill green">TOP</span>}
        </div>
        <div className="muted" style={{ fontSize: 12, lineHeight: 1.38, minHeight: 34 }}>{v.descricao_curta}</div>
        <div className="row" style={{ justifyContent: 'space-between', marginTop: 'auto' }}>
          <button
            className="btn sm"
            disabled={p.loading || !v.disponivel}
            onClick={async () => {
              const r = await p.postJson('/api/voz/testar', { engine: v.engine, voice: v.id, rate: p.cfgTtsRate, pitch: p.cfgTtsPitch });
              if (r?.ok) {
                setAuditionUrl(`${r.audioUrl}?v=${Date.now()}`);
                setAuditionLabel(`${v.nome} (${r.durationSec.toFixed(1)}s)`);
                p.setToast({ msg: `Amostra pronta: ${v.nome}.` });
              }
            }}
          >
            <IconPlay size={12} /> {p.t.cfgListen}
          </button>
          <button
            className={`btn sm ${isSel ? 'emerald' : ''}`}
            disabled={p.loading || (!v.disponivel && v.offline)}
            onClick={async () => {
              if (!v.disponivel && !v.offline) {
                setSub('apis');
                p.setToast({ msg: p.t.cfgKeysMissing });
                return;
              }
              p.setSelVoiceId(v.id);
              const r = await saveAllConfig({ tts_engine: v.engine, tts_voice: v.id });
              if (r?.ok) p.setToast({ msg: `${v.nome}` });
            }}
          >
            {isSel ? <><IconCheck size={13} /> {p.t.cfgActive}</> : v.disponivel ? p.t.cfgUseThis : p.t.cfgPasteKeyArrow}
          </button>
        </div>
      </div>
    );
  };

  const apiVoices = p.data.vozes.filter((v) => v.tier === 'estudio_api');
  const freeVoices = p.data.vozes.filter((v) => v.tier === 'neural_gratis');
  const localVoices = p.data.vozes.filter((v) => v.tier === 'offline_local' || v.tier === 'contingencia');

  return (
    <div>
      <div className="seg-bar">
        <button className={`seg-btn ${sub === 'apis' ? 'active' : ''}`} onClick={() => setSub('apis')}>
          <IconKey size={15} /> {p.t.cfgSubKeys}
          <span className={`pill ${(o33Ready || gmReady) ? 'green' : 'amber'}`} style={{ marginLeft: 4 }}>
            {(o33Ready ? 1 : 0) + (gmReady ? 1 : 0)}/2
          </span>
        </button>
        <button className={`seg-btn ${sub === 'vozes' ? 'active' : ''}`} onClick={() => setSub('vozes')}><IconMic size={15} /> {p.t.cfgSubVoices}</button>
        <button className={`seg-btn ${sub === 'sistema' ? 'active' : ''}`} onClick={() => setSub('sistema')}><IconSliders size={15} /> {p.t.cfgSubSystem}</button>
      </div>

      {/* =====================================================================
          CHAVES & CONTAS — FLUXO SIMPLES PARA QUALQUER PESSOA (3 PASSOS)
          ===================================================================== */}
      {sub === 'apis' && (
        <div>
          <div className="panel" style={{ marginBottom: 16, borderColor: 'rgba(255,91,55,0.28)' }}>
            <div className="row-between" style={{ gap: 12 }}>
              <div>
                <h2 style={{ fontSize: 17 }}>{p.t.cfgKeysTitle}</h2>
                <p>{p.t.cfgKeysDesc}</p>
              </div>
              <span className={`pill ${(o33Ready || gmReady) ? 'green' : 'amber'}`}>
                <IconShield size={12} /> {(o33Ready || gmReady) ? p.t.cfgKeysReady : p.t.cfgKeysMissing}
              </span>
            </div>

            <div className="row" style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--border)', gap: 18 }}>
              <label className="switch">
                <input
                  type="checkbox"
                  checked={p.cfgAllowAi}
                  onChange={(e) => {
                    p.setCfgAllowAi(e.target.checked);
                    void saveAllConfig({ allow_external_ai: e.target.checked });
                  }}
                />
                <span className="switch-track" />
                {p.t.cfgUseOnlineAi}
              </label>
              <div className="row" style={{ gap: 8 }}>
                <span className="muted">{p.t.cfgBudgetCap}</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={p.cfgBudget}
                  onChange={(e) => p.setCfgBudget(Math.max(0, Number(e.target.value) || 0))}
                  style={{ width: 84, padding: '6px 9px' }}
                  aria-label={p.t.cfgBudgetCap}
                />
                <button className="btn sm" disabled={p.loading} onClick={() => saveAllConfig().then((r) => r?.ok && p.setToast({ msg: p.t.savedMsg }))}>
                  {p.t.cfgSaveCap}
                </button>
              </div>
            </div>
          </div>

          <div className="int-grid">
            {/* ESSENCIAL 1: Open33.tech */}
            <div className="int-card" style={{ borderColor: o33Ready ? 'rgba(46,229,157,0.42)' : 'rgba(255,91,55,0.38)' }}>
              <div className="row-between">
                <div className="row" style={{ gap: 8 }}>
                  <strong>1. Open33.tech API</strong>
                  <span className="pill green">IA PADRÃO</span>
                </div>
                <span className={`pill ${o33Ready ? 'green' : 'amber'}`}>
                  <span className={`dot ${o33Ready ? 'green' : 'amber'}`} />
                  {o33Ready ? 'Conectada' : 'Cole sua chave'}
                </span>
              </div>
              <div className="muted">
                Faz os roteiros inteligentes, melhores títulos, ideias virais e revisa suas capas automaticamente. <em>(Para voz do narrador, use Gemini ou as vozes grátis.)</em>
              </div>
              <div className="field">
                <label>Cole sua chave da Open33 (OPEN33_API_KEY)</label>
                <input type="password" value={o33Key} onChange={(e) => setO33Key(e.target.value)} placeholder="Cole aqui a chave obtida em open33.tech" />
              </div>
              <div className="row">
                <button
                  className="btn emerald"
                  disabled={p.loading || o33Key.trim().length < 12}
                  onClick={() => p.postJson('/api/ai/open33/key', { apiKey: o33Key }).then(async (r) => {
                    if (r?.ok) {
                      setO33Key('');
                      p.setCfgAllowAi(true);
                      p.setCfgAiProvider('open33');
                      await saveAllConfig({ allow_external_ai: true, ai_provider: 'open33' });
                      p.setToast({ msg: 'Chave Open33.tech salva e ativada!' });
                    }
                  })}
                >
                  Salvar e ativar
                </button>
                <button className="btn sm" disabled={p.loading || !o33Ready} onClick={() => p.postJson('/api/ai/open33/testar', {}).then((r) => r?.ok && p.setToast({ msg: `Open33 funcionando! (${r.latencyMs}ms)` }))}>
                  Testar conexão
                </button>
                {o33Ready && <button className="btn danger sm" onClick={() => p.postJson('/api/ai/open33/key', { clear: true })}>Remover</button>}
              </div>

              <details style={{ marginTop: 4 }}>
                <summary className="muted" style={{ cursor: 'pointer', fontSize: 12 }}>Configurações técnicas (opcional)</summary>
                <div className="form-grid" style={{ marginTop: 10 }}>
                  <div className="field"><label>Base URL</label><input value={p.cfgO33Base} onChange={(e) => p.setCfgO33Base(e.target.value)} /></div>
                  <div className="field"><label>Modelo</label><input value={p.cfgO33Model} onChange={(e) => p.setCfgO33Model(e.target.value)} /></div>
                  <div className="field"><label>Prioridade de IA</label>
                    <select value={p.cfgAiProvider} onChange={(e) => p.setCfgAiProvider(e.target.value as 'open33' | 'gemini' | 'auto' | 'offline')}>
                      <option value="open33">Open33.tech (padrão)</option>
                      <option value="auto">Automático (Open33 → Gemini)</option>
                      <option value="gemini">Gemini</option>
                      <option value="offline">Só offline</option>
                    </select>
                  </div>
                </div>
                <div className="row" style={{ marginTop: 10 }}>
                  <button className="btn sm" disabled={p.loading || !o33Ready} onClick={async () => {
                    const res = await fetch('/api/ai/open33/modelos'); const j = await res.json();
                    if (res.ok) { setO33Models(j.models || []); p.setToast({ msg: `${(j.models || []).length} modelos encontrados.` }); } else p.setToast({ msg: j.error || 'Erro', err: true });
                  }}>Listar modelos</button>
                  <button className="btn sm primary" onClick={() => saveAllConfig().then((r) => r?.ok && p.setToast({ msg: 'Ajustes técnicos salvos.' }))}>Salvar</button>
                </div>
                {o33Models.length > 0 && (
                  <select value={p.cfgO33Model} onChange={(e) => p.setCfgO33Model(e.target.value)} style={{ marginTop: 8, width: '100%' }}>
                    {o33Models.map((m) => <option key={m.id} value={m.id}>{m.id}</option>)}
                  </select>
                )}
              </details>
            </div>

            {/* ESSENCIAL 2: Gemini (Voz Fenrir + IA reserva) */}
            <div className="int-card" style={{ borderColor: gmReady ? 'rgba(46,229,157,0.42)' : 'rgba(232,184,90,0.32)' }}>
              <div className="row-between">
                <div className="row" style={{ gap: 8 }}>
                  <strong>2. Gemini API (Voz Fenrir + IA)</strong>
                  <span className="pill amber">VOZ TOP</span>
                </div>
                <span className={`pill ${gmReady ? 'green' : 'amber'}`}>
                  <span className={`dot ${gmReady ? 'green' : 'amber'}`} />
                  {gmReady ? 'Conectada' : 'Cole sua chave'}
                </span>
              </div>
              <div className="muted">
                Libera as vozes realistas <strong>Fenrir, Charon e Aoede</strong> e também serve de IA reserva para escrever roteiros.
              </div>
              <div className="field">
                <label>Cole sua chave do Gemini (GEMINI_API_KEY)</label>
                <input type="password" value={gmKey} onChange={(e) => setGmKey(e.target.value)} placeholder="AIza..." />
              </div>
              <div className="row">
                <button
                  className="btn emerald"
                  disabled={p.loading || gmKey.trim().length < 16}
                  onClick={() => p.postJson('/api/ai/gemini/key', { apiKey: gmKey }).then(async (r) => {
                    if (r?.ok) {
                      setGmKey('');
                      p.setCfgAllowExtTts(true);
                      await saveAllConfig({ allow_external_tts: true });
                      p.setToast({ msg: 'Chave Gemini salva! Voz Fenrir liberada.' });
                    }
                  })}
                >
                  Salvar chave
                </button>
                <button className="btn sm" disabled={p.loading || !gmReady} onClick={() => p.postJson('/api/ai/gemini/testar', {}).then((r) => r?.ok && p.setToast({ msg: `Gemini funcionando! (${r.model})` }))}>
                  Testar conexão
                </button>
                {gmReady && <button className="btn danger sm" onClick={() => p.postJson('/api/ai/gemini/key', { clear: true })}>Remover</button>}
              </div>

              <details style={{ marginTop: 4 }}>
                <summary className="muted" style={{ cursor: 'pointer', fontSize: 12 }}>Configurações técnicas (opcional)</summary>
                <div className="form-grid" style={{ marginTop: 10 }}>
                  <div className="field"><label>Modelo texto</label><select value={p.cfgGeminiModel} onChange={(e) => p.setCfgGeminiModel(e.target.value)}><option value="gemini-2.5-flash">gemini-2.5-flash</option><option value="gemini-2.5-pro">gemini-2.5-pro</option></select></div>
                  <div className="field"><label>Modelo voz</label><input value={p.gmTtsModel} onChange={(e) => p.setGmTtsModel(e.target.value)} /></div>
                </div>
                <button className="btn sm primary" style={{ marginTop: 10 }} onClick={() => saveAllConfig().then((r) => r?.ok && p.setToast({ msg: 'Modelos Gemini salvos.' }))}>Salvar</button>
              </details>
            </div>
          </div>

          {/* OPCIONAIS: OUTRAS VOZES COMERCIAIS */}
          <details className="panel" style={{ marginTop: 16 }}>
            <summary style={{ cursor: 'pointer', fontWeight: 800, fontSize: 14.5 }}>
              {p.t.cfgOtherVoices}
            </summary>
            <div className="int-grid" style={{ marginTop: 16 }}>
              <div className="int-card">
                <div className="row-between">
                  <strong>ElevenLabs API (Voz #1)</strong>
                  <span className={`pill ${ps?.elevenlabs.configured ? 'green' : 'amber'}`}>{ps?.elevenlabs.configured ? 'Conectada' : 'Opcional'}</span>
                </div>
                <div className="muted">Vozes hiper-realistas <code>eleven_v3</code> e clonagem.</div>
                <div className="field"><label>Chave ElevenLabs</label><input type="password" value={elKey} onChange={(e) => setElKey(e.target.value)} placeholder="sk_..." /></div>
                <div className="form-grid">
                  <div className="field"><label>Modelo</label>
                    <select value={p.elModel} onChange={(e) => p.setElModel(e.target.value)}>
                      <option value="eleven_v3">eleven_v3 (expressividade máx.)</option>
                      <option value="eleven_multilingual_v2">eleven_multilingual_v2 (estável)</option>
                      <option value="eleven_flash_v2_5">eleven_flash_v2_5 (econômico)</option>
                    </select>
                  </div>
                  <div className="field"><label>ID da voz (opc.)</label><input value={p.elVoiceId} onChange={(e) => p.setElVoiceId(e.target.value)} placeholder="voice_id PT-BR" /></div>
                </div>
                <div className="row">
                  <button className="btn primary sm" disabled={p.loading || elKey.trim().length < 12} onClick={() => p.postJson('/api/ai/elevenlabs/key', { apiKey: elKey }).then((r) => { if (r?.ok) { setElKey(''); p.setToast({ msg: 'ElevenLabs salva.' }); } })}>Salvar</button>
                  <button className="btn sm" disabled={p.loading || !ps?.elevenlabs.configured} onClick={async () => {
                    const res = await fetch('/api/ai/elevenlabs/vozes'); const j = await res.json();
                    if (res.ok) { setElVoices(j.voices || []); p.setToast({ msg: `${(j.voices || []).length} vozes carregadas.` }); } else p.setToast({ msg: j.error || 'Erro', err: true });
                  }}>Listar vozes</button>
                  {ps?.elevenlabs.configured && <button className="btn danger sm" onClick={() => p.postJson('/api/ai/elevenlabs/key', { clear: true })}>Remover</button>}
                </div>
                {elVoices.length > 0 && (
                  <select value={p.elVoiceId} onChange={(e) => { p.setElVoiceId(e.target.value); p.setSelVoiceId(e.target.value); }}>
                    <option value="">Escolher voz da conta…</option>
                    {elVoices.map((ev) => <option key={ev.voice_id} value={ev.voice_id}>{ev.name} ({ev.category})</option>)}
                  </select>
                )}
              </div>

              <div className="int-card">
                <div className="row-between">
                  <strong>Cartesia Sonic 3.6</strong>
                  <span className={`pill ${ps?.cartesia.configured ? 'green' : 'amber'}`}>{ps?.cartesia.configured ? 'Conectada' : 'Opcional'}</span>
                </div>
                <div className="muted">Excelente fluidez em português brasileiro.</div>
                <div className="field"><label>Chave Cartesia</label><input type="password" value={ctKey} onChange={(e) => setCtKey(e.target.value)} placeholder="sk_car_..." /></div>
                <div className="form-grid">
                  <div className="field"><label>Modelo</label><input value={p.ctModel} onChange={(e) => p.setCtModel(e.target.value)} /></div>
                  <div className="field"><label>ID da voz</label><input value={p.ctVoiceId} onChange={(e) => p.setCtVoiceId(e.target.value)} placeholder="UUID" /></div>
                </div>
                <div className="row">
                  <button className="btn primary sm" disabled={p.loading || ctKey.trim().length < 12} onClick={() => p.postJson('/api/ai/cartesia/key', { apiKey: ctKey }).then((r) => { if (r?.ok) { setCtKey(''); p.setToast({ msg: 'Cartesia salva.' }); } })}>Salvar</button>
                  {ps?.cartesia.configured && <button className="btn danger sm" onClick={() => p.postJson('/api/ai/cartesia/key', { clear: true })}>Remover</button>}
                </div>
              </div>

              <div className="int-card">
                <div className="row-between">
                  <strong>OpenAI TTS</strong>
                  <span className={`pill ${ps?.openai.configured ? 'green' : 'amber'}`}>{ps?.openai.configured ? 'Conectada' : 'Opcional'}</span>
                </div>
                <div className="muted">Vozes guiadas por direção de emoção (<code>onyx</code>, <code>coral</code>, <code>ballad</code>).</div>
                <div className="field"><label>Chave OpenAI</label><input type="password" value={oaKey} onChange={(e) => setOaKey(e.target.value)} placeholder="sk-..." /></div>
                <div className="field"><label>Modelo</label>
                  <select value={p.oaModel} onChange={(e) => p.setOaModel(e.target.value)}>
                    <option value="gpt-4o-mini-tts">gpt-4o-mini-tts</option>
                    <option value="tts-1-hd">tts-1-hd</option>
                  </select>
                </div>
                <div className="row">
                  <button className="btn primary sm" disabled={p.loading || oaKey.trim().length < 12} onClick={() => p.postJson('/api/ai/openai-tts/key', { apiKey: oaKey }).then((r) => { if (r?.ok) { setOaKey(''); p.setToast({ msg: 'OpenAI salva.' }); } })}>Salvar</button>
                  {ps?.openai.configured && <button className="btn danger sm" onClick={() => p.postJson('/api/ai/openai-tts/key', { clear: true })}>Remover</button>}
                </div>
              </div>

              <div className="int-card">
                <div className="row-between">
                  <strong>Fish Audio</strong>
                  <span className={`pill ${ps?.fish.configured ? 'green' : 'amber'}`}>{ps?.fish.configured ? 'Conectada' : 'Opcional'}</span>
                </div>
                <div className="muted">Clonagem rápida com áudio curto de referência.</div>
                <div className="field"><label>Chave Fish Audio</label><input type="password" value={faKey} onChange={(e) => setFaKey(e.target.value)} placeholder="Chave Fish Audio" /></div>
                <div className="form-grid">
                  <div className="field"><label>Modelo</label><input value={p.faModel} onChange={(e) => p.setFaModel(e.target.value)} /></div>
                  <div className="field"><label>reference_id</label><input value={p.faVoiceId} onChange={(e) => p.setFaVoiceId(e.target.value)} placeholder="opcional" /></div>
                </div>
                <div className="row">
                  <button className="btn primary sm" disabled={p.loading || faKey.trim().length < 12} onClick={() => p.postJson('/api/ai/fish-audio/key', { apiKey: faKey }).then((r) => { if (r?.ok) { setFaKey(''); p.setToast({ msg: 'Fish Audio salva.' }); } })}>Salvar</button>
                  {ps?.fish.configured && <button className="btn danger sm" onClick={() => p.postJson('/api/ai/fish-audio/key', { clear: true })}>Remover</button>}
                </div>
              </div>
            </div>
          </details>

          {/* OPCIONAIS: PUBLICAÇÃO AUTOMÁTICA */}
          <details className="panel" style={{ marginTop: 12 }}>
            <summary style={{ cursor: 'pointer', fontWeight: 800, fontSize: 14.5 }}>
              {p.t.cfgConnectSocial}
            </summary>
            <div className="int-grid" style={{ marginTop: 16 }}>
              <div className="int-card">
                <div className="row-between">
                  <strong>Conexão Real YouTube (OAuth 2.0)</strong>
                  <span className={`pill ${p.data.oauthStatus.ready ? 'green' : 'amber'}`}>{p.data.oauthStatus.ready ? 'Pronto' : 'Sem conta'}</span>
                </div>
                <div className="muted">Redirect URI no Google Cloud: <code>http://127.0.0.1:4318/oauth2callback</code></div>
                <div className="field"><label>YOUTUBE_CLIENT_ID</label><input type="password" value={ytCid} onChange={(e) => setYtCid(e.target.value)} placeholder="...apps.googleusercontent.com" /></div>
                <div className="field"><label>YOUTUBE_CLIENT_SECRET</label><input type="password" value={ytSec} onChange={(e) => setYtSec(e.target.value)} placeholder="GOCSPX-..." /></div>
                <div className="row">
                  <button className="btn primary sm" disabled={p.loading || !ytCid.trim() || !ytSec.trim()} onClick={() => p.postJson('/api/youtube/oauth/creds', { clientId: ytCid, clientSecret: ytSec }).then((r) => { if (r?.ok) { setYtCid(''); setYtSec(''); p.setToast({ msg: 'YouTube salvo.' }); } })}>Salvar</button>
                  <button className="btn emerald sm" disabled={p.loading || !p.data.oauthStatus.ready} onClick={async () => {
                    const r = await p.postJson('/api/youtube/oauth/start', {});
                    if (r?.authUrl) { window.open(r.authUrl, '_blank', 'noopener,noreferrer'); p.setToast({ msg: 'Autorize no navegador para concluir.' }); }
                  }}>Conectar canal</button>
                </div>
              </div>

              <div className="int-card">
                <div className="row-between">
                  <strong>TikTok — Content Posting API v2</strong>
                  <span className={`pill ${p.data.socialStatus?.tiktok?.configured ? 'green' : 'amber'}`}>{p.data.socialStatus?.tiktok?.configured ? 'Conectado' : 'Sem token'}</span>
                </div>
                <div className="muted">Envia seus vídeos 9:16 direto para o TikTok.</div>
                <div className="field"><label>TIKTOK_ACCESS_TOKEN</label><input type="password" value={ttTok} onChange={(e) => setTtTok(e.target.value)} placeholder="act...." /></div>
                <div className="form-grid">
                  <div className="field"><label>Refresh (opc.)</label><input type="password" value={ttRef} onChange={(e) => setTtRef(e.target.value)} /></div>
                  <div className="field"><label>Client Key (opc.)</label><input type="password" value={ttKey} onChange={(e) => setTtKey(e.target.value)} /></div>
                  <div className="field"><label>Client Secret (opc.)</label><input type="password" value={ttSec} onChange={(e) => setTtSec(e.target.value)} /></div>
                </div>
                <div className="row">
                  <button className="btn primary sm" disabled={p.loading || ttTok.trim().length < 12} onClick={() => p.postJson('/api/social/tiktok/creds', { accessToken: ttTok, refreshToken: ttRef || undefined, clientKey: ttKey || undefined, clientSecret: ttSec || undefined }).then((r) => { if (r?.ok) { setTtTok(''); setTtRef(''); setTtKey(''); setTtSec(''); p.setToast({ msg: 'TikTok salvo.' }); } })}>Salvar</button>
                  {p.data.socialStatus?.tiktok?.configured && <button className="btn danger sm" onClick={() => p.postJson('/api/social/tiktok/creds', { clear: true })}>Remover</button>}
                </div>
              </div>

              <div className="int-card">
                <div className="row-between">
                  <strong>Instagram Reels — Graph API</strong>
                  <span className={`pill ${p.data.socialStatus?.instagram?.configured ? 'green' : 'amber'}`}>{p.data.socialStatus?.instagram?.configured ? 'Conectado' : 'Sem token'}</span>
                </div>
                <div className="muted">Exige conta Business/Creator e link público HTTPS do vídeo.</div>
                <div className="field"><label>IG_USER_ID</label><input value={igUid} onChange={(e) => setIgUid(e.target.value)} placeholder="178414..." /></div>
                <div className="field"><label>IG_ACCESS_TOKEN</label><input type="password" value={igTok} onChange={(e) => setIgTok(e.target.value)} placeholder="EAAG..." /></div>
                <div className="row">
                  <button className="btn primary sm" disabled={p.loading || !igUid.trim() || igTok.trim().length < 16} onClick={() => p.postJson('/api/social/instagram/creds', { userId: igUid, accessToken: igTok }).then((r) => { if (r?.ok) { setIgUid(''); setIgTok(''); p.setToast({ msg: 'Instagram salvo.' }); } })}>Salvar</button>
                  {p.data.socialStatus?.instagram?.configured && <button className="btn danger sm" onClick={() => p.postJson('/api/social/instagram/creds', { clear: true })}>Remover</button>}
                </div>
              </div>
            </div>
          </details>
        </div>
      )}

      {/* =====================================================================
          VOZES — ESCOLHA VISUAL EM 1 CLIQUE
          ===================================================================== */}
      {sub === 'vozes' && (
        <div>
          <div className="panel" style={{ marginBottom: 18 }}>
            <div className="row-between">
              <div>
                <h2 style={{ fontSize: 16, fontWeight: 800 }}>{p.t.cfgVoicesTitle}</h2>
                <p className="muted">{p.t.cfgVoicesDesc}</p>
              </div>
              <label className="switch">
                <input type="checkbox" checked={p.cfgAllowExtTts} onChange={(e) => { p.setCfgAllowExtTts(e.target.checked); void saveAllConfig({ allow_external_tts: e.target.checked }); }} />
                <span className="switch-track" />
                {p.t.cfgAllowOnlineVoices}
              </label>
            </div>
            <div className="row" style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
              <span className="muted" style={{ fontWeight: 700 }}>{p.t.cfgSoundStyle}</span>
              {(['natural', 'documentario', 'comercial'] as const).map((m) => (
                <button key={m} className={`btn sm ${p.cfgMastering === m ? 'primary' : ''}`} onClick={() => { p.setCfgMastering(m); void saveAllConfig({ mastering_preset: m }); }}>
                  {m === 'natural' ? 'Natural Limpo' : m === 'documentario' ? 'Documentário Grave' : 'Comercial'}
                </button>
              ))}
            </div>
            <details style={{ marginTop: 12 }}>
              <summary className="muted" style={{ cursor: 'pointer', fontSize: 12 }}>Ajustes finos de velocidade e tom (opcional)</summary>
              <div className="form-grid" style={{ marginTop: 10 }}>
                <div className="field"><label>Velocidade (ex.: +0%)</label><input value={p.cfgTtsRate} onChange={(e) => p.setCfgTtsRate(e.target.value)} aria-label="Rate voz" /></div>
                <div className="field"><label>Tom (ex.: +0Hz)</label><input value={p.cfgTtsPitch} onChange={(e) => p.setCfgTtsPitch(e.target.value)} aria-label="Pitch voz" /></div>
                <div className="field" style={{ gridColumn: '1 / -1' }}><label>Direção de interpretação</label><input value={p.cfgStyleInstr} onChange={(e) => p.setCfgStyleInstr(e.target.value)} /></div>
              </div>
              <button className="btn sm primary" style={{ marginTop: 10 }} onClick={() => saveAllConfig().then((r) => r?.ok && p.setToast({ msg: 'Ajustes de voz salvos.' }))}>Salvar ajustes</button>
            </details>
          </div>

          <div className="tier-title"><span>{p.t.cfgTierFree}</span><span className="pill green">Thalita Multilingual</span></div>
          <div className="voice-grid">{freeVoices.map(renderVoiceCard)}</div>

          <div className="tier-title"><span>{p.t.cfgTierPro}</span><span className="pill indigo">Gemini • ElevenLabs • Cartesia • OpenAI • Fish</span></div>
          <div className="voice-grid">{apiVoices.map(renderVoiceCard)}</div>

          <div className="tier-title"><span>{p.t.cfgTierOffline}</span><span className="pill amber">Local</span></div>
          <div className="voice-grid">{localVoices.map(renderVoiceCard)}</div>

          <div className="panel" style={{ marginTop: 18 }}>
            <div className="row-between">
              <div>
                <strong style={{ fontSize: 13.5 }}>Trocar a voz de um vídeo já pronto</strong>
                <div className="muted">Troca só a narração sem precisar refazer as animações.</div>
              </div>
              <div className="row">
                <select value={applyVoiceProjId} onChange={(e) => setApplyVoiceProjId(e.target.value)} aria-label="Episódio para trocar voz">
                  {p.data.projects.filter((x) => x.hasMaster).map((x) => <option key={x.id} value={x.id}>{x.id}</option>)}
                </select>
                <button
                  className="btn primary"
                  disabled={p.loading || !applyVoiceProjId || !selectedVoiceObj?.disponivel}
                  onClick={async () => {
                    const r = await p.postJson('/api/projeto/regerar-audio', { projectId: applyVoiceProjId, engine: selectedVoiceObj?.engine, voice: p.selVoiceId, rate: p.cfgTtsRate, pitch: p.cfgTtsPitch });
                    if (r?.ok) { p.setMediaVersion(Date.now()); p.setToast({ msg: `Áudio atualizado em ${applyVoiceProjId}.` }); }
                  }}
                >
                  <IconRefresh size={14} /> Aplicar voz
                </button>
              </div>
            </div>
          </div>

          {auditionUrl && (
            <div className="audition-dock">
              <div style={{ minWidth: 180 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#2ee59d' }}>Ouvindo amostra</div>
                <div className="muted" style={{ fontSize: 11.5 }}>{auditionLabel}</div>
              </div>
              <audio key={auditionUrl} controls autoPlay src={auditionUrl} style={{ flex: 1, height: 34 }} />
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          MARCA D'ÁGUA FIXA (SOMENTE LEITURA) & SISTEMA
          ===================================================================== */}
      {sub === 'sistema' && (
        <div>
          <div className="ad-grid" style={{ marginBottom: 16 }}>
            <div className="panel">
              <div className="panel-head">
                <div>
                  <h2><IconMegaphone size={16} /> {p.t.cfgWatermarkTitle}</h2>
                  <p>{p.t.cfgWatermarkDesc} <strong>{p.adBrand}</strong>.</p>
                </div>
                <span className="pill ad">{p.t.cfgWatermarkFixedPill}</span>
              </div>
              <div className="recipe-line"><span className="muted">{p.t.sysWatermark}</span><strong>{p.adBrand}</strong></div>
              <div className="recipe-line"><span className="muted">URL</span><code>{p.adUrl}</code></div>
              <div className="recipe-line"><span className="muted">{p.t.cfgWatermarkStatus}</span><span className="pill green">{p.t.cfgWatermarkAlwaysOn}</span></div>
              <div className="pub-strip" style={{ marginTop: 14 }}>
                <div className="row">
                  <select value={adTargetProjId} onChange={(e) => setAdTargetProjId(e.target.value)} style={{ flex: 1 }} aria-label={p.t.cfgWatermarkTitle}>
                    {p.data.projects.filter((x) => x.hasMaster).map((x) => <option key={x.id} value={x.id}>{x.id} {x.sponsorIntro?.applied ? '✓' : ''}</option>)}
                  </select>
                  <button className="btn emerald sm" disabled={p.loading || !adTargetProjId} onClick={async () => {
                    const r = await p.postJson('/api/anuncio/aplicar', { projectId: adTargetProjId });
                    if (r?.ok) { p.setMediaVersion(Date.now()); p.setToast({ msg: p.t.savedMsg }); }
                  }}>
                    {p.t.cfgWatermarkApplyBtn}
                  </button>
                </div>
              </div>
            </div>

            <div className="panel">
              <div className="panel-head">
                <div>
                  <h2>{p.t.cfgPreviewTitle}</h2>
                  <p>{p.t.cfgPreviewDesc}</p>
                </div>
                <button className="btn sm" disabled={p.loading} onClick={async () => {
                  const r = await p.postJson('/api/anuncio/gerar-bumper', { orientation: 'horizontal', forceRebuild: false });
                  if (r?.ok) { setAdPreviewUrl(`${r.videoUrl}?v=${Date.now()}`); p.setToast({ msg: `${r.durationSec}s` }); }
                }}>
                  {p.t.cfgPreviewBtn}
                </button>
              </div>
              {adPreviewUrl && (
                <video key={adPreviewUrl} controls src={adPreviewUrl} className="stage-video" style={{ maxHeight: 280 }} />
              )}
            </div>
          </div>

          <div className="panel">
            <div className="panel-head">
              <div><h2>{p.t.cfgGeneralTitle}</h2><p>{p.t.cfgGeneralDesc}</p></div>
            </div>
            <div className="form-grid">
              <div className="field"><label>{p.t.languageLabel}</label>
                <select value={p.locale} onChange={(e) => void p.onChangeLocale(normalizeLocale(e.target.value))}>
                  {LOCALE_OPTIONS.map((opt) => (
                    <option key={opt.code} value={opt.code}>{opt.label}</option>
                  ))}
                </select>
              </div>
              <div className="field"><label>{p.t.cfgSendMode}</label>
                <select value={p.cfgMode} onChange={(e) => p.setCfgMode(e.target.value === 'production' ? 'production' : 'dry_run')}>
                  <option value="dry_run">{p.t.cfgModeDry}</option>
                  <option value="production">{p.t.cfgModeProd}</option>
                </select>
              </div>
              <div className="field"><label>{p.t.cfgBudgetCap}</label><input type="number" min="0" step="1" value={p.cfgBudget} onChange={(e) => p.setCfgBudget(Number(e.target.value))} /></div>
            </div>
            <div className="row" style={{ marginTop: 14, marginBottom: 16 }}>
              <label className="switch"><input type="checkbox" checked={p.cfgSfx} onChange={(e) => p.setCfgSfx(e.target.checked)} /><span className="switch-track" />{p.t.cfgSfx}</label>
              <label className="switch"><input type="checkbox" checked={p.cfgBed} onChange={(e) => p.setCfgBed(e.target.checked)} /><span className="switch-track" />{p.t.cfgBed}</label>
              <label className="switch"><input type="checkbox" checked={p.cfgScheduler} onChange={(e) => p.setCfgScheduler(e.target.checked)} /><span className="switch-track" />{p.t.cfgDailyAuto}</label>
            </div>
            <div className="row">
              <button className="btn emerald" disabled={p.loading} onClick={() => saveAllConfig().then((r) => r?.ok && p.setToast({ msg: p.t.savedMsg }))}>{p.t.cfgSaveSettings}</button>
              <button className="btn sm" onClick={async () => { const r = await fetch('/api/agendador/systemd'); const j = await r.json(); setSystemdText(`${j.service}\n---\n${j.timer}`); }}>{p.t.cfgSystemdBtn}</button>
            </div>

            <details style={{ marginTop: 16 }}>
              <summary className="muted" style={{ cursor: 'pointer', fontSize: 12 }}>Ajustes avançados de áudio e registro de auditoria</summary>
              <div className="form-grid" style={{ marginTop: 10 }}>
                <div className="field"><label>Volume alvo (LUFS)</label><input type="number" step="0.5" min="-24" max="-12" value={p.cfgLufs} onChange={(e) => p.setCfgLufs(Number(e.target.value))} /></div>
                <div className="field"><label>Teto IA por episódio (R$)</label><input type="number" min="0" step="0.5" value={p.cfgGeminiMaxBrl} onChange={(e) => p.setCfgGeminiMaxBrl(Number(e.target.value))} /></div>
              </div>
              {systemdText && <pre style={{ marginTop: 12, padding: 12, background: '#09090b', borderRadius: 10, border: '1px solid var(--border)', fontSize: 11.5, overflowX: 'auto' }}>{systemdText}</pre>}
              <table style={{ marginTop: 14 }}>
                <thead><tr><th>Data</th><th>Origem</th><th>Ação</th><th>Detalhes</th></tr></thead>
                <tbody>
                  {p.data.audit.slice(0, 14).map((a) => (
                    <tr key={a.id}><td className="muted">{a.created_at.slice(0, 19)}</td><td>{a.ator}</td><td><code>{a.acao}</code></td><td className="muted">{a.detalhes_json}</td></tr>
                  ))}
                </tbody>
              </table>
            </details>
          </div>
        </div>
      )}
    </div>
  );
};
