import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { assertSafeId, DATA_DIR, OUTPUT_DIR, resolveInside } from '../core/paths.ts';
import { sha256String, writeFileAtomic, writeJsonAtomic } from '../core/crypto.ts';
import { logAudit } from '../core/db.ts';
import type { AppConfig } from '../core/schemas.ts';
import { getCameraPresetById } from '../cinema/camera-presets.ts';
import { callOpen33Json, getOpen33Key } from '../core/open33.ts';
import { renderHtmlWithHyperframes, screenshotHtmlThumbnail } from '../render/hyperframes-adapter.ts';
import { z } from 'zod';

export const AGENT_SCENES_DIR = join(DATA_DIR, 'agent-scenes');
export const AGENT_SCENES_OUT_DIR = join(OUTPUT_DIR, '_agent_scenes');
export const SANDBOX_CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:;";
const MAX_SCENE_BYTES = 128 * 1024;

export interface SecurityFinding {
  severity: 'block' | 'warn';
  rule: string;
  message: string;
}

export interface SceneSecurityAudit {
  passed: boolean;
  score: number;
  bytes: number;
  findings: SecurityFinding[];
}

export interface AgentSceneVersion {
  version: number;
  sha256: string;
  created_at: string;
  author: string;
  prompt: string;
  audit: SceneSecurityAudit;
}

export interface AgentSceneRecord {
  id: string;
  title: string;
  orientation: 'horizontal' | 'vertical';
  duration_sec: number;
  camera_preset: string;
  status: 'approved_sandbox' | 'blocked';
  active_version: number;
  preview_url: string | null;
  created_at: string;
  updated_at: string;
  versions: AgentSceneVersion[];
}

