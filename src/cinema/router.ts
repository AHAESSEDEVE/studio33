import { CAMERA_PRESETS, getCameraPresetById } from './camera-presets.ts';
import { estimateHiggsfieldCostUsd, getHiggsfieldStatus } from './higgsfield-client.ts';
import { loadComfyConfig } from './comfyui-adapter.ts';

export type CinemaEngine = 'cinema_25d_cpu' | 'comfyui_local' | 'higgsfield_cloud';

export interface ShotEstimate {
  engine: CinemaEngine;
  cameraPresetId: string;
  durationSec: number;
  estimatedUsd: number;
  estimatedBrl: number;
  requiresGpu: boolean;
  requiresApiKey: boolean;
  availableNow: boolean;
  note: string;
}

export function estimateCinemaShot(params: {
  engine: CinemaEngine;
  cameraPresetId?: string;
  durationSec?: number;
  kind?: 'image' | 'video' | 'lipsync';
  usdToBrl?: number;
}): ShotEstimate {
  const dur = Math.max(2, Math.min(30, params.durationSec ?? 5));
  const preset = getCameraPresetById(params.cameraPresetId || 'dolly_in_slow');
  const hf = getHiggsfieldStatus();
  const comfy = loadComfyConfig();
  const fx = params.usdToBrl ?? 5.5;

  if (params.engine === 'cinema_25d_cpu') {
    return {
      engine: 'cinema_25d_cpu',
      cameraPresetId: preset.id,
      durationSec: dur,
      estimatedUsd: 0,
      estimatedBrl: 0,
      requiresGpu: false,
      requiresApiKey: false,
      availableNow: true,
      note: 'Zero-GPU 2.5D parallax & DOP curve rendered locally via HyperFrames/FFmpeg.',
    };
  }
  if (params.engine === 'comfyui_local') {
    return {
      engine: 'comfyui_local',
      cameraPresetId: preset.id,
      durationSec: dur,
      estimatedUsd: 0,
      estimatedBrl: 0,
      requiresGpu: true,
      requiresApiKey: false,
      availableNow: comfy.enabled,
      note: comfy.enabled
        ? `Routes to local/self-hosted ComfyUI (${comfy.workflowFamily}) at ${comfy.baseUrl}.`
        : 'Enable ComfyUI endpoint (8–24 GB VRAM recommended for Wan 2.2 / LTX-2 / LivePortrait).',
    };
  }
  const usd = estimateHiggsfieldCostUsd({ kind: params.kind ?? 'video', durationSec: dur });
  return {
    engine: 'higgsfield_cloud',
    cameraPresetId: preset.id,
    durationSec: dur,
    estimatedUsd: usd,
    estimatedBrl: Number((usd * fx).toFixed(2)),
    requiresGpu: false,
    requiresApiKey: true,
    availableNow: hf.configured,
    note: hf.configured
      ? 'Pay-as-you-go via official api.higgsfield.ai (budget-guarded).'
      : 'Add HF_API_KEY_ID & HF_API_KEY_SECRET from cloud.higgsfield.ai to enable.',
  };
}

