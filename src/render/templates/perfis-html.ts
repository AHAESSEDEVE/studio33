import type { Perfil } from '../../core/schemas.ts';

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function buildProfilePreviewHtml(perfil: Perfil, titulo: string, fala: string, tela: string, durationSec: number): string {
  const isVertical = perfil.orientacao === 'vertical';
  const w = isVertical ? 1080 : 1920;
  const h = isVertical ? 1920 : 1080;
  const pal = perfil.paleta || {
    fundo: '#0f172a', superficie: '#1e293b', primaria: '#10b981', acento: '#f59e0b', alerta: '#ef4444', texto: '#f8fafc', suave: '#94a3b8',
  };

  // Gráfico SVG específico por perfil (inclui projeção isométrica 3D determinística para engenharia/ciência)
  let diagramSvg = '';
  if (perfil.id === 'consumo') {
    diagramSvg = `<svg viewBox="0 0 800 340" width="100%" height="340">
      <rect x="20" y="30" width="230" height="270" rx="18" fill="${pal.superficie}" stroke="${pal.primaria}" stroke-width="3"/>
      <rect x="285" y="30" width="230" height="270" rx="18" fill="${pal.superficie}" stroke="${pal.acento}" stroke-width="3"/>
      <rect x="550" y="30" width="230" height="270" rx="18" fill="${pal.superficie}" stroke="${pal.alerta}" stroke-width="3"/>
      <text x="135" y="95" text-anchor="middle" fill="${pal.texto}" font-size="26" font-weight="bold">OFERTA A</text>
      <text x="400" y="95" text-anchor="middle" fill="${pal.texto}" font-size="26" font-weight="bold">OFERTA B</text>
      <text x="665" y="95" text-anchor="middle" fill="${pal.texto}" font-size="26" font-weight="bold">OFERTA C</text>
      <text x="135" y="185" text-anchor="middle" fill="${pal.primaria}" font-size="40" font-weight="bold">R$ 12,00/un</text>
      <text x="400" y="185" text-anchor="middle" fill="${pal.acento}" font-size="40" font-weight="bold">R$ 15,50/un</text>
      <text x="665" y="185" text-anchor="middle" fill="${pal.alerta}" font-size="40" font-weight="bold">Frete oculto</text>
      <text x="400" y="330" text-anchor="middle" fill="${pal.suave}" font-size="20">Foto igual é pista — não prova fraude</text>
    </svg>`;
  } else if (perfil.id === 'ciencia') {
    diagramSvg = `<svg viewBox="0 0 800 340" width="100%" height="340">
      <polygon points="150,150 220,115 290,150 220,185" fill="${pal.primaria}" opacity="0.85"/>
      <polygon points="150,150 220,185 220,255 150,220" fill="${pal.acento}" opacity="0.7"/>
      <polygon points="290,150 220,185 220,255 290,220" fill="#0284c7" opacity="0.9"/>
      <text x="220" y="298" text-anchor="middle" fill="${pal.texto}" font-size="24" font-weight="bold">L = 1 • Vol = 1</text>
      <polygon points="440,105 560,45 680,105 560,165" fill="${pal.primaria}" opacity="0.85"/>
      <polygon points="440,105 560,165 560,275 440,215" fill="${pal.acento}" opacity="0.7"/>
      <polygon points="680,105 560,165 560,275 680,215" fill="#0284c7" opacity="0.9"/>
      <text x="560" y="312" text-anchor="middle" fill="${pal.primaria}" font-size="26" font-weight="bold">L = 2 • Área ×4 • Vol = 8</text>
    </svg>`;
  } else if (perfil.id === 'engenharia') {
    diagramSvg = `<canvas id="three-canvas" width="800" height="340" style="display:block;margin:0 auto;max-width:860px;width:100%;height:340px;border-radius:18px;background:#0a1118;border:2px solid ${pal.primaria};"></canvas>`;
  } else if (perfil.id === 'economia') {
    diagramSvg = `<svg viewBox="0 0 800 340" width="100%" height="340">
      <rect x="40" y="130" width="180" height="160" rx="14" fill="${pal.superficie}" stroke="${pal.primaria}" stroke-width="3"/>
      <rect x="310" y="95" width="180" height="195" rx="14" fill="${pal.superficie}" stroke="${pal.acento}" stroke-width="3"/>
      <rect x="580" y="150" width="180" height="140" rx="14" fill="${pal.superficie}" stroke="${pal.alerta}" stroke-width="3"/>
      <text x="130" y="195" text-anchor="middle" fill="${pal.texto}" font-size="26" font-weight="bold">LOJA 1</text>
      <text x="400" y="175" text-anchor="middle" fill="${pal.texto}" font-size="26" font-weight="bold">LOJA 2</text>
      <text x="670" y="210" text-anchor="middle" fill="${pal.texto}" font-size="26" font-weight="bold">LOJA 3</text>
      <circle cx="400" cy="60" r="30" fill="${pal.primaria}" />
      <text x="400" y="69" text-anchor="middle" fill="#111" font-size="26" font-weight="bold">1</text>
      <line x1="370" y1="68" x2="155" y2="128" stroke="${pal.primaria}" stroke-width="4" stroke-dasharray="10 6"/>
      <line x1="400" y1="90" x2="400" y2="96" stroke="${pal.acento}" stroke-width="4"/>
      <line x1="430" y1="68" x2="650" y2="148" stroke="${pal.alerta}" stroke-width="4" stroke-dasharray="10 6"/>
    </svg>`;
  } else if (perfil.id === 'historia') {
    diagramSvg = `<svg viewBox="0 0 800 340" width="100%" height="340">
      <rect x="20" y="20" width="760" height="300" rx="20" fill="#211912" stroke="${pal.primaria}" stroke-width="2"/>
      <path d="M 80 220 Q 250 180 390 175" stroke="${pal.primaria}" stroke-width="10" fill="none"/>
      <path d="M 410 175 Q 560 170 720 110" stroke="${pal.acento}" stroke-width="10" fill="none" stroke-dasharray="18 10"/>
      <circle cx="400" cy="175" r="22" fill="${pal.alerta}"/>
      <text x="400" y="132" text-anchor="middle" fill="${pal.texto}" font-size="24" font-weight="bold">PONTO DE BALDEAÇÃO</text>
      <text x="190" y="268" text-anchor="middle" fill="${pal.primaria}" font-size="22">Bitola A (1,00 m — exemplo)</text>
      <text x="610" y="268" text-anchor="middle" fill="${pal.acento}" font-size="22">Bitola B (1,60 m — exemplo)</text>
    </svg>`;
  } else if (perfil.id === 'misterios') {
    diagramSvg = `<svg viewBox="0 0 800 340" width="100%" height="340">
      <rect x="30" y="110" width="200" height="120" rx="16" fill="${pal.superficie}" stroke="${pal.primaria}" stroke-width="3"/>
      <rect x="300" y="110" width="200" height="120" rx="16" fill="${pal.superficie}" stroke="${pal.acento}" stroke-width="3"/>
      <rect x="570" y="110" width="200" height="120" rx="16" fill="${pal.superficie}" stroke="${pal.alerta}" stroke-width="3"/>
      <text x="130" y="180" text-anchor="middle" fill="${pal.texto}" font-size="26" font-weight="bold">CODEC</text>
      <text x="400" y="180" text-anchor="middle" fill="${pal.texto}" font-size="26" font-weight="bold">TELA / HDR</text>
      <text x="670" y="180" text-anchor="middle" fill="${pal.texto}" font-size="26" font-weight="bold">RECOMPRESSÃO</text>
      <line x1="230" y1="170" x2="300" y2="170" stroke="${pal.primaria}" stroke-width="5"/>
      <line x1="500" y1="170" x2="570" y2="170" stroke="${pal.acento}" stroke-width="5"/>
    </svg>`;
  } else if (perfil.id === 'microdrama') {
    diagramSvg = `<svg viewBox="0 0 600 420" width="100%" height="420">
      <rect x="110" y="40" width="380" height="270" rx="22" fill="${pal.superficie}" stroke="${pal.primaria}" stroke-width="5"/>
      <polyline points="110,60 300,190 490,60" fill="none" stroke="${pal.acento}" stroke-width="5"/>
      <circle cx="300" cy="190" r="38" fill="${pal.alerta}"/>
      <text x="300" y="200" text-anchor="middle" fill="#fff" font-size="22" font-weight="bold">AMANHÃ</text>
      <text x="300" y="370" text-anchor="middle" fill="${pal.primaria}" font-size="28" font-weight="bold">CAPÍTULO 01 • FICÇÃO ORIGINAL</text>
    </svg>`;
  } else {
    diagramSvg = `<svg viewBox="0 0 800 340" width="100%" height="340">
      <rect x="60" y="40" width="680" height="260" rx="22" fill="${pal.superficie}" stroke="${pal.primaria}" stroke-width="3"/>
      <text x="400" y="160" text-anchor="middle" fill="${pal.primaria}" font-size="56" font-weight="bold">R$ 7.990 → −R$ 110</text>
      <text x="400" y="230" text-anchor="middle" fill="${pal.acento}" font-size="30">Limite: R$ 16,90 / pedido</text>
    </svg>`;
  }

  return `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="UTF-8"/><style>
  *{box-sizing:border-box;margin:0;padding:0;}
  html,body{width:${w}px;height:${h}px;overflow:hidden;background:${pal.fundo};color:${pal.texto};font-family:"Lato","Noto Sans","DejaVu Sans",sans-serif;}
  #root{position:relative;width:${w}px;height:${h}px;padding:${isVertical ? '110px 72px 340px 72px' : '64px 88px 80px 88px'};display:flex;flex-direction:column;justify-content:space-between;background:radial-gradient(circle at 20% 20%, ${pal.superficie} 0%, ${pal.fundo} 70%);}
  .badge{display:inline-block;align-self:flex-start;border:2px solid ${pal.acento};color:${pal.acento};background:rgba(255,255,255,0.04);border-radius:999px;padding:10px 24px;font-size:${isVertical ? 26 : 22}px;font-weight:800;letter-spacing:0.06em;}
  .title{font-size:${isVertical ? 60 : 62}px;font-weight:900;line-height:1.08;margin-top:20px;}
  .sub{font-size:${isVertical ? 30 : 28}px;color:${pal.suave};margin-top:14px;}
  .panel{background:rgba(0,0,0,0.22);border:2px solid rgba(255,255,255,0.12);border-radius:28px;padding:34px;margin:24px 0;}
  .tela{font-family:"DejaVu Sans Mono",monospace;font-size:${isVertical ? 30 : 30}px;color:${pal.primaria};font-weight:800;text-align:center;margin-top:12px;}
  .foot{display:flex;justify-content:space-between;align-items:center;font-size:${isVertical ? 22 : 20}px;color:${pal.suave};border-top:1px solid rgba(255,255,255,0.12);padding-top:18px;}
  .prog{width:${isVertical ? 260 : 360}px;height:12px;background:rgba(255,255,255,0.1);border-radius:99px;overflow:hidden;}
  .pi{height:100%;width:0%;background:${pal.primaria};}
</style></head>
<body>
<div id="root" data-composition-id="perfil-${perfil.id}" data-width="${w}" data-height="${h}" data-fps="30" data-duration="${durationSec.toFixed(3)}">
  <div class="clip" id="pclip" data-start="0" data-duration="${durationSec.toFixed(3)}" style="height:100%;display:flex;flex-direction:column;justify-content:space-between;">
    <div>
      <div class="badge">${perfil.id.toUpperCase()} • ${perfil.id === 'microdrama' ? 'FICÇÃO ORIGINAL' : 'SIMULAÇÃO / PRÉVIA LOCAL'}</div>
      <div class="title">${esc(titulo)}</div>
      <div class="sub">${esc(perfil.nome)} • Estrutura: ${esc(perfil.estrutura)}</div>
    </div>
    <div class="panel">
      ${diagramSvg}
      <div class="tela">${esc(tela)}</div>
    </div>
    <div style="font-size:${isVertical ? 28 : 26}px;color:${pal.texto};opacity:0.9;line-height:1.35;">${esc(fala)}</div>
    <div class="foot">
      <span>${esc(perfil.regra.slice(0, 96))}</span>
      <div class="prog"><div class="pi" id="pi"></div></div>
    </div>
  </div>
</div>
<script>
(function(){
  var TOTAL=${durationSec.toFixed(4)};
  var cv = document.getElementById('three-canvas');
  function drawEng(t){
    if(!cv) return;
    var ctx = cv.getContext('2d');
    var p = Math.min(1, Math.max(0, t / Math.max(0.1, TOTAL)));
    ctx.clearRect(0, 0, cv.width, cv.height);
    // Grade técnica isométrica determinística (tempo travado por quadro)
    ctx.strokeStyle = 'rgba(249,115,22,0.16)';
    for(var gx=0; gx<800; gx+=40){ ctx.beginPath(); ctx.moveTo(gx,0); ctx.lineTo(gx,340); ctx.stroke(); }
    for(var gy=0; gy<340; gy+=40){ ctx.beginPath(); ctx.moveTo(0,gy); ctx.lineTo(800,gy); ctx.stroke(); }
    // Degrau/fresta
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 260, 800, 80);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(360, 260, 90, 28);
    // Roda menor (esquerda, deslocando até fresta)
    var x1 = 150 + p * 200;
    ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(x1, 226, 34, 0, Math.PI*2); ctx.stroke();
    ctx.fillStyle='#fca5a5'; ctx.font='bold 20px monospace'; ctx.fillText('R = 34 (trava na fresta)', 80, 72);
    // Roda maior (direita, cruza mais suave)
    var x2 = 520 + p * 160;
    ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(x2, 198, 62, 0, Math.PI*2); ctx.stroke();
    ctx.fillStyle='#7dd3fc'; ctx.fillText('R = 62 (ângulo menor)', 460, 72);
    ctx.fillStyle='#f97316'; ctx.font='18px monospace'; ctx.fillText('PROJETO CONCEITUAL 3D / CORTE TÉCNICO (t=' + t.toFixed(2) + 's)', 180, 315);
  }
  function renderAt(t){
    var time=Math.max(0,Math.min(TOTAL,Number(t)||0));
    document.getElementById('pi').style.width=((time/Math.max(0.01,TOTAL))*100).toFixed(2)+'%';
    drawEng(time);
  }
  window.addEventListener('hf-seek', function(e){ renderAt(e && e.detail ? e.detail.time : 0); });
  window.__timelines = window.__timelines || {};
  window.__timelines['perfil-${perfil.id}'] = { duration: function(){ return TOTAL; }, seek: renderAt, pause: function(){ return this; } };
  renderAt(0);
})();
</script>
</body></html>`;
}
