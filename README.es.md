<p align="center">
  <img src="assets/github/banner-v2.png" alt="Estúdio 33 — Sala de Corte" width="100%" />
</p>

<h1 align="center">Estúdio 33 · Sala de Corte (Español)</h1>

<p align="center">
  <strong>Estudio local-first de código abierto para crear vídeos originales (16:9 y 9:16), recortar enlaces autorizados de YouTube al estilo OpusClip, controlar cámaras DOP estilo Higgsfield y permitir que agentes programen escenas en sandbox vía MCP y API v1.</strong>
</p>

<p align="center">
  <a href="./README.md"><strong>English</strong></a> ·
  <a href="./README.pt-BR.md">Português (BR)</a> ·
  <a href="./README.zh-CN.md">中文 (简体)</a> ·
  <a href="./llms.txt">llms.txt</a> ·
  <a href="./docs/MCP_API.md">MCP &amp; API v1</a>
</p>

---

## Demostraciones reales

<p align="center">
  <img src="assets/github/demos/demo-waterfall.gif" alt="Vista previa real H.264 — Cinema Editorial Engine v2" width="88%" />
</p>

<table>
  <tr>
    <td width="50%" align="center"><img src="assets/github/demos/ui-studio.png" width="100%" /><br/><sub><b>Studio 1-Click</b></sub></td>
    <td width="50%" align="center"><img src="assets/github/demos/ui-cinema.png" width="100%" /><br/><sub><b>Cinema 33 · 40 DOP</b></sub></td>
  </tr>
  <tr>
    <td width="50%" align="center"><img src="assets/github/demos/v2-hero.png" width="100%" /><br/><sub><b>metric_hero</b></sub></td>
    <td width="50%" align="center"><img src="assets/github/demos/v2-comparison.png" width="100%" /><br/><sub><b>comparison VS</b></sub></td>
  </tr>
</table>

## Instalación en 1 comando (Windows, macOS, Linux, Docker)

- **Linux / macOS:** `./install.sh` *(añade `--with-openclip` para cortes 9:16 de YouTube)*
- **Windows (PowerShell):** `.\install.ps1` *(añade `-WithOpenClip` para cortes 9:16)*
- **Docker:** `docker compose up --build` *(en `http://127.0.0.1:4317`)*
- **Node universal:** `npm run setup && npm start`

## Primeros pasos (conecta **Open33.tech + Gemini**)

1. Abre **`http://127.0.0.1:4317`** → **Claves & Cuentas**.
2. Conecta **[Open33.tech](https://open33.tech)** — cerebro IA para guiones, títulos CTR, tendencias, **Agent Code Studio** y auditoría visual VL (API en `https://api.open33.tech`; elige cualquier modelo de tu cuenta).
3. Conecta **Gemini API** — voces realistas (`Fenrir`, `Charon`, `Aoede`) e IA de respaldo. *Sin Gemini, la calidad de voz cae al modo básico.*

## Qué incluye
- **Cinema Editorial Engine v2:** 6 layouts profesionales (`metric_hero`, `waterfall` acumulativo, `comparison VS`, `map_flow SVG`, `timeline`, `checklist`).
- **Cinema 33 (alternativa y conector Higgsfield):** 30 presets de cámara DOP, elenco persistente anti-deepfake, Cinema 2.5D CPU gratis, ComfyUI (`Wan 2.2`, `LTX-2`, `LivePortrait`) y `api.higgsfield.ai` BYOK con HMAC `whsec_` y descarga segura.
- **Agent Code Studio + MCP (15 tools) + API v1 (OpenAPI 3.1) + FCPXML/EDL:** escenas offline auditadas con `CSP default-src 'none'` (6 templates incl. `bar_race` y `kpi_ticker`) + rate-limit + exportación para DaVinci Resolve/Final Cut.
- **12 idiomas en la interfaz (incl. IT y Árabe RTL):** `PT-BR`, `PT-PT`, `EN`, `ES`, `中文`, `FR`, `DE`, `日本語`, `한국어`, `हिन्दी`, `IT`, `العربية`.

> Si Estúdio 33 te resulta útil, déjanos una **⭐ Star** en GitHub para apoyar herramientas open-source locales.
