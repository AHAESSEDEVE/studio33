# Security Policy

## Safe-by-Default Posture
Estúdio 33 is designed to run locally on **`127.0.0.1`** with strict opt-in defaults:
- `mode: "dry_run"`, `privacy: "private"`, `auto_publish: false`
- `paid_budget_brl: 0`, `allow_external_ai: false`, `network_media_import: false`
- Exact `Host`/`Origin` enforcement + per-session CSRF token (`X-Estudio-Token`)
- `Content-Security-Policy`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `Cache-Control: no-store` on `/api/*`
- `AES-256-GCM` encrypted local vault (`dados/vault.enc.json`, `0600`) or OS keyring (`secret-tool`), with secret redaction in logs/errors
- `redirect: 'manual'` + strict host allowlist on RSS feeds (blocks HTTP 302 SSRF)
- `resolveInside()` path containment on `/media/*` and OpenClip outputs
- `tests/run-isolated.mjs` isolates `dados/` and `saidas/` so tests never touch your real vault

## Reporting a Vulnerability
Please **do not** open a public GitHub issue for security vulnerabilities, credential leaks, SSRF, path traversal, or command injection.

Instead, report privately via **GitHub Security Advisories** ("Report a vulnerability" in the repository Security tab). Include:
1. Affected file/endpoint and minimal reproduction steps.
2. Expected vs actual behavior and potential impact.
3. Suggested fix (if available).

We aim to acknowledge reports within 72 hours and coordinate a fix before public disclosure.

## Supported Versions
Only the latest `main` branch receives security fixes. Always keep `yt-dlp`, `ffmpeg`, `Node.js 24 LTS`, and dependencies up to date.
