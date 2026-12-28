function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export interface SponsorAdHtmlParams {
  brand: string;
  url: string;
  headline: string;
  subline: string;
  durationSec: number;
  fps: number;
  isVertical: boolean;
}

/**
 * Vinheta comercial inicial estilo anúncio pré-roll do YouTube para api.open33.tech.
 * Estética limpa, high-contrast e honesta:
 *  - Selo amarelo "ANÚNCIO" + cronômetro regressivo
 *  - 3 beats rápidos (Dor: dólar/IOF -> Solução: open33.tech + Pix/compatibilidade -> CTA: api.open33.tech)
 *  - Card companheiro no rodapé + barra de progresso amarela estilo YouTube Ad
 *  - Contagem "O vídeo começa em Ns" (sem botão falso enganoso)
 */
export function buildSponsorAdHtml(params: SponsorAdHtmlParams): string {
  const { brand, url, headline, subline, durationSec, fps, isVertical } = params;
  const w = isVertical ? 1080 : 1920;
  const h = isVertical ? 1920 : 1080;
  const displayUrl = url.replace(/^https?:\/\//i, '').replace(/\/$/, '');
  const safeBrand = escHtml(brand);
  const safeUrl = escHtml(displayUrl);
  const safeHeadline = escHtml(headline);
  const safeSubline = escHtml(subline);

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=${w}, initial-scale=1.0" />
<title>Anúncio • ${safeBrand}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${w}px; height: ${h}px; overflow: hidden;
    background: #060b14; color: #f8fafc;
    font-family: "Lato", "Noto Sans", system-ui, sans-serif;
  }
  #root {
    position: relative; width: ${w}px; height: ${h}px; overflow: hidden;
    background: radial-gradient(ellipse 80% 65% at 50% -10%, rgba(16,185,129,0.22) 0%, rgba(99,102,241,0.10) 40%, #09090b 78%);
  }
  .grid {
    position: absolute; inset: -40px;
    background-image: linear-gradient(rgba(16,185,129,0.08) 1px, transparent 1px),
                      linear-gradient(90deg, rgba(16,185,129,0.08) 1px, transparent 1px);
    background-size: ${isVertical ? '54px 54px' : '64px 64px'};
    pointer-events: none;
  }
  .glow-a {
    position: absolute; width: ${isVertical ? '760px' : '820px'}; height: ${isVertical ? '760px' : '820px'};
    border-radius: 50%; background: radial-gradient(circle, rgba(16,185,129,0.28) 0%, transparent 68%);
    top: ${isVertical ? '180px' : '-180px'}; right: ${isVertical ? '-220px' : '-160px'}; pointer-events: none;
  }
  .glow-b {
    position: absolute; width: ${isVertical ? '640px' : '700px'}; height: ${isVertical ? '640px' : '700px'};
    border-radius: 50%; background: radial-gradient(circle, rgba(250,204,21,0.18) 0%, transparent 68%);
    bottom: ${isVertical ? '260px' : '-210px'}; left: -140px; pointer-events: none;
  }
  .topbar {
    position: absolute; top: ${isVertical ? '82px' : '38px'}; left: ${isVertical ? '54px' : '58px'}; right: ${isVertical ? '54px' : '58px'};
    display: flex; justify-content: space-between; align-items: center; z-index: 40;
  }
  .ad-badge-wrap {
    display: inline-flex; align-items: center; gap: 12px;
    padding: 8px 18px 8px 10px; border-radius: 999px;
    background: rgba(9, 14, 26, 0.82); border: 1px solid rgba(255,255,255,0.16);
  }
  .ad-pill {
    background: #facc15; color: #090d16; font-weight: 900;
    font-size: ${isVertical ? '22px' : '20px'}; letter-spacing: 0.06em;
    padding: 4px 12px; border-radius: 7px; text-transform: uppercase;
  }
  .ad-meta {
    font-size: ${isVertical ? '23px' : '21px'}; font-weight: 700; color: #e2e8f0;
    font-family: "DejaVu Sans Mono", monospace;
  }
  .url-chip {
    display: inline-flex; align-items: center; gap: 8px;
    padding: 9px 18px; border-radius: 999px;
    background: rgba(16,185,129,0.14); border: 1.5px solid rgba(16,185,129,0.55);
    color: #6ee7b7; font-size: ${isVertical ? '22px' : '20px'}; font-weight: 800;
    font-family: "DejaVu Sans Mono", monospace;
  }
  .stage {
    position: absolute;
    top: ${isVertical ? '220px' : '120px'};
    left: ${isVertical ? '54px' : '72px'};
    right: ${isVertical ? '54px' : '72px'};
    bottom: ${isVertical ? '360px' : '185px'};
    display: flex; align-items: center; justify-content: center;
    z-index: 20;
  }
  .beat {
    position: absolute; inset: 0;
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    text-align: center; opacity: 0;
  }
  .kicker {
    display: inline-flex; align-items: center; gap: 10px;
    padding: 10px 22px; border-radius: 999px;
    font-size: ${isVertical ? '25px' : '23px'}; font-weight: 900; letter-spacing: 0.07em;
    text-transform: uppercase; margin-bottom: ${isVertical ? '34px' : '26px'};
  }
  .kicker-red { background: rgba(239,68,68,0.18); border: 2px solid #ef4444; color: #fca5a5; }
  .kicker-green { background: rgba(16,185,129,0.18); border: 2px solid #10b981; color: #6ee7b7; }
  .hero-title {
    font-size: ${isVertical ? '72px' : '74px'}; font-weight: 900; line-height: 1.06;
    letter-spacing: -0.025em; max-width: ${isVertical ? '920px' : '1520px'};
    color: #ffffff; text-wrap: balance;
  }
  .iof-row {
    display: flex; align-items: center; justify-content: center; gap: ${isVertical ? '20px' : '28px'};
    margin-top: ${isVertical ? '48px' : '38px'}; flex-wrap: wrap;
  }
  .pain-chip {
    position: relative;
    padding: ${isVertical ? '22px 34px' : '22px 38px'}; border-radius: 20px;
    background: rgba(239,68,68,0.14); border: 2.5px solid #ef4444;
    color: #fecaca; font-size: ${isVertical ? '40px' : '42px'}; font-weight: 900;
    font-family: "DejaVu Sans Mono", monospace;
    overflow: hidden;
  }
  .strike-line {
    position: absolute; left: -6%; top: 50%; height: 6px; width: 0%;
    background: #facc15; transform: rotate(-6deg); border-radius: 4px;
    box-shadow: 0 0 18px rgba(250,204,21,0.85);
  }
  .brand-lockup {
    display: flex; align-items: center; justify-content: center; gap: 24px;
    margin-bottom: ${isVertical ? '30px' : '24px'};
  }
  .logo-sq {
    width: ${isVertical ? '106px' : '102px'}; height: ${isVertical ? '106px' : '102px'};
    border-radius: 26px;
    background: linear-gradient(135deg, #10b981 0%, #06b6d4 100%);
    color: #051116; font-weight: 900; font-size: ${isVertical ? '52px' : '50px'};
    display: flex; align-items: center; justify-content: center;
    box-shadow: 0 20px 55px rgba(16,185,129,0.42);
    letter-spacing: -0.04em;
  }
  .brand-text {
    font-size: ${isVertical ? '76px' : '82px'}; font-weight: 900; letter-spacing: -0.03em; color: #ffffff;
  }
  .brand-accent { color: #34d399; }
  .feature-grid {
    display: flex; flex-direction: ${isVertical ? 'column' : 'row'};
    gap: ${isVertical ? '18px' : '22px'};
    margin-top: ${isVertical ? '36px' : '26px'};
    justify-content: center; align-items: stretch; width: 100%; max-width: ${isVertical ? '880px' : '1520px'};
  }
  .feat-card {
    flex: 1; padding: ${isVertical ? '26px 30px' : '28px 30px'};
    border-radius: 22px; background: rgba(24,24,27,0.78);
    backdrop-filter: blur(18px);
    border: 1.5px solid rgba(255,255,255,0.12);
    box-shadow: 0 24px 60px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.08);
    text-align: left;
  }
  .feat-k {
    font-size: ${isVertical ? '20px' : '19px'}; font-weight: 900;
    color: #facc15; text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 8px;
  }
  .feat-v {
    font-size: ${isVertical ? '34px' : '32px'}; font-weight: 900; color: #f8fafc; line-height: 1.15;
  }
  .code-bar {
    margin-top: ${isVertical ? '34px' : '28px'};
    padding: ${isVertical ? '20px 26px' : '18px 30px'}; border-radius: 16px;
    background: #020617; border: 2px solid rgba(148,163,184,0.28);
    font-family: "DejaVu Sans Mono", monospace;
    font-size: ${isVertical ? '25px' : '28px'}; color: #6ee7b7;
    box-shadow: 0 18px 40px rgba(0,0,0,0.45);
  }
  .code-key { color: #facc15; }
  .cta-url {
    font-family: "DejaVu Sans Mono", monospace;
    font-size: ${isVertical ? '66px' : '88px'}; font-weight: 900;
    color: #34d399; letter-spacing: -0.02em; margin-top: 12px;
    text-shadow: 0 0 40px rgba(16,185,129,0.45);
  }
  .cta-sub {
    font-size: ${isVertical ? '34px' : '34px'}; font-weight: 700; color: #e2e8f0;
    margin-top: 22px; max-width: ${isVertical ? '880px' : '1280px'}; line-height: 1.28;
  }
  .cta-pill {
    margin-top: ${isVertical ? '42px' : '34px'};
    display: inline-flex; align-items: center; gap: 14px;
    background: #facc15; color: #090d16;
    font-size: ${isVertical ? '34px' : '32px'}; font-weight: 900;
    padding: ${isVertical ? '20px 42px' : '18px 40px'}; border-radius: 999px;
    box-shadow: 0 16px 40px rgba(250,204,21,0.34);
  }
  .companion {
    position: absolute; bottom: ${isVertical ? '110px' : '44px'}; left: ${isVertical ? '44px' : '58px'};
    display: flex; align-items: center; gap: 18px;
    background: rgba(18,18,22,0.88); backdrop-filter: blur(20px);
    border: 1px solid rgba(255,255,255,0.14);
    border-radius: 18px; padding: ${isVertical ? '14px 20px' : '14px 24px'};
    z-index: 40; box-shadow: 0 20px 50px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.08);
  }
  .comp-icon {
    width: 60px; height: 60px; border-radius: 14px;
    background: linear-gradient(135deg, #10b981, #06b6d4);
    color: #051116; font-weight: 900; font-size: 28px;
    display: flex; align-items: center; justify-content: center;
  }
  .comp-title { font-size: ${isVertical ? '25px' : '24px'}; font-weight: 900; color: #fff; }
  .comp-sub { font-size: ${isVertical ? '19px' : '18px'}; color: #94a3b8; margin-top: 2px; }
  .comp-btn {
    margin-left: ${isVertical ? '10px' : '20px'};
    background: #ffffff; color: #090d16; font-weight: 900;
    font-size: ${isVertical ? '20px' : '19px'};
    padding: 10px 22px; border-radius: 999px;
  }
  .countdown-box {
    position: absolute; bottom: ${isVertical ? '230px' : '52px'}; right: ${isVertical ? '44px' : '58px'};
    display: flex; align-items: center; gap: 12px;
    padding: 14px 26px; border-radius: 12px;
    background: rgba(6,10,18,0.88); border: 2px solid rgba(255,255,255,0.38);
    color: #f8fafc; font-size: ${isVertical ? '24px' : '23px'}; font-weight: 800;
    z-index: 40;
  }
  .countdown-box.ready {
    background: #10b981; border-color: #34d399; color: #04130f; font-weight: 900;
  }
  .yt-progress {
    position: absolute; left: 0; right: 0; bottom: 0; height: 10px;
    background: rgba(255,255,255,0.16); z-index: 60;
  }
  .yt-progress-fill {
    height: 100%; width: 0%; background: #facc15;
    box-shadow: 0 0 14px rgba(250,204,21,0.75);
  }
  .wipe {
    position: absolute; inset: 0; background: #0b1120; opacity: 0; pointer-events: none; z-index: 55;
  }
</style>
</head>
<body>
<div id="root" data-composition-id="sponsor-open33" data-width="${w}" data-height="${h}" data-fps="${fps}" data-duration="${durationSec.toFixed(3)}">
  <div class="grid" id="grid"></div>
  <div class="glow-a" id="glow-a"></div>
  <div class="glow-b" id="glow-b"></div>

  <div class="clip" id="ad-clip" data-start="0" data-duration="${durationSec.toFixed(3)}" style="position:absolute;inset:0;">
    <div class="topbar">
      <div class="ad-badge-wrap">
        <span class="ad-pill">ANÚNCIO</span>
        <span class="ad-meta" id="ad-timer">${safeBrand} • 0:${String(Math.ceil(durationSec)).padStart(2, '0')}</span>
      </div>
      <div class="url-chip">${safeUrl} ↗</div>
    </div>

    <div class="stage">
      <!-- Beat 1: Dor (dólar + IOF) -->
      <div class="beat" id="beat-1">
        <div class="kicker kicker-red">⚠ ATENÇÃO DEV &amp; CRIADOR</div>
        <div class="hero-title">${safeHeadline}</div>
        <div class="iof-row">
          <div class="pain-chip">CARTÃO INTERNACIONAL<div class="strike-line" id="st-1"></div></div>
          <div class="pain-chip">DÓLAR + IOF<div class="strike-line" id="st-2"></div></div>
        </div>
      </div>

      <!-- Beat 2: Solução open33.tech -->
      <div class="beat" id="beat-2">
        <div class="brand-lockup">
          <div class="logo-sq">33</div>
          <div class="brand-text">open33<span class="brand-accent">.tech</span></div>
        </div>
        <div class="feature-grid">
          <div class="feat-card" id="fc-1">
            <div class="feat-k">✓ PAGAMENTO LOCAL</div>
            <div class="feat-v">Em Reais via Pix, sem IOF</div>
          </div>
          <div class="feat-card" id="fc-2">
            <div class="feat-k">✓ COMPATIBILIDADE</div>
            <div class="feat-v">Claude Code, Cursor, Cline &amp; VS Code</div>
          </div>
          <div class="feat-card" id="fc-3">
            <div class="feat-k">✓ INFRAESTRUTURA</div>
            <div class="feat-v">Messages &amp; Chat Completions</div>
          </div>
        </div>
        <div class="code-bar"><span class="code-key">BASE_URL</span>="${escHtml(url)}"</div>
      </div>

      <!-- Beat 3: CTA direto -->
      <div class="beat" id="beat-3">
        <div class="kicker kicker-green">✓ INFRAESTRUTURA INDEPENDENTE NO BRASIL</div>
        <div class="cta-url">${safeUrl}</div>
        <div class="cta-sub">${safeSubline}</div>
        <div class="cta-pill">Acesse agora · Link na descrição ↗</div>
      </div>
    </div>

    <!-- Card companheiro estilo YouTube Pre-Roll -->
    <div class="companion" id="companion">
      <div class="comp-icon">33</div>
      <div>
        <div class="comp-title">${safeBrand}</div>
        <div class="comp-sub">API de IA em R$ • Pix sem IOF</div>
      </div>
      <div class="comp-btn">Saiba mais ↗</div>
    </div>

    <div class="countdown-box" id="cd-box">O vídeo começa em ${Math.ceil(durationSec)}s</div>
  </div>

  <div class="wipe" id="wipe"></div>
  <div class="yt-progress"><div class="yt-progress-fill" id="yt-fill"></div></div>
</div>

<script>
(function () {
  var TOTAL = ${durationSec.toFixed(4)};
  var BRAND = ${JSON.stringify(brand)};
  var B1_END = TOTAL * 0.31;
  var B2_END = TOTAL * 0.72;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function easeOut(t) { return 1 - Math.pow(1 - clamp(t, 0, 1), 3); }

  function renderAt(rawT) {
    var t = clamp(Number(rawT) || 0, 0, TOTAL);
    var p = t / Math.max(0.01, TOTAL);
    var rem = Math.max(0, Math.ceil(TOTAL - t));

    document.getElementById('yt-fill').style.width = (p * 100).toFixed(2) + '%';
    document.getElementById('ad-timer').textContent = BRAND + ' • 0:' + String(rem).padStart(2, '0');
    document.getElementById('grid').style.transform = 'translate(' + (-t * 14).toFixed(1) + 'px,' + (-t * 8).toFixed(1) + 'px)';
    document.getElementById('glow-a').style.transform = 'scale(' + (1 + 0.08 * Math.sin(t * 2.2)).toFixed(3) + ')';
    document.getElementById('glow-b').style.transform = 'translateX(' + (Math.sin(t * 1.4) * 32).toFixed(1) + 'px)';

    var b1 = document.getElementById('beat-1');
    var b2 = document.getElementById('beat-2');
    var b3 = document.getElementById('beat-3');

    if (t < B1_END) {
      var lp = t / Math.max(0.01, B1_END);
      var out = lp > 0.92 ? (1 - (lp - 0.92) / 0.08) : 1;
      b1.style.opacity = (easeOut(lp / 0.1) * out).toFixed(3);
      b1.style.transform = 'translateY(' + ((1 - easeOut(lp / 0.14)) * 24).toFixed(1) + 'px) scale(' + (0.96 + 0.04 * easeOut(lp / 0.14)).toFixed(3) + ')';
      b2.style.opacity = '0';
      b3.style.opacity = '0';
      var st1 = clamp((lp - 0.34) / 0.18, 0, 1);
      var st2 = clamp((lp - 0.48) / 0.18, 0, 1);
      document.getElementById('st-1').style.width = (st1 * 112).toFixed(1) + '%';
      document.getElementById('st-2').style.width = (st2 * 112).toFixed(1) + '%';
    } else if (t < B2_END) {
      var lp2 = (t - B1_END) / Math.max(0.01, B2_END - B1_END);
      var out2 = lp2 > 0.93 ? (1 - (lp2 - 0.93) / 0.07) : 1;
      b1.style.opacity = '0';
      b2.style.opacity = (easeOut(lp2 / 0.08) * out2).toFixed(3);
      b2.style.transform = 'translateY(' + ((1 - easeOut(lp2 / 0.12)) * 20).toFixed(1) + 'px)';
      b3.style.opacity = '0';
      for (var fi = 1; fi <= 3; fi++) {
        var fc = document.getElementById('fc-' + fi);
        var fp = easeOut((lp2 - 0.05 * fi) / 0.14);
        fc.style.opacity = fp.toFixed(3);
        fc.style.transform = 'translateY(' + ((1 - fp) * 20).toFixed(1) + 'px)';
      }
    } else {
      var lp3 = (t - B2_END) / Math.max(0.01, TOTAL - B2_END);
      b1.style.opacity = '0';
      b2.style.opacity = '0';
      b3.style.opacity = easeOut(lp3 / 0.1).toFixed(3);
      var pulse = 1 + 0.025 * Math.sin(lp3 * Math.PI * 3);
      b3.style.transform = 'scale(' + (0.94 + 0.06 * easeOut(lp3 / 0.22) * pulse).toFixed(3) + ')';
    }

    var comp = document.getElementById('companion');
    comp.style.transform = 'translateY(' + ((1 - easeOut(t / 0.45)) * 34).toFixed(1) + 'px)';

    var cd = document.getElementById('cd-box');
    if (TOTAL - t <= 1.2) {
      cd.className = 'countdown-box ready';
      cd.textContent = '▶ Iniciando vídeo';
    } else {
      cd.className = 'countdown-box';
      cd.textContent = 'O vídeo começa em ' + rem + 's';
    }

    var wipe = document.getElementById('wipe');
    wipe.style.opacity = t > TOTAL - 0.26 ? clamp((t - (TOTAL - 0.26)) / 0.26, 0, 1).toFixed(3) : '0';
  }

  window.addEventListener('hf-seek', function (e) {
    renderAt(e && e.detail ? e.detail.time : 0);
  });
  window.__timelines = window.__timelines || {};
  window.__timelines['sponsor-open33'] = {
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
