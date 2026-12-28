<p align="center">
  <img src="assets/github/banner-v2.png" alt="Estúdio 33 — Sala de Corte: Local-first AI Video Studio & Auto-Clipper" width="100%" />
</p>

<h1 align="center">Estúdio 33 · Sala de Corte</h1>

<p align="center">
  <strong>Local-first, open-source AI video studio &amp; OpusClip-style 9:16 auto-clipper for YouTube, Shorts, TikTok, and Instagram Reels.</strong><br/>
  Original programmatic videos, live Tech &amp; AI trend discovery, 9 TTS voice engines, MediaPipe face tracking, automated QA, and an AES-256-GCM encrypted key vault — running on <code>127.0.0.1</code> with safe-by-default guardrails.
</p>

<p align="center">
  <a href="./README.pt-BR.md"><strong>Português (Brasil)</strong></a> ·
  <a href="./README.es.md">Español</a> ·
  <a href="./README.zh-CN.md">中文 (简体)</a> ·
  <a href="./llms.txt">llms.txt</a> ·
  <a href="./docs/MCP_API.md">MCP &amp; API v1</a> ·
  <a href="./SECURITY.md">Security</a> ·
  <a href="./ROADMAP.md">Roadmap</a>
</p>

<p align="center">
  <a href="https://github.com/AHAESSEDEVE/studio33/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/AHAESSEDEVE/studio33/actions/workflows/ci.yml/badge.svg" /></a>
  <img alt="Node.js >=22.19 (24 LTS recommended)" src="https://img.shields.io/badge/node-%3E%3D22.19%20%7C%2024%20LTS-2ee59d?style=flat-square&logo=node.js&logoColor=08090b" />
  <img alt="OS Windows macOS Linux Docker" src="https://img.shields.io/badge/OS-Windows%20%7C%20macOS%20%7C%20Linux%20%7C%20Docker-38bdf8?style=flat-square" />
  <img alt="MCP Ready" src="https://img.shields.io/badge/MCP-17%20tools%20(stdio)-e8b85a?style=flat-square" />
  <img alt="12 Languages" src="https://img.shields.io/badge/i18n-12%20languages%20(incl.%20RTL)-cfc9bc?style=flat-square" />
  <img alt="Tests 33 passing" src="https://img.shields.io/badge/tests-33%20unit%2Fint%20%2B%20E2E-2ee59d?style=flat-square" />
  <a href="https://open33.tech"><img alt="Powered by open33.tech" src="https://img.shields.io/badge/AI%20Brain-open33.tech-ff5b37?style=flat-square" /></a>
  <img alt="License MIT (repo code)" src="https://img.shields.io/badge/license-MIT%20(see%20Remotion%20notice)-cfc9bc?style=flat-square" />
</p>

<p align="center">
  <em>If Estúdio 33 saves you editing hours or SaaS fees, consider giving it a ⭐ Star — it helps more creators discover local-first video tooling.</em>
</p>

---

## What is Estúdio 33?

**Estúdio 33** is a **self-hosted, local-first video production & clipping platform** written in **TypeScript (Node 24 + React + Vite)** with a lightweight **Python bridge** for `aionixOS/Openclip` (`MediaPipe` + `FFmpeg` + `libass`). It turns **topics, scripts, or authorized YouTube URLs** into QA-checked `16:9` and `9:16` MP4 videos ready for **YouTube, YouTube Shorts, TikTok, and Instagram Reels** — with zero mandatory SaaS subscription and zero silent uploads.

> Built for creators, indie media teams, and developers who want **full local ownership, reproducible rendering, honest licensing, and strict opt-in cost/publish controls**.

---

## Live Demo &amp; Visual Showcase

<p align="center">
  <img src="assets/github/demos/demo-waterfall.gif" alt="Real H.264 render preview — Cinema Editorial Engine v2 Waterfall Bridge" width="88%" /><br/>
  <sub><em>Actual HyperFrames 1080p30 output rendered locally on CPU — cumulative financial waterfall bridge with lower-third karaoke captions.</em></sub>
</p>

### Interface Showcase (100% Local Dashboard · `127.0.0.1:4317`)

