# ESTADO.md — Estúdio 33 (v13 — Checkup Sênior + Open33.tech API como IA Padrão)

## Caminho do Projeto
`.` (raiz do repositório — todos os dados privados ficam em `dados/` e `saidas/`, ignorados pelo Git)

## Etapa Atual
**Concluído (v13): Auditoria completa de segurança, bugs e alucinações + integração completa da API `open33.tech` como cérebro padrão de IA (roteiros longos, curtos, copywriting CTR, curadoria viral e auditoria visual VL).**

## Itens Verificáveis (v13)
- [x] **Open33.tech API como IA padrão (`src/core/open33.ts`, `src/core/ai-brain.ts`):**
  - Chave no cofre `AES-256-GCM` (`OPEN33_API_KEY`), `base_url` HTTPS obrigatório (`https://api.open33.tech`), `redirect: 'error'`, reserva transacional de orçamento e redação de segredos.
  - Endpoints: `POST /api/ai/open33/key`, `POST /api/ai/open33/testar`, `GET /api/ai/open33/modelos`, `POST /api/ai/vl-qa` (envia `contato.jpg` + `capas/capa-1.jpg` para auditoria visual real!).
  - CLI: `./estudio vl-qa --episodio <id>`.
  - Fallback inteligente: `open33` → `gemini` → motor local.
  - Limite honesto: modelo VL (texto + imagem) não gera áudio TTS; para voz o estúdio continua usando **`gemini_tts / Fenrir`** (escolha ativa do operador), **ElevenLabs v3**, **Cartesia Sonic 3.6**, **OpenAI GPT-4o-mini-TTS**, **Fish Audio S1** ou **Edge Neural `pt-BR-ThalitaMultilingualNeural`**.
- [x] **Bugs & Alucinações corrigidos:**
  - `src/core/retention.ts`: `cleanShort()` corrigido para cortar somente em limite de palavra e remover preposições finais soltas (eliminou `"de uma lo…"`).
  - `web/src/App.tsx`: removido KPI hardcoded `R$ 0,00` (agora soma `total_externo_realizado_centavos` real); restauradas tabelas de **Canais Conectados**, **Histórico de Envios**, **Histórico de Métricas** + botão **Sincronizar YouTube Analytics**.
  - `web/src/components/EpisodesView.tsx`: adicionados botões **Refinar com IA** (Copy) e **Auditoria Visual IA (VL)** (QA Técnico).
  - `assets/bumpers/`: removidos 4 bumpers antigos v1/v2 obsoletos (~21 MB liberados no SSD).
- [x] **Hardening de Segurança:**
  - `src/server/index.ts`: headers **`Content-Security-Policy`**, **`X-Frame-Options: DENY`**, **`Referrer-Policy: no-referrer`**, **`Permissions-Policy`** em HTML; `Cache-Control: no-store` em `/api/*`.
  - `src/core/trends.ts`: `redirect: 'manual'` + allowlist estrita de hosts (`trends.google.com`, `news.google.com`) bloqueando SSRF por HTTP 302.
  - `src/core/crypto.ts`: `redactSecrets()` ampliado (`GOCSPX-`, `EAAG`, `act.`, `o33_`/`o33-`, `x-goog-api-key`, `Bearer`).
  - `src/render/templates/archetype-html.ts`: `esc()` agora escapa `"`, `'`, `<`, `>`, `&`.
- [x] **Testes verificados:** `npm run build:ts` OK · `npm run build:web` OK (209 ms) · `node tools/conferir-kit.mjs` OK · `./estudio testar` **27/27 passaram** · `tests/e2e-playwright.mjs` **OK** (incluindo headers de segurança e card `Open33.tech`).
