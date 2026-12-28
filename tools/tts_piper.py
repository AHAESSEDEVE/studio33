#!/usr/bin/env python3
import argparse
import json
import sys
import wave
from pathlib import Path

def main():
    parser = argparse.ArgumentParser(description="Sintese local PT-BR offline via Piper TTS")
    parser.add_argument("--model", required=True)
    parser.add_argument("--config", required=False)
    parser.add_argument("--text", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--length-scale", type=float, default=1.0)
    args = parser.parse_args()

    from piper_tts import PiperVoice
    from piper_tts.config import SynthesisConfig

    model_path = Path(args.model)
    cfg_path = Path(args.config) if args.config else None
    voice = PiperVoice.load(str(model_path), config_path=str(cfg_path) if cfg_path else None, use_cuda=False)
    syn_cfg = SynthesisConfig(length_scale=args.length_scale, noise_scale=0.5, noise_w_scale=0.333)

    out_path = Path(args.output)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = out_path.with_suffix(".wav.tmp")
    with wave.open(str(tmp_path), "wb") as wav_file:
        voice.synthesize_wav(args.text, wav_file, syn_config=syn_cfg)
    tmp_path.replace(out_path)

    with wave.open(str(out_path), "rb") as w:
        frames = w.getnframes()
        rate = w.getframerate()
        dur = frames / float(rate) if rate else 0.0
    print(json.dumps({"ok": True, "output": str(out_path), "duration_s": round(dur, 4), "sample_rate": rate}))

if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(json.dumps({"ok": False, "error": str(exc)}), file=sys.stderr)
        sys.exit(1)
