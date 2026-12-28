# Estúdio 33 — MCP Server & Public Local API v1

Estúdio 33 exposes **both** a dependency-free **Model Context Protocol (MCP)** stdio server and a **versioned local REST API (`/api/v1/*`)** with OpenAPI 3.1 schema and SHA-256 hashed scoped Bearer keys.

## 1. MCP Server (`estudio33-mcp`)

Compatible with **Claude Code**, **Cursor**, **VS Code**, **Codex**, and **Antigravity**.

```json
{
  "mcpServers": {
    "estudio33": {
      "command": "node",
      "args": ["/path/to/EstudioVideo/estudio.mjs", "mcp"]
    }
  }
}
```

### Tools exposed (17)
- `studio_status` — disk free space, active AI engine, Cinema 33 engines, counts
- `studio_list_camera_presets` — 40 DOP camera presets (lens, aperture, curves)
- `studio_list_cast` / `studio_save_cast` — persistent character/location/prop personas (anti-deepfake consent enforced)
- `studio_estimate_shot` — cost estimator across `cinema_25d_cpu`, `comfyui_local`, `higgsfield_cloud`
- `studio_plan_storyboard` — multi-shot storyboard planner with preset diversity, costs, and FCPXML/EDL export
- `studio_list_webhooks` — configured outbound automation webhooks (masked secret hints only)
- `studio_create_agent_scene` — create/generate a sandboxed offline HTML/SVG/CSS HyperFrames scene (static security gate + strict CSP)
- `studio_list_agent_scenes` / `studio_audit_agent_scene` / `studio_render_agent_scene`
- `studio_list_caption_styles` — 12 animated Lato/libass caption themes
- `studio_export_timeline` — export local episode to FCPXML 1.10 or CMX 3600 EDL
- `studio_list_episodes`, `studio_get_trends`, `studio_generate_copy`, `studio_suggest_clips`

## 2. Local REST API v1 (`http://127.0.0.1:4317/api/v1/*`)

- **OpenAPI 3.1 spec:** `GET /api/v1/openapi.json`
- **Authentication:** `Authorization: Bearer est33_...` (minted & revoked inside the UI under **Cinema & Agents → MCP & API v1**)
- **Security:** SHA-256 key hashing, `timingSafeEqual`, scoped permissions (`read`, `scenes:write`, `cinema:write`, `generate:write`), strict loopback binding, zero exposure of vault credentials. Agents cannot create or revoke API keys.

### Endpoints
| Method | Path | Scope | Purpose |
|---|---|---|---|
| `GET` | `/api/v1/health` | public (loopback) | Health & counts |
| `GET` | `/api/v1/openapi.json` | public (loopback) | OpenAPI 3.1 schema |
| `GET` | `/api/v1/cinema/status` | `read` | Dual-engine status (`cpu`, `comfyui`, `higgsfield`) |
| `GET` | `/api/v1/cinema/presets` | `read` | 40 DOP camera presets |
| `POST` | `/api/v1/cinema/estimate` | `read` | Cost estimate per shot |
| `POST` | `/api/v1/cinema/storyboard` | `read` | Multi-shot storyboard plan + FCPXML/EDL |
| `GET/POST/DELETE` | `/api/v1/webhooks` | UI CSRF only | Outbound HMAC-SHA256 automation webhooks |
| `POST` | `/api/v1/webhooks/test` | UI CSRF only | Signed `test.ping` verification |
| `GET` | `/api/v1/cinema/cast` | `read` | Persistent cast/elements list |
| `POST` | `/api/v1/cinema/cast` | `cinema:write` | Save persona/element |
| `GET` | `/api/v1/scenes` | `read` | List sandboxed agent scenes |
| `POST` | `/api/v1/scenes/audit` | `read` | Static security audit |
| `POST` | `/api/v1/scenes` | `scenes:write` | Save audited custom HTML scene |
| `POST` | `/api/v1/scenes/generate` | `scenes:write` | Procedural or AI-coded scene |
| `POST` | `/api/v1/scenes/preview` | `scenes:write` | Render Chromium preview PNG |
| `POST` | `/api/v1/scenes/render` | `scenes:write` | Render H.264 MP4 via HyperFrames |
| `GET` | `/api/v1/openclip/styles` | `read` | 12 animated OpenClip 9:16 caption themes |
| `GET` | `/api/v1/episodes` | `read` | Episodes list |
| `POST` | `/api/v1/episodes/export` | `read` | Export episode timeline (`fcpxml` / `edl`) |
| `GET` | `/api/v1/trends` | `read` | Live Tech & AI trends |
| `POST` | `/api/v1/copy` | `read` | CTR titles & SEO copy |
