#!/usr/bin/env python3
"""
Gera efeitos sonoros e trilha ambiente 100% originais localmente via NumPy (sem direitos de terceiros).
Inclui SFX de retenção: whoosh, tick, chime, alert, riser (tensão pré-revelação), impact (payoff) e pop (UI cinética).
"""
import argparse
import wave
from pathlib import Path
import numpy as np

SR = 48000

def write_stereo_wav(path: Path, mono: np.ndarray):
    path.parent.mkdir(parents=True, exist_ok=True)
    mono = np.clip(mono, -0.95, 0.95)
    pcm = (mono * 32767.0).astype(np.int16)
    stereo = np.column_stack((pcm, pcm)).ravel()
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(stereo.tobytes())

def make_whoosh(dur=0.38):
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    rng = np.random.default_rng(42)
    noise = rng.standard_normal(len(t))
    kernel = np.hanning(35)
    kernel /= kernel.sum()
    smooth = np.convolve(noise, kernel, mode="same")
    env = np.sin(np.pi * (t / dur)) ** 2.2
    return smooth * env * 0.28

def make_tick(dur=0.065):
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    sig = np.sin(2 * np.pi * 1180 * t) * np.exp(-t * 68)
    sig += 0.35 * np.sin(2 * np.pi * 2360 * t) * np.exp(-t * 110)
    return sig * 0.14

def make_pop(dur=0.095):
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    freq = 280.0 + 460.0 * np.exp(-t * 42.0)
    phase = 2 * np.pi * np.cumsum(freq) / SR
    env = (1 - np.exp(-t * 180.0)) * np.exp(-t * 36.0)
    return np.sin(phase) * env * 0.24

def make_chime(dur=0.85):
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    env = (1 - np.exp(-t * 50)) * np.exp(-t * 4.2)
    sig = (
        0.55 * np.sin(2 * np.pi * 523.25 * t) +
        0.35 * np.sin(2 * np.pi * 659.25 * t) +
        0.22 * np.sin(2 * np.pi * 783.99 * t)
    )
    return sig * env * 0.16

def make_alert_pulse(dur=0.45):
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    env = (1 - np.exp(-t * 40)) * np.exp(-t * 7.0)
    sig = 0.7 * np.sin(2 * np.pi * 146.83 * t) + 0.3 * np.sin(2 * np.pi * 220.0 * t)
    return sig * env * 0.24

def make_riser(dur=1.25):
    """Subida harmônica + ar filtrado para construir tensão antes do payoff."""
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    p = t / dur
    freq = 120.0 * (4.5 ** p)
    phase = 2 * np.pi * np.cumsum(freq) / SR
    tone = 0.55 * np.sin(phase) + 0.25 * np.sin(phase * 1.5)
    rng = np.random.default_rng(77)
    noise = rng.standard_normal(len(t))
    kernel = np.hanning(23)
    kernel /= kernel.sum()
    air = np.convolve(noise, kernel, mode="same")
    env = (p ** 2.1) * np.where(p > 0.96, (1 - p) / 0.04, 1.0)
    return (tone * 0.5 + air * 0.85) * env * 0.22

def make_impact(dur=0.58):
    """Sub-drop cinematográfico suave para marcar revelações e payoffs."""
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    freq = 115.0 * np.exp(-t * 5.2) + 46.0
    phase = 2 * np.pi * np.cumsum(freq) / SR
    sub = np.sin(phase) * np.exp(-t * 5.6)
    punch = np.sin(2 * np.pi * 220.0 * t) * np.exp(-t * 36.0)
    env_in = 1 - np.exp(-t * 220.0)
    return (0.85 * sub + 0.35 * punch) * env_in * 0.42

def make_ambient_bed(dur=120.0):
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    lfo = 0.85 + 0.15 * np.sin(2 * np.pi * 0.08 * t)
    pad = (
        0.38 * np.sin(2 * np.pi * 110.0 * t) +
        0.26 * np.sin(2 * np.pi * 164.81 * t) +
        0.18 * np.sin(2 * np.pi * 220.0 * t) +
        0.10 * np.sin(2 * np.pi * 261.63 * t)
    ) * lfo
    fade = int(SR * 2.0)
    pad[:fade] *= np.linspace(0.0, 1.0, fade)
    pad[-fade:] *= np.linspace(1.0, 0.0, fade)
    return pad * 0.045

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--out-dir", required=True)
    args = parser.parse_args()
    out = Path(args.out_dir)
    write_stereo_wav(out / "whoosh.wav", make_whoosh())
    write_stereo_wav(out / "tick.wav", make_tick())
    write_stereo_wav(out / "pop.wav", make_pop())
    write_stereo_wav(out / "chime.wav", make_chime())
    write_stereo_wav(out / "alert.wav", make_alert_pulse())
    write_stereo_wav(out / "riser.wav", make_riser())
    write_stereo_wav(out / "impact.wav", make_impact())
    write_stereo_wav(out / "ambient_bed.wav", make_ambient_bed(120.0))
    print("SFX originais (8 arquivos) gerados em", out)

if __name__ == "__main__":
    main()
