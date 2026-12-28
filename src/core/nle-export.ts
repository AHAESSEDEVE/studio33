/**
 * NLE Timeline Exporter for Estúdio 33.
 * Converts local episodes or scene timelines into industry-standard:
 *  - Final Cut Pro / DaVinci Resolve XML (FCPXML 1.10)
 *  - CMX 3600 EDL (Premiere Pro / DaVinci Resolve / Avid)
 *
 * Pure, deterministic, offline-only, strictly XML-escaped.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assertSafeId, OUTPUT_DIR, resolveInside } from './paths.ts';

export interface TimelineClip {
  id: string;
  name: string;
  startSec: number;
  durationSec: number;
  note?: string;
}

export interface TimelineExportInput {
  projectId: string;
  title: string;
  fps?: number;
  width?: number;
  height?: number;
  clips: TimelineClip[];
}

function escXml(s: string): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sanitizeEdlName(s: string): string {
  return String(s).replace(/[^\w\s-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 48) || 'CLIP';
}

function secToRational(sec: number, fps: number): string {
  const safeFps = Math.max(1, Math.round(fps));
  const frames = Math.max(0, Math.round(Math.max(0, sec) * safeFps));
  return `${frames}/${safeFps}s`;
}

function secToTimecode(sec: number, fps: number): string {
  const safeFps = Math.max(1, Math.round(fps));
  const totalFrames = Math.max(0, Math.round(Math.max(0, sec) * safeFps));
  const ff = totalFrames % safeFps;
  const totalSeconds = Math.floor(totalFrames / safeFps);
  const ss = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const mm = totalMinutes % 60;
  const hh = Math.floor(totalMinutes / 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hh)}:${pad(mm)}:${pad(ss)}:${pad(ff)}`;
}

export function buildFcpxml(input: TimelineExportInput): string {
  const fps = Math.max(24, Math.min(60, Math.round(input.fps ?? 30)));
  const width = Math.max(320, Math.round(input.width ?? 1920));
  const height = Math.max(320, Math.round(input.height ?? 1080));
  const totalDur = input.clips.reduce((acc, c) => Math.max(acc, c.startSec + c.durationSec), 0);
  const fmtId = 'r1';

  const clipNodes = input.clips
    .map((clip, i) => {
      const offset = secToRational(clip.startSec, fps);
      const duration = secToRational(Math.max(0.1, clip.durationSec), fps);
      const marker = clip.note
        ? `\n            <marker start="0/1s" duration="1/${fps}s" value="${escXml(clip.note.slice(0, 120))}"/>`
        : '';
      return `          <gap name="${escXml(clip.name)}" lane="0" offset="${offset}" duration="${duration}" start="0/1s">${marker}
            <note>${escXml(`Studio 33 clip ${i + 1}: ${clip.id}`)}</note>
          </gap>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE fcpxml>
<fcpxml version="1.10">
  <resources>
    <format id="${fmtId}" name="FFVideoFormat${height}p${fps}" frameDuration="1/${fps}s" width="${width}" height="${height}" colorSpace="1-1-1 (Rec. 709)"/>
  </resources>
  <library>
    <event name="${escXml(`Estudio 33 - ${input.projectId}`)}">
      <project name="${escXml(input.title)}">
        <sequence format="${fmtId}" duration="${secToRational(Math.max(0.1, totalDur), fps)}" tcStart="0s" tcFormat="NDF" audioLayout="stereo" audioRate="48k">
          <spine>
${clipNodes}
          </spine>
        </sequence>
      </project>
    </event>
  </library>
</fcpxml>
`;
}

export function buildCmx3600Edl(input: TimelineExportInput): string {
  const fps = Math.max(24, Math.min(60, Math.round(input.fps ?? 30)));
  const lines = [
    `TITLE: ${sanitizeEdlName(input.title).toUpperCase()}`,
    `FCM: NON-DROP FRAME`,
    '',
  ];
  input.clips.forEach((clip, i) => {
    const idx = String(i + 1).padStart(3, '0');
    const srcIn = secToTimecode(0, fps);
    const srcOut = secToTimecode(Math.max(0.1, clip.durationSec), fps);
    const recIn = secToTimecode(clip.startSec, fps);
    const recOut = secToTimecode(clip.startSec + Math.max(0.1, clip.durationSec), fps);
    lines.push(`${idx}  AX       V     C        ${srcIn} ${srcOut} ${recIn} ${recOut}`);
    lines.push(`* FROM CLIP NAME: ${sanitizeEdlName(clip.name)}`);
    if (clip.note) lines.push(`* COMMENT: ${sanitizeEdlName(clip.note)}`);
    lines.push('');
  });
  return lines.join('\n');
}

export function loadEpisodeTimelineInput(episodeId: string): TimelineExportInput {
  const safeId = assertSafeId(episodeId);
  const epDir = resolveInside(OUTPUT_DIR, safeId);
  if (!existsSync(epDir)) throw new Error(`Episode not found: ${safeId}`);

  let title = safeId;
  const ytPath = join(epDir, 'youtube.json');
  if (existsSync(ytPath)) {
    try { title = String(JSON.parse(readFileSync(ytPath, 'utf8')).titulo || safeId); } catch { /* ignore */ }
  }

  const clips: TimelineClip[] = [];
  const briefPath = join(epDir, 'brief.json');
  if (existsSync(briefPath)) {
    try {
      type RawBriefItem = {
        id?: string;
        titulo?: string;
        janela?: string;
        duracao_segundos?: number;
        locucao?: string;
        narracao?: string;
      };
      const brief = JSON.parse(readFileSync(briefPath, 'utf8')) as {
        cenas?: RawBriefItem[];
        capitulos?: RawBriefItem[];
      };
      let cursor = 0;
      const items: RawBriefItem[] = brief.capitulos || brief.cenas || [];
      items.forEach((it, idx) => {
        const dur = Math.max(1, Number(it.duracao_segundos || 5));
        clips.push({
          id: String(it.id || `c${idx + 1}`),
          name: String(it.titulo || `Scene ${idx + 1}`),
          startSec: cursor,
          durationSec: dur,
          note: String(it.narracao || it.locucao || '').slice(0, 120),
        });
        cursor += dur;
      });
    } catch { /* ignore */ }
  }

  if (clips.length === 0) {
    clips.push({ id: 'master', name: title, startSec: 0, durationSec: 30, note: 'Master clip placeholder' });
  }
  return { projectId: safeId, title, fps: 30, width: 1920, height: 1080, clips };
}
