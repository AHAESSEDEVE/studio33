<p align="center">
  <img src="assets/github/hero-banner.svg" alt="Estúdio 33 — Sala de Corte" width="100%" />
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

## O que é o Estúdio 33?

Um painel **100% local** (`http://127.0.0.1:4317`) feito em **TypeScript (Node 24 + React + Vite)** com ponte Python para **`aionixOS/Openclip`** (`MediaPipe` + `FFmpeg` + `libass`).

- **Cinema Editorial Engine v2 (6 layouts)** — `metric_hero`, ponte cumulativa **`waterfall`**, comparativo **`VS`**, fluxo **`map_flow` SVG**, **`timeline`** e **`checklist`**, com *title slate* e legendas *lower-third* karaokê.
- **Cinema 33 (alternativa & conector Higgsfield)** — **30 presets de câmera DOP**, **Elenco persistente (`Cast`)** anti-deepfake, motor **Cinema 2.5D CPU (R\$ 0)**, adaptador **ComfyUI** (`Wan 2.2`, `LTX-2`, `LivePortrait`) e cliente oficial **`api.higgsfield.ai` BYOK**.
- **Agent Code Studio + MCP Server + API v1** — agentes programam cenas animadas em **sandbox offline com CSP estrito (`default-src 'none'`)**, servidor **`stdio` MCP (`12 tools`)** para Claude Code/Cursor/Antigravity e API REST **`/api/v1/*`** com **OpenAPI 3.1** e chaves `est33_` em hash SHA-256.
- **Cortar YouTube → Shorts/Reels/TikTok 9:16 automático (`OpenClip`)** — legenda automática sem duplicar, tracking facial MediaPipe ou **`fit_blur_16x9`** para vídeos sem rosto, 9 estilos `Lato`.
- **9 motores de voz + Radar ao vivo de Tecnologia & IA** — 5 feeds RSS filtrados a cada 15 min, `dry_run`, loopback `127.0.0.1` e cofre `AES-256-GCM`.
- **10 idiomas & instalação em 1 comando** — `PT-BR`, `PT-PT`, `EN`, `ES`, `中文`, `FR`, `DE`, `日本語`, `한국어` e `हिन्दी`, rodando em **Windows, macOS, Linux e Docker**.

## Instalação fácil em qualquer sistema

- **Linux / macOS:** `./install.sh` *(opcional: `./install.sh --with-openclip`)*
- **Windows (PowerShell):** `.\install.ps1` *(opcional: `.\install.ps1 -WithOpenClip`)*
- **Docker:** `docker compose up --build` *(exposto só em `127.0.0.1:4317`)*
- **Cross-platform Node:** `npm run setup && npm start`

## Primeiros passos (2 chaves essenciais para máxima qualidade)

Abra **`http://127.0.0.1:4317`** → clique em **`Chaves & Contas`** e conecte **as duas chaves**:
1. **[Open33.tech API](https://api.open33.tech)** (`OPEN33_API_KEY`) — **cérebro IA padrão** (compatível com OpenAI; escolha qualquer modelo disponível na sua conta via **Listar modelos**): roteiros, copy CTR, curadoria viral, **Agent Code Studio** e **auditoria visual VL** *(pague em R\$ no Pix sem IOF!)*.
2. **Gemini API** (`GEMINI_API_KEY`) — **vozes realistas (`Fenrir`, `Charon`, `Aoede`) + IA reserva**. Sem a Gemini, a plataforma perde suas melhores vozes naturais e cai para o desempenho básico.

> Se o projeto ajudou você, deixe uma **⭐ Star** no GitHub para apoiar o Estúdio 33 e a comunidade open-source!

## Testes & Licença

```bash
npm run build:ts && npm run build:web
node tools/conferir-kit.mjs
npm test       # 29 testes isolados (não tocam em dados/ nem no cofre!)
npm run test:e2e
```

Código próprio sob licença **MIT** ([LICENSE](./LICENSE)). Dependências opcionais como **Remotion** seguem a licença própria da Remotion (grátis para indivíduos e equipes de até 3 pessoas; empresas maiores precisam de licença comercial). Consulte o [README em inglês](./README.md) para matriz comparativa, FAQ e detalhes técnicos completos.