<table>
  <tr>
    <td width="50%" align="center">
      <img src="assets/github/demos/ui-studio.png" alt="Estúdio 33 1-Click Studio Dashboard" width="100%" /><br/>
      <sub><b>1-Click Studio</b> — Open33.tech + Gemini quick start, archetypes &amp; fixed brand watermark</sub>
    </td>
    <td width="50%" align="center">
      <img src="assets/github/demos/ui-cinema.png" alt="Cinema 33 — 30 DOP Camera Presets & Hybrid Engines" width="100%" /><br/>
      <sub><b>Cinema 33</b> — CPU 2.5D, ComfyUI (Wan 2.2 / LTX-2), Higgsfield BYOK &amp; 30 DOP presets</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="assets/github/demos/ui-agent-studio.png" alt="Agent Code Studio — Secure Offline Sandbox" width="100%" /><br/>
      <sub><b>Agent Code Studio</b> — static security gate + <code>CSP default-src 'none'</code> sandbox</sub>
    </td>
    <td width="50%" align="center">
      <img src="assets/github/demos/ui-mcp-api.png" alt="MCP Server & Local REST API v1 Keys" width="100%" /><br/>
      <sub><b>MCP &amp; API v1</b> — 12 stdio tools, OpenAPI 3.1 &amp; SHA-256 hashed <code>est33_</code> keys</sub>
    </td>
  </tr>
</table>

<p align="center">
  <img src="assets/github/demos/ui-openclip.png" alt="OpenClip — YouTube to 9:16 Auto-Clipper" width="90%" /><br/>
  <sub><b>Viral Clips (OpenClip)</b> — Paste an authorized YouTube URL → automatic 9:16 Shorts with MediaPipe tracking or <code>fit_blur_16x9</code> fallback</sub>
</p>

### Cinema Editorial Engine v2 &amp; 9:16 Output Gallery

<table>
  <tr>
    <td width="33%" align="center">
      <img src="assets/github/demos/v2-hero.png" alt="Metric Hero layout" width="100%" /><br/>
      <sub><b>metric_hero</b> — KPI &amp; radial gauge</sub>
    </td>
    <td width="33%" align="center">
      <img src="assets/github/demos/v2-waterfall.png" alt="Cumulative Waterfall layout" width="100%" /><br/>
      <sub><b>waterfall</b> — cumulative bridge</sub>
    </td>
    <td width="33%" align="center">
      <img src="assets/github/demos/v2-timeline.png" alt="Timeline Filmstrip layout" width="100%" /><br/>
      <sub><b>timeline</b> — centered rail progression</sub>
    </td>
  </tr>
  <tr>
    <td width="33%" align="center">
      <img src="assets/github/demos/v2-flow.png" alt="Map Flow SVG Bezier layout" width="100%" /><br/>
      <sub><b>map_flow</b> — SVG bezier flow</sub>
    </td>
    <td width="33%" align="center">
      <img src="assets/github/demos/v2-comparison.png" alt="Comparison VS layout" width="100%" /><br/>
      <sub><b>comparison</b> — dramatic VS split</sub>
    </td>
    <td width="33%" align="center">
      <img src="assets/github/demos/v2-thumbnail.png" alt="Auto-generated YouTube thumbnail" width="100%" /><br/>
      <sub><b>thumbnail</b> — CTR-ready cover</sub>
    </td>
  </tr>
</table>

<p align="center">
  <img src="assets/github/demos/openclip-fitblur.png" alt="OpenClip 9:16 vertical short with fit_blur_16x9 and Lato highlight_yellow captions" width="240" /><br/>
  <sub><b>9:16 Auto-Clip Output</b> — Real <code>fit_blur_16x9</code> fallback + <code>highlight_yellow</code> animated Lato captions (zero third-party watermark)</sub>
</p>

---

## Why Star This?

