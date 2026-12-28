import React, { useEffect, useState } from 'react';
import { IconDownload, IconRefresh, IconScissors, IconSparkles } from './Icons';
import type { Messages } from '../i18n';
import type { BootstrapData } from '../types';

interface Suggestion {
  id: string;
  start: number;
  end: number;
  duration: number;
  title: string;
  reason: string;
  viral_score: number;
  provider: string;
}

interface Props {
  data: BootstrapData;
  loading: boolean;
  postJson: (path: string, body: Record<string, unknown>) => Promise<Record<string, unknown> | null>;
  setToast: (t: { msg: string; err?: boolean } | null) => void;
  refresh: () => Promise<void>;
  t: Messages;
}

export const OpenClipView: React.FC<Props> = ({ data, loading, postJson, setToast, refresh, t }) => {
  const readyEpisodes = data.projects.filter((p) => p.hasMaster);
  const [epId, setEpId] = useState(readyEpisodes[0]?.id || '');
  const [ytUrl, setYtUrl] = useState('');
  const [ytRightsOk, setYtRightsOk] = useState(false);
  const [deleteSource, setDeleteSource] = useState(true);
  const [count, setCount] = useState(3);
  const [minSec, setMinSec] = useState(15);
  const [maxSec, setMaxSec] = useState(40);
  const [captionStyle, setCaptionStyle] = useState('highlight_yellow');
  const [useAI, setUseAI] = useState(false);
  const [busy, setBusy] = useState(false);
  const [liveProg, setLiveProg] = useState(data.openclipProgress || null);
  const [analysisInfo, setAnalysisInfo] = useState<{
    duration: number; dimensions: string; layout: string; faces: number; transcriptSource: string; provider: string;
  } | null>(null);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);

  useEffect(() => {
    if (!epId && readyEpisodes[0]?.id) setEpId(readyEpisodes[0].id);
  }, [readyEpisodes.length]);

  useEffect(() => {
    if (data.openclipProgress) setLiveProg(data.openclipProgress);
  }, [data.openclipProgress?.running, data.openclipProgress?.stage, data.openclipProgress?.percent]);

  // Poll de progresso em tempo real enquanto um job YouTube ou local estiver rodando
  useEffect(() => {
    if (!liveProg?.running && !busy) return;
    const id = window.setInterval(async () => {
      try {
        const res = await fetch('/api/openclip/progresso');
        if (!res.ok) return;
        const j = await res.json();
        if (j?.ok && j.progress) {
          setLiveProg(j.progress);
          if (!j.progress.running) {
            setBusy(false);
            await refresh();
            if (j.progress.stage === 'concluido') setToast({ msg: j.progress.message || 'Shorts prontos!' });
            else if (j.progress.stage === 'erro' && j.progress.lastError) setToast({ msg: j.progress.lastError, err: true });
          }
        }
      } catch { /* silent */ }
    }, 1500);
    return () => window.clearInterval(id);
  }, [liveProg?.running, busy]);

  const oc = data.openclipStatus;
  const disk = data.diskStatus;
  const diskFreeGb = disk?.freeGb ?? disk?.ssdFreeGb ?? 0;
  const diskLow = Boolean(disk?.lowSpace ?? disk?.ssdLow);
  const diskAvailable = Boolean(disk && disk.available !== false);
  const jobs = data.openclipJobs || [];
  const allowAi = Boolean(data.config.allow_external_ai);
  const styles = oc?.captionStyles || [];
  const isRunning = Boolean(busy || liveProg?.running);

  async function cortarDoYoutube() {
    if (!ytUrl.trim()) { setToast({ msg: 'Cole o link do vídeo do YouTube.', err: true }); return; }
    if (!ytRightsOk) { setToast({ msg: 'Marque a declaração de direito de uso/edição antes de continuar.', err: true }); return; }
    setBusy(true);
    const r = await postJson('/api/openclip/youtube', {
      url: ytUrl.trim(),
      autorizacaoUsoExplicita: ytRightsOk,
      captionStyle,
      count,
      minSec,
      maxSec,
      useAI: useAI && allowAi,
      deleteSourceAfter: deleteSource,
    });
    if (r?.ok) {
      setLiveProg((r.progress as typeof liveProg) || {
        running: true, jobId: String(r.jobId || ''), source: 'youtube', target: ytUrl.trim(),
        stage: 'metadados', percent: 8, message: 'Iniciando pipeline automático do YouTube…',
        startedAt: new Date().toISOString(), finishedAt: null, lastError: null,
      });
      setToast({ msg: 'Download e corte automático iniciados! Acompanhe a barra de progresso abaixo.' });
    } else {
      setBusy(false);
    }
  }

  async function analisar() {
    if (!epId) { setToast({ msg: 'Escolha um episódio com master.mp4 primeiro.', err: true }); return; }
    setBusy(true);
    try {
      const r = await postJson('/api/openclip/sugerir', {
        episodeId: epId, count, minSec, maxSec, useAI: useAI && allowAi,
      });
      if (r?.ok) {
        const lay = (r.layout || {}) as { mode?: string; face_count?: number };
        setAnalysisInfo({
          duration: Number(r.duration_sec || 0),
          dimensions: String(r.dimensions || ''),
          layout: String(lay.mode || 'none'),
          faces: Number(lay.face_count || 0),
          transcriptSource: String(r.transcript_source || 'none'),
          provider: String(r.provider || 'heuristica_local'),
        });
        setSuggestions(Array.isArray(r.suggestions) ? (r.suggestions as Suggestion[]) : []);
        setToast({ msg: `${(r.suggestions as Suggestion[] || []).length} cortes sugeridos (${String(r.provider || 'local')}).` });
      }
    } finally { setBusy(false); }
  }

  async function gerarCortes(custom?: Suggestion[]) {
    if (!epId) { setToast({ msg: 'Escolha um episódio primeiro.', err: true }); return; }
    setBusy(true);
    try {
      const r = await postJson('/api/openclip/gerar', {
        episodeId: epId,
        captionStyle,
        count,
        minSec,
        maxSec,
        useAI: useAI && allowAi,
        suggestions: custom && custom.length > 0 ? custom : undefined,
      });
      if (r?.ok && r.job) {
        const j = r.job as { clips?: unknown[]; job_id?: string };
        setToast({ msg: `OpenClip gerou ${(j.clips || []).length} Shorts 9:16 em ${j.job_id || ''}!` });
      }
    } finally { setBusy(false); }
  }

  function updateSug(idx: number, patch: Partial<Suggestion>) {
    setSuggestions((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch, duration: Number(((patch.end ?? s.end) - (patch.start ?? s.start)).toFixed(2)) } : s)));
  }

  async function copiarTexto(txt: string, label: string) {
    try {
      await navigator.clipboard.writeText(txt);
      setToast({ msg: `${label} copiada!` });
    } catch {
      setToast({ msg: 'Não foi possível copiar automaticamente.', err: true });
    }
  }

  return (
    <div>
      <div className="kpi-grid" style={{ marginBottom: 16 }}>
        <div className="kpi-tile">
          <div className="kpi-label">{t.ocEngine}</div>
          <div className="kpi-num" style={{ fontSize: 19, color: oc?.installed ? '#2ee59d' : '#ff5a67' }}>
            {oc?.installed ? t.ocActiveLocal : t.ocUnavailable}
          </div>
          <div className="kpi-sub">MediaPipe {oc?.mediapipeVersion || '—'} • yt-dlp</div>
        </div>
        <div className="kpi-tile">
          <div className="kpi-label">{t.ocBatches}</div>
          <div className="kpi-num">{jobs.length}</div>
          <div className="kpi-sub">{jobs.reduce((acc, j) => acc + j.clips.length, 0)} {t.ocShortsReady}</div>
        </div>
        <div className="kpi-tile">
          <div className="kpi-label">{t.ocFreeStorage}</div>
          <div className="kpi-num" style={{ fontSize: 19, color: diskLow ? '#e8b85a' : '#2ee59d' }}>
            {diskAvailable ? `${diskFreeGb} GB` : '—'}
          </div>
          <div className="kpi-sub">
            {disk ? `${t.ocCleanableCache}: ${disk.cacheUvMb + disk.cacheNpmMb + disk.cacheTempMb} MB` : t.ocLocalStorage}
          </div>
        </div>
        <div className="kpi-tile">
          <div className="kpi-label">{t.ocRenderCost}</div>
          <div className="kpi-num" style={{ color: '#2ee59d' }}>R$ 0,00</div>
          <div className="kpi-sub">{t.ocCpuLocal}</div>
        </div>
      </div>

      {/* BARRA DE PROGRESSO AO VIVO */}
      {liveProg && (liveProg.running || liveProg.stage === 'erro') && (
        <div className="panel" style={{ marginBottom: 16, borderColor: liveProg.stage === 'erro' ? 'rgba(255,90,103,0.45)' : 'rgba(255,91,55,0.45)' }}>
          <div className="row-between" style={{ marginBottom: 8 }}>
            <div className="row" style={{ gap: 8 }}>
              <span className={`pill ${liveProg.stage === 'erro' ? 'red' : 'amber'}`}>
                {t.ocStages[liveProg.stage] || liveProg.stage}
              </span>
              <span style={{ fontSize: 13, fontWeight: 600 }}>{liveProg.message}</span>
            </div>
            <span className="pill">{liveProg.percent}%</span>
          </div>
          <div style={{ height: 8, borderRadius: 99, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
            <div style={{
              height: '100%',
              width: `${Math.max(4, liveProg.percent)}%`,
              background: liveProg.stage === 'erro' ? '#ff5a67' : 'linear-gradient(90deg, #ff5b37, #e8b85a, #2ee59d)',
              transition: 'width 0.35s ease',
            }} />
          </div>
        </div>
      )}

      {/* PIPELINE AUTOMÁTICO 1-CLIQUE DO YOUTUBE */}
      <div className="panel" style={{ marginBottom: 16, borderColor: 'rgba(46,229,157,0.32)' }}>
        <div className="panel-head">
          <div>
            <h2><IconSparkles size={16} /> {t.ocYtTitle}</h2>
            <p>{t.ocYtDesc}</p>
          </div>
          <button
            className="btn sm"
            disabled={loading || isRunning}
            onClick={async () => {
              const r = await postJson('/api/sistema/limpar-cache', {});
              if (r?.ok) setToast({ msg: `${t.cacheCleanedMsg} (~${String(r.freedMbEstimate || 0)} MB).` });
            }}
          >
            {t.ocCleanCacheBtn}
          </button>
        </div>

        <div className="row" style={{ gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
          <input
            type="url"
            className="composer-input"
            style={{ flex: '1 1 360px' }}
            placeholder="https://www.youtube.com/watch?v=... | https://youtu.be/..."
            value={ytUrl}
            onChange={(e) => setYtUrl(e.target.value)}
            disabled={isRunning}
          />
          <button
            className="btn emerald"
            disabled={loading || isRunning || !oc?.installed || !ytUrl.trim() || !ytRightsOk}
            onClick={cortarDoYoutube}
          >
            <IconScissors size={14} /> {isRunning ? t.ocProcessing : t.ocCutYtBtn}
          </button>
        </div>

        <div className="form-grid" style={{ gridTemplateColumns: '1fr 1fr 1fr 1.6fr', gap: 10, marginBottom: 12 }}>
          <label>
            {t.ocCount}
            <input type="number" min={1} max={6} value={count} onChange={(e) => setCount(Math.max(1, Math.min(6, Number(e.target.value) || 3)))} />
          </label>
          <label>
            {t.ocMinSec}
            <input type="number" min={8} max={40} value={minSec} onChange={(e) => setMinSec(Math.max(8, Math.min(40, Number(e.target.value) || 15)))} />
          </label>
          <label>
            {t.ocMaxSec}
            <input type="number" min={15} max={60} value={maxSec} onChange={(e) => setMaxSec(Math.max(15, Math.min(60, Number(e.target.value) || 40)))} />
          </label>
          <label>
            {t.ocCaptionStyle}
            <select value={captionStyle} onChange={(e) => setCaptionStyle(e.target.value)}>
              <option value="none">{t.ocNoCaption}</option>
              {styles.map((st) => <option key={st.id} value={st.id}>{st.name} ({st.animation})</option>)}
            </select>
          </label>
        </div>

        <div className="row" style={{ gap: 18, flexWrap: 'wrap' }}>
          <label className="switch">
            <input type="checkbox" checked={ytRightsOk} onChange={(e) => setYtRightsOk(e.target.checked)} />
            <span className="switch-track" />
            {t.ocRightsCheck}
          </label>
          <label className="switch">
            <input type="checkbox" checked={deleteSource} onChange={(e) => setDeleteSource(e.target.checked)} />
            <span className="switch-track" />
            {t.ocDeleteSource}
          </label>
          {allowAi && (
            <label className="switch">
              <input type="checkbox" checked={useAI} onChange={(e) => setUseAI(e.target.checked)} />
              <span className="switch-track" />
              {t.ocAiHooks} ({data.aiProviderActive === 'open33' ? 'Open33 VL' : 'Gemini'})
            </label>
          )}
        </div>
      </div>

      {/* EPISÓDIO LOCAL */}
      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="panel-head">
          <div>
            <h2><IconScissors size={16} /> {t.ocLocalTitle}</h2>
            <p>{t.ocLocalDesc}</p>
          </div>
          <button className="btn sm" onClick={() => refresh().catch(() => {})}><IconRefresh size={13} /> {t.ocRefresh}</button>
        </div>

        <div className="row-between" style={{ gap: 10, flexWrap: 'wrap' }}>
          <select style={{ flex: '1 1 320px' }} value={epId} onChange={(e) => { setEpId(e.target.value); setSuggestions([]); setAnalysisInfo(null); }}>
            {readyEpisodes.length === 0 && <option value="">{t.ocNoEpisode}</option>}
            {readyEpisodes.map((p) => <option key={p.id} value={p.id}>{p.id} — {p.titulo.slice(0, 48)}</option>)}
          </select>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn" disabled={loading || isRunning || !oc?.installed || !epId} onClick={analisar}>
              <IconSparkles size={14} /> {t.ocAnalyzeBtn}
            </button>
            <button className="btn primary" disabled={loading || isRunning || !oc?.installed || !epId} onClick={() => gerarCortes(suggestions.length > 0 ? suggestions : undefined)}>
              <IconScissors size={14} /> {suggestions.length > 0 ? `${suggestions.length} × 9:16` : t.ocAutoCutBtn}
            </button>
          </div>
        </div>

        {analysisInfo && (
          <div style={{ marginTop: 14, padding: 12, borderRadius: 10, border: '1px solid var(--border)', background: 'rgba(255,255,255,0.02)' }}>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
              <span className="pill green">Layout: {analysisInfo.layout}</span>
              <span className="pill">Rostos: {analysisInfo.faces}</span>
              <span className="pill">{analysisInfo.dimensions} • {analysisInfo.duration.toFixed(1)}s</span>
              <span className="pill">Legenda: {analysisInfo.transcriptSource.toUpperCase()}</span>
              <span className="pill amber">Seleção: {analysisInfo.provider}</span>
            </div>
            {suggestions.length > 0 && (
              <table>
                <thead><tr><th>Score</th><th>Início (s)</th><th>Fim (s)</th><th>Título / Motivo</th></tr></thead>
                <tbody>
                  {suggestions.map((s, idx) => (
                    <tr key={s.id}>
                      <td><span className="pill green">{s.viral_score}</span></td>
                      <td><input type="number" step="0.5" style={{ width: 76 }} value={s.start} onChange={(e) => updateSug(idx, { start: Number(e.target.value) })} /></td>
                      <td><input type="number" step="0.5" style={{ width: 76 }} value={s.end} onChange={(e) => updateSug(idx, { end: Number(e.target.value) })} /></td>
                      <td>
                        <input type="text" style={{ width: '100%', marginBottom: 4 }} value={s.title} onChange={(e) => updateSug(idx, { title: e.target.value })} />
                        <div className="muted" style={{ fontSize: 11 }}>{s.reason} • {(s.end - s.start).toFixed(1)}s</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

      {/* GALERIA DE RESULTADOS */}
      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>{t.ocGeneratedCount} ({jobs.length})</h2>
            <p>{t.ocGeneratedDesc}</p>
          </div>
        </div>
        {jobs.length === 0 ? (
          <div className="muted">{t.ocEmptyJobs}</div>
        ) : (
          jobs.map((job) => (
            <div key={job.job_id} style={{ borderTop: '1px solid var(--border)', paddingTop: 14, marginTop: 14 }}>
              <div className="row-between" style={{ marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
                <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <span className={`pill ${job.source_type === 'youtube' ? 'amber' : ''}`}>
                    {job.source_type === 'youtube' ? 'YouTube' : 'Local'}
                  </span>
                  <strong>{job.source_title || job.episode_id}</strong>
                  {job.source_channel && <span className="muted" style={{ fontSize: 12 }}>({job.source_channel})</span>}
                  {job.source_url && (
                    <a href={job.source_url} target="_blank" rel="noopener noreferrer" className="muted" style={{ fontSize: 11.5, textDecoration: 'underline' }}>
                      Fonte ↗
                    </a>
                  )}
                  <span className="pill green">{job.layout?.mode || 'dynamic_zoom'}</span>
                  <span className="pill">{job.caption_style === 'none' ? 'sem legenda' : job.caption_style}</span>
                </div>
                <button
                  className="btn sm"
                  disabled={loading || isRunning}
                  onClick={async () => {
                    const r = await postJson('/api/openclip/excluir', { jobId: job.job_id });
                    if (r?.ok) setToast({ msg: `Lote ${job.job_id} removido.` });
                  }}
                >
                  {t.ocDeleteBatch}
                </button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(235px, 1fr))', gap: 12 }}>
                {job.clips.map((c) => (
                  <div key={`${job.job_id}-${c.index}`} className="voice-card" style={{ gap: 8 }}>
                    <video
                      src={c.url}
                      controls
                      preload="metadata"
                      style={{ width: '100%', aspectRatio: '9 / 16', borderRadius: 8, background: '#050508', objectFit: 'cover' }}
                    />
                    <div className="row-between">
                      <span className="pill green">{c.viral_score}/100</span>
                      <span className="muted" style={{ fontSize: 11 }}>{c.start_time.toFixed(1)}s → {c.end_time.toFixed(1)}s ({c.duration.toFixed(1)}s)</span>
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.25 }}>{c.title}</div>
                    <div className="muted" style={{ fontSize: 11 }}>
                      rostos: {c.face_count} • {c.layout_mode} • {(c.size_bytes / 1_048_576).toFixed(1)} MB {c.captioned ? '• legendado' : ''}
                    </div>
                    <div className="row" style={{ gap: 6, marginTop: 'auto', flexWrap: 'wrap' }}>
                      <a className="btn sm primary" href={c.url} download={c.filename} style={{ flex: 1, justifyContent: 'center' }}>
                        <IconDownload size={13} /> {t.ocDownloadMp4}
                      </a>
                      {c.social_caption_tiktok && (
                        <button className="btn sm" onClick={() => copiarTexto(c.social_caption_tiktok!, t.ocCopyCaption)}>
                          {t.ocCopyCaption}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </div>

      <div className="muted" style={{ marginTop: 12, fontSize: 11.5 }}>
        {t.ocSecurityNote}
      </div>
    </div>
  );
};
