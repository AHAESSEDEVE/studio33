# macOS Setup Guide (Apple Silicon & Intel)

Estúdio 33 runs natively on macOS using Node.js 24 LTS, Homebrew FFmpeg, and optional Python 3.12 (`OpenClip` 9:16 auto-clipping).

## 1. Install Prerequisites via Homebrew

```bash
# Install Node.js 24 LTS, FFmpeg, and optional Python 3.12 + eSpeak NG
brew install node@24 ffmpeg python@3.12 espeak-ng
brew link --overwrite --force node@24
```

Verify your environment:
```bash
node -v        # >= v22.19 (v24.x recommended for node:sqlite)
ffmpeg -version | head -n 1
ffmpeg -filters 2>/dev/null | grep -E " (subtitles|ass|sendcmd) "
```

> **If `subtitles` / `ass` is missing:** your FFmpeg build lacks `libass`. Install the full formula via `homebrew-ffmpeg/ffmpeg`:
> ```bash
> brew tap homebrew-ffmpeg/ffmpeg
> brew install homebrew-ffmpeg/ffmpeg/ffmpeg --with-libass
> ```

## 2. Clone & Install Estúdio 33

```bash
git clone https://github.com/AHAESSEDEVE/studio33.git
cd studio33
./install.sh                  # add --with-openclip for 9:16 YouTube auto-clipping
npm start                     # opens http://127.0.0.1:4317
```

## 3. Chromium / Chrome Discovery

Estúdio 33 automatically detects Chrome/Chromium for HTML→MP4 rendering and Agent Code Studio previews. If auto-detection misses your install, set `ESTUDIO_CHROME_PATH`:

```bash
export ESTUDIO_CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
npm start
```

Or install Playwright's bundled Chromium:
```bash
npx playwright-core install chromium
```

## 4. Troubleshooting

- **`ERR_UNKNOWN_BUILTIN_MODULE: node:sqlite`** — Node 20 is active on `PATH`. Run `brew link --overwrite --force node@24` or verify `which node`.
- **`Socket path too long` on Chromium launch** — Estúdio 33 automatically redirects Chromium temp sockets to `/tmp` on POSIX when the working directory path exceeds 40 characters.
- **OpenClip `mediapipe` on Apple Silicon (M1/M2/M3/M4)** — Use Python 3.12 (`python3.12 -m venv vendor/openclip/.venv`), since some older wheels fail on Python 3.13+.
