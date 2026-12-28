# Contributing to Estúdio 33

Thanks for helping make local-first video creation and clipping better for everyone!

## Development Setup
1. Fork and clone the repository.
2. Install dependencies on **Node.js >= 22.19 (24 LTS recommended)**:
   ```bash
   npm ci
   npm run build:web
   ```
3. Run the full local verification suite before opening a PR:
   ```bash
   npm run build:ts
   npm run build:web
   node tools/conferir-kit.mjs
   npm test
   npm run test:e2e
   python3 -m py_compile tools/openclip_bridge.py
   ```
   > **Note:** Always run tests via `npm test` / `npm run test:e2e` (never bypass `tests/run-isolated.mjs`).

## Pull Request Rules
- Keep changes focused, typed strictly (`strict: true`), and covered by tests where applicable.
- **Zero secrets or personal paths**: never hardcode user home directories, external mount paths, API keys, tokens, or real channel IDs.
- **Preserve original base kit files**: `config/padrao.json`, `config/perfis.json`, `config/canais.json`, `exemplos/loja-001.json`, and `tools/conferir-kit.mjs`.
- **Be honest about capabilities & licenses**: never claim unverified features, guaranteed revenue, or commercial rights for third-party content.
- **Security first**: use `execFile` (never shell strings), `resolveInside()` for user paths, `redirect: 'manual'` or allowlists for outbound fetches, and `redactSecrets()` on error messages.

## Good First Issues
- Add a macOS/Windows PowerShell launcher mirroring `./estudio`
- Add new `libass` animated caption presets in `tools/openclip_bridge.py` / `src/core/openclip.ts`
- Add English/Spanish UI translation files (`i18n`)
- Add a new opt-in TTS provider adapter with a loopback HTTP mock test in `tests/unit-and-integration.test.ts`
- Add unit tests for `src/core/copywriting.ts` edge cases and `src/render/templates/archetype-html.ts`
