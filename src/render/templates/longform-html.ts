import type { ArchetypeSpec } from '../../core/archetypes.ts';
import type { LongChapter } from '../../core/gemini.ts';

function safeJson(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

function esc(s: string): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface WaterfallBar {
  rotulo: string;
  exibicao: string;
  valor: number;
  cor: string;
  topPct: number;
  heightPct: number;
  isTotal: boolean;
}

function computeWaterfallBars(
  items: LongChapter['itens_visuais'],
  colorMap: Record<string, string>,
  fallbackColor: string,
): WaterfallBar[] {
  let running = 0;
  const raw: Array<{ start: number; end: number; item: LongChapter['itens_visuais'][number]; isTotal: boolean }> = [];
  items.forEach((it, idx) => {
    const isTotal = idx === 0 || idx === items.length - 1 || /saldo|total|final|pr[ée]-an|faturamento|resultado/i.test(it.rotulo);
    if (idx === 0) {
      running = Math.abs(it.valor);
      raw.push({ start: 0, end: running, item: it, isTotal: true });
    } else if (isTotal && idx === items.length - 1) {
      const target = Math.max(0, Math.min(raw[0]!.end, it.valor >= 0 ? it.valor : 0));
      raw.push({ start: 0, end: Math.max(it.valor, 0), item: it, isTotal: true });
      running = target;
    } else {
      const isNegative = it.valor < 0 || it.cor === 'vermelho' || /^\s*[-−]/.test(it.exibicao);
      const delta = isNegative ? -Math.abs(it.valor) : it.valor;
      const start = running;
      const end = Math.max(0, running + delta);
      raw.push({ start: Math.min(start, end), end: Math.max(start, end), item: it, isTotal: false });
      running = end;
    }
  });
  const maxVal = Math.max(1, ...raw.map((r) => Math.max(r.start, r.end, Math.abs(r.item.valor))));
  return raw.map((r) => {
    const lo = Math.max(0, r.start);
    const hi = Math.max(lo + maxVal * 0.04, r.end);
    const heightPct = Math.max(5, Math.min(92, ((hi - lo) / maxVal) * 86));
    const topPct = Math.max(4, Math.min(94 - heightPct, 92 - (hi / maxVal) * 86));
    return {
      rotulo: r.item.rotulo,
      exibicao: r.item.exibicao,
      valor: r.item.valor,
      cor: colorMap[r.item.cor] || fallbackColor,
      topPct: Number(topPct.toFixed(1)),
      heightPct: Number(heightPct.toFixed(1)),
      isTotal: r.isTotal,
    };
  });
}

/**
 * MOTOR CINEMA EDITORIAL v2 — Estúdio 33 (Sala de Corte)
 *
 * 6 composições visualmente distintas (rotação automática por capítulo):
 *   - metric_hero: número monumental centralizado + anel radial + 3 cartões de suporte
 *   - waterfall: gráfico de ponte (bridge) cumulativo real com linhas pontilhadas e deltas
 *   - comparison: tela dividida dramática VS com barras opositoras e badge central
 *   - map_flow: grafo arquitetural SVG com conectores bézier e pulso animado
 *   - timeline: linha do tempo horizontal estilo película documental
 *   - checklist: manifesto editorial numerado com carimbo animado
 *
 * Inclui também:
 *   - Vinheta de abertura de capítulo (title slate 0..1.35s) com número gigante
 *   - Barra de progresso segmentada por capítulo + mira discreta de câmera (crop marks)
 *   - Legendas lower-third estilo documentário moderno (sem caixa pesada)
 *   - Renderização CPU-friendly (sem blur pesado ou assets externos)
 */
export function buildLongChapterHtml(params: {
  chapter: LongChapter;
  chapterIndex: number;
  totalChapters: number;
  globalOffsetSec: number;
  globalTotalSec: number;
  durationSec: number;
  fps: number;
  archetype: ArchetypeSpec;
  cuesLocal: Array<{ start: number; end: number; text: string }>;
  rotulo: string;
}): string {
  const { chapter, chapterIndex, totalChapters, globalOffsetSec, globalTotalSec, durationSec, fps, archetype, cuesLocal, rotulo } = params;
  const pal = archetype.paleta;
  const brass = '#e8b85a';
  const vermilion = '#ff5b37';
  const colorMap: Record<string, string> = {
    verde: pal.primaria,
    vermelho: vermilion,
    amarelo: brass,
    azul: '#38bdf8',
  };
  const vt = chapter.visual_tipo;
  const maxAbs = Math.max(1, ...chapter.itens_visuais.map((it) => Math.abs(it.valor)));
  const wfBars = vt === 'waterfall' ? computeWaterfallBars(chapter.itens_visuais, colorMap, pal.primaria) : [];
  const accentHero = chapter.papel === 'payoff' ? vermilion : chapter.papel === 'proximo_loop' ? brass : pal.primaria;
  const isNegHero = /^\s*[-−]/.test(chapter.metrica_destaque);
  const heroNumColor = isNegHero ? vermilion : accentHero;

  const renderMainStageHtml = (): string => {
    // 1) METRIC HERO — Monumental central figure + flanking telemetry cards
    if (vt === 'metric_hero') {
      const sideCards = chapter.itens_visuais.slice(0, 4);
      return `
        <div class="layout-hero">
          <div class="hero-top-meta">
            <span class="role-tag" style="border-color:${accentHero};color:${accentHero};background:${accentHero}1a;">${esc(chapter.papel.replace('_', ' '))}</span>
            <h1 class="hero-title">${esc(chapter.titulo)}</h1>
          </div>
          <div class="hero-center-band">
            <div class="hero-ring-card">
              <svg class="hero-ring-svg" width="230" height="230" viewBox="0 0 180 180">
                <defs>
                  <linearGradient id="ringGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="${isNegHero ? vermilion : pal.primaria}"/>
                    <stop offset="55%" stop-color="${brass}"/>
                    <stop offset="100%" stop-color="${vermilion}"/>
                  </linearGradient>
                </defs>
                <circle cx="90" cy="90" r="74" fill="none" stroke="rgba(245,240,230,0.08)" stroke-width="10"/>
                <circle cx="90" cy="90" r="61" fill="none" stroke="rgba(245,240,230,0.05)" stroke-width="1" stroke-dasharray="4 6"/>
                <circle id="hero-ring" cx="90" cy="90" r="74" fill="none" stroke="url(#ringGrad)" stroke-width="11" stroke-linecap="round" stroke-dasharray="464.96" stroke-dashoffset="464.96" transform="rotate(-90 90 90)"/>
              </svg>
              <div class="hero-ring-label">
                <span class="mono-kicker">ÍNDICE</span>
                <span id="hero-ring-pct" class="ring-pct">0%</span>
              </div>
            </div>
            <div class="hero-monument">
              <div class="hero-big-num" style="color:${heroNumColor};">${esc(chapter.metrica_destaque)}</div>
              <div class="hero-big-sub">${esc(chapter.sub_destaque)}</div>
              <div class="hero-caption-chip">${esc(chapter.texto_tela)}</div>
            </div>
          </div>
          <div class="stat-strip">
            ${sideCards.map((it, idx) => {
              const col = colorMap[it.cor] || pal.primaria;
              const pct = Math.max(10, Math.min(100, Math.round((Math.abs(it.valor) / maxAbs) * 100)));
              return `<div class="stat-tile" id="vn-${idx}" style="border-top-color:${col};">
                <div class="stat-tile-lbl">${esc(it.rotulo)}</div>
                <div class="stat-tile-val" style="color:${col};">${esc(it.exibicao)}</div>
                <div class="stat-tile-bar"><div class="stat-tile-fill" id="bf-${idx}" data-pct="${pct}" style="background:${col};"></div></div>
              </div>`;
            }).join('')}
          </div>
        </div>`;
    }

    // 2) WATERFALL — True cumulative financial bridge chart
    if (vt === 'waterfall') {
      return `
        <div class="layout-split-wide">
          <div class="panel-editorial">
            <span class="role-tag" style="border-color:${accentHero};color:${accentHero};background:${accentHero}1a;">${esc(chapter.papel.replace('_', ' '))}</span>
            <h1 class="ed-title">${esc(chapter.titulo)}</h1>
            <div class="ed-tela">${esc(chapter.texto_tela)}</div>
            <div class="ed-hero-box" style="border-left-color:${heroNumColor};">
              <div class="mono-kicker">DESTAQUE DO BALANÇO</div>
              <div class="ed-hero-num" style="color:${heroNumColor};">${esc(chapter.metrica_destaque)}</div>
              <div class="ed-hero-sub">${esc(chapter.sub_destaque)}</div>
            </div>
          </div>
          <div class="panel-viz">
            <div class="viz-header"><span>PONTE DE VALORES • EFEITO ACUMULADO</span><span class="mono-tag">${wfBars.length} ETAPAS</span></div>
            <div class="wf-grid">
              <div class="wf-axis-lines"><span></span><span></span><span></span><span></span></div>
              ${wfBars.map((b, idx) => `
                <div class="wf-col" id="vn-${idx}">
                  <div class="wf-track">
                    <div class="wf-bar ${b.isTotal ? 'is-total' : ''}" id="wf-${idx}" style="top:${b.topPct}%;height:${b.heightPct}%;background:${b.cor};box-shadow:0 8px 26px ${b.cor}33;">
                      <span class="wf-val" style="color:${b.cor};">${esc(b.exibicao)}</span>
                    </div>
                    ${idx < wfBars.length - 1 ? `<div class="wf-conn" style="top:${b.isTotal ? b.topPct : b.topPct + b.heightPct}%;"></div>` : ''}
                  </div>
                  <div class="wf-lbl">${esc(b.rotulo)}</div>
                </div>`).join('')}
            </div>
          </div>
        </div>`;
    }

    // 3) COMPARISON — Dramatic VS split-monolith
    if (vt === 'comparison') {
      const leftItems = chapter.itens_visuais.slice(0, Math.ceil(chapter.itens_visuais.length / 2));
      const rightItems = chapter.itens_visuais.slice(Math.ceil(chapter.itens_visuais.length / 2));
      const renderSide = (arr: LongChapter['itens_visuais'], sideOffset: number, tag: string, tone: string) => `
        <div class="vs-side" style="border-top-color:${tone};">
          <div class="vs-head" style="color:${tone};">${tag}</div>
          ${arr.map((it, j) => {
            const idx = sideOffset + j;
            const col = colorMap[it.cor] || tone;
            const pct = Math.max(10, Math.min(100, Math.round((Math.abs(it.valor) / maxAbs) * 100)));
            return `<div class="vs-row" id="vn-${idx}">
              <div class="vs-row-top"><span>${esc(it.rotulo)}</span><strong style="color:${col};font-family:'DejaVu Sans Mono',monospace;">${esc(it.exibicao)}</strong></div>
              <div class="vs-bar-bg"><div class="vs-bar-fill" id="bf-${idx}" data-pct="${pct}" style="background:${col};"></div></div>
            </div>`;
          }).join('')}
        </div>`;
      return `
        <div class="layout-hero">
          <div class="hero-top-meta">
            <span class="role-tag" style="border-color:${brass};color:${brass};background:${brass}1a;">COMPARATIVO DIRETO</span>
            <h1 class="hero-title">${esc(chapter.titulo)}</h1>
            <div class="vs-subline">${esc(chapter.metrica_destaque)} — ${esc(chapter.sub_destaque)}</div>
          </div>
          <div class="vs-stage">
            ${renderSide(leftItems, 0, 'CENÁRIO A', pal.primaria)}
            <div class="vs-badge">VS</div>
            ${renderSide(rightItems.length ? rightItems : leftItems.slice(-1), leftItems.length, 'CENÁRIO B', vermilion)}
          </div>
        </div>`;
    }

    // 4) MAP FLOW — Architectural SVG pipeline with bezier glow connectors
    if (vt === 'map_flow') {
      const nodes = chapter.itens_visuais.slice(0, 4);
      const count = Math.max(2, nodes.length);
      return `
        <div class="layout-hero">
          <div class="hero-top-meta">
            <span class="role-tag" style="border-color:${accentHero};color:${accentHero};background:${accentHero}1a;">FLUXO DO SISTEMA</span>
            <h1 class="hero-title">${esc(chapter.titulo)}</h1>
            <div class="vs-subline">${esc(chapter.metrica_destaque)} • ${esc(chapter.sub_destaque)}</div>
          </div>
          <div class="flow-canvas">
            <svg class="flow-svg" viewBox="0 0 1600 110" preserveAspectRatio="none">
              <defs>
                <linearGradient id="pipeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stop-color="${pal.primaria}"/>
                  <stop offset="50%" stop-color="${brass}"/>
                  <stop offset="100%" stop-color="${vermilion}"/>
                </linearGradient>
              </defs>
              <path d="M80,55 C380,15 620,95 920,55 C1180,20 1360,85 1520,55" fill="none" stroke="rgba(245,240,230,0.1)" stroke-width="5"/>
              <path id="flow-path" d="M80,55 C380,15 620,95 920,55 C1180,20 1360,85 1520,55" fill="none" stroke="url(#pipeGrad)" stroke-width="5" stroke-linecap="round"/>
              <circle id="flow-dot" cx="80" cy="55" r="10" fill="${brass}" stroke="#08090c" stroke-width="4"/>
            </svg>
            <div class="flow-nodes" style="grid-template-columns:repeat(${count},minmax(0,1fr));">
              ${nodes.map((it, idx) => {
                const col = colorMap[it.cor] || pal.primaria;
                return `<div class="fnode" id="vn-${idx}" style="border-top-color:${col};">
                  <div class="fnode-step" style="color:${col};">ETAPA 0${idx + 1}</div>
                  <div class="fnode-val" style="color:${col};">${esc(it.exibicao)}</div>
                  <div class="fnode-lbl">${esc(it.rotulo)}</div>
                </div>`;
              }).join('')}
            </div>
          </div>
        </div>`;
    }

    // 5) TIMELINE — Horizontal documentary filmstrip timeline
    if (vt === 'timeline') {
      const items = chapter.itens_visuais.slice(0, 5);
      const railInsetPct = (50 / Math.max(1, items.length)).toFixed(2);
      return `
        <div class="layout-hero">
          <div class="hero-top-meta">
            <span class="role-tag" style="border-color:${brass};color:${brass};background:${brass}1a;">LINHA DO TEMPO</span>
            <h1 class="hero-title">${esc(chapter.titulo)}</h1>
            <div class="vs-subline">${esc(chapter.metrica_destaque)} • ${esc(chapter.sub_destaque)}</div>
          </div>
          <div class="tl-stage">
            <div class="tl-track-wrap">
              <div class="tl-rail" style="left:${railInsetPct}%;right:${railInsetPct}%;"><div class="tl-rail-fill" id="tl-rail-fill"></div></div>
              <div class="tl-grid" style="grid-template-columns:repeat(${Math.max(1, items.length)},minmax(0,1fr));">
                ${items.map((it, idx) => {
                  const col = colorMap[it.cor] || pal.primaria;
                  return `<div class="tl-card" id="vn-${idx}">
                    <div class="tl-pin" style="background:${col};box-shadow:0 0 22px ${col}66;">0${idx + 1}</div>
                    <div class="tl-stem" style="background:${col};"></div>
                    <div class="tl-body" style="border-top-color:${col};">
                      <div class="tl-val" style="color:${col};">${esc(it.exibicao)}</div>
                      <div class="tl-lbl">${esc(it.rotulo)}</div>
                    </div>
                  </div>`;
                }).join('')}
              </div>
            </div>
          </div>
        </div>`;
    }

    // 6) CHECKLIST — Editorial numbered manifesto
    return `
      <div class="layout-split-wide">
        <div class="panel-editorial">
          <span class="role-tag" style="border-color:${pal.primaria};color:${pal.primaria};background:${pal.primaria}1a;">PROTOCOLO DE AÇÃO</span>
          <h1 class="ed-title">${esc(chapter.titulo)}</h1>
          <div class="ed-tela">${esc(chapter.texto_tela)}</div>
          <div class="ed-hero-box" style="border-left-color:${pal.primaria};">
            <div class="mono-kicker">REGRA DE OURO</div>
            <div class="ed-hero-num" style="color:${pal.primaria};">${esc(chapter.metrica_destaque)}</div>
            <div class="ed-hero-sub">${esc(chapter.sub_destaque)}</div>
          </div>
        </div>
        <div class="panel-viz">
          <div class="viz-header"><span>PONTOS DE VERIFICAÇÃO</span><span class="mono-tag">${chapter.itens_visuais.length} ITENS</span></div>
          <div class="chk-list">
            ${chapter.itens_visuais.map((it, idx) => {
              const col = colorMap[it.cor] || pal.primaria;
              return `<div class="chk-row" id="vn-${idx}">
                <div class="chk-num" style="color:${col};">0${idx + 1}</div>
                <div class="chk-main">
                  <div class="chk-lbl">${esc(it.rotulo)}</div>
                </div>
                <div class="chk-badge" style="border-color:${col}66;color:${col};background:${col}18;">${esc(it.exibicao)}</div>
              </div>`;
            }).join('')}
          </div>
        </div>
      </div>`;
  };

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8"/>
<title>Cap ${chapterIndex + 1} — ${esc(chapter.titulo)}</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0;}
  html,body{width:1920px;height:1080px;overflow:hidden;background:#08090c;color:#f5f2eb;font-family:"Lato","Noto Sans",system-ui,sans-serif;}
  #root{
    position:relative;width:1920px;height:1080px;overflow:hidden;
    background:
      radial-gradient(ellipse 72% 52% at 14% 12%, ${accentHero}24 0%, transparent 62%),
      radial-gradient(ellipse 58% 48% at 88% 88%, ${brass}18 0%, transparent 60%),
      linear-gradient(160deg,#0c0f16 0%,#08090c 58%,#06070a 100%);
  }
  .arch-grid{position:absolute;inset:0;background-image:linear-gradient(rgba(245,240,230,0.035) 1px,transparent 1px),linear-gradient(90deg,rgba(245,240,230,0.035) 1px,transparent 1px);background-size:64px 64px;pointer-events:none;}
  .vignette{position:absolute;inset:0;background:radial-gradient(ellipse 80% 78% at 50% 48%,transparent 48%,rgba(0,0,0,0.58) 100%);pointer-events:none;z-index:8;}
  .orb-bg{position:absolute;width:620px;height:620px;border-radius:50%;border:1px solid ${brass}1f;top:-190px;right:-150px;pointer-events:none;}
  .orb-bg-2{position:absolute;width:460px;height:460px;border-radius:50%;border:1px dashed ${accentHero}26;bottom:-150px;left:-110px;pointer-events:none;}
  /* Corner broadcast reticle marks */
  .cm{position:absolute;width:28px;height:28px;border-color:rgba(245,240,230,0.22);border-style:solid;pointer-events:none;z-index:25;}
  .cm.tl{top:26px;left:28px;border-width:2px 0 0 2px;}
  .cm.tr{top:26px;right:28px;border-width:2px 2px 0 0;}
  .cm.bl{bottom:24px;left:28px;border-width:0 0 2px 2px;}
  .cm.br{bottom:24px;right:28px;border-width:0 2px 2px 0;}
  /* Segmented documentary chapter bar */
  .seg-prog{position:absolute;top:0;left:0;right:0;height:8px;display:flex;gap:4px;z-index:50;padding:0 4px;}
  .seg-cell{flex:1;height:100%;background:rgba(245,240,230,0.08);overflow:hidden;border-radius:0 0 3px 3px;}
  .seg-fill{height:100%;width:0%;background:linear-gradient(90deg,${pal.primaria},${brass},${vermilion});}
  /* Header */
  .topbar{position:absolute;top:36px;left:72px;right:72px;display:flex;justify-content:space-between;align-items:center;z-index:30;}
  .brand-pill{display:inline-flex;align-items:center;gap:12px;padding:8px 20px;border-radius:999px;border:1px solid ${brass}66;background:rgba(12,15,22,0.88);font-size:17px;font-weight:900;letter-spacing:0.1em;text-transform:uppercase;color:${brass};}
  .live-dot{width:10px;height:10px;border-radius:50%;background:${vermilion};box-shadow:0 0 12px ${vermilion};}
  .chap-pill{font-family:"DejaVu Sans Mono",monospace;font-size:18px;font-weight:700;color:#cfc9bc;background:rgba(12,15,22,0.84);border:1px solid rgba(245,240,230,0.16);padding:8px 18px;border-radius:10px;letter-spacing:0.06em;}
  /* Stage */
  .stage{position:absolute;top:108px;left:72px;right:72px;bottom:188px;z-index:15;transform-origin:center center;}
  .layout-hero{height:100%;display:flex;flex-direction:column;justify-content:space-between;gap:24px;}
  .hero-top-meta{text-align:center;display:flex;flex-direction:column;align-items:center;gap:10px;}
  .role-tag{display:inline-block;padding:6px 16px;border-radius:999px;border:1px solid;font-family:"DejaVu Sans Mono",monospace;font-size:16px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;}
  .panel-editorial .role-tag{align-self:flex-start;}
  .hero-title{font-size:56px;font-weight:900;letter-spacing:-0.03em;line-height:1.05;color:#f5f2eb;max-width:1500px;}
  .vs-subline{font-family:"DejaVu Sans Mono",monospace;font-size:24px;font-weight:700;color:#cfc9bc;}
  .hero-center-band{display:flex;align-items:center;justify-content:center;gap:64px;flex:1;}
  .hero-ring-card{position:relative;width:230px;height:230px;flex-shrink:0;}
  .hero-ring-label{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;}
  .mono-kicker{font-family:"DejaVu Sans Mono",monospace;font-size:14px;font-weight:800;letter-spacing:0.14em;color:#8c887e;}
  .ring-pct{font-family:"DejaVu Sans Mono",monospace;font-size:44px;font-weight:900;color:#f5f2eb;}
  .hero-monument{max-width:980px;}
  .hero-big-num{font-family:"DejaVu Sans Mono",monospace;font-size:132px;font-weight:900;line-height:0.96;letter-spacing:-0.04em;}
  .hero-big-sub{font-size:32px;font-weight:700;color:#cfc9bc;margin-top:12px;}
  .hero-caption-chip{display:inline-block;margin-top:18px;padding:8px 18px;border-radius:10px;background:rgba(245,240,230,0.06);border:1px solid rgba(245,240,230,0.14);font-family:"DejaVu Sans Mono",monospace;font-size:20px;color:${brass};font-weight:700;}
  .stat-strip{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:20px;}
  .stat-tile{background:rgba(18,21,28,0.92);border:1px solid rgba(245,240,230,0.1);border-top:4px solid;border-radius:18px;padding:22px 26px;}
  .stat-tile-lbl{font-size:20px;font-weight:700;color:#cfc9bc;margin-bottom:6px;}
  .stat-tile-val{font-family:"DejaVu Sans Mono",monospace;font-size:36px;font-weight:900;margin-bottom:14px;}
  .stat-tile-bar{height:8px;border-radius:99px;background:rgba(245,240,230,0.08);overflow:hidden;}
  .stat-tile-fill{height:100%;width:0%;border-radius:99px;}
  /* Split wide (Waterfall / Checklist) */
  .layout-split-wide{height:100%;display:grid;grid-template-columns:0.72fr 1.28fr;gap:34px;align-items:stretch;}
  .panel-editorial{background:rgba(18,21,28,0.92);border:1px solid rgba(245,240,230,0.12);border-radius:26px;padding:42px 44px;display:flex;flex-direction:column;justify-content:space-between;}
  .ed-title{font-size:52px;font-weight:900;line-height:1.06;letter-spacing:-0.03em;margin-top:16px;}
  .ed-tela{font-family:"DejaVu Sans Mono",monospace;font-size:22px;font-weight:800;color:${brass};margin-top:16px;}
  .ed-hero-box{background:rgba(8,9,12,0.72);border:1px solid rgba(245,240,230,0.1);border-left:5px solid;border-radius:18px;padding:26px 28px;margin-top:20px;}
  .ed-hero-num{font-family:"DejaVu Sans Mono",monospace;font-size:74px;font-weight:900;line-height:1.02;margin-top:6px;letter-spacing:-0.03em;}
  .ed-hero-sub{font-size:22px;color:#cfc9bc;font-weight:600;margin-top:8px;}
  .panel-viz{background:rgba(12,15,21,0.9);border:1px solid rgba(245,240,230,0.12);border-radius:26px;padding:34px 40px;display:flex;flex-direction:column;justify-content:space-between;}
  .viz-header{display:flex;justify-content:space-between;align-items:center;font-family:"DejaVu Sans Mono",monospace;font-size:17px;font-weight:700;letter-spacing:0.1em;color:#8c887e;padding-bottom:14px;border-bottom:1px solid rgba(245,240,230,0.1);margin-bottom:20px;}
  .mono-tag{padding:4px 12px;border-radius:99px;background:rgba(245,240,230,0.06);color:#f5f2eb;font-size:14px;}
  /* Waterfall bridge */
  .wf-grid{position:relative;flex:1;display:flex;gap:22px;align-items:stretch;padding-top:28px;}
  .wf-axis-lines{position:absolute;inset:28px 0 56px 0;display:flex;flex-direction:column;justify-content:space-between;pointer-events:none;}
  .wf-axis-lines span{border-top:1px dashed rgba(245,240,230,0.09);width:100%;}
  .wf-col{flex:1;display:flex;flex-direction:column;align-items:center;position:relative;z-index:2;}
  .wf-track{position:relative;flex:1;width:100%;}
  .wf-bar{position:absolute;left:12%;right:12%;border-radius:10px;border:1px solid rgba(255,255,255,0.22);transform-origin:bottom center;}
  .wf-bar.is-total{left:8%;right:8%;border-width:2px;}
  .wf-val{position:absolute;top:-38px;left:50%;transform:translateX(-50%);white-space:nowrap;font-family:"DejaVu Sans Mono",monospace;font-size:21px;font-weight:900;}
  .wf-conn{position:absolute;left:88%;right:-36%;border-top:2px dashed rgba(245,240,230,0.28);z-index:1;}
  .wf-lbl{height:52px;display:flex;align-items:center;justify-content:center;text-align:center;font-size:19px;font-weight:800;color:#cfc9bc;line-height:1.15;padding-top:8px;}
  /* Comparison VS */
  .vs-stage{flex:1;display:grid;grid-template-columns:1fr 110px 1fr;gap:24px;align-items:center;}
  .vs-side{height:100%;background:rgba(18,21,28,0.92);border:1px solid rgba(245,240,230,0.12);border-top:5px solid;border-radius:24px;padding:38px 40px;display:flex;flex-direction:column;justify-content:center;gap:30px;}
  .vs-head{font-family:"DejaVu Sans Mono",monospace;font-size:22px;font-weight:900;letter-spacing:0.14em;}
  .vs-row-top{display:flex;justify-content:space-between;font-size:26px;font-weight:800;margin-bottom:10px;}
  .vs-bar-bg{height:24px;border-radius:99px;background:rgba(245,240,230,0.08);overflow:hidden;}
  .vs-bar-fill{height:100%;width:0%;border-radius:99px;}
  .vs-badge{width:92px;height:92px;border-radius:50%;background:linear-gradient(135deg,${vermilion},${brass});color:#08090c;font-family:"DejaVu Sans Mono",monospace;font-size:32px;font-weight:900;display:flex;align-items:center;justify-content:center;margin:0 auto;box-shadow:0 0 42px ${vermilion}55;}
  /* Flow SVG */
  .flow-canvas{flex:1;display:flex;flex-direction:column;justify-content:center;gap:26px;}
  .flow-svg{width:100%;height:110px;display:block;}
  .flow-nodes{display:grid;gap:24px;}
  .fnode{background:rgba(18,21,28,0.94);border:1px solid rgba(245,240,230,0.14);border-top:5px solid;border-radius:22px;padding:34px 24px;text-align:center;}
  .fnode-step{font-family:"DejaVu Sans Mono",monospace;font-size:16px;font-weight:900;letter-spacing:0.14em;margin-bottom:12px;}
  .fnode-val{font-family:"DejaVu Sans Mono",monospace;font-size:40px;font-weight:900;line-height:1.1;margin-bottom:12px;overflow-wrap:anywhere;}
  .fnode-lbl{font-size:23px;font-weight:700;color:#cfc9bc;}
  /* Horizontal Timeline */
  .tl-stage{position:relative;flex:1;display:flex;flex-direction:column;justify-content:center;}
  .tl-track-wrap{position:relative;width:100%;}
  .tl-rail{position:absolute;top:34px;height:8px;border-radius:99px;background:rgba(245,240,230,0.1);overflow:hidden;z-index:1;}
  .tl-rail-fill{height:100%;width:0%;background:linear-gradient(90deg,${pal.primaria},${brass},${vermilion});}
  .tl-grid{display:grid;gap:22px;position:relative;z-index:2;}
  .tl-card{display:flex;flex-direction:column;align-items:center;}
  .tl-pin{width:76px;height:76px;border-radius:50%;color:#08090c;font-family:"DejaVu Sans Mono",monospace;font-size:28px;font-weight:900;display:flex;align-items:center;justify-content:center;}
  .tl-stem{width:4px;height:42px;opacity:0.75;}
  .tl-body{width:100%;background:rgba(18,21,28,0.92);border:1px solid rgba(245,240,230,0.12);border-top:4px solid;border-radius:20px;padding:28px 22px;text-align:center;min-height:220px;display:flex;flex-direction:column;justify-content:center;gap:12px;}
  .tl-val{font-family:"DejaVu Sans Mono",monospace;font-size:38px;font-weight:900;}
  .tl-lbl{font-size:23px;font-weight:700;color:#f5f2eb;line-height:1.2;}
  /* Checklist Manifesto */
  .chk-list{flex:1;display:flex;flex-direction:column;justify-content:center;gap:18px;}
  .chk-row{display:flex;align-items:center;gap:24px;background:rgba(18,21,28,0.92);border:1px solid rgba(245,240,230,0.1);border-radius:18px;padding:24px 28px;}
  .chk-num{font-family:"DejaVu Sans Mono",monospace;font-size:42px;font-weight:900;opacity:0.85;min-width:68px;}
  .chk-main{flex:1;}
  .chk-lbl{font-size:28px;font-weight:800;color:#f5f2eb;}
  .chk-badge{font-family:"DejaVu Sans Mono",monospace;font-size:22px;font-weight:900;padding:8px 18px;border-radius:12px;border:1px solid;}
  /* Chapter Opening Title Slate (0 .. 1.35s) */
  .slate{position:absolute;inset:0;z-index:60;background:#08090c;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:80px;text-align:center;pointer-events:none;}
  .slate-num{font-family:"DejaVu Sans Mono",monospace;font-size:190px;font-weight:900;line-height:0.85;color:${accentHero};letter-spacing:-0.05em;opacity:0.95;}
  .slate-line{height:5px;width:280px;border-radius:99px;background:linear-gradient(90deg,${pal.primaria},${brass},${vermilion});}
  .slate-title{font-size:66px;font-weight:900;letter-spacing:-0.03em;max-width:1400px;line-height:1.05;color:#f5f2eb;}
  .slate-kicker{font-family:"DejaVu Sans Mono",monospace;font-size:20px;font-weight:700;letter-spacing:0.18em;color:${brass};text-transform:uppercase;}
  /* Modern Documentary Lower-Third Captions */
  .caption-bar{position:absolute;left:120px;right:120px;bottom:66px;text-align:center;z-index:45;pointer-events:none;}
  .caption-pill{display:inline-block;max-width:1620px;background:rgba(8,9,12,0.88);border-bottom:3px solid ${brass};border-radius:12px;padding:12px 30px;font-size:32px;font-weight:800;line-height:1.25;box-shadow:0 12px 34px rgba(0,0,0,0.65);}
  .kw-on{color:#08090c;background:${brass};padding:1px 9px;border-radius:7px;font-weight:900;}
  .kw-off{color:#f5f2eb;}
  /* Footer */
  .footer{position:absolute;bottom:22px;left:72px;right:72px;display:flex;justify-content:space-between;align-items:center;font-family:"DejaVu Sans Mono",monospace;font-size:16px;color:#8c887e;z-index:30;letter-spacing:0.04em;}
  .flash-fx{position:absolute;inset:0;background:radial-gradient(circle at 50% 50%,${accentHero}44,transparent 70%);opacity:0;pointer-events:none;z-index:55;}
</style>
</head>
<body>
<div id="root" data-composition-id="ch-${chapterIndex + 1}" data-width="1920" data-height="1080" data-fps="${fps}" data-duration="${durationSec.toFixed(3)}">
  <div class="arch-grid"></div>
  <div class="orb-bg" id="orb-a"></div>
  <div class="orb-bg-2" id="orb-b"></div>
  <div class="vignette"></div>
  <div class="cm tl"></div><div class="cm tr"></div><div class="cm bl"></div><div class="cm br"></div>

  <div class="seg-prog">
    ${Array.from({ length: totalChapters }).map((_, si) => `<div class="seg-cell"><div class="seg-fill" id="seg-${si}"></div></div>`).join('')}
  </div>

  <div class="clip" id="ch-clip" data-start="0" data-duration="${durationSec.toFixed(3)}" style="position:absolute;inset:0;">
    <div class="topbar">
      <div class="brand-pill"><span class="live-dot"></span>${esc(rotulo.slice(0, 44))}</div>
      <div class="chap-pill">CAPÍTULO ${String(chapterIndex + 1).padStart(2, '0')} / ${String(totalChapters).padStart(2, '0')} • ${esc(vt.replace('_', ' ').toUpperCase())}</div>
    </div>

    <div class="stage" id="stage">
      ${renderMainStageHtml()}
    </div>

    <div class="slate" id="slate">
      <div class="slate-kicker">CAPÍTULO ${String(chapterIndex + 1).padStart(2, '0')} DE ${String(totalChapters).padStart(2, '0')}</div>
      <div class="slate-num">${String(chapterIndex + 1).padStart(2, '0')}</div>
      <div class="slate-line" id="slate-line"></div>
      <div class="slate-title">${esc(chapter.titulo)}</div>
    </div>

    <div class="flash-fx" id="flash-fx"></div>
    <div class="caption-bar" id="cap-bar"><span class="caption-pill" id="cap-text"></span></div>
    <div class="footer">
      <span>ESTÚDIO 33 · ${esc(archetype.nome.toUpperCase())}</span>
      <span id="time-read">00:00 / 00:00</span>
    </div>
  </div>
</div>

<script>
(function () {
  var DUR = ${durationSec.toFixed(4)};
  var G_OFF = ${globalOffsetSec.toFixed(4)};
  var G_TOT = ${Math.max(1, globalTotalSec).toFixed(4)};
  var CH_IDX = ${chapterIndex};
  var CH_TOT = ${totalChapters};
  var N = ${chapter.itens_visuais.length};
  var CUES = ${safeJson(cuesLocal)};
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function easeOutCubic(x) { var k = clamp(x, 0, 1); return 1 - Math.pow(1 - k, 3); }
  function easeOutBack(x) {
    var c1 = 1.65, c3 = c1 + 1, k = clamp(x, 0, 1);
    return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
  }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function fmt(sec) {
    var s = Math.max(0, Math.floor(sec));
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }

  function renderAt(t) {
    var time = clamp(Number(t) || 0, 0, DUR);
    var p = time / Math.max(0.01, DUR);

    // Progresso segmentado por capítulo
    for (var s = 0; s < CH_TOT; s++) {
      var sf = document.getElementById('seg-' + s);
      if (!sf) continue;
      sf.style.width = s < CH_IDX ? '100%' : s === CH_IDX ? (p * 100).toFixed(2) + '%' : '0%';
    }
    document.getElementById('time-read').textContent = fmt(G_OFF + time) + ' / ' + fmt(G_TOT);

    // Parallax orbital de fundo contínuo
    var oa = document.getElementById('orb-a');
    var ob = document.getElementById('orb-b');
    if (oa) oa.style.transform = 'rotate(' + (time * 5).toFixed(1) + 'deg) translate(' + (Math.sin(time * 0.4) * 28).toFixed(1) + 'px,' + (Math.cos(time * 0.35) * 20).toFixed(1) + 'px)';
    if (ob) ob.style.transform = 'rotate(' + (-time * 7).toFixed(1) + 'deg)';

    // Title Slate (0 .. 1.35s) com dissolução suave
    var slate = document.getElementById('slate');
    var slateLine = document.getElementById('slate-line');
    if (time < 1.45) {
      var outP = clamp((time - 0.95) / 0.5, 0, 1);
      slate.style.opacity = (1 - easeOutCubic(outP)).toFixed(3);
      slate.style.transform = 'scale(' + (1 + outP * 0.04).toFixed(3) + ')';
      if (slateLine) slateLine.style.width = (80 + 260 * easeOutCubic(time / 0.55)).toFixed(1) + 'px';
      slate.style.display = 'flex';
    } else {
      slate.style.display = 'none';
    }

    // Flash sutil na entrada do conteúdo (pós-slate)
    var flash = document.getElementById('flash-fx');
    if (flash) {
      if (time >= 1.15 && time < 1.55) {
        flash.style.opacity = ((1 - (time - 1.15) / 0.4) * 0.25).toFixed(3);
      } else {
        flash.style.opacity = '0';
      }
    }

    // Movimento vivo no palco (zoom cinematográfico imperceptível + pattern interrupt)
    var contentT = Math.max(0, time - 1.0);
    var scale = 1.0 + 0.008 * Math.sin(contentT * 0.45);
    document.getElementById('stage').style.transform = 'scale(' + scale.toFixed(4) + ')';

    // Anel radial (metric_hero)
    var ring = document.getElementById('hero-ring');
    var ringPct = document.getElementById('hero-ring-pct');
    if (ring) {
      var rp = easeOutCubic(clamp(contentT / Math.max(2.0, DUR * 0.4), 0.04, 1));
      var pctVal = Math.round(rp * 86);
      ring.setAttribute('stroke-dashoffset', (464.96 * (1 - rp * 0.86)).toFixed(1));
      if (ringPct) ringPct.textContent = pctVal + '%';
    }

    // Flow SVG Bezier + ponto luminoso viajando
    var fpath = document.getElementById('flow-path');
    var fdot = document.getElementById('flow-dot');
    if (fpath && fpath.getTotalLength) {
      var totalLen = fpath.getTotalLength();
      var fp = easeOutCubic(clamp(contentT / Math.max(2.2, DUR * 0.55), 0.05, 1));
      fpath.style.strokeDasharray = totalLen.toFixed(1);
      fpath.style.strokeDashoffset = (totalLen * (1 - fp)).toFixed(1);
      if (fdot) {
        var pt = fpath.getPointAtLength(totalLen * fp);
        fdot.setAttribute('cx', pt.x.toFixed(1));
        fdot.setAttribute('cy', pt.y.toFixed(1));
      }
    }

    // Timeline rail
    var trf = document.getElementById('tl-rail-fill');
    if (trf) trf.style.width = (easeOutCubic(clamp(contentT / Math.max(2.0, DUR * 0.55), 0.05, 1)) * 100).toFixed(1) + '%';

    // Revelação escalonada dos elementos
    for (var i = 0; i < N; i++) {
      var startAt = 1.0 + (i / Math.max(1, N)) * Math.max(2.0, DUR * 0.46);
      var ip = easeOutBack(clamp((time - startAt) / 0.55, 0, 1));
      var op = clamp((time - startAt) / 0.35, 0, 1);
      var node = document.getElementById('vn-' + i);
      if (node) {
        node.style.opacity = (0.12 + 0.88 * op).toFixed(3);
        node.style.transform = 'translateY(' + ((1 - op) * 20).toFixed(1) + 'px) scale(' + clamp(0.95 + 0.05 * ip, 0.94, 1.03).toFixed(3) + ')';
      }
      var bf = document.getElementById('bf-' + i);
      if (bf) {
        var tgt = Number(bf.getAttribute('data-pct') || 50);
        bf.style.width = (tgt * easeOutCubic(op)).toFixed(1) + '%';
      }
      var wf = document.getElementById('wf-' + i);
      if (wf) {
        wf.style.transform = 'scaleY(' + clamp(easeOutCubic(op), 0.06, 1).toFixed(3) + ')';
      }
    }

    // Legenda lower-third com destaque palavra por palavra
    var capBar = document.getElementById('cap-bar');
    var capText = document.getElementById('cap-text');
    var cue = null;
    for (var ci = 0; ci < CUES.length; ci++) {
      if (time >= CUES[ci].start && time <= CUES[ci].end) { cue = CUES[ci]; break; }
    }
    if (cue && time >= 0.45) {
      capBar.style.opacity = '1';
      var words = String(cue.text || '').replace(/\\s+/g, ' ').trim().split(' ').filter(Boolean);
      var cp = clamp((time - cue.start) / Math.max(0.05, cue.end - cue.start), 0, 0.999);
      var activeIdx = Math.floor(cp * words.length);
      capText.innerHTML = words.map(function (w, wi) {
        var cleanLen = w.replace(/[^\\p{L}\\p{N}]/gu, '').length;
        return (wi === activeIdx && cleanLen >= 2) ? '<span class="kw-on">' + esc(w) + '</span>' : '<span class="kw-off">' + esc(w) + '</span>';
      }).join(' ');
    } else {
      capBar.style.opacity = '0';
    }
  }

  window.addEventListener('hf-seek', function (e) { renderAt(e && e.detail ? e.detail.time : 0); });
  window.__timelines = window.__timelines || {};
  window.__timelines['ch-${chapterIndex + 1}'] = { duration: function () { return DUR; }, seek: renderAt, pause: function () { return this; } };
  renderAt(0);
})();
</script>
</body></html>`;
}
