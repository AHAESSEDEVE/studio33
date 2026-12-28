<p align="center">
  <img src="assets/github/banner-v2.png" alt="Estúdio 33 — Sala de Corte" width="100%" />
</p>

<h1 align="center">Estúdio 33 · 剪辑工坊（简体中文）</h1>

<p align="center">
  <strong>开源、本地优先（Local-First）的 AI 视频工坊与 OpusClip 风格 9:16 自动切片工具：内置 Higgsfield 替代方案与官方 API 接入、安全沙箱智能体代码工坊、原生 MCP 服务与 REST API v1。</strong>
</p>

<p align="center">
  <a href="./README.md"><strong>English</strong></a> ·
  <a href="./README.pt-BR.md">Português (BR)</a> ·
  <a href="./README.es.md">Español</a> ·
  <a href="./llms.txt">llms.txt</a> ·
  <a href="./docs/MCP_API.md">MCP &amp; API v1</a>
</p>

---

## 实机演示与渲染样张

<p align="center">
  <img src="assets/github/demos/demo-waterfall.gif" alt="H.264 实机渲染预览 — Cinema Editorial Engine v2 瀑布图" width="88%" />
</p>

<table>
  <tr>
    <td width="50%" align="center"><img src="assets/github/demos/ui-studio.png" width="100%" /><br/><sub><b>一键工坊 (Studio 1-Click)</b></sub></td>
    <td width="50%" align="center"><img src="assets/github/demos/ui-cinema.png" width="100%" /><br/><sub><b>Cinema 33 · 30 运镜预设</b></sub></td>
  </tr>
  <tr>
    <td width="50%" align="center"><img src="assets/github/demos/v2-hero.png" width="100%" /><br/><sub><b>metric_hero 指标主图</b></sub></td>
    <td width="50%" align="center"><img src="assets/github/demos/v2-waterfall.png" width="100%" /><br/><sub><b>waterfall 累计瀑布图</b></sub></td>
  </tr>
</table>

## 一键安装（支持 Windows / macOS / Linux / Docker）

- **Linux / macOS：** `./install.sh` *（如需 YouTube 9:16 自动切片，加 `--with-openclip`）*
- **Windows (PowerShell)：** `.\install.ps1` *（加 `-WithOpenClip`）*
- **Docker：** `docker compose up --build` *（仅绑定本机 `127.0.0.1:4317`）*
- **通用 Node：** `npm run setup && npm start`

## 快速上手（请同时配置 **Open33.tech + Gemini**）

打开 **`http://127.0.0.1:4317`** → **密钥与账号**，建议同时填入两枚核心密钥：
1. **[Open33.tech](https://open33.tech)**：默认 AI 核心引擎（兼容 OpenAI 接口 `https://api.open33.tech`，可在面板中自由选择账号下的模型），负责脚本、爆款标题、热点筛选、智能体代码工坊与视觉 QA。
2. **Gemini API**：解锁拟真配音（`Fenrir` / `Charon` / `Aoede`）与备用 AI。*缺少 Gemini 时配音质量会降级为基础离线模式。*

## 核心亮点
- **Cinema Editorial Engine v2**：6 种广播级数据动画布局（`metric_hero`、累计瀑布图 `waterfall`、对比 `VS`、贝塞尔流程图 `map_flow`、时间轴 `timeline`、清单 `checklist`）。
- **Cinema 33（Higgsfield 替代 + 官方 BYOK 接入）**：30 个 DOP 电影运镜预设、持久化角色库（防伪造授权门禁）、免费 CPU 2.5D 引擎、本地 ComfyUI（`Wan 2.2` / `LTX-2` / `LivePortrait`）及 `api.higgsfield.ai` BYOK。
- **Agent Code Studio + MCP（15 工具）+ API v1（OpenAPI 3.1）+ FCPXML/EDL**：离线沙箱静态审计 + 严格 `CSP default-src 'none'` + 限流保护 + SHA-256 哈希作用域密钥（6 套模板含 `bar_race` 与 `kpi_ticker`）+ 导出 DaVinci Resolve/Final Cut 时间线。
- **12 种界面语言（含意大利语与阿拉伯语 RTL）**：`PT-BR`、`PT-PT`、`EN`、`ES`、`中文`、`FR`、`DE`、`日本語`、`한국어`、`हिन्दी`、`IT`、`العربية`。

> 如果觉得项目有帮助，欢迎点亮一颗 **⭐ Star** 支持开源本地视频工具生态！
