# Roadmap

Public, grounded roadmap for **Estúdio 33 (Sala de Corte)**.

## Completed
- [x] 1-click original video studio (`HyperFrames` / `Remotion` + `FFmpeg` + `-14.5 LUFS` 2-pass mastering)
- [x] 6 visual/retention archetypes + anti-AI copywriting linter + technical QA gate
- [x] 9 TTS voice engines (`ElevenLabs v3`, `Cartesia Sonic 3.6`, `OpenAI gpt-4o-mini-tts`, `Fish Audio S1`, `Gemini TTS`, `Edge Neural`, `Kokoro-82M`, `Piper`, `eSpeak NG`)
- [x] `Open33.tech` default AI brain router + visual VL QA
- [x] Live Tech & AI RSS viral radar (5 feeds, Unicode word-boundary filter, semantic dedupe, 15-min auto-refresh)
- [x] Integrated `aionixOS/Openclip` bridge (YouTube URL → 9:16 Shorts, rolling VTT dedupe, MediaPipe tracking + `fit_blur_16x9`, 9 `libass` caption styles, live progress bar)
- [x] Real HTTP publishing clients for YouTube (OAuth PKCE + Analytics v2), TikTok v2, and Instagram Reels Graph API
- [x] Sala de Corte 33 UI/UX + beginner-first `Chaves & Contas` sidebar + fixed `open33.tech` watermark card
- [x] Isolated test suite (`tests/run-isolated.mjs`) + loopback security hardening + SSD cache cleaner

## Next Up (PRs Welcome!)
- [ ] Full English & Spanish UI translation toggle (`i18n`) matching the bilingual README
- [ ] Native `estudio.ps1` launcher for Windows PowerShell + macOS Brew check
- [ ] One-command setup script for optional `OpenClip` Python `.venv` (`./estudio setup-openclip`)
- [ ] Built-in `faster-whisper` (optional CPU/tiny) fallback when a YouTube video has no captions at all
- [ ] Custom caption theme preview gallery directly inside **Cortes (OpenClip)**
- [ ] Batch YouTube URL queue with sequential SSD-safe cleanup
- [ ] Automatic clip export directly into the **Publicar** multiplatform queue (YouTube Shorts / TikTok / Reels)
