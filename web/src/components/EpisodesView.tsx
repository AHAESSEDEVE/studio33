import React, { useEffect, useState } from 'react';
import { IconCheck, IconDownload, IconRefresh, IconSend, IconShield } from './Icons';
import type { Messages } from '../i18n';
import type { BootstrapData, ProjectItem } from '../types';

interface Props {
  data: BootstrapData;
  selectedProjectId: string;
  setSelectedProjectId: (id: string) => void;
  mediaVersion: number;
  loading: boolean;
  postJson: (path: string, body: Record<string, unknown>) => Promise<any>;
  setToast: (t: { msg: string; err?: boolean } | null) => void;
  oneClickCanal: string; setOneClickCanal: (s: string) => void;
  oneClickPriv: 'private' | 'unlisted' | 'public'; setOneClickPriv: (p: 'private' | 'unlisted' | 'public') => void;
  oneClickUtc: string; setOneClickUtc: (s: string) => void;
  oneClickOk: boolean; setOneClickOk: (b: boolean) => void;
  publicarEmUmClique: (proj: ProjectItem, overrideTitle?: string, overrideDesc?: string) => Promise<void>;
  t: Messages;
}

export const EpisodesView: React.FC<Props> = (p) => {
  const [perfilFiltro, setPerfilFiltro] = useState('todos');
  const [inspector, setInspector] = useState<'publicar' | 'copy' | 'retencao' | 'qa'>('publicar');
  const [aspect, setAspect] = useState<'16:9' | '9:16'>('16:9');
  const [editTitulo, setEditTitulo] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editCapa, setEditCapa] = useState('capas/capa-1.jpg');
  const [ttMode, setTtMode] = useState<'direct' | 'inbox'>('direct');
  const [ttPrivacy, setTtPrivacy] = useState<'SELF_ONLY' | 'PUBLIC_TO_EVERYONE'>('SELF_ONLY');
  const [igVideoUrl, setIgVideoUrl] = useState('');
  const [videoErr, setVideoErr] = useState<string | null>(null);
  const [vlResult, setVlResult] = useState<{ score_visual: number; legibilidade: number; contraste: number; gancho_visual: number; texto_cortado: boolean; resumo: string; problemas: string[]; sugestoes: string[] } | null>(null);

  const filtered = p.data.projects.filter((x) => perfilFiltro === 'todos' || x.perfil === perfilFiltro);
  const active = p.data.projects.find((x) => x.id === p.selectedProjectId) || filtered[0] || p.data.projects[0] || null;
  const oauthReady = Boolean(p.data.oauthStatus.clientIdConfigured && p.data.oauthStatus.clientSecretConfigured);

  useEffect(() => {
    if (!active) return;
    setEditTitulo(active.youtube?.titulo || active.titulo);
    setEditDesc(active.youtube?.descricao || '');
    setEditCapa(active.youtube?.capa_selecionada || 'capas/capa-1.jpg');
    setAspect('16:9');
    setVideoErr(null);
  }, [active?.id, active?.youtube?.titulo, active?.youtube?.descricao]);

  return (
    <div className="split-ws">
      {/* Left Episode Rail */}
      <aside className="ep-rail">
        <div className="ep-rail-head">
          <div className="row-between" style={{ marginBottom: 8 }}>
            <strong style={{ fontSize: 13 }}>{p.t.epTitle} ({filtered.length})</strong>
            <select value={perfilFiltro} onChange={(e) => setPerfilFiltro(e.target.value)} style={{ padding: '4px 8px', fontSize: 12 }} aria-label={p.t.epTitle}>
              <option value="todos">{p.t.epAll}</option>
              {p.data.perfis.map((pf) => <option key={pf.id} value={pf.id}>{pf.nome}</option>)}
            </select>
          </div>
        </div>
        <div className="ep-list">
          {filtered.map((ep) => {
            const isSel = active?.id === ep.id;
            return (
              <button key={ep.id} className={`ep-item ${isSel ? 'active' : ''}`} onClick={() => p.setSelectedProjectId(ep.id)}>
                <div className="ep-item-title">{ep.titulo}</div>
                <div className="ep-item-meta">
                  <span className={`dot ${ep.qa?.aprovado_objetivo ? 'green' : ep.qa ? 'red' : 'zinc'}`} />
                  <span>{ep.id}</span>
                  {ep.sponsorIntro?.applied && <span className="pill ad">AD</span>}
                  {ep.copywriting && <span className="pill indigo">CTR {ep.copywriting.titulos_opcoes[0]?.score_ctr ?? 0}</span>}
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right Cinema Stage & Inspector */}
      {active ? (
        <div>
          <div className="panel">
            <div className="row-between" style={{ marginBottom: 12 }}>
              <div style={{ minWidth: 0 }}>
                <div className="row" style={{ gap: 8, marginBottom: 4 }}>
                  <span className="pill">{active.perfil}</span>
                  {active.sponsorIntro?.applied && <span className="pill ad">AD {active.sponsorIntro.brand}</span>}
                  <span className={`pill ${active.qa?.aprovado_objetivo ? 'green' : 'amber'}`}>
                    {active.qa ? (active.qa.aprovado_objetivo ? `QA OK • ${active.qa.loudness_lufs ?? '—'} LUFS` : 'QA Pendente') : active.estado}
                  </span>
                </div>
                <h2 style={{ fontSize: 18, fontWeight: 800, letterSpacing: '-0.02em' }}>{active.titulo}</h2>
              </div>
              <div className="row">
                {active.hasVertical && (
                  <div className="seg-bar" style={{ marginBottom: 0 }}>
                    <button className={`seg-btn ${aspect === '16:9' ? 'active' : ''}`} onClick={() => setAspect('16:9')} style={{ padding: '4px 10px', fontSize: 12 }}>16:9</button>
                    <button className={`seg-btn ${aspect === '9:16' ? 'active' : ''}`} onClick={() => setAspect('9:16')} style={{ padding: '4px 10px', fontSize: 12 }}>9:16</button>
                  </div>
                )}
                <a className="btn sm" href={`/media/${active.id}/${aspect === '9:16' && active.hasVertical ? 'vertical.mp4' : 'master.mp4'}`} download><IconDownload size={13} /> MP4</a>
                <button className="btn sm" onClick={async () => {
                  const r = await p.postJson('/api/v1/episodes/export', { episodeId: active.id, format: 'fcpxml' });
                  if (r?.ok && r.content) {
                    const url = URL.createObjectURL(new Blob([r.content], { type: 'application/xml' }));
                    const a = document.createElement('a'); a.href = url; a.download = `${active.id}.fcpxml`; a.click();
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                    p.setToast({ msg: `FCPXML (${r.clipCount} clips) ✓` });
                  }
                }}>FCPXML</button>
                <button className="btn sm" onClick={async () => {
                  const r = await p.postJson('/api/v1/episodes/export', { episodeId: active.id, format: 'edl' });
                  if (r?.ok && r.content) {
                    const url = URL.createObjectURL(new Blob([r.content], { type: 'text/plain' }));
                    const a = document.createElement('a'); a.href = url; a.download = `${active.id}.edl`; a.click();
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                    p.setToast({ msg: `EDL (${r.clipCount} clips) ✓` });
                  }
                }}>EDL</button>
              </div>
            </div>

            {active.hasMaster ? (
              <video
                key={`${active.id}-${aspect}-${p.mediaVersion}`}
                controls
                className="stage-video"
                style={aspect === '9:16' ? { maxWidth: 320, margin: '0 auto' } : undefined}
                src={`/media/${active.id}/${aspect === '9:16' && active.hasVertical ? 'vertical.mp4' : 'master.mp4'}?v=${p.mediaVersion}`}
                onError={() => setVideoErr('Não foi possível decodificar o MP4. Verifique a aba QA Técnico.')}
              >
                {active.hasVtt && <track kind="subtitles" label="PT-BR" srcLang="pt" src={`/media/${active.id}/legendas.vtt?v=${p.mediaVersion}`} default />}
              </video>
            ) : (
              <div className="banner">{p.t.epNoMaster}</div>
            )}
            {videoErr && <div className="banner" style={{ marginTop: 10 }}>{videoErr}</div>}

            <div className="row-between" style={{ marginTop: 10 }}>
              <span className="muted">{p.t.epVoiceUsed}: <code>{active.qa?.motor_tts_efetivo || '—'}</code></span>
              <span className="muted">{p.t.epRenderUsed}: <code>{active.qa?.motor_render_efetivo || '—'}</code></span>
            </div>
          </div>

          <div className="seg-bar" style={{ marginTop: 16 }}>
            <button className={`seg-btn ${inspector === 'publicar' ? 'active' : ''}`} onClick={() => setInspector('publicar')}><IconSend size={14} /> {p.t.epTabPublish}</button>
            <button className={`seg-btn ${inspector === 'copy' ? 'active' : ''}`} onClick={() => setInspector('copy')}>{p.t.epTabCopy}</button>
            <button className={`seg-btn ${inspector === 'retencao' ? 'active' : ''}`} onClick={() => setInspector('retencao')}>{p.t.epTabRetention}</button>
            <button className={`seg-btn ${inspector === 'qa' ? 'active' : ''}`} onClick={() => setInspector('qa')}><IconShield size={14} /> {p.t.epTabQa}</button>
          </div>

          {inspector === 'publicar' && (
            <div className="panel">
              <div className="row-between" style={{ marginBottom: 12 }}>
                <h2>{p.t.epMultiPubTitle}</h2>
                <span className={`pill ${p.data.oauthStatus.productionMode && active.publicavel ? 'green' : 'amber'}`}>
                  {oauthReady && p.data.oauthStatus.productionMode && active.publicavel ? p.t.modeReal : p.t.modeTest}
                </span>
              </div>
              <div className="form-grid" style={{ marginBottom: 12 }}>
                <div className="field"><label>{p.t.epDestChannel}</label><input value={p.oneClickCanal} onChange={(e) => p.setOneClickCanal(e.target.value)} aria-label={p.t.epDestChannel} /></div>
                <div className="field"><label>{p.t.epPrivacy}</label>
                  <select value={p.oneClickPriv} onChange={(e) => p.setOneClickPriv(e.target.value as 'private' | 'unlisted' | 'public')} aria-label={p.t.epPrivacy}>
                    <option value="private">{p.t.epPrivPrivate}</option><option value="unlisted">{p.t.epPrivUnlisted}</option><option value="public">{p.t.epPrivPublic}</option>
                  </select>
                </div>
                <div className="field"><label>{p.t.epScheduleUtc}</label><input value={p.oneClickUtc} onChange={(e) => p.setOneClickUtc(e.target.value)} placeholder="2027-06-01T21:00:00Z" /></div>
              </div>
              <div className="row-between" style={{ paddingBottom: 14, borderBottom: '1px solid var(--border)', marginBottom: 14 }}>
                <label className="switch"><input type="checkbox" checked={p.oneClickOk} onChange={(e) => p.setOneClickOk(e.target.checked)} /><span className="switch-track" />{p.t.epConfirmReview}</label>
                <button className="btn emerald lg" disabled={p.loading || !active.youtube} onClick={() => p.publicarEmUmClique(active, editTitulo, editDesc)}>
                  <IconSend size={15} /> {p.t.epPublishYt}
                </button>
              </div>
              <div className="form-grid">
                <div className="field"><label>TikTok (mode)</label><select value={ttMode} onChange={(e) => setTtMode(e.target.value as 'direct' | 'inbox')}><option value="direct">Direct</option><option value="inbox">Inbox Draft</option></select></div>
                <div className="field"><label>TikTok ({p.t.epPrivacy})</label><select value={ttPrivacy} onChange={(e) => setTtPrivacy(e.target.value as 'SELF_ONLY' | 'PUBLIC_TO_EVERYONE')}><option value="SELF_ONLY">SELF_ONLY</option><option value="PUBLIC_TO_EVERYONE">{p.t.epPrivPublic}</option></select></div>
                <div className="field"><label>Instagram (HTTPS MP4 URL)</label><input value={igVideoUrl} onChange={(e) => setIgVideoUrl(e.target.value)} placeholder="https://your-cdn/video.mp4" /></div>
              </div>
              <div className="row" style={{ marginTop: 12 }}>
                <button className="btn" disabled={p.loading} onClick={() => p.postJson('/api/social/tiktok/publicar', { projectId: active.id, mode: ttMode, privacy: ttPrivacy }).then((r) => r?.ok && p.setToast({ msg: `TikTok: ${r.status}` }))}>{p.t.epPublishTiktok}</button>
                <button className="btn" disabled={p.loading || !igVideoUrl.trim()} onClick={() => p.postJson('/api/social/instagram/publicar', { projectId: active.id, videoUrl: igVideoUrl }).then((r) => r?.ok && p.setToast({ msg: `Reels: ${r.mediaId}` }))}>{p.t.epPublishIg}</button>
                {active.publicavel === 0 && active.id !== 'loja-001' && (
                  <button className="btn primary" style={{ marginLeft: 'auto' }} disabled={p.loading} onClick={() => p.postJson('/api/projeto/publicavel', { projectId: active.id, publicavel: true }).then((r) => r?.ok && p.setToast({ msg: 'Episódio liberado para API real.' }))}>Liberar p/ YouTube Real</button>
                )}
              </div>
            </div>
          )}

          {inspector === 'copy' && (
            <div className="panel">
              <div className="row-between" style={{ marginBottom: 14 }}>
                <div><h2>{p.t.epCopyTitle}</h2><p className="muted">{p.t.epCopyDesc}</p></div>
                <div className="row">
                  <button className="btn sm" disabled={p.loading} onClick={() => p.postJson('/api/copywriting/gerar', { projectId: active.id, useAI: true }).then((r) => r?.ok && p.setToast({ msg: r.aiUsed ? `${r.aiUsed}` : p.t.savedMsg }))}>
                    {p.t.epRefineAi}
                  </button>
                  <button className="btn primary sm" disabled={p.loading} onClick={() => p.postJson('/api/copywriting/gerar', { projectId: active.id }).then((r) => r?.ok && p.setToast({ msg: p.t.savedMsg }))}>
                    {p.t.epGenCopy}
                  </button>
                </div>
              </div>
              <div className="field" style={{ marginBottom: 10 }}><label>{p.t.epActiveTitle}</label><input value={editTitulo} onChange={(e) => setEditTitulo(e.target.value)} /></div>
              <div className="field" style={{ marginBottom: 12 }}><label>{p.t.epSeoDesc}</label><textarea rows={5} value={editDesc} onChange={(e) => setEditDesc(e.target.value)} /></div>
              <button className="btn emerald sm" disabled={p.loading} onClick={() => p.postJson('/api/copywriting/aplicar', { projectId: active.id, titulo: editTitulo, descricao: editDesc, capaSelecionada: editCapa }).then((r) => r?.ok && p.setToast({ msg: p.t.savedMsg }))}><IconCheck size={13} /> {p.t.epSaveCopy}</button>

              {active.copywriting && (
                <div style={{ marginTop: 16 }}>
                  {active.copywriting.titulos_opcoes.map((opt, idx) => (
                    <div key={opt.id} className={`title-opt ${idx === 0 ? 'win' : ''}`}>
                      <div>
                        <div style={{ fontSize: 13.5, fontWeight: 700 }}>{opt.texto}</div>
                        <div className="muted" style={{ fontSize: 11.5 }}>{opt.formula} • {opt.caracteres} chars • Thumb: {opt.thumb_par}</div>
                      </div>
                      <div className="row">
                        <span className="pill green">{opt.score_ctr}/100</span>
                        <button className="btn sm" onClick={() => setEditTitulo(opt.texto)}>Usar</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {active.capas.length > 0 && (
                <div className="thumbs" style={{ marginTop: 14 }}>
                  {active.capas.map((src, idx) => {
                    const rel = `capas/capa-${idx + 1}.jpg`;
                    return (
                      <button key={src} className={`thumb-pick ${editCapa === rel ? 'selected' : ''}`} onClick={() => setEditCapa(rel)}>
                        <img src={`${src}?v=${p.mediaVersion}`} alt={`Capa ${idx + 1}`} />
                        <span>Capa {idx + 1} {editCapa === rel ? '✓' : ''}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {inspector === 'retencao' && (
            <div className="panel">
              <h2 style={{ marginBottom: 10 }}>{p.t.epRetentionTitle}</h2>
              {active.youtube?.capitulos?.length ? (
                <table style={{ marginBottom: 16 }}>
                  <thead><tr><th>Tempo</th><th>Capítulo</th></tr></thead>
                  <tbody>{active.youtube.capitulos.map((c, i) => <tr key={i}><td><code>{c.tempo}</code></td><td>{c.titulo}</td></tr>)}</tbody>
                </table>
              ) : null}
              {active.retencao ? (
                <div className="beat-strip">
                  {active.retencao.beats.map((b) => (
                    <div key={b.id} className={`beat-card ${b.papel === 'payoff' ? 'payoff' : ''}`}>
                      <div className="row-between"><strong style={{ fontSize: 12 }}>{b.rotulo}</strong><code style={{ fontSize: 10 }}>{b.tempo_alvo}</code></div>
                      <div className="muted" style={{ fontSize: 11.5, marginTop: 4 }}>{b.metrica_visual} • SFX {b.sfx}</div>
                    </div>
                  ))}
                </div>
              ) : <p className="muted">Sem mapa de beats salvo para este episódio.</p>}
            </div>
          )}

          {inspector === 'qa' && (
            <div className="panel">
              <div className="row-between" style={{ marginBottom: 12 }}>
                <h2>{p.t.epQaTitle}</h2>
                <div className="row">
                  <button className="btn primary sm" disabled={p.loading} onClick={async () => {
                    const r = await p.postJson('/api/ai/vl-qa', { projectId: active.id });
                    if (r?.ok && r.resultado) { setVlResult(r.resultado); p.setToast({ msg: `${r.model}: ${r.resultado.score_visual}/100` }); }
                  }}>{p.t.epVlAudit}</button>
                  <button className="btn sm" disabled={p.loading} onClick={() => p.postJson('/api/qa/executar', { projectId: active.id }).then((r) => r?.ok && p.setToast({ msg: p.t.savedMsg }))}><IconRefresh size={13} /> {p.t.epRunQa}</button>
                </div>
              </div>
              {vlResult && (
                <div className="pub-strip" style={{ marginBottom: 14, marginTop: 0 }}>
                  <div className="row-between" style={{ marginBottom: 6 }}>
                    <strong>Auditoria Visual Open33.tech (VL)</strong>
                    <span className={`pill ${vlResult.score_visual >= 75 ? 'green' : 'amber'}`}>{vlResult.score_visual}/100</span>
                  </div>
                  <div className="muted" style={{ marginBottom: 6 }}>{vlResult.resumo}</div>
                  <div className="row">
                    <span className="pill">Legibilidade {vlResult.legibilidade}/10</span>
                    <span className="pill">Contraste {vlResult.contraste}/10</span>
                    <span className="pill">Gancho {vlResult.gancho_visual}/10</span>
                    {vlResult.texto_cortado && <span className="pill red">Texto cortado</span>}
                  </div>
                </div>
              )}
              {active.qa ? (
                <table>
                  <thead><tr><th>Check</th><th>Status</th><th>Evidência</th></tr></thead>
                  <tbody>
                    {active.qa.checks.map((c) => (
                      <tr key={c.codigo}>
                        <td><code>{c.codigo}</code></td>
                        <td><span className={`pill ${c.passou ? 'green' : c.nivel === 'erro' ? 'red' : 'amber'}`}>{c.passou ? 'OK' : c.nivel}</span></td>
                        <td className="muted">{c.mensagem}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : <p className="muted">Sem relatório QA ainda.</p>}
            </div>
          )}
        </div>
      ) : (
        <div className="panel"><p className="muted">{p.t.epNoEpisodes}</p></div>
      )}
    </div>
  );
};