function esc(s: string): string {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/**
 * Renders a self-contained, zero-GPU Cinema 2.5D parallax HTML composition using real DOP camera curves.
 * Strictly offline (CSP-safe) and compatible with HyperFrames hf-seek contract.
 */
export function buildCinema25dShotHtml(params: {
  compositionId: string;
  headline: string;
  subline: string;
  metric?: string;
  cameraPresetId: string;
  orientation?: 'horizontal' | 'vertical';
  durationSec?: number;
  fps?: number;
  accentColor?: string;
}): string {
  const preset = getCameraPresetById(params.cameraPresetId);
  const c = preset.cssCurve;
  const vert = params.orientation === 'vertical';
  const w = vert ? 1080 : 1920;
  const h = vert ? 1920 : 1080;
  const dur = Math.max(2, Math.min(30, params.durationSec ?? 5));
  const fps = params.fps ?? 30;
  const accent = params.accentColor || '#ff5b37';
  const safeId = params.compositionId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'cine-shot';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:;"/>
<title>${esc(params.headline)}</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0;}
  html,body{width:${w}px;height:${h}px;overflow:hidden;background:#08090c;color:#f5f2eb;font-family:"Lato","Noto Sans",system-ui,sans-serif;}
  #root{position:relative;width:${w}px;height:${h}px;overflow:hidden;background:radial-gradient(ellipse 75% 60% at 20% 18%,${accent}30 0%,transparent 62%),radial-gradient(ellipse 60% 50% at 84% 84%,#e8b85a24 0%,transparent 60%),linear-gradient(155deg,#0d1018,#06070a);}
  .cam-world{position:absolute;inset:-90px;transform-origin:center center;will-change:transform;}
  .grid-plane{position:absolute;inset:0;background-image:linear-gradient(rgba(245,240,230,0.045) 1px,transparent 1px),linear-gradient(90deg,rgba(245,240,230,0.045) 1px,transparent 1px);background-size:72px 72px;}
  .orb-far{position:absolute;width:${vert ? 680 : 760}px;height:${vert ? 680 : 760}px;border-radius:50%;border:1px solid #e8b85a30;top:12%;right:8%;}
  .orb-mid{position:absolute;width:${vert ? 420 : 480}px;height:${vert ? 420 : 480}px;border-radius:50%;border:2px dashed ${accent}44;bottom:14%;left:10%;}
  .hero-layer{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:${vert ? '120px 80px' : '110px 140px'};text-align:center;gap:24px;}
  .dop-pill{display:inline-flex;align-items:center;gap:10px;padding:8px 20px;border-radius:999px;border:1px solid #e8b85a66;background:rgba(8,9,12,0.82);font-family:"DejaVu Sans Mono",monospace;font-size:${vert ? 22 : 18}px;font-weight:800;letter-spacing:0.12em;color:#e8b85a;text-transform:uppercase;}
  .metric{font-family:"DejaVu Sans Mono",monospace;font-size:${vert ? 132 : 148}px;font-weight:900;line-height:0.95;color:${accent};letter-spacing:-0.04em;}
  h1{font-size:${vert ? 70 : 78}px;font-weight:900;letter-spacing:-0.03em;line-height:1.05;max-width:${vert ? 920 : 1420}px;color:#f5f2eb;}
  p{font-size:${vert ? 32 : 34}px;font-weight:600;color:#cfc9bc;max-width:${vert ? 840 : 1180}px;}
  .vignette{position:absolute;inset:0;background:radial-gradient(ellipse 80% 76% at 50% 50%,transparent 48%,rgba(0,0,0,0.68) 100%);pointer-events:none;}
  .cm{position:absolute;width:30px;height:30px;border:2px solid rgba(245,240,230,0.28);pointer-events:none;}
  .cm.tl{top:28px;left:30px;border-right:0;border-bottom:0;}.cm.tr{top:28px;right:30px;border-left:0;border-bottom:0;}
  .cm.bl{bottom:28px;left:30px;border-right:0;border-top:0;}.cm.br{bottom:28px;right:30px;border-left:0;border-top:0;}
  .hud{position:absolute;bottom:28px;left:48px;right:48px;display:flex;justify-content:space-between;font-family:"DejaVu Sans Mono",monospace;font-size:${vert ? 18 : 16}px;color:#9d988c;letter-spacing:0.08em;}
</style>
</head>
<body>
<div id="root" data-composition-id="${safeId}" data-width="${w}" data-height="${h}" data-fps="${fps}" data-duration="${dur.toFixed(3)}">
  <div class="clip" data-start="0" data-duration="${dur.toFixed(3)}" style="position:absolute;inset:0;">
    <div class="cam-world" id="cam-bg"><div class="grid-plane"></div><div class="orb-far"></div></div>
    <div class="cam-world" id="cam-mid"><div class="orb-mid"></div></div>
    <div class="cam-world" id="cam-fg">
      <div class="hero-layer">
        <div class="dop-pill">DOP · ${esc(preset.name)} · ${preset.lensMm}MM ${esc(preset.aperture)}</div>
        ${params.metric ? `<div class="metric">${esc(params.metric)}</div>` : ''}
        <h1>${esc(params.headline)}</h1>
        <p>${esc(params.subline)}</p>
      </div>
    </div>
    <div class="vignette"></div>
    <div class="cm tl"></div><div class="cm tr"></div><div class="cm bl"></div><div class="cm br"></div>
    <div class="hud"><span>CINEMA 33 · 2.5D CPU</span><span id="tc">00:00.0 / ${dur.toFixed(1)}s</span></div>
  </div>
</div>
<script>
(function(){
  var DUR = ${dur.toFixed(4)};
  var C = ${JSON.stringify(c)};
  function clamp(v,a,b){return Math.max(a,Math.min(b,v));}
  function ease(x){
    var k = clamp(x,0,1);
    if (C.easing === 'easeOutCubic') return 1 - Math.pow(1-k,3);
    if (C.easing === 'easeInOutCubic') return k < 0.5 ? 4*k*k*k : 1 - Math.pow(-2*k+2,3)/2;
    if (C.easing === 'easeOutBack') { var c1=1.55,c3=c1+1; return 1 + c3*Math.pow(k-1,3) + c1*Math.pow(k-1,2); }
    return k;
  }
  function lerp(a,b,t){return a + (b-a)*t;}
  function applyLayer(el, factor, t, e){
    if (!el) return;
    var sh = C.shakePx ? Math.sin(t*19.3)*C.shakePx*factor : 0;
    var shy = C.shakePx ? Math.cos(t*13.7)*C.shakePx*factor : 0;
    var sc = lerp(C.scaleFrom, C.scaleTo, e);
    var scL = 1 + (sc - 1) * factor;
    var tx = lerp(C.txFrom, C.txTo, e) * factor + sh;
    var ty = lerp(C.tyFrom, C.tyTo, e) * factor + shy;
    var rot = lerp(C.rotFrom, C.rotTo, e) * factor;
    el.style.transform = 'translate3d(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px,0) scale(' + scL.toFixed(4) + ') rotate(' + rot.toFixed(2) + 'deg)';
  }
  function renderAt(t){
    var time = clamp(Number(t)||0,0,DUR);
    var e = ease(time / Math.max(0.01, DUR));
    applyLayer(document.getElementById('cam-bg'), 0.45, time, e);
    applyLayer(document.getElementById('cam-mid'), 0.85, time, e);
    applyLayer(document.getElementById('cam-fg'), 1.0, time, e);
    var tc = document.getElementById('tc');
    if (tc) tc.textContent = time.toFixed(1).padStart(4,'0') + 's / ' + DUR.toFixed(1) + 's';
  }
  window.addEventListener('hf-seek', function(ev){ renderAt(ev && ev.detail ? ev.detail.time : 0); });
  window.__timelines = window.__timelines || {};
  window.__timelines['${safeId}'] = { duration: function(){ return DUR; }, seek: renderAt, pause: function(){ return this; } };
  renderAt(0);
})();
</script>
</body></html>`;
}

export function getCinemaEngineSummary() {
  const hf = getHiggsfieldStatus();
  const comfy = loadComfyConfig();
  return {
    presetCount: CAMERA_PRESETS.length,
    engines: [
      { id: 'cinema_25d_cpu', name: 'Cinema 2.5D (CPU)', ready: true, costLabel: 'R$ 0,00', gpuRequired: false },
      { id: 'comfyui_local', name: 'ComfyUI GPU (Local)', ready: comfy.enabled, costLabel: 'R$ 0,00 (local)', gpuRequired: true, baseUrl: comfy.baseUrl, workflowFamily: comfy.workflowFamily },
      { id: 'higgsfield_cloud', name: 'Higgsfield Cloud (BYOK)', ready: hf.configured, costLabel: '~US$ 0.03–0.26/s', gpuRequired: false, backend: hf.backend },
    ],
    higgsfield: hf,
    comfyui: comfy,
  };
}
