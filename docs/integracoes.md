# Registro de Integrações, Versões, Licenças e Estado

| Recurso | Origem | Versão fixada | Licença | Papel no aplicativo | Teste | Estado |
|---|---|---|---|---|---|---|
| Google Antigravity | https://antigravity.google/ | 1.0.2 (instalado) | Proprietário | Ambiente de desenvolvimento e skills em `.agents/skills/` | `agy --version` | Disponível |
| Node.js | https://nodejs.org/ | v24.22.3 (nvm) | MIT | Runtime principal + `node:sqlite` embutido | `./estudio doctor` | Testado |
| TypeScript / tsx | npm | 5.9.3 / 4.23.16 | Apache-2.0 / MIT | Tipagem estrita e execução CLI | `npm run build:ts` | Testado |
| HyperFrames | https://github.com/heygen-com/hyperframes | 0.10.79 | Apache-2.0 | Motor principal HTML/SVG/CSS/Canvas com `hf-seek` | `./estudio demo` | Integrado |
| FFmpeg / ffprobe | https://ffmpeg.org/ | 8.0.1-3ubuntu2+esm5 | LGPL/GPL (build Ubuntu) | Mixagem, `loudnorm` (−16 LUFS / −1 dBTP), legendas, contato, QA e fallback | `qa.json` / `fullDecodeCheck` | Testado |
| Remotion | https://www.remotion.dev/ | 4.0.551 | Licença Remotion (grátis para indivíduos e empresas até 3 pessoas) | Motor alternativo React para cenas reutilizáveis (sem render duplo) | `src/remotion/LojaScene.tsx` | Integrado |
| Three.js | https://threejs.org/ | 0.188.0 | MIT | Geometria/cortes 3D conceituais travados por quadro | `perfil-engenharia` | Integrado (dependência pronta) |
| Playwright Core | npm | 1.66.1 (reusando `chromium-1255` local) | Apache-2.0 | Captura de 3 miniaturas originais e testes E2E do painel | `tests/e2e-playwright.mjs` | Testado |
| Kokoro-82M (`kokoro-onnx`) | https://github.com/thewh1teagle/kokoro-onnx / `hexgrad/Kokoro-82M` | `0.7.0` + `kokoro-v1.0.int8.onnx` | Apache-2.0 | Motor TTS neural PT-BR **padrão** 100% offline (24 kHz: `pm_alex`, `pf_dora`, `pm_santa`) | `./estudio demo` + audição real | Testado (padrão ativo) |
| Piper `pt_BR-cadu-medium` | `rhasspy/piper-voices` | `medium` (22 kHz) | CC0-1.0 (base `rdh`) | Backup local leve offline com cadeia de licença limpa | Audição real | Testado (backup) |
| SFX e cama ambiente originais | `tools/gerar_sfx.py` (NumPy local) | 1.0.0 | Autoral própria | Efeitos (`whoosh`, `tick`, `chime`, `alert`) e cama sutil (−28 dB) sem direitos de terceiros | `assets/sfx/*.wav` | Testado (ativo) |
| Edge Neural TTS (`edge-tts`) | Microsoft Edge TTS (online) | CLI do usuário | Termos Microsoft | Opção online **opt-in** (`allow_external_tts=false` por padrão) | Bloqueio offline testado | Desativado por padrão |
| Piper TTS + voz PT-BR | PyPI `piper-tts` + `rhasspy/piper-voices` | 1.9.2 + `pt_BR-faber-medium` | GPL-3.0-or-later (engine) / CC0-1.0 (dataset; finetuned de `hifi_tts_92`) | Narração local offline PT-BR por frase com duração real | Síntese real de 7 cenas | Testado |
| eSpeak NG | Repositório Ubuntu (extraído local em `.local/espeak-ng`) | 1.52.0+dfsg-5build1 | GPL-3.0 | Fallback local PT-BR/EN/ES (qualidade de prévia) | Teste automatizado | Testado |
| yt-dlp | https://github.com/yt-dlp/yt-dlp | 2026.12.12 (em `.venv`) | Unlicense | Importador remoto opcional com `--ignore-config --no-playlist --no-cookies` | Guardas de segurança | Desativado por padrão |
| REA Video / Watch (conceito adaptado) | `JuneYaooo/rea-video`, `bradautomates/claude-video` | Adaptado localmente em `tools/analisar_video.py` | Apache-2.0 (referência) / código local | Extração de quadros, cortes e `VIDEO.md` em mídia autorizada | `exemplos/referencia-propria.mp4` | Testado |
| Cinematic Skills (`shot-director`) | `AustinZ21/cinematic-skills` | Adaptado no schema de `cenas.json` | MIT (referência) | Campos de enquadramento, luz, estado inicial/ação/final, câmera e continuidade | `src/core/storyboard.ts` | Implementado |
| Google Flow | https://labs.google/fx/tools/flow | Export/import manual | Serviço externo | Exporta `flow/manifest.json` + prompts e reimporta `scene-<id>-take-<n>.mp4` | Teste automatizado | Pronto (manual) |
| Flow MCP não oficial | https://github.com/GTAI-1/flow-mcp | Não instalado | — | Documentação cobre macOS/Windows; mantido desligado no Ubuntu | — | Desligado |
| YouTube Data API v3 | https://developers.google.com/youtube/v3 | REST v3 | Termos Google | Upload retomável, `thumbnails.set`, `captions.insert`, `publishAt` UTC + `containsSyntheticMedia` | Conector simulado testado; API real sem credenciais | Implementado (simulado) |
| YouTube Analytics API | https://developers.google.com/youtube/analytics/metrics | REST v2 | Termos Google | Leitura 48h/7d/28d + entrada manual (`null` ≠ `0`) | Teste automatizado | Implementado (simulado) |
| Gemini / OpenAI Video APIs | Documentação oficial | Não habilitadas | Termos provedor | Adaptadores futuros opcionais (requer `allow_external_ai=true` e orçamento) | — | Desativado |

## Limitações reais registradas

- **Proveniência da voz `pt_BR-faber-medium`**: conforme `MODEL_CARD`, o dataset é CC0-1.0 e o modelo foi afinado a partir da base `hifi_tts_92`. Revise `MODEL_CARD` antes de monetização comercial em larga escala.
- **Transcrição offline (`faster-whisper`)**: o pacote existe no Python do sistema, mas nenhum modelo de transcrição foi baixado para preservar espaço no disco; em modo offline sem modelo local, `analisar_video.py` declara claramente a limitação.
- **Remotion**: gratuito para uso pessoal e empresas com até 3 integrantes; organizações com 4+ pessoas exigem licença comercial Remotion.
- **APIs externas**: nenhum envio real ao YouTube nem chamada a IA externa foi executado durante os testes.