- **Cinema Editorial Engine v2 (6 broadcast layouts)** — `metric_hero`, true cumulative **`waterfall`** financial bridge, dramatic **`comparison` VS** split, architectural **`map_flow`** bezier SVG, **`timeline`** filmstrip, and **`checklist`** manifesto — with opening title slates, segmented progress bars, and lower-third karaoke captions.
- **Cinema 33 (Higgsfield Alternative + BYOK Connector)** — **40 DOP camera presets**, persistent **`Cast & Elements`** store (with anti-deepfake consent gate), zero-GPU **Cinema 2.5D CPU** engine, **ComfyUI** local/self-hosted adapter (`Wan 2.2`, `LTX-2`, `LivePortrait`), and official **`api.higgsfield.ai` BYOK** client (async `request_id`, HMAC `whsec_`, cost-guarded).
- **Sandboxed Agent Code Studio** — let AI agents **program custom animated HTML/SVG/CSS scenes** (6 procedural templates incl. `bar_race` & `kpi_ticker`) inside a strict offline sandbox (20+ static security rules blocking `fetch`/`eval`/`<base>`/`<foreignObject>`/`@import`/Workers + injected `CSP default-src 'none'`, SHA-256 versioning, Chromium PNG previews).
- **Native MCP Server + Local REST API v1 + NLE & Webhooks** — plug **Claude Code, Cursor, VS Code, Codex, Antigravity, or n8n/Zapier** straight into Estúdio 33 via **`node estudio.mjs mcp`** (17 tools, 2 resources, zero external deps), **`/api/v1/*`** (**OpenAPI 3.1**, rate-limited, `nosniff`, SHA-256 hashed `est33_` Bearer keys), **HMAC-SHA256 signed outbound webhooks** (SSRF-guarded), multi-shot **storyboard batch planner**, and **FCPXML 1.10 / CMX 3600 EDL** export.
- **OpusClip-style 9:16 Auto-Clipper (`OpenClip`)** — automatic **`fit_blur_16x9`** fallback for screen recordings/infographics (zero faces), **MediaPipe dynamic face-tracking (`sendcmd`)**, rolling VTT deduplication, and 12 animated `Lato` caption styles (incl. `editorial_mint`, `clean_mono`, `vermilion_pulse`).
- **9 TTS voice engines under one roof** — commercial studio APIs (`Gemini TTS`, `ElevenLabs v3`, `Cartesia Sonic 3.6`, `OpenAI gpt-4o-mini-tts`, `Fish Audio S1`), free neural online (`Edge Neural` incl. `pt-BR-ThalitaMultilingualNeural`), and 100% offline CPU (`Kokoro-82M`, `Piper`, `eSpeak NG`).
- **Live Tech & AI viral trend radar** — real-time RSS from **Google News AI (24h)**, **Google News Tech BR**, **Tecnoblog**, **Canaltech**, and **Google Trends BR** with Unicode word-boundary filtering, semantic deduplication, and automatic 15-minute refresh.
- **Powered by [open33.tech](https://open33.tech) + Gemini** — designed for peak script, copy, visual QA, and natural voice quality using **Open33.tech API** (OpenAI-compatible `https://api.open33.tech/v1/chat/completions`, Pix in BRL without IOF for Brazilian creators) paired with **Gemini API** (`Fenrir` / `Charon` / `Aoede` studio voices + backup AI).
- **Global cross-platform & 12-language UI (incl. Arabic RTL)** — runs on **Windows, macOS ([Homebrew guide](./docs/MACOS_SETUP.md)), Linux, and Docker** with **12 interface languages** (`PT-BR`, `PT-PT`, `EN`, `ES`, `中文`, `FR`, `DE`, `日本語`, `한국어`, `हिन्दी`, `IT`, `العربية RTL`).

---

## Verified Feature & Architecture Inventory

| Capability | Verified in repo |
|---|---|
| Editorial profiles & sample topics | **8** profiles (`consumo`, `ciencia`, `negocios`, `engenharia`, `economia`, `historia`, `misterios`, `microdrama`), **24** sample topics |
| Blocked reference channels | **16** channels in `config/canais.json` (hard-blocked from download/upload) |
| Visual/retention archetypes | **6** (`Choque & Payoff`, `Dossiê Editorial`, `Infográfico Cinético`, `Investigação & Contraste`, `Engenharia Blueprint`, `Gancho Vertical 9:16`) |
| AI brain routing (opt-in) | `Open33.tech` OpenAI-compatible (`/v1/chat/completions`, text + visual VL QA; choose any model from your account) → `Gemini` → offline local |
| TTS voice engines | **9** (`kokoro`, `piper`, `edge`, `elevenlabs`, `cartesia`, `openai_tts`, `fish_audio`, `gemini_tts`, `espeak`) |
| Audio mastering | 2-pass `loudnorm` (`-14.5 LUFS` default target), 3 clean presets (`natural`, `documentario`, `comercial`) |
| OpenClip 9:16 auto-clipper | `vendor/openclip` bridge + **9** `libass` caption styles + accurate frame cutting + `fit_blur_16x9` fallback + `social_caption_tiktok` / `social_caption_instagram` generation |
| Live viral ideas | **5** RSS feeds locked to Tech & AI by default + auto-refresh every 15 min |
| Publishing integrations | Real HTTP clients: **YouTube** (OAuth 2.0 PKCE, resumable upload, captions, Analytics v2), **TikTok** (Content Posting API v2 chunked upload), **Instagram Reels** (Graph API 3-step) |
| Local API surface | **64** `/api/*` endpoints + `/media/*` HTTP `206` Range streaming |
| Automated tests | **33/33** isolated unit & integration tests (20 suites, loopback HTTP mocks) + **Playwright E2E** suite + `tools/conferir-kit.mjs` |
| Cinema 33 & Agent Studio | **30** DOP camera presets, **Cast & Elements** store, **Higgsfield Cloud BYOK** + **ComfyUI** (`Wan 2.2`/`LTX-2`/`LivePortrait`) + **Cinema 2.5D CPU**, sandboxed **Agent Code Studio** (`CSP default-src 'none'`) |
| MCP & Local REST API v1 | Zero-dep stdio **MCP** server (**12** tools, **2** resources) + **`/api/v1/*`** (**OpenAPI 3.1**, SHA-256 hashed `est33_` Bearer keys) |
| Built-in brand watermark | Fixed, non-editable **`open33.tech`** pre-roll watermark card in UI (`POST /api/config` strips watermark override keys) — optional in `config/padrao.json` (`false` on fresh clones) |

---

## Architecture

<p align="center">
  <img src="assets/github/architecture.svg" alt="Estúdio 33 local-first architecture diagram" width="100%" />
</p>

---

## Honest Comparison vs Alternatives

| Tool | Local-First | Original Video Generation | YouTube → 9:16 Auto-Clipper | Multi-Engine TTS (incl. Offline) | Live Tech & AI Trend Feed | Built-in Vault + Safe Defaults |
|---|:---:|:---:|:---:|:---:|:---:|:---:|
| **Estúdio 33** | Yes (`127.0.0.1`) | Yes (`HyperFrames` / `Remotion`) | Yes (`OpenClip` + `fit_blur_16x9`) | **9 engines** (API + free + offline) | Yes (5 RSS feeds) | Yes (`AES-256-GCM`, `dry_run`, `R$ 0`) |
| **OpusClip** | No (cloud SaaS) | No | Yes (paid credits) | N/A | No | Cloud account |
| **MoneyPrinterTurbo** | Yes | Stock B-roll + TTS | No | Limited | No | Basic env file |
| **ShortGPT** | Partial | Script + stock clips | Partial | Few providers | No | Basic env file |
| **aionixOS/Openclip** | Yes | No | Yes (standalone) | N/A | No | Local SQLite |
| **CapCut** | Desktop/Cloud | Manual editor | Semi-auto (pro tier) | Built-in | No | Proprietary |

*Note: This repository is a **production engine & control plane**, not a guaranteed-monetization or "one-click profit" tool. Always verify factual claims, copyright permissions, and platform policies (YouTube, TikTok, Instagram) before publishing.*

---

## Quick Start

### Prerequisites
- **Node.js `>= 22.19`** (**Node 24 LTS recommended** — required for built-in `node:sqlite`)
- **FFmpeg & ffprobe** on `PATH` (with `libass` / `sendcmd` support for captions & dynamic zoom)
- **Python 3.12+** (optional — only needed for offline TTS or the `OpenClip` 9:16 auto-clipper)
- **Chromium / Playwright Chrome** (optional — discovered automatically via `ESTUDIO_CHROME_PATH`, `$HOME/.cache/ms-playwright/`, or system Chrome)

### 1. One-Command Install (Any OS)

**Linux / macOS:**
```bash
git clone https://github.com/AHAESSEDEVE/studio33.git
cd studio33
./install.sh                  # add --with-openclip for 9:16 YouTube auto-clipping
```

**Windows (PowerShell):**
```powershell
git clone https://github.com/AHAESSEDEVE/studio33.git
cd studio33
.\install.ps1                 # add -WithOpenClip for 9:16 YouTube auto-clipping
```

**Docker (any OS with Docker):**
```bash
docker compose up --build     # binds strictly to 127.0.0.1:4317
```

**Manual / Cross-Platform Node:**
```bash
npm run setup                 # checks Node/FFmpeg/storage, runs npm ci, builds UI & doctor
```

### 2. Launch the local dashboard (Windows, macOS, or Linux)
```bash
npm start          # cross-platform launcher (node estudio.mjs painel)
# or:
./estudio painel   # Linux / macOS
estudio.cmd painel # Windows CMD / PowerShell
```
Open **`http://127.0.0.1:4317`** (strictly loopback — never exposed to `0.0.0.0`).

### 3. Essential 2-Key Setup (Recommended for Best Quality)
Click **`Keys & Accounts`** in the left sidebar and add **BOTH** keys to unlock full quality (stored locally in your `AES-256-GCM` vault):
1. **[Open33.tech](https://open33.tech)** (`OPEN33_API_KEY`) — **Default AI Brain** (OpenAI-compatible API at `https://api.open33.tech`; pick any model in your account via **List models**). Powers smart scripts, CTR copywriting, Tech & AI trend curation, **Agent Code Studio**, and **visual VL QA** of thumbnails & frames. *(Supports BRL via Pix with zero IOF!)*
2. **Gemini API** (`GEMINI_API_KEY`) — **Studio Voices + Backup AI**. Unlocks realistic **`Fenrir`, `Charon`, and `Aoede`** voices and serves as backup script/copy AI. **Without Gemini, narration & AI fallback drop to basic offline quality.**

*Optional add-ons:* `Higgsfield Cloud` (`HF_API_KEY_ID` + `HF_API_KEY_SECRET`), local `ComfyUI` (`Wan 2.2` / `LTX-2` / `LivePortrait`), extra TTS engines (`ElevenLabs`, `Cartesia`, `OpenAI TTS`, `Fish Audio`), and publishing accounts (`YouTube OAuth 2.0`, `TikTok`, `Instagram Reels`).

### 4. Connect MCP (Claude Code · Cursor · VS Code · Antigravity)
See [`docs/MCP_API.md`](./docs/MCP_API.md) and live OpenAPI spec at `http://127.0.0.1:4317/api/v1/openapi.json`:
```json
{
  "mcpServers": {
    "estudio33": {
      "command": "node",
      "args": ["/absolute/path/to/EstudioVideo/estudio.mjs", "mcp"]
    }
  }
}
```

### 4. Optional: Enable OpenClip (YouTube → 9:16 Shorts)
```bash
mkdir -p vendor
git clone --depth 1 https://github.com/aionixOS/Openclip.git vendor/openclip
python3.12 -m venv vendor/openclip/.venv
vendor/openclip/.venv/bin/pip install mediapipe pillow numpy httpx tenacity pydantic \
  youtube-transcript-api fastapi uvicorn aiosqlite python-multipart websockets \
  python-dotenv cryptography yt-dlp
./estudio openclip-status
```

### 5. Run checks & isolated tests
```bash
npm run build:ts            # TypeScript strict check
npm run build:web           # Vite React production build
node tools/conferir-kit.mjs # Verify base kit integrity
npm test                    # 33 isolated tests (never touches dados/ or vault!)
npm run test:e2e            # Isolated Playwright E2E check
```

### Useful CLI Commands
```bash
./estudio doctor                                              # Check environment & binaries
./estudio virais --quantidade 8                               # Live Tech & AI RSS trends
./estudio criar --tema "Why 20% discounts cut profit" --perfil negocios
./estudio longo --tema "AI economics explained" --duracao completo
./estudio clipes --episodio loja-001 --quantidade 3 --estilo highlight_yellow
./estudio clipes --url "https://youtu.be/<ID>" --autorizo     # Authorized YouTube → 9:16
./estudio vl-qa --episodio <id>                               # Visual VL QA check
./estudio disco                                               # Storage free space & cache summary
```

---

## Frequently Asked Questions (FAQ)

**Is Estúdio 33 a free, open-source alternative to OpusClip?**
Yes for the clipping workflow: when paired with `aionixOS/Openclip` (`vendor/openclip`), Estúdio 33 downloads authorized YouTube videos via `yt-dlp`, extracts captions (`youtube-transcript-api` + rolling VTT deduplication), detects speakers/faces with MediaPipe (falling back to `fit_blur_16x9` for screen recordings/infographics), and burns animated 9:16 captions locally on CPU with no watermarks added by OpenClip and no per-minute credit fees.

**Does it require a powerful NVIDIA GPU?**
No. All video rendering (`HyperFrames`/`Remotion`/`FFmpeg`), MediaPipe face detection (`XNNPACK`), `Kokoro`/`Piper` offline TTS, and `libass` caption burning run on CPU (tested on modest hardware with a 2 GB GT 1030). Heavy PyTorch/Whisper dependencies are intentionally excluded from the default setup.

**Can it run completely offline?**
Yes. Script generation (deterministic reconciled templates), copywriting heuristics, `Kokoro-82M`/`Piper`/`eSpeak NG` voices, `HyperFrames`/`FFmpeg` rendering, QA checks, and local `OpenClip` clipping work offline without external API keys. External AI, TTS, RSS trends, and social uploads are opt-in.

**Does Open33.tech generate voice narration?**
No. It is a vision-language (text + image → text) model used for scripts, copywriting, viral curation, and visual QA of thumbnails/contact sheets. For audio narration, Estúdio 33 uses `Gemini TTS`, `ElevenLabs`, `Cartesia`, `OpenAI TTS`, `Fish Audio`, `Edge Neural`, `Kokoro`, `Piper`, or `eSpeak NG`.

**Is it safe to run locally with real API keys?**
Yes — the dashboard binds strictly to `127.0.0.1`, validates exact `Origin`/`Host`, requires a per-session CSRF token (`X-Estudio-Token`) on mutating routes, stores secrets in an `AES-256-GCM` encrypted file (`0600`) or OS keyring, redacts tokens in logs/errors, blocks HTTP 302 SSRF redirects in RSS fetches, and defaults to `dry_run` + `paid_budget_brl: 0`. Test suites run in isolated temp directories (`tests/run-isolated.mjs`) so they never overwrite your real vault.

**How does licensing work with Remotion?**
This repository's own source code is **MIT licensed** ([`LICENSE`](./LICENSE)). However, optional `remotion` / `@remotion/*` dependencies use the **Remotion License** (free for individuals and companies with up to 3 people; larger organizations require a commercial license from Remotion). Review [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md) and [remotion.dev/license](https://www.remotion.dev/license) before commercial deployment.

---

## Security & Responsible Use

- Never commit `dados/`, `saidas/`, `.env`, `vault.enc.json`, or `.vault.key` (all blocked in `.gitignore`).
- Only clip/download YouTube videos you own, have permission to edit, or hold a valid license for — the UI requires explicit rights confirmation before invoking `yt-dlp`, and the 16 editorial reference channels in `config/canais.json` are hard-blocked.
- See [`SECURITY.md`](./SECURITY.md) to report vulnerabilities privately.

---

## Contributing

Contributions are welcome! Check [`CONTRIBUTING.md`](./CONTRIBUTING.md), [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md), and [`ROADMAP.md`](./ROADMAP.md) for **good first issues** (new TTS adapters, macOS/Windows scripts, caption themes, unit tests, and i18n).

<p align="center">
  If Estúdio 33 helped you build faster locally, consider leaving a ⭐ on GitHub!
</p>
