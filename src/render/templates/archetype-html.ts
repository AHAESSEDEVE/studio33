import type { Cena } from '../../core/schemas.ts';
import type { ArchetypeSpec } from '../../core/archetypes.ts';
import type { CopywritingPackage } from '../../core/copywriting.ts';

function safeJsonForScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

function escHtml(s: string): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * MOTOR SMART SHORTS v2 — Cinema Editorial (16:9 & 9:16)
 *   - Barra de progresso segmentada por beat (dente-de-serra)
 *   - Mira de câmera broadcast nos 4 cantos + vinheta cinematográfica
 *   - Área sparkline animada SVG substituindo barras simples
 *   - Entrada spring com flash controlado no payoff
 *   - Legendas lower-third estilo documentário com destaque de palavra ativa
 *   - Escaping completo contra XSS (&, <, >, ", ')
 */
export function buildSmartEpisodeHtml(params: {
  cenas: Cena[];
  archetype: ArchetypeSpec;
  copy: CopywritingPackage;
  fps: number;
  cues: Array<{ start: number; end: number; text: string }>;
  isVertical: boolean;
  rotulo: string;
}): string {
  const { cenas, archetype, copy, fps, cues, isVertical, rotulo } = params;
  const w = isVertical ? 1080 : 1920;
  const h = isVertical ? 1920 : 1080;
  const totalFrames = cenas.reduce((a, b) => a + b.duracao_quadros, 0);
  const totalDur = totalFrames / fps;
  const pal = archetype.paleta;
  const brass = '#e8b85a';
  const vermilion = '#ff5b37';

  const sceneMeta = cenas.map((c, idx) => {
    const spec = (c.visual_spec || {}) as Record<string, unknown>;
    return {
      idx,
      id: c.id,
      papel: String(spec.papel || 'escalada'),
      funcao: c.funcao,
      start: c.inicio_quadros / fps,
      end: (c.inicio_quadros + c.duracao_quadros) / fps,
      dur: c.duracao_quadros / fps,
      tela: c.texto_tela || copy.capas_textos[0],
      metrica: String(spec.metrica || c.texto_tela || 'OK'),
      sub: String(spec.sub || c.funcao),
      pct: Math.max(8, Math.min(100, Number(spec.pct ?? (idx + 1) * 20))),
    };
  });

  const sparkPts = sceneMeta.map((m, i) => {
    const x = Math.round(24 + (i / Math.max(1, sceneMeta.length - 1)) * 452);
    const y = Math.round(118 - (m.pct / 100) * 92);
    return { x, y, pct: m.pct };
  });
  const sparkLine = sparkPts.map((pt) => `${pt.x},${pt.y}`).join(' ');
  const sparkArea = `M${sparkPts[0]?.x ?? 24},126 ${sparkPts.map((pt) => `L${pt.x},${pt.y}`).join(' ')} L${sparkPts[sparkPts.length - 1]?.x ?? 476},126 Z`;

  const gridSize = archetype.estilo_fundo === 'cad_blueprint' ? '44px 44px' : '64px 64px';

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=${w}, initial-scale=1.0" />
<title>${escHtml(copy.titulo_recomendado)}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: ${w}px; height: ${h}px; overflow: hidden; background: #08090c; color: #f5f2eb; font-family: "Lato", "Noto Sans", system-ui, sans-serif; }
  #root {
    position: relative; width: ${w}px; height: ${h}px; overflow: hidden;
    background:
      radial-gradient(ellipse 76% 54% at 15% 14%, ${pal.primaria}26 0%, transparent 62%),
      radial-gradient(ellipse 64% 48% at 88% 84%, ${brass}1a 0%, transparent 58%),
      linear-gradient(160deg, #0d1018 0%, #08090c 60%, #050608 100%);
  }
  .grid { position: absolute; inset: 0; background-image: linear-gradient(rgba(245,240,230,0.036) 1px, transparent 1px), linear-gradient(90deg, rgba(245,240,230,0.036) 1px, transparent 1px); background-size: ${gridSize}; pointer-events: none; }
  .vignette { position: absolute; inset: 0; background: radial-gradient(ellipse 84% 80% at 50% 48%, transparent 48%, rgba(0,0,0,0.58) 100%); pointer-events: none; z-index: 8; }
  .orb-a { position: absolute; width: 520px; height: 520px; border-radius: 50%; border: 1px solid ${brass}24; top: -150px; right: -120px; pointer-events: none; }
  .orb-b { position: absolute; width: 420px; height: 420px; border-radius: 50%; border: 1px dashed ${pal.primaria}30; bottom: -120px; left: -90px; pointer-events: none; }
  .cm { position: absolute; width: 24px; height: 24px; border-color: rgba(245,240,230,0.22); border-style: solid; pointer-events: none; z-index: 26; }
  .cm.tl { top: 24px; left: 24px; border-width: 2px 0 0 2px; }
  .cm.tr { top: 24px; right: 24px; border-width: 2px 2px 0 0; }
  .cm.bl { bottom: 22px; left: 24px; border-width: 0 0 2px 2px; }
  .cm.br { bottom: 22px; right: 24px; border-width: 0 2px 2px 0; }
  .seg-prog { position: absolute; top: 0; left: 0; right: 0; height: 9px; display: flex; gap: 4px; padding: 0 4px; z-index: 50; }
  .seg-cell { flex: 1; height: 100%; background: rgba(245,240,230,0.09); overflow: hidden; border-radius: 0 0 3px 3px; }
  .seg-fill { height: 100%; width: 0%; background: linear-gradient(90deg, ${pal.primaria}, ${brass}, ${vermilion}); }
  .topbar { position: absolute; top: ${isVertical ? '66px' : '34px'}; left: ${isVertical ? '52px' : '66px'}; right: ${isVertical ? '52px' : '66px'}; display: flex; justify-content: space-between; align-items: center; gap: 16px; z-index: 30; }
  .badge { display: inline-flex; align-items: center; gap: 10px; padding: ${isVertical ? '9px 18px' : '8px 20px'}; border-radius: 999px; border: 1px solid ${brass}66; background: rgba(10,12,18,0.88); color: ${brass}; font-size: ${isVertical ? '19px' : '17px'}; font-weight: 900; letter-spacing: 0.08em; text-transform: uppercase; }
  .live-dot { width: 10px; height: 10px; border-radius: 50%; background: ${vermilion}; box-shadow: 0 0 12px ${vermilion}; }
  .counter { font-family: "DejaVu Sans Mono", monospace; font-size: ${isVertical ? '18px' : '18px'}; font-weight: 700; color: #cfc9bc; border: 1px solid rgba(245,240,230,0.16); background: rgba(10,12,18,0.82); padding: 8px 16px; border-radius: 10px; letter-spacing: 0.06em; }
  .stage { position: absolute; top: ${isVertical ? '164px' : '106px'}; left: ${isVertical ? '52px' : '66px'}; right: ${isVertical ? '52px' : '66px'}; bottom: ${isVertical ? '440px' : '182px'}; display: flex; flex-direction: ${isVertical ? 'column' : 'row'}; gap: ${isVertical ? '24px' : '32px'}; transform-origin: center center; z-index: 16; }
  .hero-card { flex: ${isVertical ? '1.3' : '1.26'}; background: rgba(18,21,28,0.92); border: 1px solid rgba(245,240,230,0.14); border-top: 4px solid ${pal.primaria}; border-radius: 26px; padding: ${isVertical ? '38px 34px' : '40px 48px'}; display: flex; flex-direction: column; justify-content: space-between; overflow: hidden; box-shadow: 0 26px 64px rgba(0,0,0,0.48); }
  .side-card { flex: ${isVertical ? '0.78' : '0.74'}; background: rgba(11,13,19,0.9); border: 1px solid rgba(245,240,230,0.12); border-radius: 26px; padding: ${isVertical ? '28px 30px' : '32px 34px'}; display: flex; flex-direction: column; justify-content: space-between; overflow: hidden; }
  .role-chip { display: inline-block; align-self: flex-start; padding: 6px 16px; border-radius: 999px; background: ${pal.primaria}22; border: 1px solid ${pal.primaria}; color: ${pal.primaria}; font-family: "DejaVu Sans Mono", monospace; font-size: ${isVertical ? '18px' : '17px'}; font-weight: 900; text-transform: uppercase; letter-spacing: 0.12em; }
  .headline { font-size: ${isVertical ? '54px' : '60px'}; font-weight: 900; line-height: 1.05; letter-spacing: -0.03em; margin-top: 16px; color: #f5f2eb; }
  .subhead { font-size: ${isVertical ? '25px' : '25px'}; color: #cfc9bc; margin-top: 12px; line-height: 1.3; font-weight: 600; }
  .metric-box { margin-top: 16px; border-radius: 22px; background: rgba(8,9,12,0.72); border: 1px solid rgba(245,240,230,0.12); border-left: 5px solid ${brass}; padding: ${isVertical ? '28px 26px' : '26px 34px'}; text-align: left; }
  .metric-val { font-family: "DejaVu Sans Mono", monospace; font-size: ${isVertical ? '82px' : '96px'}; font-weight: 900; color: ${brass}; line-height: 0.98; letter-spacing: -0.04em; }
  .metric-sub { font-size: ${isVertical ? '24px' : '23px'}; color: #cfc9bc; margin-top: 10px; font-weight: 700; }
  .meter-track { margin-top: 18px; height: 12px; border-radius: 99px; background: rgba(245,240,230,0.09); overflow: hidden; }
  .meter-fill { height: 100%; width: 0%; background: linear-gradient(90deg, ${pal.primaria}, ${brass}, ${vermilion}); border-radius: 99px; }
  .side-kicker { font-family: "DejaVu Sans Mono", monospace; font-size: 16px; font-weight: 900; letter-spacing: 0.14em; color: ${brass}; margin-bottom: 12px; }
  .beat-list { display: flex; flex-direction: column; gap: 10px; }
  .beat-item { display: flex; justify-content: space-between; align-items: center; padding: ${isVertical ? '12px 16px' : '12px 16px'}; border-radius: 12px; background: rgba(245,240,230,0.04); border: 1px solid rgba(245,240,230,0.07); font-family: "DejaVu Sans Mono", monospace; font-size: ${isVertical ? '19px' : '18px'}; color: #8c887e; }
  .beat-item.done { color: #f5f2eb; border-color: ${pal.primaria}55; }
  .beat-item.now { color: #08090c; background: ${brass}; border-color: ${brass}; font-weight: 900; }
  .spark-wrap { margin-top: 14px; background: rgba(8,9,12,0.62); border: 1px solid rgba(245,240,230,0.09); border-radius: 14px; padding: 12px 14px 8px; }
  .spark-svg { width: 100%; height: 132px; display: block; }
  .caption-bar { position: absolute; left: ${isVertical ? '48px' : '116px'}; right: ${isVertical ? '48px' : '116px'}; bottom: ${isVertical ? '270px' : '64px'}; text-align: center; z-index: 45; pointer-events: none; }
  .caption-pill { display: inline-block; max-width: ${isVertical ? '960px' : '1620px'}; background: rgba(8,9,12,0.88); border-bottom: 3px solid ${brass}; border-radius: 12px; padding: ${isVertical ? '14px 22px' : '12px 30px'}; font-size: ${isVertical ? '32px' : '30px'}; font-weight: 800; line-height: 1.24; box-shadow: 0 12px 34px rgba(0,0,0,0.65); }
  .kw-on { color: #08090c; background: ${brass}; padding: 1px 8px; border-radius: 7px; font-weight: 900; }
  .kw-off { color: #f5f2eb; }
  .flash-fx { position: absolute; inset: 0; background: radial-gradient(circle at 50% 50%, ${vermilion}44, transparent 70%); opacity: 0; pointer-events: none; z-index: 60; }
  .footer { position: absolute; bottom: ${isVertical ? '206px' : '22px'}; left: ${isVertical ? '52px' : '66px'}; right: ${isVertical ? '52px' : '66px'}; display: flex; justify-content: space-between; align-items: center; font-family: "DejaVu Sans Mono", monospace; font-size: ${isVertical ? '16px' : '16px'}; color: #8c887e; z-index: 30; letter-spacing: 0.04em; }
  .pill-arch { padding: 4px 12px; border-radius: 8px; border: 1px solid rgba(245,240,230,0.18); color: #f5f2eb; opacity: 0.85; }
</style>
</head>
<body>
<div id="root" data-composition-id="smart-${archetype.id}" data-width="${w}" data-height="${h}" data-fps="${fps}" data-duration="${totalDur.toFixed(3)}">
  <div class="grid"></div>
  <div class="orb-a" id="deco-a"></div>
  <div class="orb-b" id="deco-b"></div>
  <div class="vignette"></div>
  <div class="cm tl"></div><div class="cm tr"></div><div class="cm bl"></div><div class="cm br"></div>
  <div class="seg-prog">
    ${sceneMeta.map((_, si) => `<div class="seg-cell"><div class="seg-fill" id="seg-${si}"></div></div>`).join('')}
  </div>
  <div class="flash-fx" id="flash-fx"></div>

  <div class="clip" id="smart-clip" data-start="0" data-duration="${totalDur.toFixed(3)}" style="position:absolute;inset:0;">
    <div class="topbar">
      <div class="badge"><span class="live-dot"></span>${escHtml(rotulo.slice(0, 44))}</div>
      <div class="counter" id="scene-counter">BEAT 01 / 0${sceneMeta.length}</div>
    </div>

    <div class="stage" id="stage">
      <div class="hero-card" id="hero-card">
        <div>
          <span class="role-chip" id="role-chip">GANCHO</span>
          <div class="headline" id="headline">${escHtml(copy.titulo_recomendado)}</div>
          <div class="subhead" id="subhead">${escHtml(archetype.descricao.slice(0, 96))}</div>
        </div>

        <div class="metric-box" id="metric-box">
          <div class="metric-val" id="metric-val">${escHtml(sceneMeta[0]?.metrica || 'FOCO')}</div>
          <div class="metric-sub" id="metric-sub">${escHtml(sceneMeta[0]?.sub || '')}</div>
          <div class="meter-track"><div class="meter-fill" id="meter-fill"></div></div>
        </div>
      </div>

      <div class="side-card">
        <div>
          <div class="side-kicker">CURVA DE RETENÇÃO</div>
          <div class="beat-list" id="beat-list">
            ${sceneMeta.map((m, i) => `<div class="beat-item" id="bi-${i}"><span>0${i + 1}. ${escHtml(m.papel.replace('_', ' ').toUpperCase())}</span><span>${m.pct}%</span></div>`).join('')}
          </div>
        </div>
        <div class="spark-wrap">
          <div style="display:flex;justify-content:space-between;font-family:'DejaVu Sans Mono',monospace;font-size:13px;color:#8c887e;margin-bottom:4px;">
            <span>MOMENTUM</span><span id="comp-read" style="color:${brass};font-weight:800;">0%</span>
          </div>
          <svg class="spark-svg" viewBox="0 0 500 132" preserveAspectRatio="none">
            <defs>
              <linearGradient id="spArea" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="${pal.primaria}" stop-opacity="0.45"/>
                <stop offset="100%" stop-color="${pal.primaria}" stop-opacity="0.02"/>
              </linearGradient>
            </defs>
            <line x1="20" y1="126" x2="480" y2="126" stroke="rgba(245,240,230,0.14)" stroke-width="1.5"/>
            <path d="${sparkArea}" fill="url(#spArea)"/>
            <polyline id="sp-line" fill="none" stroke="${brass}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" points="${sparkLine}"/>
            <circle id="sp-dot" cx="${sparkPts[0]?.x ?? 24}" cy="${sparkPts[0]?.y ?? 90}" r="8" fill="${vermilion}" stroke="#08090c" stroke-width="3"/>
          </svg>
        </div>
      </div>
    </div>

    <div class="caption-bar" id="cap-bar"><span class="caption-pill" id="cap-text"></span></div>
    <div class="footer">
      <span>ESTÚDIO 33 · ${escHtml(archetype.nome.toUpperCase())}</span>
      <span class="pill-arch">${escHtml(copy.capas_textos[0])}</span>
    </div>
  </div>
</div>

<script>
(function () {
  var SCENES = ${safeJsonForScript(sceneMeta)};
  var PTS = ${safeJsonForScript(sparkPts)};
  var CUES = ${safeJsonForScript(cues)};
  var TOTAL = ${totalDur.toFixed(4)};
  var PRIMARY = ${safeJsonForScript(pal.primaria)};
  var ACCENT = '#e8b85a';
  var ALERT = '#ff5b37';

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function easeOutCubic(x) { var k = clamp(x, 0, 1); return 1 - Math.pow(1 - k, 3); }
  function easeOutBack(x) {
    var c1 = 1.65, c3 = c1 + 1, k = clamp(x, 0, 1);
    return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
  }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function renderAt(t) {
    var time = clamp(Number(t) || 0, 0, TOTAL);
    var globalP = time / Math.max(0.01, TOTAL);

    var da = document.getElementById('deco-a');
    var db = document.getElementById('deco-b');
    if (da) da.style.transform = 'rotate(' + (time * 6).toFixed(1) + 'deg) translate(' + (Math.sin(time * 0.5) * 32).toFixed(1) + 'px,' + (Math.cos(time * 0.4) * 20).toFixed(1) + 'px)';
    if (db) db.style.transform = 'rotate(' + (-time * 10).toFixed(1) + 'deg)';

    var cur = SCENES[SCENES.length - 1];
    for (var i = 0; i < SCENES.length; i++) {
      if (time >= SCENES[i].start && time < SCENES[i].end) { cur = SCENES[i]; break; }
    }
    var localT = Math.max(0, time - cur.start);
    var localP = clamp(localT / Math.max(0.01, cur.dur), 0, 1);

    // Barra segmentada por beat
    for (var s = 0; s < SCENES.length; s++) {
      var sf = document.getElementById('seg-' + s);
      if (!sf) continue;
      sf.style.width = s < cur.idx ? '100%' : s === cur.idx ? (localP * 100).toFixed(1) + '%' : '0%';
    }

    var enter = easeOutBack(clamp(localT / 0.36, 0, 1));
    var midPulse = (localP > 0.48 && localP < 0.62) ? 1 + 0.016 * Math.sin((localP - 0.48) / 0.14 * Math.PI) : 1;
    var drift = 1.0 + 0.006 * Math.sin(time * 1.05);
    document.getElementById('stage').style.transform = 'scale(' + (drift * midPulse).toFixed(4) + ')';
    document.getElementById('metric-box').style.transform = 'scale(' + clamp(0.93 + 0.07 * enter, 0.92, 1.03).toFixed(4) + ')';

    var flash = document.getElementById('flash-fx');
    if (cur.papel === 'payoff' && localT < 0.18) {
      flash.style.opacity = ((1 - localT / 0.18) * 0.28).toFixed(3);
    } else if (cur.idx === 0 && localT < 0.14) {
      flash.style.opacity = ((1 - localT / 0.14) * 0.2).toFixed(3);
    } else {
      flash.style.opacity = '0';
    }

    document.getElementById('scene-counter').textContent = 'BEAT 0' + (cur.idx + 1) + ' / 0' + SCENES.length;
    var accentNow = cur.papel === 'payoff' ? ALERT : cur.papel === 'proximo_loop' ? ACCENT : PRIMARY;
    var chip = document.getElementById('role-chip');
    chip.textContent = cur.papel.replace('_', ' ').toUpperCase();
    chip.style.borderColor = accentNow;
    chip.style.color = accentNow;
    chip.style.background = accentNow + '22';
    document.getElementById('hero-card').style.borderTopColor = accentNow;
    document.getElementById('metric-box').style.borderLeftColor = accentNow;

    document.getElementById('headline').textContent = cur.tela;
    document.getElementById('subhead').textContent = cur.funcao;
    var mv = document.getElementById('metric-val');
    mv.textContent = cur.metrica;
    mv.style.color = accentNow;
    document.getElementById('metric-sub').textContent = cur.sub;
    document.getElementById('meter-fill').style.width = (cur.pct * easeOutCubic(clamp(localP / 0.6, 0.08, 1))).toFixed(1) + '%';

    for (var b = 0; b < SCENES.length; b++) {
      var el = document.getElementById('bi-' + b);
      if (el) el.className = 'beat-item' + (b === cur.idx ? ' now' : b < cur.idx ? ' done' : '');
    }

    // Sparkline draw + glowing active dot
    var sp = document.getElementById('sp-line');
    if (sp && sp.getTotalLength) {
      var len = sp.getTotalLength();
      sp.style.strokeDasharray = len.toFixed(1);
      sp.style.strokeDashoffset = (len * (1 - easeOutCubic(clamp(globalP, 0.06, 1)))).toFixed(1);
    }
    var ptNow = PTS[Math.min(PTS.length - 1, cur.idx)];
    var dot = document.getElementById('sp-dot');
    if (dot && ptNow) {
      dot.setAttribute('cx', String(ptNow.x));
      dot.setAttribute('cy', String(ptNow.y));
      dot.setAttribute('fill', accentNow);
    }
    document.getElementById('comp-read').textContent = cur.pct + '%';

    var capBar = document.getElementById('cap-bar');
    var capText = document.getElementById('cap-text');
    var cue = null;
    for (var ci = 0; ci < CUES.length; ci++) {
      if (time >= CUES[ci].start && time <= CUES[ci].end) { cue = CUES[ci]; break; }
    }
    if (cue) {
      capBar.style.opacity = '1';
      var words = String(cue.text || '').replace(/\\s+/g, ' ').trim().split(' ').filter(Boolean);
      var cp = clamp((time - cue.start) / Math.max(0.05, cue.end - cue.start), 0, 0.999);
      var activeIdx = Math.floor(cp * words.length);
      capText.innerHTML = words.map(function (wd, wi) {
        var cleanLen = wd.replace(/[^\\p{L}\\p{N}]/gu, '').length;
        return (wi === activeIdx && cleanLen >= 2) ? '<span class="kw-on">' + esc(wd) + '</span>' : '<span class="kw-off">' + esc(wd) + '</span>';
      }).join(' ');
    } else {
      capBar.style.opacity = '0';
    }
  }

  window.addEventListener('hf-seek', function (e) { renderAt(e && e.detail ? e.detail.time : 0); });
  window.__timelines = window.__timelines || {};
  window.__timelines['smart-${archetype.id}'] = {
    duration: function () { return TOTAL; },
    seek: renderAt,
    pause: function () { return this; },
  };
  renderAt(0);
})();
</script>
</body>
</html>`;
}

export function buildSmartThumbnailHtml(params: {
  variant: 1 | 2 | 3;
  archetype: ArchetypeSpec;
  titleShort: string;
  thumbCopy: string;
  perfilLabel: string;
}): string {
  const { variant, archetype, titleShort, thumbCopy, perfilLabel } = params;
  const pal = archetype.paleta;
  const brass = '#e8b85a';
  const vermilion = '#ff5b37';
  const safeCopy = escHtml(thumbCopy.toUpperCase().slice(0, 26));
  const titleTrimmed = titleShort.length <= 58 ? titleShort : titleShort.slice(0, titleShort.slice(0, 58).lastIndexOf(' ') > 16 ? titleShort.slice(0, 58).lastIndexOf(' ') : 58).trim() + '…';
  const safeTitle = escHtml(titleTrimmed);
  const safePerfil = escHtml(perfilLabel.toUpperCase());

  const inner =
    variant === 1
      ? `<div style="position:relative;display:flex;align-items:center;justify-content:space-between;height:100%;padding:56px 70px;gap:42px;background:radial-gradient(ellipse 70% 80% at 15% 20%,${vermilion}38 0%,transparent 60%),radial-gradient(ellipse 60% 70% at 88% 85%,${pal.primaria}30 0%,transparent 62%),linear-gradient(145deg,#10131c 0%,#08090c 100%);">
           <div style="flex:1.25;">
             <div style="display:inline-flex;align-items:center;gap:10px;background:${brass};color:#08090c;font-weight:900;font-size:22px;padding:8px 20px;border-radius:10px;margin-bottom:24px;letter-spacing:0.08em;">● ${safePerfil}</div>
             <div style="font-size:96px;font-weight:900;line-height:0.94;color:#f5f2eb;letter-spacing:-0.04em;text-shadow:0 12px 36px rgba(0,0,0,0.65);">${safeCopy}</div>
             <div style="font-size:30px;color:#cfc9bc;margin-top:26px;font-weight:700;">${safeTitle}</div>
           </div>
           <div style="width:292px;height:292px;border-radius:36px;background:linear-gradient(135deg,${vermilion}28,${brass}18);border:5px solid ${vermilion};display:flex;align-items:center;justify-content:center;flex-direction:column;transform:rotate(-5deg);box-shadow:0 24px 70px rgba(0,0,0,0.65),0 0 42px ${vermilion}38;">
             <div style="font-size:122px;font-weight:900;color:${vermilion};line-height:0.95;">!</div>
             <div style="font-size:25px;font-weight:900;color:#f5f2eb;letter-spacing:0.08em;">VEJA ANTES</div>
           </div>
         </div>`
      : variant === 2
      ? `<div style="position:relative;display:flex;flex-direction:column;justify-content:center;height:100%;padding:58px 76px;background:radial-gradient(ellipse 75% 70% at 80% 25%,${brass}34 0%,transparent 58%),linear-gradient(160deg,#121620 0%,#08090c 100%);">
           <div style="font-family:'DejaVu Sans Mono',monospace;font-size:24px;font-weight:900;color:${pal.primaria};letter-spacing:0.14em;margin-bottom:18px;">${safePerfil} • ${escHtml(archetype.nome.toUpperCase())}</div>
           <div style="font-size:108px;font-weight:900;line-height:0.94;color:${brass};letter-spacing:-0.04em;text-shadow:0 12px 32px rgba(0,0,0,0.6);">${safeCopy}</div>
           <div style="margin-top:40px;height:38px;width:100%;border-radius:99px;background:rgba(245,240,230,0.1);overflow:hidden;border:2px solid rgba(245,240,230,0.2);">
             <div style="height:100%;width:78%;background:linear-gradient(90deg,${pal.primaria},${brass},${vermilion});"></div>
           </div>
           <div style="font-size:31px;color:#f5f2eb;margin-top:22px;font-weight:800;">${safeTitle}</div>
         </div>`
      : `<div style="display:grid;grid-template-columns:1fr 1fr;height:100%;background:#08090c;">
           <div style="display:flex;flex-direction:column;justify-content:center;padding:58px;background:linear-gradient(180deg,#181c26,#0e1017);border-right:6px solid ${brass};">
             <div style="font-family:'DejaVu Sans Mono',monospace;font-size:22px;font-weight:900;color:#8c887e;letter-spacing:0.12em;">ERRO COMUM</div>
             <div style="font-size:70px;font-weight:900;color:${vermilion};margin-top:16px;line-height:0.98;letter-spacing:-0.03em;">PARE DE IGNORAR</div>
           </div>
           <div style="display:flex;flex-direction:column;justify-content:center;padding:58px;background:radial-gradient(ellipse 80% 80% at 85% 20%,${pal.primaria}30,transparent 65%),#08090c;">
             <div style="font-family:'DejaVu Sans Mono',monospace;font-size:22px;font-weight:900;color:${pal.primaria};letter-spacing:0.12em;">${safePerfil}</div>
             <div style="font-size:78px;font-weight:900;color:${brass};margin-top:16px;line-height:0.95;letter-spacing:-0.03em;">${safeCopy}</div>
           </div>
         </div>`;

  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"/><style>*{box-sizing:border-box;margin:0;padding:0;}body{width:1280px;height:720px;overflow:hidden;font-family:"Lato","Noto Sans",system-ui,sans-serif;}</style></head><body>${inner}</body></html>`;
}
