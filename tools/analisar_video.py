#!/usr/bin/env python3
import argparse
import json
import subprocess
import sys
from pathlib import Path

def probe_video(path: Path):
    cmd = [
        "ffprobe", "-v", "error", "-print_format", "json",
        "-show_format", "-show_streams", str(path)
    ]
    out = subprocess.check_output(cmd, text=True)
    return json.loads(out)

def detect_scene_changes(path: Path, threshold: float = 0.25) -> int:
    try:
        cmd = [
            "ffmpeg", "-hide_banner", "-i", str(path),
            "-vf", f"select='gt(scene,{threshold})',showinfo",
            "-f", "null", "-"
        ]
        res = subprocess.run(cmd, capture_output=True, text=True, timeout=30)
        return res.stderr.count("pts_time:")
    except Exception:
        return 0

def main():
    parser = argparse.ArgumentParser(description="Analisador audiovisual local (quadros + VIDEO.md)")
    parser.add_argument("--arquivo", required=True)
    parser.add_argument("--saida", required=True)
    parser.add_argument("--transcrever", action="store_true")
    parser.add_argument("--max-quadros", type=int, default=6)
    args = parser.parse_args()

    src = Path(args.arquivo)
    out_dir = Path(args.saida)
    frames_dir = out_dir / "quadros"
    frames_dir.mkdir(parents=True, exist_ok=True)

    info = probe_video(src)
    fmt = info.get("format", {})
    streams = info.get("streams", [])
    v_stream = next((s for s in streams if s.get("codec_type") == "video"), None)
    a_stream = next((s for s in streams if s.get("codec_type") == "audio"), None)
    dur = float(fmt.get("duration") or (v_stream or {}).get("duration") or 0.0)
    width = int((v_stream or {}).get("width") or 0)
    height = int((v_stream or {}).get("height") or 0)
    fps_raw = (v_stream or {}).get("r_frame_rate", "0/1")
    num, den = (fps_raw.split("/") + ["1"])[:2]
    fps = round(float(num) / max(float(den), 1.0), 2)

    quadros = []
    if v_stream and dur > 0:
        n = min(args.max_quadros, max(2, int(dur)))
        for i in range(n):
            t = round((dur * (i + 0.5)) / n, 2)
            out_img = frames_dir / f"quadro_{i+1:02d}_{t:.2f}s.jpg"
            cmd = [
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                "-ss", str(t), "-i", str(src),
                "-frames:v", "1", "-q:v", "4", str(out_img)
            ]
            subprocess.run(cmd, check=False, timeout=20)
            if out_img.exists():
                quadros.append({"tempo_s": t, "arquivo": f"quadros/{out_img.name}"})

    cortes = detect_scene_changes(src) if v_stream else 0
    transcricao = []
    obs_trans = "Transcrição local não solicitada (modo rápido offline)."
    if args.transcrever and a_stream:
        obs_trans = "Áudio presente; faster-whisper exige modelo local pré-baixado (sem download em modo offline)."

    md_lines = [
        "# VIDEO.md — Análise Local Autorizada",
        f"- Origem: `{src.name}`",
        f"- Duração: {dur:.2f}s",
        f"- Vídeo: {width}×{height} @ {fps} fps" if v_stream else "- Vídeo: ausente",
        f"- Áudio: presente ({a_stream.get('codec_name')})" if a_stream else "- Áudio: ausente",
        f"- Mudanças de plano detectadas: {cortes}",
        f"- Quadros extraídos: {len(quadros)}",
        "",
        "## Quadros",
    ]
    for q in quadros:
        md_lines.append(f"- {q['tempo_s']:.2f}s → `{q['arquivo']}`")
    md_lines += ["", "## Limitações", f"- {obs_trans}", "- Retenção e RPM não são extraíveis localmente."]
    (out_dir / "VIDEO.md").write_text("\n".join(md_lines) + "\n", encoding="utf-8")

    print(json.dumps({
        "duration_s": dur,
        "width": width,
        "height": height,
        "fps": fps,
        "quadros": quadros,
        "transcricao": transcricao,
        "cortes_detectados": cortes,
        "observacao_transcricao": obs_trans,
    }))

if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(json.dumps({"error": str(exc)}), file=sys.stderr)
        sys.exit(1)
