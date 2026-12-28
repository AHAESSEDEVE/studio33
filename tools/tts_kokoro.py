#!/usr/bin/env python3
import argparse
import json
import sys
from pathlib import Path

def main():
    parser = argparse.ArgumentParser(description="Sintese neural local offline via Kokoro-82M (Apache-2.0)")
    parser.add_argument("--model", required=True)
    parser.add_argument("--voices", required=True)
    parser.add_argument("--voice", default="pm_alex")
    parser.add_argument("--lang", default="pt-br")
    parser.add_argument("--speed", type=float, default=1.02)
    parser.add_argument("--text", required=True)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()

    import numpy as np
    import soundfile as sf
    from kokoro_onnx import Kokoro

    kokoro = Kokoro(args.model, args.voices)
    samples, sr = kokoro.create(args.text, voice=args.voice, speed=args.speed, lang=args.lang)

    # Remover pequenos cliques nas pontas (fade in/out de 12 ms)
    fade_n = min(int(sr * 0.012), len(samples) // 4)
    if fade_n > 0:
        samples = np.array(samples, dtype=np.float32)
        samples[:fade_n] *= np.linspace(0.0, 1.0, fade_n, dtype=np.float32)
        samples[-fade_n:] *= np.linspace(1.0, 0.0, fade_n, dtype=np.float32)

    out_path = Path(args.output)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = out_path.with_suffix(".wav.tmp")
    sf.write(str(tmp_path), samples, sr, format="WAV", subtype="PCM_16")
    tmp_path.replace(out_path)

    dur = len(samples) / float(sr) if sr else 0.0
    print(json.dumps({"ok": True, "output": str(out_path), "duration_s": round(dur, 4), "sample_rate": sr, "voice": args.voice}))

if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(json.dumps({"ok": False, "error": str(exc)}), file=sys.stderr)
        sys.exit(1)