const BLOCK_RULES: Array<{ rule: string; re: RegExp; message: string }> = [
  { rule: 'external_script', re: /<script[^>]+src\s*=/i, message: 'External <script src> is forbidden (scenes must be self-contained offline).' },
  { rule: 'iframe_embed', re: /<(iframe|object|embed|applet|frame)\b/i, message: 'Embedded frames/objects (<iframe>, <object>, <embed>) are forbidden.' },
  { rule: 'form_exfil', re: /<form\b/i, message: 'HTML <form> elements are forbidden in video scenes.' },
  { rule: 'meta_refresh', re: /http-equiv\s*=\s*["']?refresh/i, message: 'Meta refresh redirects are forbidden.' },
  { rule: 'network_fetch', re: /\b(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon)\s*\(/i, message: 'Outbound network calls are strictly forbidden.' },
  { rule: 'dynamic_code', re: /\beval\s*\(|\bnew\s+Function\b|\bFunction\s*\(/, message: 'Dynamic code execution (eval / Function) is forbidden.' },
  { rule: 'dynamic_import', re: /\b(import|require)\s*\(/i, message: 'Module imports (import() / require()) are forbidden.' },
  { rule: 'node_host', re: /\b(process\.|child_process|Buffer\.from\([^)]*,\s*['"]hex|globalThis\.process)/i, message: 'Host runtime references are forbidden.' },
  { rule: 'storage_cookie', re: /\b(localStorage|sessionStorage|indexedDB|document\.cookie)\b/i, message: 'Browser storage/cookies are forbidden.' },
  { rule: 'frame_escape', re: /\b(window\.parent|window\.top|window\.opener|postMessage\s*\()/i, message: 'Window hierarchy escapes and postMessage are forbidden.' },
  { rule: 'remote_url', re: /(src|href)\s*=\s*["']https?:\/\/|url\(\s*["']?https?:\/\//i, message: 'Remote http(s) asset URLs are forbidden (use inline SVG/CSS or data: URI).' },
  { rule: 'html_data_uri', re: /data\s*:\s*(text\/html|application\/javascript|text\/javascript|image\/svg\+xml)/i, message: 'Active data: URIs (text/html, JS, svg+xml) are forbidden.' },
  { rule: 'base_hijack', re: /<base\b/i, message: '<base> tags are forbidden to prevent URL resolution hijacking.' },
  { rule: 'formaction_attr', re: /\bformaction\s*=/i, message: 'formaction attributes are forbidden.' },
  { rule: 'srcdoc_attr', re: /\bsrcdoc\s*=/i, message: 'srcdoc attributes are forbidden.' },
  { rule: 'svg_foreign_object', re: /<foreignObject\b/i, message: 'SVG <foreignObject> elements are forbidden in sandboxed scenes.' },
  { rule: 'css_import_exfil', re: /@import\b/i, message: 'CSS @import rules are forbidden (keep styles inline offline).' },
  { rule: 'inline_event_nav', re: /\b(window\.open\s*\(|location\.(href|assign|replace)\s*[=(])/i, message: 'Navigation redirects and window.open() are forbidden.' },
  { rule: 'worker_spawn', re: /\b(new\s+(Shared)?Worker\s*\(|navigator\.serviceWorker)/i, message: 'Web Workers and Service Workers are forbidden.' },
];

export function auditAgentSceneCode(rawHtml: string): SceneSecurityAudit {
  const html = String(rawHtml || '');
  const bytes = Buffer.byteLength(html, 'utf8');
  const findings: SecurityFinding[] = [];

  if (bytes === 0) {
    findings.push({ severity: 'block', rule: 'empty', message: 'Scene HTML cannot be empty.' });
  }
  if (bytes > MAX_SCENE_BYTES) {
    findings.push({ severity: 'block', rule: 'size_limit', message: `Scene exceeds ${MAX_SCENE_BYTES / 1024} KB limit.` });
  }
  for (const r of BLOCK_RULES) {
    if (r.re.test(html)) findings.push({ severity: 'block', rule: r.rule, message: r.message });
  }
  if (!/data-composition-id\s*=/.test(html)) {
    findings.push({ severity: 'block', rule: 'hf_contract_id', message: 'Missing required data-composition-id attribute.' });
  }
  if (!/hf-seek/.test(html)) {
    findings.push({ severity: 'block', rule: 'hf_contract_seek', message: 'Missing hf-seek event listener for deterministic rendering.' });
  }
  if (!/window\.__timelines/.test(html)) {
    findings.push({ severity: 'warn', rule: 'hf_contract_timelines', message: 'Recommended: register seek handler under window.__timelines.' });
  }

  const blocks = findings.filter((f) => f.severity === 'block').length;
  const warns = findings.filter((f) => f.severity === 'warn').length;
  const score = Math.max(0, 100 - blocks * 35 - warns * 10);
  return { passed: blocks === 0, score, bytes, findings };
}

export function injectSandboxCsp(rawHtml: string): string {
  const cspMeta = `<meta http-equiv="Content-Security-Policy" content="${SANDBOX_CSP}"/>`;
  if (/http-equiv\s*=\s*["']Content-Security-Policy["']/i.test(rawHtml)) {
    return rawHtml.replace(
      /<meta[^>]+http-equiv\s*=\s*["']Content-Security-Policy["'][^>]*>/i,
      cspMeta,
    );
  }
  if (/<head[^>]*>/i.test(rawHtml)) {
    return rawHtml.replace(/<head[^>]*>/i, (m) => `${m}\n${cspMeta}`);
  }
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"/>${cspMeta}</head><body>${rawHtml}</body></html>`;
}

function esc(s: string): string {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export const ALLOWED_PROCEDURAL_VARIANTS = [
  'orbital_hud',
  'data_pulse',
  'kinetic_quote',
  'split_reveal',
  'bar_race',
  'kpi_ticker',
] as const;

export type ProceduralVariant = (typeof ALLOWED_PROCEDURAL_VARIANTS)[number];

export function buildProceduralAgentScene(params: {
  id: string;
  title: string;
  prompt: string;
  variant?: ProceduralVariant;
  cameraPresetId?: string;
  orientation?: 'horizontal' | 'vertical';
  durationSec?: number;
  accent?: string;
}): string {
  const safeId = assertSafeId(params.id);
  const vert = params.orientation === 'vertical';
  const w = vert ? 1080 : 1920;
  const h = vert ? 1920 : 1080;
  const dur = Math.max(2, Math.min(20, params.durationSec ?? 5));
  const preset = getCameraPresetById(params.cameraPresetId || 'dolly_in_slow');
  const accent = /^#[0-9a-fA-F]{6}$/.test(params.accent || '') ? params.accent! : '#ff5b37';
  const variant: ProceduralVariant = params.variant || 'orbital_hud';
  const words = params.prompt.replace(/\s+/g, ' ').trim();
  const displaySub = words.length > 110 ? `${words.slice(0, 107)}…` : words;

  const extraSvg =
    variant === 'data_pulse'
      ? `<svg id="viz" viewBox="0 0 900 220" width="${vert ? 860 : 980}" height="${vert ? 210 : 230}">
          <defs><linearGradient id="g1" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#2ee59d"/><stop offset="55%" stop-color="#e8b85a"/><stop offset="100%" stop-color="${accent}"/></linearGradient></defs>
          <path d="M20,180 C160,170 220,70 360,115 C500,160 610,35 740,85 C810,110 850,45 880,35 L880,205 L20,205 Z" fill="${accent}22"/>
          <path id="pulse-line" d="M20,180 C160,170 220,70 360,115 C500,160 610,35 740,85 C810,110 850,45 880,35" fill="none" stroke="url(#g1)" stroke-width="7" stroke-linecap="round"/>
          <circle id="pulse-dot" cx="20" cy="180" r="12" fill="#e8b85a" stroke="#08090c" stroke-width="4"/>
        </svg>`
      : variant === 'split_reveal'
        ? `<div class="split-bars"><div class="sb" id="sb-a"><span>BEFORE</span><strong>01</strong></div><div class="sb accent" id="sb-b"><span>AFTER</span><strong>33</strong></div></div>`
        : variant === 'bar_race'
          ? `<div class="race-box" id="race-box">
              <div class="race-row"><span>OPEN33</span><div class="race-track"><div class="race-fill r-lead" id="rb-0"></div></div><strong id="rv-0">94</strong></div>
              <div class="race-row"><span>LOCAL CPU</span><div class="race-track"><div class="race-fill r-mint" id="rb-1"></div></div><strong id="rv-1">88</strong></div>
              <div class="race-row"><span>COMFYUI</span><div class="race-track"><div class="race-fill r-gold" id="rb-2"></div></div><strong id="rv-2">76</strong></div>
              <div class="race-row"><span>LEGACY</span><div class="race-track"><div class="race-fill r-dim" id="rb-3"></div></div><strong id="rv-3">42</strong></div>
            </div>`
          : variant === 'kpi_ticker'
            ? `<div class="kpi-wrap">
                <div class="kpi-grid">
                  <div class="kpi-card" id="kc-0"><span>SPEED</span><strong>3.4×</strong><em class="pos">▲ +240%</em></div>
                  <div class="kpi-card" id="kc-1"><span>LOCAL COST</span><strong>\$0.00</strong><em class="pos">▲ CPU</em></div>
                  <div class="kpi-card" id="kc-2"><span>RETENTION</span><strong>78%</strong><em class="gold">▲ +19pts</em></div>
                </div>
                <div class="ticker-strip"><div class="ticker-track" id="ticker-track"><span>STUDIO 33 LIVE</span><span>•</span><span>1080P30 H.264</span><span>•</span><span>40 DOP PRESETS</span><span>•</span><span>MCP 14 TOOLS</span><span>•</span><span>OPEN33.TECH</span><span>•</span><span>STUDIO 33 LIVE</span><span>•</span><span>1080P30 H.264</span></div></div>
              </div>`
            : variant === 'kinetic_quote'
              ? `<div class="quote-mark">“</div>`
              : `<svg id="viz" viewBox="0 0 420 420" width="${vert ? 360 : 340}" height="${vert ? 360 : 340}">
                  <circle cx="210" cy="210" r="176" fill="none" stroke="rgba(245,240,230,0.12)" stroke-width="2" stroke-dasharray="6 10"/>
                  <circle id="orb-ring" cx="210" cy="210" r="142" fill="none" stroke="${accent}" stroke-width="8" stroke-linecap="round" stroke-dasharray="892" stroke-dashoffset="892" transform="rotate(-90 210 210)"/>
                  <circle id="orb-core" cx="210" cy="210" r="52" fill="#e8b85a26" stroke="#e8b85a" stroke-width="3"/>
                  <text x="210" y="220" text-anchor="middle" fill="#f5f2eb" font-size="34" font-weight="900" font-family="DejaVu Sans Mono, monospace">33</text>
                </svg>`;

  return injectSandboxCsp(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<title>${esc(params.title)}</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0;}
  html,body{width:${w}px;height:${h}px;overflow:hidden;background:#08090c;color:#f5f2eb;font-family:"Lato","Noto Sans",system-ui,sans-serif;}
  #root{position:relative;width:${w}px;height:${h}px;overflow:hidden;background:radial-gradient(ellipse 72% 55% at 22% 16%,${accent}28 0%,transparent 60%),radial-gradient(ellipse 56% 48% at 82% 84%,#2ee59d1a 0%,transparent 62%),#08090c;}
  .grid{position:absolute;inset:-80px;background-image:linear-gradient(rgba(245,240,230,0.04) 1px,transparent 1px),linear-gradient(90deg,rgba(245,240,230,0.04) 1px,transparent 1px);background-size:64px 64px;}
  .stage{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:28px;padding:${vert ? '110px 76px' : '90px 130px'};text-align:center;transform-origin:center center;}
  .tag{padding:8px 18px;border-radius:999px;border:1px solid #e8b85a66;background:rgba(12,15,22,0.82);font-family:"DejaVu Sans Mono",monospace;font-size:18px;font-weight:800;letter-spacing:0.12em;color:#e8b85a;text-transform:uppercase;}
  h1{font-size:${vert ? 68 : 74}px;font-weight:900;letter-spacing:-0.03em;line-height:1.06;max-width:${vert ? 900 : 1420}px;}
  p{font-size:${vert ? 30 : 30}px;color:#cfc9bc;font-weight:600;max-width:${vert ? 840 : 1140}px;line-height:1.3;}
  .quote-mark{font-size:190px;line-height:0.6;color:${accent};font-weight:900;opacity:0.9;}
  .split-bars{display:flex;gap:32px;}
  .sb{width:${vert ? 340 : 380}px;padding:34px 28px;border-radius:22px;background:rgba(18,21,28,0.92);border:1px solid rgba(245,240,230,0.14);display:flex;flex-direction:column;gap:10px;}
  .sb.accent{border-color:${accent};background:${accent}1c;}
  .sb span{font-family:"DejaVu Sans Mono",monospace;font-size:18px;color:#a09a8e;letter-spacing:0.14em;}
  .sb strong{font-family:"DejaVu Sans Mono",monospace;font-size:78px;color:#f5f2eb;}
  .race-box{width:${vert ? 900 : 1140}px;display:flex;flex-direction:column;gap:18px;padding:30px 36px;border-radius:22px;background:rgba(15,18,24,0.88);border:1px solid rgba(245,240,230,0.14);}
  .race-row{display:grid;grid-template-columns:${vert ? '180px 1fr 78px' : '190px 1fr 84px'};align-items:center;gap:18px;font-family:"DejaVu Sans Mono",monospace;}
  .race-row span{text-align:left;font-size:20px;font-weight:800;letter-spacing:0.08em;color:#d8d2c6;}
  .race-row strong{text-align:right;font-size:28px;color:#f5f2eb;}
  .race-track{height:30px;border-radius:999px;background:rgba(245,240,230,0.08);overflow:hidden;}
  .race-fill{height:100%;width:0%;border-radius:999px;}
  .r-lead{background:linear-gradient(90deg,#e8b85a,${accent});}
  .r-mint{background:linear-gradient(90deg,#1ea974,#2ee59d);}
  .r-gold{background:linear-gradient(90deg,#c59236,#e8b85a);}
  .r-dim{background:linear-gradient(90deg,#4c5362,#737d91);}
  .kpi-wrap{width:${vert ? 900 : 1240}px;display:flex;flex-direction:column;gap:20px;}
  .kpi-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:22px;}
  .kpi-card{padding:26px 24px;border-radius:20px;background:rgba(15,18,24,0.92);border:1px solid rgba(245,240,230,0.14);display:flex;flex-direction:column;gap:8px;text-align:left;}
  .kpi-card span{font-family:"DejaVu Sans Mono",monospace;font-size:16px;color:#a09a8e;letter-spacing:0.12em;}
  .kpi-card strong{font-size:58px;font-weight:900;letter-spacing:-0.03em;color:#f5f2eb;}
  .kpi-card em{font-style:normal;font-family:"DejaVu Sans Mono",monospace;font-size:18px;font-weight:800;}
  .kpi-card em.pos{color:#2ee59d;} .kpi-card em.gold{color:#e8b85a;}
  .ticker-strip{width:100%;overflow:hidden;border-radius:12px;border:1px solid ${accent}66;background:rgba(10,12,16,0.9);padding:12px 0;}
  .ticker-track{display:flex;gap:34px;white-space:nowrap;font-family:"DejaVu Sans Mono",monospace;font-size:18px;font-weight:800;letter-spacing:0.14em;color:#e8b85a;}
  .bar{position:absolute;bottom:0;left:0;height:6px;background:linear-gradient(90deg,#2ee59d,#e8b85a,${accent});width:0%;}
  .foot{position:absolute;bottom:24px;left:48px;right:48px;display:flex;justify-content:space-between;font-family:"DejaVu Sans Mono",monospace;font-size:16px;color:#8c887e;}
</style>
</head>
<body>
<div id="root" data-composition-id="${safeId}" data-width="${w}" data-height="${h}" data-fps="30" data-duration="${dur.toFixed(3)}">
  <div class="clip" data-start="0" data-duration="${dur.toFixed(3)}" style="position:absolute;inset:0;">
    <div class="grid" id="grid"></div>
    <div class="stage" id="stage">
      <div class="tag">AGENT STUDIO · ${esc(variant.replace('_', ' ').toUpperCase())} · ${esc(preset.name.toUpperCase())}</div>
      ${extraSvg}
      <h1 id="headline">${esc(params.title)}</h1>
      <p id="subline">${esc(displaySub)}</p>
    </div>
    <div class="foot"><span>ESTÚDIO 33 SANDBOXED SCENE</span><span id="tc">0.0s</span></div>
    <div class="bar" id="bar"></div>
  </div>
</div>
<script>
(function(){
  var DUR=${dur.toFixed(4)};
  var CURVE=${JSON.stringify(preset.cssCurve)};
  function clamp(v,a,b){return Math.max(a,Math.min(b,v));}
  function ease(x){var k=clamp(x,0,1);return 1-Math.pow(1-k,3);}
  function lerp(a,b,t){return a+(b-a)*t;}
  function renderAt(t){
    var time=clamp(Number(t)||0,0,DUR);
    var p=time/Math.max(0.01,DUR);
    var e=ease(p);
    var st=document.getElementById('stage');
    if(st){
      var sc=lerp(CURVE.scaleFrom,CURVE.scaleTo,e);
      var tx=lerp(CURVE.txFrom,CURVE.txTo,e)*0.65;
      var ty=lerp(CURVE.tyFrom,CURVE.tyTo,e)*0.65;
      var rot=lerp(CURVE.rotFrom,CURVE.rotTo,e)*0.5;
      st.style.transform='translate3d('+tx.toFixed(1)+'px,'+ty.toFixed(1)+'px,0) scale('+sc.toFixed(4)+') rotate('+rot.toFixed(2)+'deg)';
    }
    var gr=document.getElementById('grid');
    if(gr) gr.style.transform='translate3d('+(-e*28).toFixed(1)+'px,'+(-e*18).toFixed(1)+'px,0)';
    var or=document.getElementById('orb-ring');
    if(or) or.setAttribute('stroke-dashoffset',(892*(1-e)).toFixed(1));
    var pl=document.getElementById('pulse-line');
    var pd=document.getElementById('pulse-dot');
    if(pl && pl.getTotalLength){
      var L=pl.getTotalLength();
      pl.style.strokeDasharray=L.toFixed(1);
      pl.style.strokeDashoffset=(L*(1-e)).toFixed(1);
      if(pd){var pt=pl.getPointAtLength(L*e);pd.setAttribute('cx',pt.x.toFixed(1));pd.setAttribute('cy',pt.y.toFixed(1));}
    }
    var sba=document.getElementById('sb-a'), sbb=document.getElementById('sb-b');
    if(sba) sba.style.transform='translateX('+((1-e)*-80).toFixed(1)+'px)';
    if(sbb) sbb.style.transform='translateX('+((1-e)*80).toFixed(1)+'px)';
    var targets=[94,88,76,42];
    for(var bi=0;bi<targets.length;bi++){
      var rb=document.getElementById('rb-'+bi);
      var rv=document.getElementById('rv-'+bi);
      var lag=clamp((p-(bi*0.07))/0.72,0,1);
      var val=targets[bi]*ease(lag);
      if(rb) rb.style.width=val.toFixed(1)+'%';
      if(rv) rv.textContent=Math.round(val).toString();
    }
    for(var ki=0;ki<3;ki++){
      var kc=document.getElementById('kc-'+ki);
      if(kc){
        var kp=ease(clamp((p-(ki*0.1))/0.55,0,1));
        kc.style.opacity=kp.toFixed(3);
        kc.style.transform='translateY('+((1-kp)*30).toFixed(1)+'px)';
      }
    }
    var tt=document.getElementById('ticker-track');
    if(tt) tt.style.transform='translateX('+(-p*360).toFixed(1)+'px)';
    var bar=document.getElementById('bar'); if(bar) bar.style.width=(p*100).toFixed(1)+'%';
    var tc=document.getElementById('tc'); if(tc) tc.textContent=time.toFixed(1)+'s / '+DUR.toFixed(1)+'s';
  }
  window.addEventListener('hf-seek',function(ev){renderAt(ev&&ev.detail?ev.detail.time:0);});
  window.__timelines=window.__timelines||{};
  window.__timelines['${safeId}']={duration:function(){return DUR;},seek:renderAt,pause:function(){return this;}};
  renderAt(0);
})();
</script>
</body></html>`);
}

export function saveAgentScene(db: DatabaseSync, input: {
  id: string;
  title: string;
  html: string;
  prompt?: string;
  author?: string;
  cameraPresetId?: string;
  orientation?: 'horizontal' | 'vertical';
  durationSec?: number;
}): { record: AgentSceneRecord; audit: SceneSecurityAudit; html: string } {
  const safeId = assertSafeId(input.id);
  const audit = auditAgentSceneCode(input.html);
  const sanitizedHtml = injectSandboxCsp(input.html);
  const dir = resolveInside(AGENT_SCENES_DIR, safeId);
  mkdirSync(dir, { recursive: true });

  const manifestPath = join(dir, 'manifest.json');
  const prev = existsSync(manifestPath)
    ? (JSON.parse(readFileSync(manifestPath, 'utf8')) as AgentSceneRecord)
    : null;
  const nextVer = (prev?.versions?.length || 0) + 1;
  const now = new Date().toISOString();

  if (audit.passed) {
    writeFileAtomic(join(dir, `v${nextVer}.html`), sanitizedHtml);
  }
  const versionEntry: AgentSceneVersion = {
    version: nextVer,
    sha256: sha256String(sanitizedHtml),
    created_at: now,
    author: (input.author || 'operator').slice(0, 48),
    prompt: (input.prompt || '').slice(0, 600),
    audit,
  };

  const record: AgentSceneRecord = {
    id: safeId,
    title: input.title.trim().slice(0, 120),
    orientation: input.orientation === 'vertical' ? 'vertical' : 'horizontal',
    duration_sec: Math.max(2, Math.min(20, input.durationSec ?? 5)),
    camera_preset: getCameraPresetById(input.cameraPresetId || 'dolly_in_slow').id,
    status: audit.passed ? 'approved_sandbox' : 'blocked',
    active_version: audit.passed ? nextVer : (prev?.active_version || 0),
    preview_url: prev?.preview_url || null,
    created_at: prev?.created_at || now,
    updated_at: now,
    versions: [...(prev?.versions || []), versionEntry].slice(-20),
  };

  writeJsonAtomic(manifestPath, record);
  logAudit(db, input.author || 'agent_studio', audit.passed ? 'agent_scene_saved' : 'agent_scene_blocked', {
    sceneId: safeId, version: nextVer, score: audit.score, findings: audit.findings.length,
  });
  return { record, audit, html: sanitizedHtml };
}

export function listAgentScenes(): AgentSceneRecord[] {
  if (!existsSync(AGENT_SCENES_DIR)) return [];
  const out: AgentSceneRecord[] = [];
  for (const name of readdirSync(AGENT_SCENES_DIR)) {
    const mp = join(AGENT_SCENES_DIR, name, 'manifest.json');
    if (!existsSync(mp)) continue;
    try {
      out.push(JSON.parse(readFileSync(mp, 'utf8')) as AgentSceneRecord);
    } catch { /* ignore corrupt */ }
  }
  return out.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

export function getAgentSceneHtml(id: string, version?: number): { record: AgentSceneRecord; html: string } {
  const safeId = assertSafeId(id);
  const dir = resolveInside(AGENT_SCENES_DIR, safeId);
  const mp = join(dir, 'manifest.json');
  if (!existsSync(mp)) throw new Error(`Agent scene "${safeId}" not found.`);
  const record = JSON.parse(readFileSync(mp, 'utf8')) as AgentSceneRecord;
  const ver = version ?? record.active_version;
  if (!ver || ver < 1) throw new Error(`Agent scene "${safeId}" has no approved version.`);
  const htmlPath = resolveInside(dir, `v${ver}.html`);
  if (!existsSync(htmlPath)) throw new Error(`Version v${ver} not found for "${safeId}".`);
  return { record, html: readFileSync(htmlPath, 'utf8') };
}

export async function renderAgentScenePreview(id: string): Promise<{ ok: boolean; previewUrl: string }> {
  const { record, html } = getAgentSceneHtml(id);
  const audit = auditAgentSceneCode(html);
  if (!audit.passed) throw new Error('Refused to render preview: scene failed security audit.');
  const outDir = resolveInside(AGENT_SCENES_OUT_DIR, record.id);
  mkdirSync(outDir, { recursive: true });
  const pngPath = join(outDir, 'preview.png');
  const w = record.orientation === 'vertical' ? 540 : 960;
  const h = record.orientation === 'vertical' ? 960 : 540;
  await screenshotHtmlThumbnail(injectSandboxCsp(html), pngPath, w, h);

  const previewUrl = `/media/_agent_scenes/${encodeURIComponent(record.id)}/preview.png`;
  const mp = join(resolveInside(AGENT_SCENES_DIR, record.id), 'manifest.json');
  writeJsonAtomic(mp, { ...record, preview_url: previewUrl, updated_at: new Date().toISOString() });
  return { ok: true, previewUrl };
}

export async function renderAgentSceneToMp4(id: string): Promise<{ ok: boolean; videoUrl: string; engine: string; lintOk: boolean; warnings: string[] }> {
  const { record, html } = getAgentSceneHtml(id);
  const audit = auditAgentSceneCode(html);
  if (!audit.passed) throw new Error('Refused to render MP4: scene failed security audit.');
  const outDir = resolveInside(AGENT_SCENES_OUT_DIR, record.id);
  const workDir = join(outDir, '_hf_work');
  mkdirSync(outDir, { recursive: true });
  const mp4Path = join(outDir, 'scene.mp4');
  const w = record.orientation === 'vertical' ? 1080 : 1920;
  const h = record.orientation === 'vertical' ? 1920 : 1080;

  const res = await renderHtmlWithHyperframes({
    workDir,
    htmlContent: injectSandboxCsp(html),
    outputMp4Path: mp4Path,
    width: w,
    height: h,
    fps: 30,
    durationSec: record.duration_sec,
    quality: 'draft',
    fallbackTitle: record.title,
    fallbackSubtitle: `Agent Studio v${record.active_version}`,
  });
  try { rmSync(workDir, { recursive: true, force: true }); } catch { /* ignore */ }
  return {
    ok: true,
    videoUrl: `/media/_agent_scenes/${encodeURIComponent(record.id)}/scene.mp4`,
    engine: res.engine,
    lintOk: res.lintOk,
    warnings: res.warnings,
  };
}

export function deleteAgentScene(id: string): boolean {
  const safeId = assertSafeId(id);
  const dir = resolveInside(AGENT_SCENES_DIR, safeId);
  const outDir = resolveInside(AGENT_SCENES_OUT_DIR, safeId);
  let removed = false;
  if (existsSync(dir)) { rmSync(dir, { recursive: true, force: true }); removed = true; }
  if (existsSync(outDir)) { rmSync(outDir, { recursive: true, force: true }); }
  return removed;
}

export async function generateAgentSceneWithOptionalAI(
  db: DatabaseSync,
  cfg: AppConfig,
  input: {
    id?: string;
    title: string;
    prompt: string;
    variant?: ProceduralVariant;
    cameraPresetId?: string;
    orientation?: 'horizontal' | 'vertical';
    durationSec?: number;
    accent?: string;
    useAI?: boolean;
    author?: string;
  },
): Promise<{ record: AgentSceneRecord; audit: SceneSecurityAudit; provider: 'open33' | 'procedural' }> {
  const id = assertSafeId(input.id || `scene-${Date.now().toString(36)}`);
  const proceduralHtml = buildProceduralAgentScene({
    id, title: input.title, prompt: input.prompt, variant: input.variant,
    cameraPresetId: input.cameraPresetId, orientation: input.orientation, durationSec: input.durationSec, accent: input.accent,
  });

  if (input.useAI && cfg.allow_external_ai && getOpen33Key()) {
    try {
      const w = input.orientation === 'vertical' ? 1080 : 1920;
      const h = input.orientation === 'vertical' ? 1920 : 1080;
      const dur = Math.max(2, Math.min(20, input.durationSec ?? 5));
      const r = await callOpen33Json({
        db,
        projectId: `agent-scene-${id}`,
        baseUrl: cfg.open33_base_url,
        model: cfg.open33_model,
        ceilingCentavos: Math.round(cfg.paid_budget_brl * 100),
        estimatedCostCentavos: 8,
        reason: `Programmatic agent scene generation (${id})`,
        maxTokens: 2800,
        messages: [
          {
            role: 'system',
            content: 'You are a motion-graphics engineer writing STRICTLY offline, self-contained HTML/CSS/SVG/JS video scenes. Never use fetch, XMLHttpRequest, external URLs, scripts, iframes, eval, localStorage, or cookies. Must include data-composition-id, hf-seek listener, and window.__timelines registration. Return JSON: { "html": "<!DOCTYPE html>..." }.',
          },
          {
            role: 'user',
            content: `Create a ${w}x${h} ${dur}s animated scene with data-composition-id="${id}". Title: "${input.title}". Creative brief: "${input.prompt}". Camera preset: ${input.cameraPresetId || 'dolly_in_slow'}.`,
          },
        ],
        schema: z.object({ html: z.string().min(120) }),
      });
      const aiAudit = auditAgentSceneCode(r.data.html);
      if (aiAudit.passed) {
        const saved = saveAgentScene(db, {
          id, title: input.title, html: r.data.html, prompt: input.prompt,
          author: input.author || 'open33_agent', cameraPresetId: input.cameraPresetId,
          orientation: input.orientation, durationSec: dur,
        });
        return { record: saved.record, audit: saved.audit, provider: 'open33' };
      }
    } catch { /* falls back safely to deterministic procedural scene */ }
  }

  const saved = saveAgentScene(db, {
    id, title: input.title, html: proceduralHtml, prompt: input.prompt,
    author: input.author || 'procedural_agent', cameraPresetId: input.cameraPresetId,
    orientation: input.orientation, durationSec: input.durationSec,
  });
  return { record: saved.record, audit: saved.audit, provider: 'procedural' };
}
