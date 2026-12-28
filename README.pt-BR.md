<p align="center">
  <img src="assets/github/banner-v2.png" alt="Estúdio 33 — Sala de Corte" width="100%" />
</p>

<h1 align="center">Estúdio 33 · Sala de Corte (PT-BR)</h1>

<p align="center">
  <strong>Estúdio local-first e open-source para criar vídeos originais (16:9 e 9:16), cortar links autorizados do YouTube estilo OpusClip e descobrir pautas virais de Tecnologia &amp; IA em tempo real.</strong>
</p>

<p align="center">
  <a href="./README.md"><strong>English</strong></a> ·
  <a href="./README.es.md">Español</a> ·
  <a href="./README.zh-CN.md">中文 (简体)</a> ·
  <a href="./llms.txt">llms.txt</a> ·
  <a href="./docs/MCP_API.md">MCP &amp; API v1</a> ·
  <a href="./SECURITY.md">Segurança</a> ·
  <a href="./ROADMAP.md">Roadmap</a>
</p>

---

<p align="center">
  <a href="https://github.com/AHAESSEDEVE/studio33/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/AHAESSEDEVE/studio33/actions/workflows/ci.yml/badge.svg" /></a>
  <a href="https://open33.tech"><img alt="Powered by open33.tech" src="https://img.shields.io/badge/AI%20Brain-open33.tech-ff5b37?style=flat-square" /></a>
  <img alt="12 idiomas" src="https://img.shields.io/badge/i18n-12%20idiomas%20(RTL)-cfc9bc?style=flat-square" />
</p>

## Demonstrações reais

<p align="center">
  <img src="assets/github/demos/demo-waterfall.gif" alt="Preview real em H.264 — ponte cumulativa waterfall" width="88%" /><br/>
  <sub><em>Render real 1080p30 local em CPU via HyperFrames — gráfico waterfall cumulativo com legenda karaokê lower-third.</em></sub>
</p>

<table>
  <tr>
    <td width="50%" align="center"><img src="assets/github/demos/ui-studio.png" width="100%" /><br/><sub><b>Estúdio 1-Click</b> — Open33.tech + Gemini &amp; marca d'água fixa</sub></td>
    <td width="50%" align="center"><img src="assets/github/demos/ui-cinema.png" width="100%" /><br/><sub><b>Cinema 33</b> — 30 presets DOP &amp; motores híbridos</sub></td>
  </tr>
  <tr>
    <td width="50%" align="center"><img src="assets/github/demos/ui-agent-studio.png" width="100%" /><br/><sub><b>Agent Code Studio</b> — sandbox offline com CSP estrito</sub></td>
    <td width="50%" align="center"><img src="assets/github/demos/ui-mcp-api.png" width="100%" /><br/><sub><b>MCP &amp; API v1</b> — 12 tools stdio &amp; OpenAPI 3.1</sub></td>
  </tr>
</table>

<table>
  <tr>
    <td width="33%" align="center"><img src="assets/github/demos/v2-hero.png" width="100%" /><br/><sub><b>metric_hero</b></sub></td>
    <td width="33%" align="center"><img src="assets/github/demos/v2-waterfall.png" width="100%" /><br/><sub><b>waterfall</b></sub></td>
    <td width="33%" align="center"><img src="assets/github/demos/v2-timeline.png" width="100%" /><br/><sub><b>timeline</b></sub></td>
  </tr>
  <tr>
    <td width="33%" align="center"><img src="assets/github/demos/v2-flow.png" width="100%" /><br/><sub><b>map_flow</b></sub></td>
    <td width="33%" align="center"><img src="assets/github/demos/v2-comparison.png" width="100%" /><br/><sub><b>comparison VS</b></sub></td>
    <td width="33%" align="center"><img src="assets/github/demos/v2-thumbnail.png" width="100%" /><br/><sub><b>thumbnail</b></sub></td>
  </tr>
</table>

<p align="center">
  <img src="assets/github/demos/openclip-fitblur.png" alt="Short 9:16 real do OpenClip com fit_blur_16x9 e legenda highlight_yellow" width="230" /><br/>
  <sub><b>OpenClip 9:16</b> — fallback real <code>fit_blur_16x9</code> + legenda animada <code>highlight_yellow</code></sub>
</p>

## O que é o Estúdio 33?

