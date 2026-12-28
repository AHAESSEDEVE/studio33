#!/usr/bin/env python3
"""
Adaptador OPCIONAL para Microsoft Edge Neural TTS (opt-in explicito: allow_external_tts=true).
Inclui retry automatico (ate 4 tentativas) contra quedas transitorias WebSocket (close code 1006).
"""
import argparse
import asyncio
import json
import subprocess
import sys
import time
from pathlib import Path


async def _synthesize_once(text: str, voice: str, rate: str, pitch: str, mp3_path: Path):
    import edge_tts
    comm = edge_tts.Communicate(text, voice, rate=rate, pitch=pitch)
    await comm.save(str(mp3_path))


def synthesize_with_retry(text: str, voice: str, rate: str, pitch: str, mp3_path: Path, retries: int = 6):
    last_exc = None
    for attempt in range(1, retries + 1):
        try:
            mp3_path.unlink(missing_ok=True)
            eff_pitch = pitch if attempt <= 3 else "+0Hz"
            eff_rate = rate if attempt <= 4 else "+0%"
            asyncio.run(_synthesize_once(text, voice, eff_rate, eff_pitch, mp3_path))
            if mp3_path.exists() and mp3_path.stat().st_size > 256:
                return
            last_exc = RuntimeError("Audio vazio retornado pelo servico Edge TTS.")
        except Exception as exc:
            last_exc = exc
        if attempt < retries:
            time.sleep(min(8.0, 1.3 * attempt))
    raise RuntimeError(f"Edge TTS falhou apos {retries} tentativas: {last_exc}")


def main():
    parser = argparse.ArgumentParser(description="Sintese neural opt-in via edge-tts")
    parser.add_argument("--voice", default="pt-BR-ThalitaMultilingualNeural")
    parser.add_argument("--rate", default="+0%")
    parser.add_argument("--pitch", default="+0Hz")
    parser.add_argument("--text", required=True)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()

    out_path = Path(args.output)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_mp3 = out_path.with_name(out_path.stem + ".tmp.mp3")
    tmp_wav = out_path.with_name(out_path.stem + ".tmp.wav")

    try:
        synthesize_with_retry(args.text, args.voice, args.rate, args.pitch, tmp_mp3)
        subprocess.run([
            "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
            "-i", str(tmp_mp3),
            "-f", "wav", "-ar", "48000", "-ac", "1", "-c:a", "pcm_s16le",
            str(tmp_wav),
        ], check=True)
        tmp_wav.replace(out_path)
    finally:
        tmp_mp3.unlink(missing_ok=True)
        if tmp_wav.exists():
            tmp_wav.unlink(missing_ok=True)

    probe = subprocess.run([
        "ffprobe", "-v", "error", "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1", str(out_path),
    ], capture_output=True, text=True, check=False)
    dur = float(probe.stdout.strip()) if probe.stdout.strip() else 0.0
    print(json.dumps({
        "ok": True,
        "output": str(out_path),
        "duration_s": round(dur, 4),
        "sample_rate": 48000,
        "voice": args.voice,
        "rate": args.rate,
        "pitch": args.pitch,
    }))


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(json.dumps({"ok": False, "error": str(exc)}), file=sys.stderr)
        sys.exit(1)
