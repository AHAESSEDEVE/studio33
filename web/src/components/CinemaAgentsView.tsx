import React, { useEffect, useState } from 'react';
import { IconCheck, IconKey, IconRefresh, IconShield, IconSparkles } from './Icons';
import type { Messages, UiLocale } from '../i18n';
import type { BootstrapData } from '../types';

interface Props {
  data: BootstrapData;
  loading: boolean;
  postJson: (path: string, body: Record<string, unknown>) => Promise<any>;
  setToast: (t: { msg: string; err?: boolean } | null) => void;
  refresh: () => Promise<void>;
  locale: UiLocale;
  t: Messages;
}

const LABELS: Partial<Record<UiLocale, Record<string, string>>> = {
  'pt-BR': {
    subCinema: 'Cinema 33 (DOP & Motores)', subStudio: 'Agent Code Studio', subMcp: 'MCP & API v1',
    enginesTitle: 'Motores Híbridos — Dual-Engine Router',
    enginesSub: 'Alterne entre Cinema 2.5D grátis no CPU, ComfyUI local (Wan 2.2 / LTX-2 / LivePortrait) ou Higgsfield Cloud BYOK.',
    presetsTitle: 'Biblioteca DOP — 40 Movimentos de Câmera',
    all: 'Todos',
    estimateBtn: 'Estimar custo do plano',
    hfTitle: 'Higgsfield Cloud API (BYOK)',
    hfDesc: 'Chave pay-as-you-go de cloud.higgsfield.ai (Key ID + Key Secret). Guardada no cofre AES-256-GCM.',
    comfyTitle: 'ComfyUI Local / GPU Própria',
    comfyDesc: 'Alternativa open-source real (Wan 2.2 / LTX-2 / LivePortrait). Exige HTTPS se não for loopback.',
    probeBtn: 'Testar GPU / VRAM',
    castTitle: 'Elenco & Elementos Persistentes (Cast)',
    castDesc: 'Mantenha personagens, cenários e objetos consistentes entre cenas e episódios.',
    consentTxt: 'Confirmo uso original/autorizado (política anti-deepfake)',
    saveCastBtn: 'Salvar no elenco',
    studioTitle: 'Agent Code Studio (Sandbox Seguro)',
    studioDesc: 'Agentes programam cenas animadas offline (HTML/SVG/CSS + hf-seek) com auditoria estática + CSP estrito.',
    genSceneBtn: 'Programar nova cena',
    auditBtn: 'Auditar código HTML',
    saveCustomBtn: 'Salvar cena auditada',
    previewBtn: 'Renderizar prévia PNG',
    deleteBtn: 'Excluir',
    customHtmlLabel: 'Ou cole HTML customizado de um agente para auditar e salvar:',
    mcpTitle: 'Servidor MCP (Claude Code · Cursor · Antigravity)',
    mcpDesc: 'Conecte qualquer agente externo ao Estúdio 33 via stdio JSON-RPC 2.0 sem dependências.',
    keysTitle: 'Chaves de API Local v1 (/api/v1/*)',
    keysDesc: 'Tokens est33_ armazenados apenas como hash SHA-256, com escopos mínimos e revogação instantânea.',
    mintKeyBtn: 'Gerar nova chave',
    copyBtn: 'Copiar',
    revokeBtn: 'Revogar',
    keyOnceNote: 'Copie esta chave agora — ela não será exibida novamente:',
    openapiLabel: 'Especificação OpenAPI 3.1',
  },
  'pt-PT': {
    subCinema: 'Cinema 33 (DOP & Motores)', subStudio: 'Agent Code Studio', subMcp: 'MCP & API v1',
    enginesTitle: 'Motores Híbridos — Dual-Engine Router',
    enginesSub: 'Alterne entre Cinema 2.5D grátis no CPU, ComfyUI local (Wan 2.2 / LTX-2 / LivePortrait) ou Higgsfield Cloud BYOK.',
    presetsTitle: 'Biblioteca DOP — 40 Movimentos de Câmara',
    all: 'Todos',
    estimateBtn: 'Estimar custo do plano',
    hfTitle: 'Higgsfield Cloud API (BYOK)',
    hfDesc: 'Chave pay-as-you-go de cloud.higgsfield.ai guardada no cofre AES-256-GCM.',
    comfyTitle: 'ComfyUI Local / GPU Própria',
    comfyDesc: 'Alternativa open-source real (Wan 2.2 / LTX-2 / LivePortrait). Exige HTTPS fora de loopback.',
    probeBtn: 'Testar GPU / VRAM',
    castTitle: 'Elenco & Elementos Persistentes (Cast)',
    castDesc: 'Mantenha personagens, cenários e objetos consistentes entre cenas e episódios.',
    consentTxt: 'Confirmo uso original/autorizado (política anti-deepfake)',
    saveCastBtn: 'Guardar no elenco',
    studioTitle: 'Agent Code Studio (Sandbox Seguro)',
    studioDesc: 'Agentes programam cenas animadas offline (HTML/SVG/CSS + hf-seek) com auditoria estática + CSP estrito.',
    genSceneBtn: 'Programar nova cena',
    auditBtn: 'Auditar código HTML',
    saveCustomBtn: 'Guardar cena auditada',
    previewBtn: 'Gerar pré-visualização PNG',
    deleteBtn: 'Eliminar',
    customHtmlLabel: 'Ou cole HTML personalizado de um agente para auditar e guardar:',
    mcpTitle: 'Servidor MCP (Claude Code · Cursor · Antigravity)',
    mcpDesc: 'Ligue qualquer agente externo ao Estúdio 33 via stdio JSON-RPC 2.0 sem dependências.',
    keysTitle: 'Chaves de API Local v1 (/api/v1/*)',
    keysDesc: 'Tokens est33_ guardados apenas como hash SHA-256, com âmbitos mínimos e revogação instantânea.',
    mintKeyBtn: 'Gerar nova chave',
    copyBtn: 'Copiar',
    revokeBtn: 'Revogar',
    keyOnceNote: 'Copie esta chave agora — não voltará a ser mostrada:',
    openapiLabel: 'Especificação OpenAPI 3.1',
  },
  en: {
    subCinema: 'Cinema 33 (DOP & Engines)', subStudio: 'Agent Code Studio', subMcp: 'MCP & API v1',
    enginesTitle: 'Hybrid Engines — Dual-Engine Router',
    enginesSub: 'Switch between free CPU 2.5D Cinema, self-hosted ComfyUI (Wan 2.2 / LTX-2 / LivePortrait), or Higgsfield Cloud BYOK.',
    presetsTitle: 'DOP Library — 40 Camera Presets',
    all: 'All',
    estimateBtn: 'Estimate shot cost',
    hfTitle: 'Higgsfield Cloud API (BYOK)',
    hfDesc: 'Pay-as-you-go credentials from cloud.higgsfield.ai stored inside AES-256-GCM vault.',
    comfyTitle: 'ComfyUI Local / Own GPU',
    comfyDesc: 'Open-source local video engine (Wan 2.2 / LTX-2 / LivePortrait). HTTPS enforced outside loopback.',
    probeBtn: 'Probe GPU / VRAM',
    castTitle: 'Persistent Cast & Elements',
    castDesc: 'Keep characters, sets, and props consistent across chapters and episodes.',
    consentTxt: 'I confirm original/authorized persona usage (anti-deepfake policy)',
    saveCastBtn: 'Save to cast',
    studioTitle: 'Agent Code Studio (Secure Sandbox)',
    studioDesc: 'AI agents code offline-only animated HTML/SVG/CSS HyperFrames scenes with static audit + strict CSP.',
    genSceneBtn: 'Generate new scene',
    auditBtn: 'Audit HTML code',
    saveCustomBtn: 'Save audited scene',
    previewBtn: 'Render PNG preview',
    deleteBtn: 'Delete',
    customHtmlLabel: 'Or paste custom agent-authored HTML to audit and save:',
    mcpTitle: 'MCP Server (Claude Code · Cursor · Antigravity)',
    mcpDesc: 'Connect any MCP client to Studio 33 over dependency-free stdio JSON-RPC 2.0.',
    keysTitle: 'Local API v1 Keys (/api/v1/*)',
    keysDesc: 'Scoped est33_ Bearer tokens stored exclusively as SHA-256 hashes with instant revocation.',
    mintKeyBtn: 'Mint new key',
    copyBtn: 'Copy',
    revokeBtn: 'Revoke',
    keyOnceNote: 'Copy this key now — it will never be shown again:',
    openapiLabel: 'OpenAPI 3.1 Spec',
  },
  es: {
    subCinema: 'Cine 33 (DOP & Motores)', subStudio: 'Agent Code Studio', subMcp: 'MCP & API v1',
    enginesTitle: 'Motores Híbridos — Dual-Engine Router',
    enginesSub: 'Cambia entre Cine 2.5D gratis en CPU, ComfyUI local (Wan 2.2 / LTX-2 / LivePortrait) o Higgsfield Cloud BYOK.',
    presetsTitle: 'Biblioteca DOP — 40 Movimientos de Cámara',
    all: 'Todos',
    estimateBtn: 'Estimar coste del plano',
    hfTitle: 'Higgsfield Cloud API (BYOK)',
    hfDesc: 'Credenciales pay-as-you-go de cloud.higgsfield.ai guardadas en cofre AES-256-GCM.',
    comfyTitle: 'ComfyUI Local / GPU Propia',
    comfyDesc: 'Alternativa open-source real (Wan 2.2 / LTX-2 / LivePortrait). HTTPS obligatorio fuera de loopback.',
    probeBtn: 'Probar GPU / VRAM',
    castTitle: 'Elenco y Elementos Persistentes',
    castDesc: 'Mantén personajes, escenarios y objetos consistentes entre escenas y episodios.',
    consentTxt: 'Confirmo uso original/autorizado (política anti-deepfake)',
    saveCastBtn: 'Guardar en elenco',
    studioTitle: 'Agent Code Studio (Sandbox Seguro)',
    studioDesc: 'Los agentes programan escenas animadas offline (HTML/SVG/CSS + hf-seek) con auditoría estática + CSP estricto.',
    genSceneBtn: 'Programar nueva escena',
    auditBtn: 'Auditar código HTML',
    saveCustomBtn: 'Guardar escena auditada',
    previewBtn: 'Renderizar vista PNG',
    deleteBtn: 'Eliminar',
    customHtmlLabel: 'O pega HTML personalizado de un agente para auditar y guardar:',
    mcpTitle: 'Servidor MCP (Claude Code · Cursor · Antigravity)',
    mcpDesc: 'Conecta cualquier agente externo a Estudio 33 vía stdio JSON-RPC 2.0 sin dependencias.',
    keysTitle: 'Claves de API Local v1 (/api/v1/*)',
    keysDesc: 'Tokens est33_ almacenados solo como hash SHA-256 con permisos mínimos y revocación inmediata.',
    mintKeyBtn: 'Generar clave',
    copyBtn: 'Copiar',
    revokeBtn: 'Revocar',
    keyOnceNote: 'Copia esta clave ahora — no se volverá a mostrar:',
    openapiLabel: 'Especificación OpenAPI 3.1',
  },
  'zh-CN': {
    subCinema: '电影工坊 33 (运镜与引擎)', subStudio: '智能体代码工坊', subMcp: 'MCP 与 API v1',
    enginesTitle: '混合视频引擎 — 双引擎路由器',
    enginesSub: '自由切换免费 CPU 2.5D 电影运镜、本地 ComfyUI (Wan 2.2 / LTX-2 / LivePortrait) 或 Higgsfield Cloud BYOK。',
    presetsTitle: 'DOP 电影运镜库 — 40 种预设',
    all: '全部',
    estimateBtn: '估算镜头成本',
    hfTitle: 'Higgsfield Cloud API (BYOK)',
    hfDesc: '来自 cloud.higgsfield.ai 的按量付费密钥，加密保存于本地 AES-256-GCM 保险库。',
    comfyTitle: '本地 ComfyUI / 自有显卡',
    comfyDesc: '开源本地视频引擎（Wan 2.2 / LTX-2 / LivePortrait），非本机地址强制 HTTPS。',
    probeBtn: '检测 GPU / 显存',
    castTitle: '持久化角色与场景库 (Cast)',
    castDesc: '在多章节和多集视频中保持角色、场景与道具一致。',
    consentTxt: '我确认此形象为原创或已授权（防伪造政策）',
    saveCastBtn: '保存到角色库',
    studioTitle: '智能体代码工坊（安全沙箱）',
    studioDesc: 'AI 智能体可离线编写 HTML/SVG/CSS 动态镜头，自动执行静态安全审计与严格 CSP 注入。',
    genSceneBtn: '生成新场景',
    auditBtn: '安全审计 HTML',
    saveCustomBtn: '保存已审计场景',
    previewBtn: '渲染 PNG 预览',
    deleteBtn: '删除',
    customHtmlLabel: '或粘贴智能体编写的 HTML 代码进行安全审计并保存：',
    mcpTitle: 'MCP 服务 (Claude Code · Cursor · Antigravity)',
    mcpDesc: '通过零依赖 stdio JSON-RPC 2.0 让任意外部智能体直接调用 Estúdio 33。',
    keysTitle: '本地 API v1 密钥 (/api/v1/*)',
    keysDesc: 'est33_ 访问令牌仅以 SHA-256 哈希存储，支持最小权限与即时吊销。',
    mintKeyBtn: '生成新密钥',
    copyBtn: '复制',
    revokeBtn: '吊销',
    keyOnceNote: '请立即复制此密钥 — 之后不会再次显示：',
    openapiLabel: 'OpenAPI 3.1 文档',
  },
};