Um painel **100% local** (`http://127.0.0.1:4317`) feito em **TypeScript (Node 24 + React + Vite)** com ponte Python para **`aionixOS/Openclip`** (`MediaPipe` + `FFmpeg` + `libass`).

- **Cinema Editorial Engine v2 (6 layouts)** — `metric_hero`, ponte cumulativa **`waterfall`**, comparativo **`VS`**, fluxo **`map_flow` SVG**, **`timeline`** e **`checklist`**, com *title slate* e legendas *lower-third* karaokê.
- **Cinema 33 (alternativa & conector Higgsfield)** — **40 presets de câmera DOP**, **Elenco persistente (`Cast`)** anti-deepfake, motor **Cinema 2.5D CPU (R\$ 0)**, adaptador **ComfyUI** (`Wan 2.2`, `LTX-2`, `LivePortrait`) e cliente oficial **`api.higgsfield.ai` BYOK**.
- **Agent Code Studio + MCP Server + API v1 + Webhooks + Export NLE** — agentes programam cenas animadas (6 templates incl. `bar_race` e `kpi_ticker`) em **sandbox offline com CSP estrito (`default-src 'none'`)**, servidor **`stdio` MCP (`17 tools`)**, API REST **`/api/v1/*`** (**OpenAPI 3.1**, rate-limit e chaves `est33_` SHA-256), **webhooks HMAC-SHA256** (n8n/Zapier/Slack com guarda SSRF), **storyboard multi-shot** e exportação **FCPXML 1.10 / CMX 3600 EDL**.
- **Cortar YouTube → Shorts/Reels/TikTok 9:16 automático (`OpenClip`)** — legenda automática sem duplicar, tracking facial MediaPipe ou **`fit_blur_16x9`** para vídeos sem rosto, 12 estilos `Lato` (incl. `editorial_mint`, `clean_mono`, `vermilion_pulse`).
- **9 motores de voz + Radar ao vivo de Tecnologia & IA** — 5 feeds RSS filtrados a cada 15 min, `dry_run`, loopback `127.0.0.1` e cofre `AES-256-GCM`.
- **12 idiomas (incl. Árabe RTL) & instalação em 1 comando** — `PT-BR`, `PT-PT`, `EN`, `ES`, `中文`, `FR`, `DE`, `日本語`, `한국어`, `हिन्दी`, `IT` e `العربية`, rodando em **Windows, macOS ([guia Homebrew](./docs/MACOS_SETUP.md)), Linux e Docker**.

## Instalação fácil em qualquer sistema

- **Linux / macOS:** `./install.sh` *(opcional: `./install.sh --with-openclip`)*
- **Windows (PowerShell):** `.\install.ps1` *(opcional: `.\install.ps1 -WithOpenClip`)*
- **Docker:** `docker compose up --build` *(exposto só em `127.0.0.1:4317`)*
- **Cross-platform Node:** `npm run setup && npm start`

## Primeiros passos (2 chaves essenciais para máxima qualidade)

Abra **`http://127.0.0.1:4317`** → clique em **`Chaves & Contas`** e conecte **as duas chaves**:
1. **[Open33.tech](https://open33.tech)** (`OPEN33_API_KEY`) — **cérebro IA padrão** (API compatível com OpenAI em `https://api.open33.tech`; escolha qualquer modelo disponível na sua conta via **Listar modelos**): roteiros, copy CTR, curadoria viral, **Agent Code Studio** e **auditoria visual VL** *(pague em R\$ no Pix sem IOF!)*.
2. **Gemini API** (`GEMINI_API_KEY`) — **vozes realistas (`Fenrir`, `Charon`, `Aoede`) + IA reserva**. Sem a Gemini, a plataforma perde suas melhores vozes naturais e cai para o desempenho básico.

> Se o projeto ajudou você, deixe uma **⭐ Star** no GitHub para apoiar o Estúdio 33 e a comunidade open-source!

## Testes & Licença

```bash
npm run build:ts && npm run build:web
node tools/conferir-kit.mjs
npm test       # 33 testes isolados (não tocam em dados/ nem no cofre!)
npm run test:e2e
```

Código próprio sob licença **MIT** ([LICENSE](./LICENSE)). Dependências opcionais como **Remotion** seguem sua própria licença (veja [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)): grátis para indivíduos e equipes de até 3 pessoas; empresas maiores precisam de licença comercial. Consulte o [README em inglês](./README.md) para matriz comparativa, FAQ e detalhes técnicos completos.
