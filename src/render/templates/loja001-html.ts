import type { Cena } from '../../core/schemas.ts';
import type { LojaPilotoCalculo } from '../../core/script.ts';

function escHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildLoja001HorizontalHtml(cenas: Cena[], calc: LojaPilotoCalculo, fps = 30, captionCues: Array<{ start: number; end: number; text: string }> = []): string {
  const totalFrames = cenas.reduce((a, b) => a + b.duracao_quadros, 0);
  const totalDur = totalFrames / fps;
  const timelineMeta = cenas.map((c, idx) => ({
    id: c.id,
    idx,
    start: c.inicio_quadros / fps,
    end: (c.inicio_quadros + c.duracao_quadros) / fps,
    dur: c.duracao_quadros / fps,
    tela: c.texto_tela,
  }));

  const boxHtml = Array.from({ length: 100 }, (_, i) => `<div class="box" id="bx-${i}"></div>`).join('');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=1920, initial-scale=1.0" />
<title>loja-001 — Simulação de E-commerce</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 1920px; height: 1080px; overflow: hidden; background: #0b1120; color: #f8fafc; font-family: "Lato", "Noto Sans", "DejaVu Sans", sans-serif; }
  #root { position: relative; width: 1920px; height: 1080px; overflow: hidden; background: radial-gradient(circle at 20% 20%, #16223a 0%, #0b1120 62%, #070b14 100%); }
  .grid-bg { position: absolute; inset: 0; background-image: linear-gradient(rgba(148,163,184,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.06) 1px, transparent 1px); background-size: 64px 64px; pointer-events: none; }
  .topbar { position: absolute; top: 36px; left: 64px; right: 64px; display: flex; justify-content: space-between; align-items: center; z-index: 30; }
  .badge-sim { display: inline-flex; align-items: center; gap: 10px; background: rgba(245,158,11,0.16); border: 2px solid #f59e0b; color: #fde68a; padding: 10px 22px; border-radius: 999px; font-size: 22px; font-weight: 800; letter-spacing: 0.06em; }
  .badge-dot { width: 12px; height: 12px; border-radius: 50%; background: #f59e0b; }
  .scene-counter { font-family: "DejaVu Sans Mono", monospace; font-size: 22px; color: #94a3b8; background: rgba(15,23,42,0.75); border: 1px solid #334155; padding: 8px 18px; border-radius: 10px; }
  .stage { position: absolute; top: 112px; left: 64px; right: 64px; bottom: 162px; display: flex; gap: 40px; align-items: stretch; transform-origin: center center; }
  .left-pane { flex: 1.25; background: rgba(15,23,42,0.86); border: 2px solid #263449; border-radius: 28px; padding: 30px 36px; position: relative; overflow: hidden; display: flex; flex-direction: column; justify-content: space-between; }
  .right-pane { flex: 0.78; background: rgba(17,24,39,0.92); border: 2px solid #334155; border-radius: 28px; padding: 26px 32px; display: flex; flex-direction: column; justify-content: space-between; overflow: hidden; }
  .kicker { font-size: 22px; font-weight: 800; color: #38bdf8; text-transform: uppercase; letter-spacing: 0.09em; margin-bottom: 10px; }
  .headline { font-size: 48px; font-weight: 900; line-height: 1.08; letter-spacing: -0.02em; color: #f8fafc; }
  .subline { font-size: 28px; color: #cbd5e1; margin-top: 12px; line-height: 1.3; }
  .boxes-wrap { display: grid; grid-template-columns: repeat(10, 1fr); gap: 6px; width: 100%; max-width: 740px; margin: 8px auto 0 auto; }
  .box { height: 26px; border-radius: 6px; background: #1e293b; border: 1px solid #334155; }
  .box.on { background: linear-gradient(135deg, #10b981, #059669); border-color: #34d399; }
  .box.loss { background: linear-gradient(135deg, #ef4444, #b91c1c); border-color: #fca5a5; }
  .receipt-title { font-family: "DejaVu Sans Mono", monospace; font-size: 22px; color: #e2e8f0; border-bottom: 2px dashed #475569; padding-bottom: 10px; display: flex; justify-content: space-between; }
  .receipt-rows { display: flex; flex-direction: column; gap: 9px; margin: 12px 0; }
  .r-row { display: flex; justify-content: space-between; align-items: center; font-size: 25px; font-family: "DejaVu Sans Mono", monospace; padding: 7px 14px; border-radius: 12px; background: rgba(30,41,59,0.5); border: 1px solid transparent; }
  .r-row.pos { color: #34d399; border-color: rgba(16,185,129,0.35); background: rgba(16,185,129,0.08); }
  .r-row.neg { color: #fda4af; }
  .r-row.active { border-color: #f59e0b; background: rgba(245,158,11,0.14); }
  .r-row.final-loss { color: #fecaca; border-color: #ef4444; background: rgba(239,68,68,0.22); font-weight: 800; font-size: 29px; }
  .r-row.final-mid { color: #fde68a; border-color: #f59e0b; background: rgba(245,158,11,0.15); font-weight: 800; }
  .ruler-box { background: rgba(15,23,42,0.85); border: 2px solid #334155; border-radius: 20px; padding: 14px 20px; margin-top: 6px; }
  .ruler-label { display: flex; justify-content: space-between; font-size: 19px; font-weight: 700; color: #cbd5e1; margin-bottom: 8px; }
  .ruler-track { position: relative; height: 34px; background: #1e293b; border-radius: 12px; overflow: hidden; border: 1px solid #475569; }
  .ruler-fill { position: absolute; left: 0; top: 0; bottom: 0; width: 0%; background: #10b981; }
  .ruler-over { position: absolute; top: 0; bottom: 0; left: 0%; width: 0%; background: #ef4444; }
  .ruler-mark { position: absolute; top: -6px; bottom: -6px; width: 4px; background: #f59e0b; left: 76.8%; z-index: 4; }
  .ruler-ticks { display: flex; justify-content: space-between; font-family: "DejaVu Sans Mono", monospace; font-size: 16px; color: #94a3b8; margin-top: 8px; }
  .big-stat-row { display: flex; gap: 24px; margin-top: 18px; }
  .stat-card { flex: 1; background: #131e33; border: 2px solid #2b3c58; border-radius: 20px; padding: 18px 22px; }
  .stat-card.green { border-color: #10b981; background: rgba(16,185,129,0.10); }
  .stat-card.red { border-color: #ef4444; background: rgba(239,68,68,0.12); }
  .stat-card.amber { border-color: #f59e0b; background: rgba(245,158,11,0.12); }
  .stat-lbl { font-size: 22px; color: #94a3b8; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; }
  .stat-val { font-size: 48px; font-weight: 900; font-family: "DejaVu Sans Mono", monospace; margin-top: 6px; color: #f8fafc; }
  .stat-card.green .stat-val { color: #34d399; }
  .stat-card.red .stat-val { color: #f87171; }
  .stat-card.amber .stat-val { color: #fbbf24; }
  .hero-math { text-align: center; padding: 28px; background: rgba(30,41,59,0.65); border: 2px solid #334155; border-radius: 24px; margin: 12px 0; }
  .hero-num { font-size: 96px; font-weight: 900; font-family: "DejaVu Sans Mono", monospace; color: #34d399; line-height: 1.05; }
  .hero-num.amber { color: #fbbf24; }
  .hero-num.red { color: #f87171; }
  .bar-track { height: 52px; border-radius: 16px; background: #1e293b; overflow: hidden; border: 1px solid #475569; margin-top: 18px; }
  .bar-inner { height: 100%; background: linear-gradient(90deg, #10b981, #38bdf8); width: 100%; }
  .caption-bar { position: absolute; left: 100px; right: 100px; bottom: 60px; text-align: center; z-index: 40; pointer-events: none; }
  .caption-pill { display: inline-block; max-width: 1640px; background: rgba(7,11,20,0.92); border: 1px solid rgba(148,163,184,0.35); color: #f8fafc; padding: 10px 26px; border-radius: 14px; font-size: 26px; font-weight: 700; line-height: 1.24; box-shadow: 0 6px 24px rgba(0,0,0,0.45); }
  .footer { position: absolute; bottom: 18px; left: 64px; right: 64px; display: flex; justify-content: space-between; align-items: center; }
  .disclaimer { font-size: 21px; color: #94a3b8; max-width: 1320px; }
  .prog-track { width: 420px; height: 12px; background: #1e293b; border-radius: 99px; overflow: hidden; border: 1px solid #334155; }
  .prog-fill { height: 100%; width: 0%; background: linear-gradient(90deg, #38bdf8, #10b981); }
  .assumption-list { display: flex; flex-direction: column; gap: 16px; margin-top: 18px; }
  .a-item { font-size: 28px; padding: 18px 24px; border-radius: 16px; background: #131e33; border-left: 6px solid #f59e0b; color: #f1f5f9; }
</style>
</head>
<body>
<div id="root" data-composition-id="loja-001-h" data-width="1920" data-height="1080" data-fps="${fps}" data-duration="${totalDur.toFixed(3)}">
  <div class="grid-bg"></div>
  <div class="clip" id="main-stage" data-start="0" data-duration="${totalDur.toFixed(3)}" style="position:absolute;inset:0;">
    <div class="topbar">
      <div class="badge-sim"><span class="badge-dot"></span>EXEMPLO FICTÍCIO • VALORES EM REAIS • SIMULAÇÃO</div>
      <div class="scene-counter" id="scene-badge">CENA 01 / 07</div>
    </div>

    <div class="stage">
      <div class="left-pane">
        <div>
          <div class="kicker" id="kicker">CONTRADIÇÃO NUMÉRICA</div>
          <div class="headline" id="headline">Como uma loja fatura R$ 7.990 e perde dinheiro?</div>
          <div class="subline" id="subline">100 pedidos nesta simulação didática. Onde foi parar o saldo?</div>
        </div>

        <div id="visual-area" style="flex:1; display:flex; flex-direction:column; justify-content:center;">
          <!-- Área dinâmica preenchida de forma determinística por renderAt(t) -->
          <div id="grid-container">
            <div class="boxes-wrap" id="boxes-wrap">${boxHtml}</div>
          </div>

          <div id="unit-container" style="display:none;">
            <div class="hero-math">
              <div style="font-size:28px;color:#94a3b8;font-weight:700;">PEDIDOS SIMULADOS × R$ 79,90</div>
              <div class="hero-num" id="unit-counter">0 pedidos</div>
              <div style="font-size:48px;font-weight:800;font-family:'DejaVu Sans Mono',monospace;color:#f8fafc;margin-top:8px;" id="rev-counter">R$ 0,00</div>
            </div>
          </div>

          <div id="bar-container" style="display:none;">
            <div class="hero-math">
              <div style="font-size:28px;color:#94a3b8;font-weight:700;" id="bar-title">SALDO APÓS FORNECEDOR E TARIFAS</div>
              <div class="hero-num" id="bar-value">R$ 3.290</div>
              <div class="bar-track"><div class="bar-inner" id="bar-inner"></div></div>
              <div style="display:flex;justify-content:space-between;font-family:'DejaVu Sans Mono',monospace;font-size:22px;color:#94a3b8;margin-top:10px;">
                <span>R$ 0</span><span>R$ 7.990 (100% do faturamento)</span>
              </div>
            </div>
          </div>

          <div id="limit-container" style="display:none;">
            <div class="hero-math">
              <div style="font-size:28px;color:#fbbf24;font-weight:800;" id="limit-top">R$ 1.690 ÷ 100 PEDIDOS</div>
              <div class="hero-num amber" id="limit-big">?</div>
              <div style="font-size:30px;color:#cbd5e1;margin-top:8px;" id="limit-sub">Qual é o máximo em anúncios por venda sem prejuízo?</div>
            </div>
          </div>

          <div id="final-container" style="display:none;">
            <div class="assumption-list">
              <div class="a-item">Cálculo simplificado em centavos inteiros (100 pedidos fictícios).</div>
              <div class="a-item">Não inclui impostos, devoluções, chargebacks nem custo de capital.</div>
              <div class="a-item" style="border-left-color:#38bdf8;">Pergunta para a próxima pauta: que custo você colocaria primeiro?</div>
            </div>
          </div>
        </div>

        <div class="big-stat-row" id="bottom-stats">
          <div class="stat-card green" id="stat-1"><div class="stat-lbl">Faturamento</div><div class="stat-val">R$ 7.990</div></div>
          <div class="stat-card red" id="stat-2"><div class="stat-lbl">Resultado</div><div class="stat-val">−R$ 110</div></div>
        </div>
      </div>

      <div class="right-pane">
        <div>
          <div class="receipt-title"><span>RECIBO DA SIMULAÇÃO</span><span>100 PED.</span></div>
          <div class="receipt-rows">
            <div class="r-row pos" id="rr-rev"><span>Faturamento</span><span>+R$ 7.990</span></div>
            <div class="r-row neg" id="rr-merc"><span>Mercadoria</span><span>−R$ 3.500</span></div>
            <div class="r-row neg" id="rr-tar"><span>Tarifas (fict.)</span><span>−R$ 1.200</span></div>
            <div class="r-row neg" id="rr-frete"><span>Frete</span><span>−R$ 900</span></div>
            <div class="r-row neg" id="rr-emb"><span>Embalagens</span><span>−R$ 300</span></div>
            <div class="r-row neg" id="rr-fixo"><span>Custos fixos</span><span>−R$ 400</span></div>
            <div class="r-row final-mid" id="rr-pre"><span>Saldo pré-ads</span><span>R$ 1.690</span></div>
            <div class="r-row neg" id="rr-ads"><span>Anúncios (100×18)</span><span>−R$ 1.800</span></div>
            <div class="r-row final-loss" id="rr-final"><span>RESULTADO</span><span>−R$ 110</span></div>
          </div>
        </div>

        <div class="ruler-box">
          <div class="ruler-label"><span>RÉGUA DE CUSTO / PEDIDO</span><span id="ruler-readout" style="color:#fbbf24;">Limite: R$ 16,90</span></div>
          <div class="ruler-track">
            <div class="ruler-fill" id="ruler-fill"></div>
            <div class="ruler-over" id="ruler-over"></div>
            <div class="ruler-mark" id="ruler-mark"></div>
          </div>
          <div class="ruler-ticks"><span>R$ 0</span><span>R$ 11</span><span style="color:#fbbf24;">▲ R$ 16,90</span><span>R$ 22</span></div>
        </div>
      </div>
    </div>

    <div class="caption-bar" id="cap-bar"><span class="caption-pill" id="cap-text"></span></div>
    <div class="footer">
      <div class="disclaimer">Exemplo didático simplificado. Não representa empresa ou plataforma específica. Tributos e devoluções não foram modelados.</div>
      <div class="prog-track"><div class="prog-fill" id="prog-fill"></div></div>
    </div>
  </div>
</div>

<script>
(function () {
  var SCENES = ${JSON.stringify(timelineMeta).replace(/</g, '\\u003c')};
  var CUES = ${JSON.stringify(captionCues).replace(/</g, '\\u003c')};
  var TOTAL_DUR = ${totalDur.toFixed(4)};

  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
  function fmtInt(n) { return String(Math.round(n)).replace(/\\B(?=(\\d{3})+(?!\\d))/g, '.'); }
  function fmtBrlCents(c) {
    var neg = c < 0;
    var abs = Math.abs(Math.round(c));
    var r = Math.floor(abs / 100);
    var ct = String(abs % 100).padStart(2, '0');
    return (neg ? '−' : '') + 'R$ ' + fmtInt(r) + ',' + ct;
  }

  function showOnly(id) {
    ['grid-container','unit-container','bar-container','limit-container','final-container'].forEach(function(k) {
      document.getElementById(k).style.display = (k === id) ? 'block' : 'none';
    });
  }

  function setRow(id, visible, active) {
    var el = document.getElementById(id);
    el.style.opacity = visible ? '1' : '0.16';
    el.classList.toggle('active', Boolean(active));
  }

  function renderAt(t) {
    var time = clamp(Number(t) || 0, 0, TOTAL_DUR);
    document.getElementById('prog-fill').style.width = ((time / Math.max(0.01, TOTAL_DUR)) * 100).toFixed(2) + '%';
    var drift = 1.0 + 0.004 * Math.sin(time * 0.65);
    var stageEl = document.querySelector('.stage');
    if (stageEl) stageEl.style.transform = 'scale(' + drift.toFixed(4) + ')';
    var capBar = document.getElementById('cap-bar');
    var capText = document.getElementById('cap-text');
    var activeCue = null;
    for (var ci = 0; ci < CUES.length; ci++) {
      if (time >= CUES[ci].start && time <= CUES[ci].end) { activeCue = CUES[ci]; break; }
    }
    if (capBar && capText) {
      if (activeCue) { capBar.style.opacity = '1'; capText.textContent = String(activeCue.text || '').replace(/\\s+/g, ' ').trim(); }
      else { capBar.style.opacity = '0'; }
    }

    var cur = SCENES[SCENES.length - 1];
    for (var i = 0; i < SCENES.length; i++) {
      if (time >= SCENES[i].start && time < SCENES[i].end) {
        cur = SCENES[i];
        break;
      }
    }
    var p = clamp((time - cur.start) / Math.max(0.01, cur.dur), 0, 1);
    document.getElementById('scene-badge').textContent = 'CENA 0' + (cur.idx + 1) + ' / 0' + SCENES.length;

    var kicker = document.getElementById('kicker');
    var headline = document.getElementById('headline');
    var subline = document.getElementById('subline');
    var stat1 = document.getElementById('stat-1');
    var stat2 = document.getElementById('stat-2');
    var rulerFill = document.getElementById('ruler-fill');
    var rulerOver = document.getElementById('ruler-over');
    var rulerMark = document.getElementById('ruler-mark');
    var rulerReadout = document.getElementById('ruler-readout');

    // Reset recibo
    ['rr-rev','rr-merc','rr-tar','rr-frete','rr-emb','rr-fixo','rr-pre','rr-ads','rr-final'].forEach(function(id){ setRow(id, false, false); });
    setRow('rr-rev', true, false);
    rulerMark.style.left = '76.8%'; // 16.90 / 22.00
    rulerMark.style.opacity = '0.35';
    rulerFill.style.width = '0%';
    rulerOver.style.width = '0%';
    rulerReadout.textContent = 'Limite: calculando...';

    if (cur.idx === 0) {
      showOnly('grid-container');
      kicker.textContent = 'CONTRADIÇÃO NUMÉRICA';
      headline.textContent = 'Cem pedidos. Quase R$ 8 mil vendidos. E prejuízo.';
      subline.textContent = 'Na simulação, o faturamento fecha em R$ 7.990 e o resultado cai para −R$ 110.';
      var count = Math.floor(clamp(p / 0.72, 0, 1) * 100);
      for (var b = 0; b < 100; b++) {
        var bx = document.getElementById('bx-' + b);
        bx.className = 'box' + (b < count ? ' on' : '');
      }
      stat1.innerHTML = '<div class="stat-lbl">Faturamento (100 ped.)</div><div class="stat-val">R$ 7.990</div>';
      stat1.className = 'stat-card green';
      stat2.innerHTML = '<div class="stat-lbl">Resultado final</div><div class="stat-val">−R$ 110</div>';
      stat2.className = 'stat-card red';
      setRow('rr-final', p > 0.35, p > 0.35);
    } else if (cur.idx === 1) {
      showOnly('unit-container');
      kicker.textContent = 'FATURAMENTO BRUTO';
      headline.textContent = '100 pedidos de R$ 79,90 cada';
      subline.textContent = 'Contador animado multiplicando o valor unitário pelo total de pedidos.';
      var n = Math.min(100, Math.floor(clamp(p / 0.78, 0, 1) * 100));
      document.getElementById('unit-counter').textContent = n + ' pedidos';
      document.getElementById('rev-counter').textContent = fmtBrlCents(n * ${calc.precoCentavos});
      stat1.innerHTML = '<div class="stat-lbl">Preço unitário</div><div class="stat-val">R$ 79,90</div>';
      stat1.className = 'stat-card green';
      stat2.innerHTML = '<div class="stat-lbl">Faturamento acumulado</div><div class="stat-val">' + fmtBrlCents(n * ${calc.precoCentavos}) + '</div>';
      stat2.className = 'stat-card amber';
      setRow('rr-rev', true, true);
    } else if (cur.idx === 2) {
      showOnly('bar-container');
      kicker.textContent = 'MERCADORIA E TARIFAS';
      headline.textContent = 'Duas deduções já levam R$ 4.700';
      subline.textContent = 'O fornecedor recebe R$ 3.500 e as tarifas fictícias levam mais R$ 1.200.';
      var showMerc = p > 0.08;
      var showTar = p > 0.45;
      setRow('rr-merc', showMerc, showMerc && !showTar);
      setRow('rr-tar', showTar, showTar);
      var saldo = showTar ? 329000 : showMerc ? 449000 : 799000;
      document.getElementById('bar-title').textContent = showTar ? 'SALDO APÓS FORNECEDOR + TARIFAS' : showMerc ? 'SALDO APÓS FORNECEDOR' : 'FATURAMENTO INICIAL';
      document.getElementById('bar-value').textContent = fmtBrlCents(saldo).replace(',00', '');
      document.getElementById('bar-inner').style.width = ((saldo / 799000) * 100).toFixed(1) + '%';
      stat1.innerHTML = '<div class="stat-lbl">Fornecedor + Tarifas</div><div class="stat-val">−R$ 4.700</div>';
      stat1.className = 'stat-card red';
      stat2.innerHTML = '<div class="stat-lbl">Saldo restante</div><div class="stat-val">' + fmtBrlCents(saldo).replace(',00', '') + '</div>';
      stat2.className = 'stat-card amber';
    } else if (cur.idx === 3) {
      showOnly('bar-container');
      kicker.textContent = 'CUSTOS OPERACIONAIS';
      headline.textContent = 'Subtraindo parcela por parcela';
      subline.textContent = 'Frete (R$ 900), embalagem (R$ 300) e custos fixos (R$ 400).';
      var sFrete = p > 0.06;
      var sEmb = p > 0.34;
      var sFixo = p > 0.60;
      var sPre = p > 0.80;
      setRow('rr-merc', true, false);
      setRow('rr-tar', true, false);
      setRow('rr-frete', sFrete, sFrete && !sEmb);
      setRow('rr-emb', sEmb, sEmb && !sFixo);
      setRow('rr-fixo', sFixo, sFixo && !sPre);
      setRow('rr-pre', sPre, sPre);
      var bal = 329000 - (sFrete ? 90000 : 0) - (sEmb ? 30000 : 0) - (sFixo ? 40000 : 0);
      document.getElementById('bar-title').textContent = sPre ? 'SOBRAM ANTES DOS ANÚNCIOS' : 'SALDO PARCIAL';
      document.getElementById('bar-value').textContent = fmtBrlCents(bal).replace(',00', '');
      document.getElementById('bar-inner').style.width = ((bal / 799000) * 100).toFixed(1) + '%';
      stat1.innerHTML = '<div class="stat-lbl">Frete + Emb. + Fixos</div><div class="stat-val">−R$ 1.600</div>';
      stat1.className = 'stat-card red';
      stat2.innerHTML = '<div class="stat-lbl">Antes dos anúncios</div><div class="stat-val">' + fmtBrlCents(bal).replace(',00', '') + '</div>';
      stat2.className = 'stat-card amber';
    } else if (cur.idx === 4) {
      showOnly('limit-container');
      kicker.textContent = 'LIMITE POR PEDIDO';
      headline.textContent = 'Quanto dá para gastar em anúncios?';
      subline.textContent = 'Pausa antes da divisão: R$ 1.690 distribuídos entre os 100 pedidos.';
      ['rr-merc','rr-tar','rr-frete','rr-emb','rr-fixo','rr-pre'].forEach(function(id){ setRow(id, true, id === 'rr-pre'); });
      var revealed = p > 0.48;
      document.getElementById('limit-big').textContent = revealed ? 'R$ 16,90' : '? / pedido';
      document.getElementById('limit-sub').textContent = revealed
        ? 'Acima desse teto, cada pedido entra no prejuízo.'
        : 'Estime antes da resposta: qual é o máximo por venda?';
      rulerMark.style.opacity = revealed ? '1' : '0.35';
      rulerFill.style.width = revealed ? '76.8%' : '0%';
      rulerReadout.textContent = revealed ? 'Limite: R$ 16,90 / pedido' : 'Aguardando divisão...';
      stat1.innerHTML = '<div class="stat-lbl">Saldo pré-anúncios</div><div class="stat-val">R$ 1.690</div>';
      stat1.className = 'stat-card amber';
      stat2.innerHTML = '<div class="stat-lbl">Teto por pedido</div><div class="stat-val">' + (revealed ? 'R$ 16,90' : '...') + '</div>';
      stat2.className = 'stat-card green';
    } else if (cur.idx === 5) {
      showOnly('grid-container');
      kicker.textContent = 'EXCESSO POR VENDA';
      headline.textContent = 'Ela gastou R$ 18,00 em vez de R$ 16,90';
      subline.textContent = '+R$ 1,10 acima do limite × 100 pedidos = −R$ 110 de prejuízo.';
      ['rr-merc','rr-tar','rr-frete','rr-emb','rr-fixo','rr-pre','rr-ads','rr-final'].forEach(function(id){ setRow(id, true, id === 'rr-ads' || id === 'rr-final'); });
      var redCount = Math.floor(clamp((p - 0.12) / 0.72, 0, 1) * 100);
      for (var k = 0; k < 100; k++) {
        var box = document.getElementById('bx-' + k);
        box.className = 'box ' + (k < redCount ? 'loss' : 'on');
      }
      rulerMark.style.opacity = '1';
      rulerFill.style.width = '76.8%';
      rulerOver.style.left = '76.8%';
      rulerOver.style.width = (5.0 * clamp((p - 0.05) / 0.4, 0, 1)).toFixed(2) + '%'; // 1.10 / 22 = 5%
      rulerReadout.textContent = 'Gasto: R$ 18,00 (+R$ 1,10)';
      stat1.innerHTML = '<div class="stat-lbl">Excesso por pedido</div><div class="stat-val">+R$ 1,10</div>';
      stat1.className = 'stat-card amber';
      stat2.innerHTML = '<div class="stat-lbl">Prejuízo acumulado</div><div class="stat-val">' + fmtBrlCents(-redCount * 110).replace(',00', '') + '</div>';
      stat2.className = 'stat-card red';
    } else {
      showOnly('final-container');
      kicker.textContent = 'PREMISSAS E CONFERÊNCIA';
      headline.textContent = 'Simulação simplificada • Valores conferidos';
      subline.textContent = 'Impostos, devoluções e outros custos reais precisam entrar no cálculo.';
      ['rr-merc','rr-tar','rr-frete','rr-emb','rr-fixo','rr-pre','rr-ads','rr-final'].forEach(function(id){ setRow(id, true, id === 'rr-final'); });
      rulerMark.style.opacity = '1';
      rulerFill.style.width = '76.8%';
      rulerOver.style.left = '76.8%';
      rulerOver.style.width = '5.0%';
      rulerReadout.textContent = 'R$ 18,00 vs R$ 16,90';
      stat1.innerHTML = '<div class="stat-lbl">Receita conferida</div><div class="stat-val">R$ 7.990</div>';
      stat1.className = 'stat-card green';
      stat2.innerHTML = '<div class="stat-lbl">Saldo final</div><div class="stat-val">−R$ 110</div>';
      stat2.className = 'stat-card red';
    }
  }

  window.addEventListener('hf-seek', function (e) {
    renderAt(e && e.detail ? e.detail.time : 0);
  });
  // Protocolo compatível com timelines registradas
  window.__timelines = window.__timelines || {};
  window.__timelines['loja-001-h'] = {
    duration: function () { return TOTAL_DUR; },
    seek: function (t) { renderAt(t); },
    pause: function () { return this; },
  };
  renderAt(0);
})();
</script>
</body>
</html>`;
}

export function buildLoja001VerticalHtml(
  scenes: Array<{ id: string; start: number; dur: number; texto_tela: string; sceneIndex: number }>,
  totalDur: number,
  fps = 30,
): string {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=1080, initial-scale=1.0" />
<title>loja-001 — Vertical 9:16</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 1080px; height: 1920px; overflow: hidden; background: #0b1120; color: #f8fafc; font-family: "Lato", "Noto Sans", "DejaVu Sans", sans-serif; }
  #root { position: relative; width: 1080px; height: 1920px; background: radial-gradient(circle at 50% 18%, #1e293b 0%, #0b1120 60%, #060a12 100%); }
  .badge { position: absolute; top: 96px; left: 72px; right: 72px; text-align: center; background: rgba(245,158,11,0.16); border: 2px solid #f59e0b; color: #fde68a; border-radius: 999px; padding: 14px 20px; font-size: 26px; font-weight: 800; letter-spacing: 0.05em; }
  .card { position: absolute; top: 230px; left: 72px; right: 72px; bottom: 420px; background: rgba(15,23,42,0.92); border: 3px solid #334155; border-radius: 36px; padding: 52px 44px; display: flex; flex-direction: column; justify-content: space-between; }
  .kicker { font-size: 28px; color: #38bdf8; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; }
  .title { font-size: 68px; font-weight: 900; line-height: 1.06; margin-top: 14px; }
  .big-panel { background: #131e33; border: 2px solid #2b3c58; border-radius: 28px; padding: 40px 30px; text-align: center; }
  .big-num { font-family: "DejaVu Sans Mono", monospace; font-size: 96px; font-weight: 900; color: #34d399; }
  .big-num.red { color: #f87171; }
  .big-num.amber { color: #fbbf24; }
  .label-sub { font-size: 32px; color: #cbd5e1; margin-top: 12px; }
  .mini-ruler { margin-top: 28px; height: 48px; border-radius: 16px; background: #1e293b; position: relative; overflow: hidden; border: 2px solid #475569; }
  .mr-fill { position: absolute; left: 0; top: 0; bottom: 0; width: 76.8%; background: #10b981; }
  .mr-over { position: absolute; left: 76.8%; top: 0; bottom: 0; width: 5%; background: #ef4444; }
  .mr-mark { position: absolute; left: 76.8%; top: -4px; bottom: -4px; width: 5px; background: #f59e0b; }
  .rows { display: flex; flex-direction: column; gap: 18px; }
  .row { display: flex; justify-content: space-between; font-family: "DejaVu Sans Mono", monospace; font-size: 36px; padding: 18px 24px; background: #1e293b; border-radius: 18px; }
  .row.loss { background: rgba(239,68,68,0.22); border: 2px solid #ef4444; color: #fecaca; font-weight: 800; }
  .safe-note { position: absolute; bottom: 320px; left: 72px; right: 72px; text-align: center; font-size: 28px; color: #94a3b8; }
  .prog { position: absolute; bottom: 265px; left: 72px; right: 72px; height: 14px; background: #1e293b; border-radius: 99px; overflow: hidden; }
  .prog-i { height: 100%; width: 0%; background: linear-gradient(90deg, #38bdf8, #10b981); }
</style>
</head>
<body>
<div id="root" data-composition-id="loja-001-v" data-width="1080" data-height="1920" data-fps="${fps}" data-duration="${totalDur.toFixed(3)}">
  <div class="clip" id="v-stage" data-start="0" data-duration="${totalDur.toFixed(3)}" style="position:absolute;inset:0;">
    <div class="badge">EXEMPLO FICTÍCIO • SIMULAÇÃO</div>
    <div class="card">
      <div>
        <div class="kicker" id="vk">CORTE VERTICAL • LOJA-001</div>
        <div class="title" id="vt">Faturou R$ 7.990 e perdeu R$ 110?</div>
      </div>
      <div class="big-panel" id="vp">
        <div class="big-num" id="vn">R$ 7.990</div>
        <div class="label-sub" id="vs">100 pedidos simulados</div>
        <div class="mini-ruler" id="mr" style="display:none;">
          <div class="mr-fill"></div><div class="mr-over"></div><div class="mr-mark"></div>
        </div>
      </div>
      <div class="rows" id="vr">
        <div class="row"><span>Receita</span><span style="color:#34d399;">R$ 7.990</span></div>
        <div class="row loss"><span>Resultado</span><span>−R$ 110</span></div>
      </div>
    </div>
    <div class="safe-note" id="vfoot">Simulação didática • Sem impostos e devoluções</div>
    <div class="prog"><div class="prog-i" id="vprog"></div></div>
  </div>
</div>
<script>
(function(){
  var SCENES = ${JSON.stringify(scenes)};
  var TOTAL = ${totalDur.toFixed(4)};
  function renderAt(t){
    var time = Math.max(0, Math.min(TOTAL, Number(t)||0));
    document.getElementById('vprog').style.width = ((time / Math.max(0.01, TOTAL))*100).toFixed(2)+'%';
    var cur = SCENES[SCENES.length-1];
    for (var i=0;i<SCENES.length;i++){ if (time>=SCENES[i].start && time<SCENES[i].start+SCENES[i].dur){ cur=SCENES[i]; break; } }
    var vk=document.getElementById('vk'), vt=document.getElementById('vt'), vn=document.getElementById('vn'), vs=document.getElementById('vs'), vr=document.getElementById('vr'), mr=document.getElementById('mr');
    mr.style.display='none';
    if (cur.id==='V01'){
      vk.textContent='ONDE FOI PARAR O DINHEIRO?';
      vt.textContent='100 pedidos. E prejuízo de R$ 110.';
      vn.textContent='R$ 7.990'; vn.className='big-num';
      vs.textContent='Faturamento bruto simulado';
      vr.innerHTML='<div class="row"><span>100 × R$ 79,90</span><span style="color:#34d399;">R$ 7.990</span></div><div class="row loss"><span>Saldo final</span><span>−R$ 110</span></div>';
    } else if (cur.id==='V02'){
      vk.textContent='DEPOIS DOS CUSTOS';
      vt.textContent='Só sobrou para os anúncios:';
      vn.textContent='R$ 1.690'; vn.className='big-num amber';
      vs.textContent='Após fornecedor, tarifas, frete, embalagem e fixos';
      vr.innerHTML='<div class="row"><span>Mercadoria + tarifas</span><span>−R$ 4.700</span></div><div class="row"><span>Frete + emb. + fixos</span><span>−R$ 1.600</span></div>';
    } else if (cur.id==='V03'){
      vk.textContent='PASSOU DO LIMITE';
      vt.textContent='R$ 18,00 vs R$ 16,90 por venda';
      vn.textContent='+R$ 1,10'; vn.className='big-num red';
      vs.textContent='Repetido 100 vezes = −R$ 110';
      mr.style.display='block';
      vr.innerHTML='<div class="row"><span>Teto por pedido</span><span style="color:#fbbf24;">R$ 16,90</span></div><div class="row loss"><span>Anúncio gasto</span><span>R$ 18,00</span></div>';
    } else {
      vk.textContent='SIMULAÇÃO SIMPLIFICADA';
      vt.textContent='Qual custo você colocaria primeiro?';
      vn.textContent='−R$ 110'; vn.className='big-num red';
      vs.textContent='Impostos e devoluções não modelados';
      vr.innerHTML='<div class="row"><span>Receita</span><span style="color:#34d399;">R$ 7.990</span></div><div class="row"><span>Limite ads</span><span style="color:#fbbf24;">R$ 16,90</span></div>';
    }
  }
  window.addEventListener('hf-seek', function(e){ renderAt(e && e.detail ? e.detail.time : 0); });
  window.__timelines = window.__timelines || {};
  window.__timelines['loja-001-v'] = { duration: function(){ return TOTAL; }, seek: renderAt, pause: function(){ return this; } };
  renderAt(0);
})();
</script>
</body>
</html>`;
}

export function buildThumbnailHtml(variant: 1 | 2 | 3): string {
  const configs = {
    1: {
      bg: 'linear-gradient(135deg, #0b1120 0%, #172554 55%, #0f172a 100%)',
      tag: 'SIMULAÇÃO • CENTAVOS',
      tagColor: '#f59e0b',
      body: `
        <div style="display:flex;align-items:center;justify-content:space-between;height:100%;padding:56px 68px;gap:48px;">
          <div style="flex:1.15;">
            <div style="display:inline-block;background:#f59e0b;color:#0b1120;font-weight:900;font-size:26px;padding:10px 22px;border-radius:12px;margin-bottom:24px;">EXEMPLO FICTÍCIO</div>
            <div style="font-size:84px;font-weight:900;line-height:0.98;color:#ffffff;">FATUROU<br/><span style="color:#34d399;">R$ 7.990</span></div>
            <div style="font-size:66px;font-weight:900;color:#f87171;margin-top:18px;">E PERDEU R$ 110</div>
          </div>
          <div style="flex:0.85;background:#0f172a;border:4px solid #334155;border-radius:28px;padding:34px;font-family:'DejaVu Sans Mono',monospace;">
            <div style="font-size:26px;color:#94a3b8;border-bottom:2px dashed #475569;padding-bottom:14px;">RECIBO • 100 PED.</div>
            <div style="display:flex;justify-content:space-between;font-size:32px;color:#34d399;margin-top:22px;"><span>Vendas</span><span>+7.990</span></div>
            <div style="display:flex;justify-content:space-between;font-size:30px;color:#fda4af;margin-top:14px;"><span>Custos</span><span>−6.300</span></div>
            <div style="display:flex;justify-content:space-between;font-size:30px;color:#fda4af;margin-top:14px;"><span>Anúncios</span><span>−1.800</span></div>
            <div style="display:flex;justify-content:space-between;font-size:40px;font-weight:900;color:#f87171;border-top:3px solid #ef4444;margin-top:24px;padding-top:16px;"><span>SALDO</span><span>−R$ 110</span></div>
          </div>
        </div>`,
    },
    2: {
      bg: 'linear-gradient(135deg, #111827 0%, #312e81 45%, #0f172a 100%)',
      tag: 'RÉGUA DE CUSTO',
      tagColor: '#38bdf8',
      body: `
        <div style="display:flex;flex-direction:column;justify-content:center;height:100%;padding:56px 72px;">
          <div style="font-size:28px;font-weight:900;color:#fbbf24;letter-spacing:0.08em;margin-bottom:18px;">SIMULAÇÃO DIDÁTICA • 100 PEDIDOS</div>
          <div style="font-size:78px;font-weight:900;line-height:1.0;color:#f8fafc;">O LIMITE ERA <span style="color:#fbbf24;">R$ 16,90</span></div>
          <div style="font-size:52px;font-weight:800;color:#f87171;margin-top:16px;">MAS GASTOU R$ 18,00 / VENDA</div>
          <div style="margin-top:44px;height:78px;background:#1e293b;border-radius:20px;border:3px solid #475569;position:relative;overflow:hidden;">
            <div style="position:absolute;left:0;top:0;bottom:0;width:76.8%;background:#10b981;"></div>
            <div style="position:absolute;left:76.8%;top:0;bottom:0;width:8%;background:#ef4444;"></div>
            <div style="position:absolute;left:76.8%;top:0;bottom:0;width:8px;background:#fbbf24;"></div>
          </div>
          <div style="display:flex;justify-content:space-between;font-family:'DejaVu Sans Mono',monospace;font-size:30px;color:#cbd5e1;margin-top:16px;">
            <span>R$ 0</span><span style="color:#fbbf24;font-weight:900;">▲ TETO R$ 16,90</span><span style="color:#f87171;font-weight:900;">+R$ 1,10 × 100</span>
          </div>
        </div>`,
    },
    3: {
      bg: 'linear-gradient(135deg, #090d16 0%, #1c1917 55%, #450a0a 100%)',
      tag: '100 CAIXAS',
      tagColor: '#ef4444',
      body: `
        <div style="display:flex;align-items:center;height:100%;padding:56px 68px;gap:52px;">
          <div style="display:grid;grid-template-columns:repeat(10,1fr);gap:8px;width:460px;flex-shrink:0;">
            ${Array.from({ length: 100 }, (_, i) => `<div style="height:36px;border-radius:6px;background:${i % 1 === 0 ? '#dc2626' : '#10b981'};border:1px solid #fca5a5;"></div>`).join('')}
          </div>
          <div>
            <div style="font-size:28px;font-weight:900;color:#fde68a;margin-bottom:16px;">ONDE FOI O DINHEIRO?</div>
            <div style="font-size:74px;font-weight:900;line-height:1.02;color:#fff;">−R$ 1,10<br/><span style="color:#f87171;">× 100</span><br/>= −R$ 110</div>
            <div style="font-size:28px;color:#cbd5e1;margin-top:22px;">Exemplo fictício • Sem impostos</div>
          </div>
        </div>`,
    },
  };
  const cfg = configs[variant];
  return `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="UTF-8"/><style>*{box-sizing:border-box;margin:0;padding:0;}body{width:1280px;height:720px;overflow:hidden;font-family:"Lato","Noto Sans","DejaVu Sans",sans-serif;background:${cfg.bg};color:#fff;}</style></head>
<body>${cfg.body}</body></html>`;
}

export { escHtml };
