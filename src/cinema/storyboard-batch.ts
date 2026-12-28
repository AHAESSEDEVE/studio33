/**
 * Multi-Shot Cinematic Storyboard Planner for Cinema 33.
 * Converts a topic + script/beats into a structured shot list with:
 *  - Automatic camera preset diversity across all 40 DOP presets
 *  - Cross-engine cost estimates (CPU 2.5D vs ComfyUI vs Higgsfield BYOK)
 *  - One-click export to FCPXML 1.10 / CMX 3600 EDL
 */
import { CAMERA_PRESETS, type CameraCategory } from './camera-presets.ts';
import { estimateCinemaShot, type CinemaEngine } from './router.ts';
import { buildCmx3600Edl, buildFcpxml, type TimelineExportInput } from '../core/nle-export.ts';

export interface StoryboardShot {
  index: number;
  id: string;
  role: 'hook' | 'setup' | 'escalation' | 'twist' | 'proof' | 'payoff' | 'cta';
  durationSec: number;
  visualPrompt: string;
  cameraPresetId: string;
  cameraPresetName: string;
  cameraCategory: CameraCategory;
  lensMm: number;
  aperture: string;
  castIds: string[];
  estimatedUsd: number;
  estimatedBrl: number;
}

export interface StoryboardPlan {
  id: string;
  title: string;
  engine: CinemaEngine;
  orientation: 'horizontal' | 'vertical';
  totalDurationSec: number;
  totalEstimatedUsd: number;
  totalEstimatedBrl: number;
  shots: StoryboardShot[];
  fcpxml: string;
  edl: string;
}

const ROLE_SEQUENCE: Array<{ role: StoryboardShot['role']; categories: CameraCategory[]; defaultDur: number }> = [
  { role: 'hook', categories: ['push', 'dramatic'], defaultDur: 4 },
  { role: 'setup', categories: ['aerial', 'pan'], defaultDur: 5 },
  { role: 'escalation', categories: ['orbital', 'handheld'], defaultDur: 5 },
  { role: 'proof', categories: ['optical', 'push'], defaultDur: 5 },
  { role: 'twist', categories: ['dramatic', 'pull'], defaultDur: 4 },
  { role: 'payoff', categories: ['pull', 'orbital'], defaultDur: 5 },
  { role: 'cta', categories: ['optical', 'pan'], defaultDur: 4 },
];

export function planCinemaStoryboard(params: {
  id?: string;
  title: string;
  beats?: string[];
  engine?: CinemaEngine;
  orientation?: 'horizontal' | 'vertical';
  shotCount?: number;
  castIds?: string[];
}): StoryboardPlan {
  const id = (params.id || `sb-${Date.now().toString(36)}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || 'sb-plan';
  const title = String(params.title || 'Cinema 33 Storyboard').trim().slice(0, 120);
  const engine: CinemaEngine = params.engine || 'cinema_25d_cpu';
  const orientation = params.orientation === 'vertical' ? 'vertical' : 'horizontal';
  const castIds = (params.castIds || []).slice(0, 5);

  const rawBeats = (params.beats || []).map((b) => String(b).trim()).filter(Boolean);
  const count = rawBeats.length > 0
    ? Math.min(12, rawBeats.length)
    : Math.max(3, Math.min(12, Math.round(params.shotCount ?? 6)));

  const usedPresetIds = new Set<string>();
  const shots: StoryboardShot[] = [];
  let totalDur = 0;
  let totalUsd = 0;
  let totalBrl = 0;

  for (let i = 0; i < count; i++) {
    const spec = ROLE_SEQUENCE[i % ROLE_SEQUENCE.length]!;
    const candidates = CAMERA_PRESETS.filter(
      (p) => spec.categories.includes(p.category) && !usedPresetIds.has(p.id),
    );
    const fallback = CAMERA_PRESETS.filter((p) => !usedPresetIds.has(p.id));
    const chosen = candidates[i % Math.max(1, candidates.length)] || fallback[0] || CAMERA_PRESETS[i % CAMERA_PRESETS.length]!;
    usedPresetIds.add(chosen.id);

    const est = estimateCinemaShot({
      engine,
      cameraPresetId: chosen.id,
      durationSec: spec.defaultDur,
      kind: 'video',
    });
    const beatText = rawBeats[i] || `${title} — ${spec.role} visual beat #${i + 1}`;
    shots.push({
      index: i + 1,
      id: `${id}-s${String(i + 1).padStart(2, '0')}`,
      role: spec.role,
      durationSec: spec.defaultDur,
      visualPrompt: `${beatText}. ${chosen.promptModifier}.`,
      cameraPresetId: chosen.id,
      cameraPresetName: chosen.name,
      cameraCategory: chosen.category,
      lensMm: chosen.lensMm,
      aperture: chosen.aperture,
      castIds,
      estimatedUsd: est.estimatedUsd,
      estimatedBrl: est.estimatedBrl,
    });
    totalDur += spec.defaultDur;
    totalUsd += est.estimatedUsd;
    totalBrl += est.estimatedBrl;
  }

  let cursor = 0;
  const tlInput: TimelineExportInput = {
    projectId: id,
    title,
    fps: 30,
    width: orientation === 'vertical' ? 1080 : 1920,
    height: orientation === 'vertical' ? 1920 : 1080,
    clips: shots.map((s) => {
      const c = {
        id: s.id,
        name: `${s.role.toUpperCase()} - ${s.cameraPresetName}`,
        startSec: cursor,
        durationSec: s.durationSec,
        note: s.visualPrompt.slice(0, 120),
      };
      cursor += s.durationSec;
      return c;
    }),
  };

  return {
    id,
    title,
    engine,
    orientation,
    totalDurationSec: totalDur,
    totalEstimatedUsd: Number(totalUsd.toFixed(4)),
    totalEstimatedBrl: Number(totalBrl.toFixed(2)),
    shots,
    fcpxml: buildFcpxml(tlInput),
    edl: buildCmx3600Edl(tlInput),
  };
}
