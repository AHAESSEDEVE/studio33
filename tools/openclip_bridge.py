#!/usr/bin/env python3
"""
openclip_bridge.py — Ponte segura e sem estado entre Estúdio 33 e aionixOS/Openclip.

Ações:
  - status: versão MediaPipe, FFmpeg, yt-dlp, modelos embutidos e estilos de legenda.
  - yt_transcript: extrai legenda real do YouTube via youtube-transcript-api v1.2+ (sem PyTorch).
  - analyze: mede duração/dimensões, detecta rostos/layout (MediaPipe Tasks API).
  - clip: recorte preciso frame-a-frame (evita GOP quebrado) + tracking facial 9:16 (ou
          fit_blur_16x9 quando não há rosto) + legendas animadas Lato (libass).
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import shutil
import subprocess
import sys
import types


def _bootstrap_openclip(openclip_backend: str) -> None:
    if openclip_backend not in sys.path:
        sys.path.insert(0, openclip_backend)
    if "cv2" not in sys.modules:
        sys.modules["cv2"] = types.ModuleType("cv2")


def _write_json_atomic(path: str, payload: dict) -> None:
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    tmp = f"{path}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
    os.replace(tmp, path)


def _report_progress(progress_file: str | None, stage: str, percent: int, message: str) -> None:
    if not progress_file:
        return
    try:
        _write_json_atomic(progress_file, {
            "stage": stage,
            "percent": max(0, min(100, int(percent))),
            "message": message,
        })
    except Exception:
        pass


def _patch_caption_fonts() -> None:
    import captioner  # type: ignore

    for style in captioner.CAPTION_STYLES.values():
        f = str(style.get("font", ""))
        if f in ("Arial-Bold", "Arial-Black", "Arial"):
            style["font"] = "Lato"

    # Register Studio 33 broadcast caption themes safely using an existing preset as template.
    base_hl = dict(captioner.CAPTION_STYLES.get("highlight_yellow") or next(iter(captioner.CAPTION_STYLES.values()), {}))
    base_min = dict(captioner.CAPTION_STYLES.get("minimal_clean") or base_hl)
    if base_hl:
        custom_styles = {
            "editorial_mint": {
                **base_hl,
                "name": "Editorial Mint",
                "font": "Lato",
                "primary_color": "&H00EBF2F5",
                "highlight_color": "&H009DE52E",
                "outline_color": "&H000C0908",
                "animation": "highlight",
            },
            "clean_mono": {
                **base_min,
                "name": "Clean Mono",
                "font": "DejaVu Sans Mono",
                "primary_color": "&H00F0ECE4",
                "highlight_color": "&H005AB8E8",
                "outline_color": "&H000C0908",
                "back_color": "&H990C0908",
                "animation": "word_by_word",
            },
            "vermilion_pulse": {
                **base_hl,
                "name": "Vermilion Pulse",
                "font": "Lato",
                "primary_color": "&H00F5F2EB",
                "highlight_color": "&H00375BFF",
                "outline_color": "&H000C0908",
                "animation": "highlight",
            },
        }
        for key, spec in custom_styles.items():
            if key not in captioner.CAPTION_STYLES:
                captioner.CAPTION_STYLES[key] = spec


def _cmd_status(backend_dir: str) -> dict:
    import mediapipe  # type: ignore
    import captioner  # type: ignore
    import ffbin  # type: ignore

    _patch_caption_fonts()
    face_model = os.path.join(backend_dir, "blaze_face_short_range.tflite")
    land_model = os.path.join(backend_dir, "face_landmarker.task")
    return {
        "ok": True,
        "mediapipe_version": getattr(mediapipe, "__version__", "unknown"),
        "ffmpeg": ffbin.find_ffmpeg(),
        "ffprobe": ffbin.find_ffprobe(),
        "ytdlp": ffbin.find_ytdlp(),
        "models": {
            "blaze_face_short_range": os.path.isfile(face_model),
            "face_landmarker": os.path.isfile(land_model),
        },
        "caption_styles": [
            {"id": k, "name": v.get("name", k), "animation": v.get("animation", "word_by_word")}
            for k, v in captioner.CAPTION_STYLES.items()
        ],
    }


def _cmd_yt_transcript(req: dict) -> dict:
    from youtube_transcript_api import YouTubeTranscriptApi  # type: ignore

    video_id = str(req.get("video_id", "")).strip()
    if len(video_id) != 11:
        raise ValueError("video_id inválido.")

    api = YouTubeTranscriptApi()
    raw_langs = req.get("preferred_langs")
    if isinstance(raw_langs, list) and len(raw_langs) > 0:
        preferred = [str(x).strip() for x in raw_langs if str(x).strip()]
    else:
        preferred = ["pt-BR", "pt-PT", "pt", "en-US", "en", "es", "zh-Hans", "zh-CN", "zh", "fr", "de", "ja", "ko", "hi"]
    chosen_lang = None
    fetched = None

    try:
        tlist = api.list(video_id)
        for finder in ("find_manually_created_transcript", "find_generated_transcript"):
            try:
                fn = getattr(tlist, finder)
                tr = fn(preferred)
                chosen_lang = getattr(tr, "language_code", None)
                fetched = tr.fetch()
                break
            except Exception:
                continue
        if fetched is None:
            for tr in tlist:
                chosen_lang = getattr(tr, "language_code", None)
                fetched = tr.fetch()
                break
    except Exception:
        fetched = api.fetch(video_id, languages=preferred)

    segments = []
    if fetched is not None:
        for item in fetched:
            if isinstance(item, dict):
                start = float(item.get("start", 0.0))
                dur = float(item.get("duration", 0.0))
                text = str(item.get("text", "")).replace("\n", " ").strip()
            else:
                start = float(getattr(item, "start", 0.0))
                dur = float(getattr(item, "duration", 0.0))
                text = str(getattr(item, "text", "")).replace("\n", " ").strip()
            if text and dur > 0:
                segments.append({
                    "start": round(start, 2),
                    "end": round(start + dur, 2),
                    "text": " ".join(text.split()),
                })

    return {"ok": True, "language": chosen_lang or "auto", "segments": segments}


def _cmd_analyze(req: dict) -> dict:
    import clipper  # type: ignore
    import layout_detector  # type: ignore
    import reframer  # type: ignore

    video_path = str(req["video_path"])
    if not os.path.isfile(video_path):
        raise FileNotFoundError(f"Vídeo não encontrado: {video_path}")

    duration = clipper.get_video_duration(video_path)
    width, height = reframer._get_video_dimensions(video_path)

    frames = reframer._extract_sample_frames(video_path)
    max_samples = int(req.get("max_sample_frames", 40))
    if len(frames) > max_samples:
        step = max(1, len(frames) // max_samples)
        frames = frames[::step][:max_samples]

    face_data = reframer._detect_faces_all_frames(frames, width, height)
    layout = layout_detector.detect_layout(frames, face_data, width, height)

    return {
        "ok": True,
        "duration_sec": round(duration, 3),
        "width": width,
        "height": height,
        "sampled_frames": len(frames),
        "layout": layout,
    }


async def _cut_accurate_segment(input_path: str, output_path: str, start: float, end: float) -> None:
    """Recorte exato por quadro (evita áudio dessincronizado e tela preta inicial em vídeos H.264 long-GOP)."""
    import ffbin  # type: ignore

    dur = max(1.0, end - start)
    cmd = [
        ffbin.ffmpeg(), "-y",
        "-ss", f"{start:.3f}", "-i", input_path, "-t", f"{dur:.3f}",
        "-map", "0:v:0", "-map", "0:a:0?",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-ar", "48000", "-b:a", "160k", "-movflags", "+faststart",
        output_path,
    ]
    res = await asyncio.to_thread(subprocess.run, cmd, capture_output=True, text=True, timeout=600)
    if res.returncode != 0:
        raise RuntimeError(f"FFmpeg recorte preciso falhou: {res.stderr[-500:]}")


async def _reframe_fit_blur_vertical(input_path: str, output_path: str, start: float, end: float) -> None:
    """Para vídeos sem rosto (gráficos, telas, canal dark 16:9): fundo blur 9:16 rápido + quadro inteiro."""
    import ffbin  # type: ignore

    dur = max(1.0, end - start)
    fc = (
        "[0:v]split=2[bg][fg];"
        "[bg]scale=270:480:force_original_aspect_ratio=increase,crop=270:480,boxblur=8:3,"
        "scale=1080:1920:flags=bilinear,eq=brightness=-0.18:saturation=1.15[bg2];"
        "[fg]scale=1080:-2:force_original_aspect_ratio=decrease[fg2];"
        "[bg2][fg2]overlay=(W-w)/2:(H-h)/2,setsar=1[v]"
    )
    cmd = [
        ffbin.ffmpeg(), "-y", "-ss", f"{start:.3f}", "-i", input_path, "-t", f"{dur:.3f}",
        "-filter_complex", fc, "-map", "[v]", "-map", "0:a?",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "22", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-ar", "48000", "-b:a", "160k", "-movflags", "+faststart",
        output_path,
    ]
    res = await asyncio.to_thread(subprocess.run, cmd, capture_output=True, text=True, timeout=600)
    if res.returncode != 0:
        raise RuntimeError(f"FFmpeg fit_blur falhou: {res.stderr[-500:]}")


async def _cmd_clip(req: dict) -> dict:
    import captioner  # type: ignore
    import clipper  # type: ignore
    import layout_detector  # type: ignore
    import reframer  # type: ignore

    _patch_caption_fonts()

    video_path = str(req["video_path"])
    output_dir = str(req["output_dir"])
    job_id = str(req["job_id"])
    caption_style = str(req.get("caption_style", "highlight_yellow"))
    accurate_cut = bool(req.get("accurate_cut", True))
    progress_file = req.get("progress_file")
    transcript = req.get("transcript") or []
    suggestions = req.get("suggestions") or []

    if not os.path.isfile(video_path):
        raise FileNotFoundError(f"Vídeo não encontrado: {video_path}")
    if not suggestions:
        raise ValueError("Nenhum corte informado para processar.")

    os.makedirs(output_dir, exist_ok=True)
    duration = clipper.get_video_duration(video_path)
    width, height = reframer._get_video_dimensions(video_path)

    _report_progress(progress_file, "analisando", 58, "Detectando rostos e layout com MediaPipe…")
    sample_frames = reframer._extract_sample_frames(video_path)
    if len(sample_frames) > 36:
        step = max(1, len(sample_frames) // 36)
        sample_frames = sample_frames[::step][:36]
    sample_faces = reframer._detect_faces_all_frames(sample_frames, width, height)
    layout = layout_detector.detect_layout(sample_frames, sample_faces, width, height)

    total_clips = len(suggestions)
    clips_out = []
    for idx, sug in enumerate(suggestions, start=1):
        start = max(0.0, float(sug["start"]))
        end = min(duration, float(sug["end"]))
        if end - start < 3.0:
            continue

        pct_base = 62 + int(((idx - 1) / max(1, total_clips)) * 32)
        _report_progress(progress_file, "cortando", pct_base, f"Recortando e enquadrando clipe {idx}/{total_clips}…")

        item_sug = {
            "start": round(start, 2),
            "end": round(end, 2),
            "title": str(sug.get("title", f"Corte {idx}")),
            "reason": str(sug.get("reason", "")),
            "viral_score": int(sug.get("viral_score", 70)),
        }

        face_count = int(layout.get("face_count", 0))
        effective_mode = str(layout.get("mode", "none"))
        seg_tmp = None

        try:
            if face_count == 0 and effective_mode == "none" and width > height:
                raw_out = os.path.join(output_dir, f"clip_{job_id}_{idx:02d}_fit.mp4")
                await _reframe_fit_blur_vertical(video_path, raw_out, start, end)
                res = {"file_path": raw_out, "face_count": 0, "layout_mode": "fit_blur_16x9"}
                effective_mode = "fit_blur_16x9"
            else:
                src_for_reframe = video_path
                sub_sug = item_sug
                if accurate_cut:
                    seg_tmp = os.path.join(output_dir, f"acc_{job_id}_{idx:02d}.mp4")
                    await _cut_accurate_segment(video_path, seg_tmp, start, end)
                    seg_dur = clipper.get_video_duration(seg_tmp)
                    src_for_reframe = seg_tmp
                    sub_sug = {**item_sug, "start": 0.0, "end": round(seg_dur, 2)}

                res = await reframer.process_clip(
                    video_path=src_for_reframe,
                    suggestion=sub_sug,
                    output_dir=output_dir,
                    project_id=f"{job_id}_{idx:02d}",
                )
                effective_mode = str(layout.get("mode", res.get("layout_mode", "dynamic_zoom")))
        finally:
            if seg_tmp and os.path.isfile(seg_tmp):
                os.remove(seg_tmp)

        final_file = str(res["file_path"])
        captioned = False
        if caption_style and caption_style != "none" and transcript:
            _report_progress(progress_file, "legendando", pct_base + 10, f"Queimando legenda animada no clipe {idx}/{total_clips}…")
            try:
                cap_path = await captioner.burn_captions(
                    video_path=final_file,
                    full_transcript=transcript,
                    clip_start=start,
                    clip_end=end,
                    style_key=caption_style,
                )
                if cap_path != final_file and os.path.isfile(cap_path):
                    target = os.path.join(output_dir, f"clip-{idx:02d}.mp4")
                    shutil.move(cap_path, target)
                    if os.path.isfile(final_file):
                        os.remove(final_file)
                    final_file = target
                    captioned = True
            except Exception as exc:
                res["caption_warning"] = str(exc)[:240]

        if not captioned:
            target = os.path.join(output_dir, f"clip-{idx:02d}.mp4")
            if os.path.abspath(final_file) != os.path.abspath(target):
                shutil.move(final_file, target)
                final_file = target

        clip_dur = clipper.get_video_duration(final_file)
        clips_out.append({
            "index": idx,
            "filename": os.path.basename(final_file),
            "file_path": final_file,
            "start_time": item_sug["start"],
            "end_time": item_sug["end"],
            "duration": round(clip_dur, 3),
            "size_bytes": os.path.getsize(final_file),
            "title": item_sug["title"],
            "reason": item_sug["reason"],
            "viral_score": item_sug["viral_score"],
            "face_count": int(res.get("face_count", 0)),
            "layout_mode": effective_mode,
            "captioned": captioned,
            "caption_style": caption_style if captioned else "none",
            "caption_warning": res.get("caption_warning"),
        })

    _report_progress(progress_file, "concluido", 100, f"{len(clips_out)} Shorts 9:16 prontos!")
    return {
        "ok": True,
        "job_id": job_id,
        "source_duration_sec": round(duration, 3),
        "source_dimensions": f"{width}x{height}",
        "layout": layout,
        "clips": clips_out,
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--backend-dir", required=True)
    parser.add_argument("--request", required=True)
    parser.add_argument("--result", required=True)
    args = parser.parse_args()

    try:
        _bootstrap_openclip(args.backend_dir)
        with open(args.request, "r", encoding="utf-8") as f:
            req = json.load(f)
        action = str(req.get("action", "status"))
        if action == "status":
            out = _cmd_status(args.backend_dir)
        elif action == "yt_transcript":
            out = _cmd_yt_transcript(req)
        elif action == "analyze":
            out = _cmd_analyze(req)
        elif action == "clip":
            out = asyncio.run(_cmd_clip(req))
        else:
            raise ValueError(f"Ação inválida: {action}")
        _write_json_atomic(args.result, out)
    except Exception as exc:
        _write_json_atomic(args.result, {"ok": False, "error": str(exc)})
        sys.exit(1)


if __name__ == "__main__":
    main()