const MCP_SNIPPET = `{
  "mcpServers": {
    "estudio33": {
      "command": "node",
      "args": ["<PATH_TO_ESTUDIO_33>/estudio.mjs", "mcp"]
    }
  }
}`;

export const CinemaAgentsView: React.FC<Props> = ({ data, loading, postJson, setToast, refresh, locale }) => {
  const L = LABELS[locale] || LABELS.en!;
  const [sub, setSub] = useState<'cinema' | 'studio' | 'mcp'>('cinema');

  // Cinema 33 state
  const [catFilter, setCatFilter] = useState('all');
  const [selPreset, setSelPreset] = useState('dolly_in_slow');
  const [estEngine, setEstEngine] = useState<'cinema_25d_cpu' | 'comfyui_local' | 'higgsfield_cloud'>('cinema_25d_cpu');
  const [estDur, setEstDur] = useState(5);
  const [estimateRes, setEstimateRes] = useState<any>(null);
  const [hfId, setHfId] = useState('');
  const [hfSec, setHfSec] = useState('');
  const [hfWh, setHfWh] = useState('');
  const [comfyUrl, setComfyUrl] = useState(data.cinemaStatus?.comfyui?.baseUrl || 'http://127.0.0.1:8188');
  const [comfyFamily, setComfyFamily] = useState(data.cinemaStatus?.comfyui?.workflowFamily || 'wan22_5b');
  const [comfyEnabled, setComfyEnabled] = useState(Boolean(data.cinemaStatus?.comfyui?.enabled));
  const [comfyProbe, setComfyProbe] = useState<any>(null);
  const [castId, setCastId] = useState('');
  const [castName, setCastName] = useState('');
  const [castDesc, setCastDesc] = useState('');
  const [castConsent, setCastConsent] = useState(false);

  // Agent Code Studio state
  const [scTitle, setScTitle] = useState('AI Revenue Surge');
  const [scPrompt, setScPrompt] = useState('Clean animated editorial hook showing revenue momentum with crisp contrast.');
  const [scVariant, setScVariant] = useState<'orbital_hud' | 'data_pulse' | 'kinetic_quote' | 'split_reveal' | 'bar_race' | 'kpi_ticker'>('orbital_hud');
  const [scOrient, setScOrient] = useState<'horizontal' | 'vertical'>('horizontal');
  const [scUseAi, setScUseAi] = useState(false);
  const [customHtml, setCustomHtml] = useState('');
  const [auditRes, setAuditRes] = useState<any>(null);
  const [previewTick, setPreviewTick] = useState(Date.now());

  // Multi-shot Storyboard Planner state
  const [sbTitle, setSbTitle] = useState('How Local AI Cuts Video Costs');
  const [sbBeats, setSbBeats] = useState('Shock hook\nStudio setup\nCPU render pipeline\nBenchmark proof\nCost twist\nFinal payoff');
  const [sbOrient, setSbOrient] = useState<'horizontal' | 'vertical'>('horizontal');
  const [sbPlan, setSbPlan] = useState<any>(null);

  // MCP & API Keys state
  const [newKeyLabel, setNewKeyLabel] = useState('Claude Code / Cursor');
  const [scopeRead, setScopeRead] = useState(true);
  const [scopeScenes, setScopeScenes] = useState(true);
  const [scopeCinema, setScopeCinema] = useState(true);
  const [mintedSecret, setMintedSecret] = useState<string | null>(null);

  // Outbound Webhooks state (UI CSRF protected)
  const [webhooks, setWebhooks] = useState<Array<{ id: string; label: string; url: string; events: string[]; secret_hint: string; enabled: boolean }>>([]);
  const [whLabel, setWhLabel] = useState('Local n8n / Automation');
  const [whUrl, setWhUrl] = useState('https://');
  const [whSecretOnce, setWhSecretOnce] = useState<string | null>(null);

  const loadWebhooks = async () => {
    try {
      const resp = await fetch('/api/v1/webhooks', { headers: { 'X-Estudio-Token': data.csrfToken } });
      if (resp.ok) {
        const j = await resp.json();
        if (Array.isArray(j.webhooks)) setWebhooks(j.webhooks);
      }
    } catch { /* ignore */ }
  };

  useEffect(() => {
    if (sub === 'mcp') void loadWebhooks();
  }, [sub]);

  const downloadBlob = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const presets = data.cameraPresets || [];
  const filteredPresets = catFilter === 'all' ? presets : presets.filter((p) => p.category === catFilter);
  const cats = ['all', 'push', 'pull', 'pan', 'orbital', 'aerial', 'handheld', 'optical', 'dramatic'];
  const scenes = data.agentScenes || [];
  const cast = data.castElements || [];
  const apiKeys = data.apiKeys || [];

  const copyText = async (txt: string) => {
    try { await navigator.clipboard.writeText(txt); setToast({ msg: `${L.copyBtn} ✓` }); } catch { setToast({ msg: 'Copy failed', err: true }); }
  };

  return (
    <div>
      <div className="seg-bar">
        <button className={`seg-btn ${sub === 'cinema' ? 'active' : ''}`} onClick={() => setSub('cinema')}><IconSparkles size={14} /> {L.subCinema}</button>
        <button className={`seg-btn ${sub === 'studio' ? 'active' : ''}`} onClick={() => setSub('studio')}><IconShield size={14} /> {L.subStudio}</button>
        <button className={`seg-btn ${sub === 'mcp' ? 'active' : ''}`} onClick={() => setSub('mcp')}><IconKey size={14} /> {L.subMcp}</button>
      </div>

      {/* SUB-TAB 1: CINEMA 33 */}
      {sub === 'cinema' && (
        <div>
          <div className="panel" style={{ marginBottom: 16 }}>
            <div className="panel-head">
              <div><h2>{L.enginesTitle}</h2><p>{L.enginesSub}</p></div>
              <span className="pill green">{presets.length} DOP</span>
            </div>
            <div className="int-grid">
              {(data.cinemaStatus?.engines || []).map((eng) => (
                <div
                  key={eng.id}
                  className="int-card"
                  style={{ borderColor: estEngine === eng.id ? '#ff5b37' : eng.ready ? 'rgba(46,229,157,0.34)' : undefined, cursor: 'pointer' }}
                  onClick={() => setEstEngine(eng.id as typeof estEngine)}
                >
                  <div className="row-between">
                    <strong>{eng.name}</strong>
                    <span className={`pill ${eng.ready ? 'green' : 'amber'}`}>{eng.ready ? 'OK' : 'Setup'}</span>
                  </div>
                  <div className="muted" style={{ fontSize: 12 }}>{eng.costLabel} • {eng.gpuRequired ? 'GPU 8–24 GB' : 'Any PC'}</div>
                </div>
              ))}
            </div>
            <div className="row" style={{ marginTop: 12, gap: 10, flexWrap: 'wrap' }}>
              <select value={selPreset} onChange={(e) => setSelPreset(e.target.value)}>
                {presets.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.lensMm}mm {p.aperture})</option>)}
              </select>
              <input type="number" min={2} max={30} value={estDur} onChange={(e) => setEstDur(Number(e.target.value) || 5)} style={{ width: 84 }} aria-label="Duration seconds" />
              <button className="btn primary sm" disabled={loading} onClick={async () => {
                const r = await postJson('/api/v1/cinema/estimate', { engine: estEngine, cameraPresetId: selPreset, durationSec: estDur });
                if (r?.ok) setEstimateRes(r.estimate);
              }}>{L.estimateBtn}</button>
              {estimateRes && (
                <span className="pill green">US$ {estimateRes.estimatedUsd} · R$ {estimateRes.estimatedBrl} — {estimateRes.note}</span>
              )}
            </div>
          </div>

          <div className="panel" style={{ marginBottom: 16 }}>
            <div className="row-between" style={{ marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
              <div>
                <h2>Multi-Shot Storyboard Planner (FCPXML &amp; EDL)</h2>
                <p>Auto-assign diverse DOP presets across all {presets.length} movements, estimate shot cost, and export directly to DaVinci Resolve / Final Cut / Premiere.</p>
              </div>
              {sbPlan && (
                <div className="row" style={{ gap: 6 }}>
                  <button className="btn sm" onClick={() => downloadBlob(sbPlan.fcpxml, `${sbPlan.id}.fcpxml`, 'application/xml')}>Export .fcpxml</button>
                  <button className="btn sm" onClick={() => downloadBlob(sbPlan.edl, `${sbPlan.id}.edl`, 'text/plain')}>Export .edl</button>
                </div>
              )}
            </div>
            <div className="form-grid" style={{ marginBottom: 8 }}>
              <input value={sbTitle} onChange={(e) => setSbTitle(e.target.value)} placeholder="Storyboard title" />
              <select value={sbOrient} onChange={(e) => setSbOrient(e.target.value as 'horizontal' | 'vertical')}>
                <option value="horizontal">16:9 (YouTube)</option>
                <option value="vertical">9:16 (Shorts / Reels)</option>
              </select>
              <button className="btn emerald sm" disabled={loading || !sbTitle.trim()} onClick={async () => {
                const beats = sbBeats.split('\n').map((s) => s.trim()).filter(Boolean);
                const r = await postJson('/api/v1/cinema/storyboard', { title: sbTitle, beats, engine: estEngine, orientation: sbOrient });
                if (r?.ok && r.plan) { setSbPlan(r.plan); setToast({ msg: `Storyboard: ${r.plan.shots.length} shots • ${r.plan.totalDurationSec}s` }); }
              }}>Plan Storyboard</button>
            </div>
            <textarea rows={3} style={{ width: '100%', marginBottom: 10, fontSize: 12 }} value={sbBeats} onChange={(e) => setSbBeats(e.target.value)} placeholder="One visual beat per line..." />
            {sbPlan && (
              <div>
                <div className="row" style={{ gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
                  <span className="pill green">{sbPlan.shots.length} shots</span>
                  <span className="pill">{sbPlan.totalDurationSec}s</span>
                  <span className="pill amber">Est. US$ {sbPlan.totalEstimatedUsd} · R$ {sbPlan.totalEstimatedBrl}</span>
                </div>
                <table>
                  <thead><tr><th>#</th><th>Role</th><th>DOP Preset</th><th>Lens</th><th>Dur</th><th>Est.</th></tr></thead>
                  <tbody>
                    {sbPlan.shots.map((sh: any) => (
                      <tr key={sh.id}>
                        <td>{sh.index}</td>
                        <td><span className="pill">{sh.role}</span></td>
                        <td><strong>{sh.cameraPresetName}</strong></td>
                        <td>{sh.lensMm}mm {sh.aperture}</td>
                        <td>{sh.durationSec}s</td>
                        <td>US$ {sh.estimatedUsd}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="panel" style={{ marginBottom: 16 }}>
            <div className="row-between" style={{ marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
              <h2>{L.presetsTitle}</h2>
              <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
                {cats.map((c) => (
                  <button key={c} className={`btn sm ${catFilter === c ? 'primary' : ''}`} onClick={() => setCatFilter(c)}>{c === 'all' ? L.all : c}</button>
                ))}
              </div>
            </div>
            <div className="voice-grid">
              {filteredPresets.map((p) => (
                <div key={p.id} className={`voice-card ${selPreset === p.id ? 'selected' : ''}`} style={{ gap: 6, cursor: 'pointer' }} onClick={() => setSelPreset(p.id)}>
                  <div className="row-between">
                    <strong style={{ fontSize: 13 }}>{p.name}</strong>
                    <span className="pill">{p.lensMm}mm</span>
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    <span className="pill amber">{p.category}</span>
                    <span className="pill">{p.aperture}</span>
                    <span className="pill green">{p.intensity}</span>
                  </div>
                  <div className="muted" style={{ fontSize: 11 }}>{p.promptModifier}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="int-grid" style={{ marginBottom: 16 }}>
            <div className="int-card">
              <div className="row-between">
                <strong>{L.hfTitle}</strong>
                <span className={`pill ${data.cinemaStatus?.higgsfield.configured ? 'green' : 'amber'}`}>
                  {data.cinemaStatus?.higgsfield.configured ? 'Connected' : 'BYOK'}
                </span>
              </div>
              <div className="muted">{L.hfDesc}</div>
              <input type="password" placeholder="HF_API_KEY_ID" value={hfId} onChange={(e) => setHfId(e.target.value)} />
              <input type="password" placeholder="HF_API_KEY_SECRET" value={hfSec} onChange={(e) => setHfSec(e.target.value)} />
              <input type="password" placeholder="whsec_... (optional webhook secret)" value={hfWh} onChange={(e) => setHfWh(e.target.value)} />
              <div className="row">
                <button className="btn emerald sm" disabled={loading || hfId.trim().length < 6 || hfSec.trim().length < 12} onClick={async () => {
                  const r = await postJson('/api/v1/cinema/higgsfield/key', { keyId: hfId, keySecret: hfSec, webhookSecret: hfWh || undefined });
                  if (r?.ok) { setHfId(''); setHfSec(''); setHfWh(''); setToast({ msg: 'Higgsfield ✓' }); }
                }}>{L.saveCastBtn}</button>
                {data.cinemaStatus?.higgsfield.configured && (
                  <button className="btn danger sm" onClick={() => postJson('/api/v1/cinema/higgsfield/key', { clear: true })}>{L.deleteBtn}</button>
                )}
              </div>
            </div>

            <div className="int-card">
              <div className="row-between">
                <strong>{L.comfyTitle}</strong>
                <span className={`pill ${comfyEnabled ? 'green' : 'amber'}`}>{comfyEnabled ? 'Enabled' : 'Optional'}</span>
              </div>
              <div className="muted">{L.comfyDesc}</div>
              <input value={comfyUrl} onChange={(e) => setComfyUrl(e.target.value)} placeholder="http://127.0.0.1:8188" />
              <select value={comfyFamily} onChange={(e) => setComfyFamily(e.target.value)}>
                <option value="wan22_5b">Wan 2.2 TI2V-5B (8–12 GB VRAM)</option>
                <option value="wan22_14b">Wan 2.2 14B MoE (16–24 GB VRAM)</option>
                <option value="ltx2">LTX-2 (fast / low-VRAM)</option>
                <option value="liveportrait">LivePortrait (talking-head)</option>
              </select>
              <label className="switch">
                <input type="checkbox" checked={comfyEnabled} onChange={(e) => setComfyEnabled(e.target.checked)} />
                <span className="switch-track" /> Active
              </label>
              <div className="row">
                <button className="btn emerald sm" disabled={loading} onClick={() => postJson('/api/v1/cinema/comfyui/config', { enabled: comfyEnabled, baseUrl: comfyUrl, workflowFamily: comfyFamily }).then((r) => r?.ok && setToast({ msg: 'ComfyUI ✓' }))}>Save</button>
                <button className="btn sm" onClick={async () => {
                  const res = await fetch('/api/v1/cinema/comfyui/probe', { headers: { 'X-Estudio-Token': data.csrfToken } });
                  const j = await res.json();
                  setComfyProbe(j);
                }}><IconRefresh size={13} /> {L.probeBtn}</button>
              </div>
              {comfyProbe && (
                <div className="muted" style={{ fontSize: 11.5 }}>
                  {comfyProbe.reachable ? `${comfyProbe.deviceName || 'GPU'} • ${comfyProbe.vramTotalGb ?? '?'} GB VRAM (${comfyProbe.recommendedTier})` : 'Offline / unreachable — CPU 2.5D active.'}
                </div>
              )}
            </div>
          </div>

          <div className="panel">
            <div className="panel-head"><div><h2>{L.castTitle}</h2><p>{L.castDesc}</p></div></div>
            <div className="form-grid" style={{ marginBottom: 10 }}>
              <input placeholder="ID (e.g. host_alex)" value={castId} onChange={(e) => setCastId(e.target.value)} />
              <input placeholder="Name" value={castName} onChange={(e) => setCastName(e.target.value)} />
              <input placeholder="Visual description" value={castDesc} onChange={(e) => setCastDesc(e.target.value)} />
            </div>
            <div className="row-between" style={{ marginBottom: 12 }}>
              <label className="switch"><input type="checkbox" checked={castConsent} onChange={(e) => setCastConsent(e.target.checked)} /><span className="switch-track" />{L.consentTxt}</label>
              <button className="btn primary sm" disabled={loading || !castId.trim() || !castName.trim() || !castDesc.trim()} onClick={() => postJson('/api/v1/cinema/cast', { id: castId, name: castName, description: castDesc, consent_confirmed: castConsent }).then((r) => { if (r?.ok) { setCastId(''); setCastName(''); setCastDesc(''); setToast({ msg: 'Cast ✓' }); } })}>{L.saveCastBtn}</button>
            </div>
            {cast.length > 0 && (
              <div className="voice-grid">
                {cast.map((c) => (
                  <div key={c.id} className="voice-card" style={{ gap: 6 }}>
                    <div className="row-between"><strong>{c.name}</strong><span className="pill green">{c.kind}</span></div>
                    <div className="muted" style={{ fontSize: 11.5 }}>{c.description}</div>
                    <div className="row-between">
                      <code>seed:{c.seed}</code>
                      <button className="btn danger sm" onClick={() => postJson('/api/v1/cinema/cast/delete', { id: c.id })}>{L.deleteBtn}</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 2: AGENT CODE STUDIO */}
      {sub === 'studio' && (
        <div>
          <div className="panel" style={{ marginBottom: 16 }}>
            <div className="panel-head"><div><h2>{L.studioTitle}</h2><p>{L.studioDesc}</p></div></div>
            <div className="form-grid" style={{ marginBottom: 10 }}>
              <input value={scTitle} onChange={(e) => setScTitle(e.target.value)} placeholder="Scene title" />
              <select value={scVariant} onChange={(e) => setScVariant(e.target.value as typeof scVariant)}>
                <option value="orbital_hud">Orbital HUD</option>
                <option value="data_pulse">Data Pulse SVG</option>
                <option value="kinetic_quote">Kinetic Quote</option>
                <option value="split_reveal">Split Reveal</option>
                <option value="bar_race">Bar Chart Race</option>
                <option value="kpi_ticker">KPI Ticker</option>
              </select>
              <select value={scOrient} onChange={(e) => setScOrient(e.target.value as typeof scOrient)}>
                <option value="horizontal">16:9</option>
                <option value="vertical">9:16</option>
              </select>
            </div>
            <input className="composer-input" style={{ width: '100%', marginBottom: 10 }} value={scPrompt} onChange={(e) => setScPrompt(e.target.value)} />
            <div className="row-between" style={{ marginBottom: 14 }}>
              <label className="switch"><input type="checkbox" checked={scUseAi} onChange={(e) => setScUseAi(e.target.checked)} /><span className="switch-track" />AI Coder (Open33 VL)</label>
              <button className="btn emerald" disabled={loading || !scTitle.trim()} onClick={async () => {
                const r = await postJson('/api/v1/scenes/generate', { title: scTitle, prompt: scPrompt, variant: scVariant, orientation: scOrient, cameraPresetId: selPreset, useAI: scUseAi });
                if (r?.ok) { setAuditRes(r.audit); setToast({ msg: `${r.record.id} (${r.provider}) • ${r.audit.score}/100` }); }
              }}><IconSparkles size={14} /> {L.genSceneBtn}</button>
            </div>

            <details>
              <summary className="muted" style={{ cursor: 'pointer', fontSize: 12.5 }}>{L.customHtmlLabel}</summary>
              <textarea rows={6} style={{ width: '100%', marginTop: 10, fontFamily: 'monospace', fontSize: 11.5 }} value={customHtml} onChange={(e) => setCustomHtml(e.target.value)} placeholder="<!DOCTYPE html> ... data-composition-id='x' ... hf-seek ..." />
              <div className="row" style={{ marginTop: 8 }}>
                <button className="btn sm" onClick={() => postJson('/api/v1/scenes/audit', { html: customHtml }).then((r) => r?.audit && setAuditRes(r.audit))}><IconShield size={13} /> {L.auditBtn}</button>
                <button className="btn primary sm" disabled={!customHtml.trim()} onClick={() => postJson('/api/v1/scenes', { title: scTitle || 'Custom Scene', html: customHtml, orientation: scOrient }).then((r) => r && setAuditRes(r.audit))}>{L.saveCustomBtn}</button>
              </div>
            </details>

            {auditRes && (
              <div className="banner" style={{ marginTop: 12, borderColor: auditRes.passed ? 'rgba(46,229,157,0.45)' : 'rgba(255,90,103,0.45)' }}>
                <strong>{auditRes.passed ? 'PASS' : 'BLOCKED'} • {auditRes.score}/100 ({auditRes.bytes} B)</strong>
                {auditRes.findings?.length > 0 && (
                  <div className="muted" style={{ marginTop: 4 }}>{auditRes.findings.map((f: any) => `[${f.severity}] ${f.message}`).join(' · ')}</div>
                )}
              </div>
            )}
          </div>

          <div className="voice-grid">
            {scenes.map((sc) => {
              const latest = sc.versions[sc.versions.length - 1];
              return (
                <div key={sc.id} className="voice-card" style={{ gap: 8 }}>
                  {sc.preview_url && (
                    <img src={`${sc.preview_url}?v=${previewTick}`} alt={sc.title} style={{ width: '100%', borderRadius: 8, background: '#050608' }} />
                  )}
                  <div className="row-between">
                    <strong style={{ fontSize: 13 }}>{sc.title}</strong>
                    <span className={`pill ${sc.status === 'approved_sandbox' ? 'green' : 'red'}`}>{latest?.audit?.score ?? 0}/100</span>
                  </div>
                  <div className="muted" style={{ fontSize: 11 }}>{sc.id} • v{sc.active_version} • {sc.orientation} • {sc.camera_preset}</div>
                  <div className="row" style={{ marginTop: 'auto', gap: 6 }}>
                    <button className="btn sm primary" disabled={loading || sc.status !== 'approved_sandbox'} onClick={async () => {
                      const r = await postJson('/api/v1/scenes/preview', { id: sc.id });
                      if (r?.ok) { setPreviewTick(Date.now()); await refresh(); setToast({ msg: 'Preview ✓' }); }
                    }}>{L.previewBtn}</button>
                    <button className="btn sm danger" onClick={() => postJson('/api/v1/scenes/delete', { id: sc.id })}>{L.deleteBtn}</button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: MCP & API v1 */}
      {sub === 'mcp' && (
        <div>
          <div className="panel" style={{ marginBottom: 16 }}>
            <div className="row-between" style={{ marginBottom: 10 }}>
              <div><h2>{L.mcpTitle}</h2><p>{L.mcpDesc}</p></div>
              <button className="btn sm" onClick={() => void copyText(MCP_SNIPPET)}>{L.copyBtn}</button>
            </div>
            <pre style={{ padding: 14, background: '#090a0e', borderRadius: 10, border: '1px solid var(--border)', fontSize: 12, overflowX: 'auto' }}>{MCP_SNIPPET}</pre>
          </div>

          <div className="panel">
            <div className="row-between" style={{ marginBottom: 12 }}>
              <div><h2>{L.keysTitle}</h2><p>{L.keysDesc}</p></div>
              <a className="btn sm" href="/api/v1/openapi.json" target="_blank" rel="noopener noreferrer">{L.openapiLabel} ↗</a>
            </div>
            <div className="row" style={{ gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
              <input value={newKeyLabel} onChange={(e) => setNewKeyLabel(e.target.value)} placeholder="Label" style={{ minWidth: 220 }} />
              <label className="switch"><input type="checkbox" checked={scopeRead} onChange={(e) => setScopeRead(e.target.checked)} /><span className="switch-track" />read</label>
              <label className="switch"><input type="checkbox" checked={scopeScenes} onChange={(e) => setScopeScenes(e.target.checked)} /><span className="switch-track" />scenes:write</label>
              <label className="switch"><input type="checkbox" checked={scopeCinema} onChange={(e) => setScopeCinema(e.target.checked)} /><span className="switch-track" />cinema:write</label>
              <button className="btn emerald sm" disabled={loading} onClick={async () => {
                const scopes = [scopeRead ? 'read' : '', scopeScenes ? 'scenes:write' : '', scopeCinema ? 'cinema:write' : ''].filter(Boolean);
                const r = await postJson('/api/v1/keys', { label: newKeyLabel, scopes });
                if (r?.ok && r.key) { setMintedSecret(r.key); setToast({ msg: 'API Key ✓' }); }
              }}><IconCheck size={13} /> {L.mintKeyBtn}</button>
            </div>
            {mintedSecret && (
              <div className="banner live" style={{ marginBottom: 12 }}>
                <div>
                  <div style={{ fontSize: 12, marginBottom: 4 }}>{L.keyOnceNote}</div>
                  <code style={{ wordBreak: 'break-all' }}>{mintedSecret}</code>
                </div>
                <button className="btn sm" onClick={() => void copyText(mintedSecret)}>{L.copyBtn}</button>
              </div>
            )}
            <table>
              <thead><tr><th>Label</th><th>Prefix</th><th>Scopes</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {apiKeys.map((k) => (
                  <tr key={k.id}>
                    <td><strong>{k.label}</strong></td>
                    <td><code>{k.prefix}</code></td>
                    <td>{k.scopes.join(', ')}</td>
                    <td><span className={`pill ${k.revoked_at ? 'red' : 'green'}`}>{k.revoked_at ? 'Revoked' : 'Active'}</span></td>
                    <td>
                      {!k.revoked_at && (
                        <button className="btn danger sm" onClick={() => postJson('/api/v1/keys/revoke', { id: k.id })}>{L.revokeBtn}</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="panel" style={{ marginTop: 16 }}>
            <div className="row-between" style={{ marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
              <div>
                <h2>Outbound Webhooks (HMAC-SHA256 · SSRF-Guarded)</h2>
                <p>Send signed local events to n8n, Zapier, Discord, Slack, or custom automation endpoints (HTTPS or 127.0.0.1 only).</p>
              </div>
              <button className="btn sm" onClick={() => void loadWebhooks()}><IconRefresh size={13} /> Refresh</button>
            </div>
            <div className="form-grid" style={{ marginBottom: 10 }}>
              <input value={whLabel} onChange={(e) => setWhLabel(e.target.value)} placeholder="Webhook label" />
              <input value={whUrl} onChange={(e) => setWhUrl(e.target.value)} placeholder="https://hooks.example.com/studio33" />
              <button className="btn emerald sm" disabled={loading || !whUrl.trim()} onClick={async () => {
                try {
                  const resp = await fetch('/api/v1/webhooks', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'X-Estudio-Token': data.csrfToken },
                    body: JSON.stringify({ label: whLabel, url: whUrl, events: ['episode.ready', 'openclip.completed', 'scene.rendered'] }),
                  });
                  const r = await resp.json();
                  if (!resp.ok) { setToast({ msg: r.error || 'Webhook error', err: true }); return; }
                  setWhSecretOnce(r.signingSecret);
                  await loadWebhooks();
                  setToast({ msg: 'Webhook created ✓' });
                } catch (err) { setToast({ msg: (err as Error).message, err: true }); }
              }}><IconCheck size={13} /> Add webhook</button>
            </div>
            {whSecretOnce && (
              <div className="banner live" style={{ marginBottom: 12 }}>
                <div>
                  <div style={{ fontSize: 12, marginBottom: 4 }}>Signing secret (shown once — verify <code>X-Estudio33-Signature</code>):</div>
                  <code style={{ wordBreak: 'break-all' }}>{whSecretOnce}</code>
                </div>
                <button className="btn sm" onClick={() => void copyText(whSecretOnce)}>{L.copyBtn}</button>
              </div>
            )}
            <table>
              <thead><tr><th>Label</th><th>URL</th><th>Events</th><th>Secret</th><th></th></tr></thead>
              <tbody>
                {webhooks.length === 0 ? (
                  <tr><td colSpan={5} className="muted" style={{ textAlign: 'center', padding: 14 }}>No webhooks configured yet.</td></tr>
                ) : webhooks.map((w) => (
                  <tr key={w.id}>
                    <td><strong>{w.label}</strong></td>
                    <td><code style={{ fontSize: 11 }}>{w.url}</code></td>
                    <td style={{ fontSize: 11 }}>{w.events.join(', ')}</td>
                    <td><code>{w.secret_hint}</code></td>
                    <td className="row" style={{ gap: 6 }}>
                      <button className="btn sm" onClick={async () => {
                        const resp = await fetch('/api/v1/webhooks/test', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json', 'X-Estudio-Token': data.csrfToken },
                          body: JSON.stringify({ id: w.id }),
                        });
                        const r = await resp.json();
                        setToast({ msg: r.ok ? `Ping OK (HTTP ${r.status})` : `Ping failed: ${r.error || r.status}`, err: !r.ok });
                      }}>Ping</button>
                      <button className="btn danger sm" onClick={async () => {
                        const resp = await fetch('/api/v1/webhooks', {
                          method: 'DELETE',
                          headers: { 'Content-Type': 'application/json', 'X-Estudio-Token': data.csrfToken },
                          body: JSON.stringify({ id: w.id }),
                        });
                        if (resp.ok) { await loadWebhooks(); setToast({ msg: 'Webhook deleted' }); }
                      }}>{L.deleteBtn}</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
