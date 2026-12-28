export type CameraCategory =
  | 'push'
  | 'pull'
  | 'pan'
  | 'orbital'
  | 'aerial'
  | 'handheld'
  | 'optical'
  | 'dramatic';

export interface CameraPresetSpec {
  id: string;
  name: string;
  category: CameraCategory;
  lensMm: 24 | 35 | 50 | 85;
  aperture: 'f/1.4' | 'f/2.0' | 'f/2.8' | 'f/5.6' | 'f/8';
  intensity: 'subtle' | 'medium' | 'dynamic';
  promptModifier: string;
  comfyParams: {
    motionType: string;
    strength: number;
    zoomDelta: number;
    panX: number;
    panY: number;
    tiltDeg: number;
  };
  cssCurve: {
    scaleFrom: number;
    scaleTo: number;
    txFrom: number;
    txTo: number;
    tyFrom: number;
    tyTo: number;
    rotFrom: number;
    rotTo: number;
    easing: 'linear' | 'easeOutCubic' | 'easeInOutCubic' | 'easeOutBack';
    shakePx?: number;
  };
}

/**
 * 30 DOP cinematic camera motion presets for Cinema 33.
 * Works across all 3 engines: Cinema 2.5D CPU, ComfyUI Local GPU, and Higgsfield Cloud BYOK.
 */
export const CAMERA_PRESETS: CameraPresetSpec[] = [
  { id: 'dolly_in_slow', name: 'Dolly In Slow', category: 'push', lensMm: 50, aperture: 'f/2.0', intensity: 'subtle', promptModifier: 'slow deliberate dolly-in camera movement toward subject, shallow depth of field, cinema lens', comfyParams: { motionType: 'zoom_in', strength: 0.45, zoomDelta: 0.14, panX: 0, panY: 0, tiltDeg: 0 }, cssCurve: { scaleFrom: 1.0, scaleTo: 1.14, txFrom: 0, txTo: 0, tyFrom: 0, tyTo: -8, rotFrom: 0, rotTo: 0, easing: 'easeInOutCubic' } },
  { id: 'dolly_in_dramatic', name: 'Dolly In Dramatic', category: 'push', lensMm: 35, aperture: 'f/1.4', intensity: 'dynamic', promptModifier: 'fast dramatic push-in dolly shot escalating tension, cinematic anamorphic flare', comfyParams: { motionType: 'zoom_in', strength: 0.85, zoomDelta: 0.28, panX: 0, panY: 0, tiltDeg: 0 }, cssCurve: { scaleFrom: 1.0, scaleTo: 1.28, txFrom: 0, txTo: 0, tyFrom: 6, tyTo: -14, rotFrom: 0, rotTo: 0, easing: 'easeOutCubic' } },
  { id: 'crash_zoom', name: 'Crash Zoom', category: 'push', lensMm: 35, aperture: 'f/2.8', intensity: 'dynamic', promptModifier: 'explosive crash zoom punch-in onto focal point, crisp kinetic energy', comfyParams: { motionType: 'zoom_in', strength: 1.0, zoomDelta: 0.36, panX: 0, panY: 0, tiltDeg: 0 }, cssCurve: { scaleFrom: 0.96, scaleTo: 1.34, txFrom: 0, txTo: 0, tyFrom: 0, tyTo: -6, rotFrom: 0, rotTo: -0.6, easing: 'easeOutBack' } },
  { id: 'macro_creep', name: 'Macro Creep', category: 'push', lensMm: 85, aperture: 'f/1.4', intensity: 'subtle', promptModifier: 'ultra-subtle macro lens creep forward, silky bokeh background separation', comfyParams: { motionType: 'zoom_in', strength: 0.25, zoomDelta: 0.08, panX: 0, panY: 0, tiltDeg: 0 }, cssCurve: { scaleFrom: 1.02, scaleTo: 1.1, txFrom: 0, txTo: 4, tyFrom: 0, tyTo: -4, rotFrom: 0, rotTo: 0, easing: 'linear' } },
  { id: 'dolly_out_reveal', name: 'Dolly Out Reveal', category: 'pull', lensMm: 24, aperture: 'f/5.6', intensity: 'medium', promptModifier: 'smooth pull-back dolly out revealing wider environment and scale', comfyParams: { motionType: 'zoom_out', strength: 0.65, zoomDelta: -0.18, panX: 0, panY: 0, tiltDeg: 0 }, cssCurve: { scaleFrom: 1.24, scaleTo: 1.0, txFrom: 0, txTo: 0, tyFrom: -10, tyTo: 0, rotFrom: 0, rotTo: 0, easing: 'easeOutCubic' } },
  { id: 'vertigo_zolly', name: 'Vertigo (Dolly Zoom)', category: 'pull', lensMm: 50, aperture: 'f/2.8', intensity: 'dynamic', promptModifier: 'classic Hitchcock vertigo dolly-zoom warping background perspective while subject holds frame', comfyParams: { motionType: 'dolly_zoom', strength: 0.9, zoomDelta: -0.22, panX: 0, panY: 0, tiltDeg: 0 }, cssCurve: { scaleFrom: 1.32, scaleTo: 1.04, txFrom: 0, txTo: 0, tyFrom: -16, tyTo: 4, rotFrom: -0.8, rotTo: 0.4, easing: 'easeInOutCubic' } },
  { id: 'pull_back_hero', name: 'Pull-Back Monument', category: 'pull', lensMm: 24, aperture: 'f/8', intensity: 'medium', promptModifier: 'grand steady pull-back revealing massive architectural context, sharp deep focus', comfyParams: { motionType: 'zoom_out', strength: 0.72, zoomDelta: -0.2, panX: 0, panY: -0.05, tiltDeg: 0 }, cssCurve: { scaleFrom: 1.28, scaleTo: 1.0, txFrom: -8, txTo: 0, tyFrom: -12, tyTo: 0, rotFrom: 0, rotTo: 0, easing: 'easeInOutCubic' } },
  { id: 'pan_left_editorial', name: 'Pan Left Editorial', category: 'pan', lensMm: 35, aperture: 'f/2.8', intensity: 'subtle', promptModifier: 'controlled tripod pan right-to-left across editorial scene, silky motion blur', comfyParams: { motionType: 'pan_left', strength: 0.5, zoomDelta: 0.04, panX: -0.2, panY: 0, tiltDeg: 0 }, cssCurve: { scaleFrom: 1.12, scaleTo: 1.12, txFrom: 34, txTo: -34, tyFrom: 0, tyTo: 0, rotFrom: 0, rotTo: 0, easing: 'easeInOutCubic' } },
  { id: 'pan_right_reveal', name: 'Pan Right Reveal', category: 'pan', lensMm: 35, aperture: 'f/2.8', intensity: 'medium', promptModifier: 'smooth horizontal slider pan left-to-right unveiling key subject', comfyParams: { motionType: 'pan_right', strength: 0.55, zoomDelta: 0.04, panX: 0.22, panY: 0, tiltDeg: 0 }, cssCurve: { scaleFrom: 1.12, scaleTo: 1.12, txFrom: -36, txTo: 36, tyFrom: 0, tyTo: 0, rotFrom: 0, rotTo: 0, easing: 'easeOutCubic' } },
  { id: 'whip_pan_left', name: 'Whip Pan Left', category: 'pan', lensMm: 24, aperture: 'f/2.8', intensity: 'dynamic', promptModifier: 'energetic whip pan left transition with crisp horizontal motion streak', comfyParams: { motionType: 'pan_left', strength: 0.95, zoomDelta: 0.06, panX: -0.45, panY: 0, tiltDeg: 0 }, cssCurve: { scaleFrom: 1.16, scaleTo: 1.12, txFrom: 56, txTo: -24, tyFrom: 0, tyTo: 0, rotFrom: -1.4, rotTo: 0, easing: 'easeOutBack' } },
  { id: 'whip_pan_right', name: 'Whip Pan Right', category: 'pan', lensMm: 24, aperture: 'f/2.8', intensity: 'dynamic', promptModifier: 'energetic whip pan right transition locking hard onto payoff', comfyParams: { motionType: 'pan_right', strength: 0.95, zoomDelta: 0.06, panX: 0.45, panY: 0, tiltDeg: 0 }, cssCurve: { scaleFrom: 1.16, scaleTo: 1.12, txFrom: -56, txTo: 24, tyFrom: 0, tyTo: 0, rotFrom: 1.4, rotTo: 0, easing: 'easeOutBack' } },
  { id: 'tilt_up_hero', name: 'Tilt Up Hero', category: 'pan', lensMm: 24, aperture: 'f/5.6', intensity: 'medium', promptModifier: 'heroic vertical tilt-up from shadows to illuminated apex', comfyParams: { motionType: 'tilt_up', strength: 0.6, zoomDelta: 0.06, panX: 0, panY: -0.25, tiltDeg: 0 }, cssCurve: { scaleFrom: 1.14, scaleTo: 1.12, txFrom: 0, txTo: 0, tyFrom: 34, tyTo: -28, rotFrom: 0, rotTo: 0, easing: 'easeInOutCubic' } },
  { id: 'tilt_down_dossier', name: 'Tilt Down Dossier', category: 'pan', lensMm: 35, aperture: 'f/2.8', intensity: 'subtle', promptModifier: 'calm investigative tilt-down revealing evidence board and figures', comfyParams: { motionType: 'tilt_down', strength: 0.5, zoomDelta: 0.04, panX: 0, panY: 0.22, tiltDeg: 0 }, cssCurve: { scaleFrom: 1.12, scaleTo: 1.12, txFrom: 0, txTo: 0, tyFrom: -30, tyTo: 24, rotFrom: 0, rotTo: 0, easing: 'easeInOutCubic' } },
  { id: 'orbit_left_180', name: 'Orbit Left Parallax', category: 'orbital', lensMm: 50, aperture: 'f/2.0', intensity: 'medium', promptModifier: 'smooth 3D orbital tracking arc counterclockwise around centerpiece', comfyParams: { motionType: 'orbit_left', strength: 0.72, zoomDelta: 0.08, panX: -0.28, panY: 0, tiltDeg: -3 }, cssCurve: { scaleFrom: 1.08, scaleTo: 1.15, txFrom: 28, txTo: -28, tyFrom: 8, tyTo: -6, rotFrom: -1.6, rotTo: 1.6, easing: 'easeInOutCubic' } },
  { id: 'orbit_right_180', name: 'Orbit Right Parallax', category: 'orbital', lensMm: 50, aperture: 'f/2.0', intensity: 'medium', promptModifier: 'smooth 3D orbital tracking arc clockwise around centerpiece with rim lighting', comfyParams: { motionType: 'orbit_right', strength: 0.72, zoomDelta: 0.08, panX: 0.28, panY: 0, tiltDeg: 3 }, cssCurve: { scaleFrom: 1.08, scaleTo: 1.15, txFrom: -28, txTo: 28, tyFrom: 8, tyTo: -6, rotFrom: 1.6, rotTo: -1.6, easing: 'easeInOutCubic' } },
  { id: 'bullet_time_arc', name: 'Bullet-Time Arc', category: 'orbital', lensMm: 35, aperture: 'f/1.4', intensity: 'dynamic', promptModifier: 'frozen-moment matrix bullet-time semi-circular arc around subject, crisp particles', comfyParams: { motionType: 'orbit_right', strength: 0.95, zoomDelta: 0.16, panX: 0.4, panY: -0.05, tiltDeg: 5 }, cssCurve: { scaleFrom: 1.06, scaleTo: 1.22, txFrom: -40, txTo: 36, tyFrom: 10, tyTo: -12, rotFrom: -2.4, rotTo: 2.0, easing: 'easeOutCubic' } },
  { id: 'crane_up_majestic', name: 'Crane Up Majestic', category: 'aerial', lensMm: 24, aperture: 'f/8', intensity: 'medium', promptModifier: 'sweeping crane boom rising high above subject opening horizon scale', comfyParams: { motionType: 'crane_up', strength: 0.7, zoomDelta: -0.1, panX: 0, panY: -0.32, tiltDeg: 0 }, cssCurve: { scaleFrom: 1.18, scaleTo: 1.02, txFrom: 0, txTo: 0, tyFrom: 28, tyTo: -26, rotFrom: 0, rotTo: 0, easing: 'easeInOutCubic' } },
  { id: 'crane_down_entry', name: 'Crane Down Entry', category: 'aerial', lensMm: 24, aperture: 'f/5.6', intensity: 'medium', promptModifier: 'descending jib crane shot gliding smoothly into intimate eye-level frame', comfyParams: { motionType: 'crane_down', strength: 0.68, zoomDelta: 0.14, panX: 0, panY: 0.28, tiltDeg: 0 }, cssCurve: { scaleFrom: 1.02, scaleTo: 1.18, txFrom: 0, txTo: 0, tyFrom: -28, tyTo: 12, rotFrom: 0, rotTo: 0, easing: 'easeOutCubic' } },
  { id: 'fpv_dive', name: 'FPV Drone Dive', category: 'aerial', lensMm: 24, aperture: 'f/5.6', intensity: 'dynamic', promptModifier: 'high-speed acrobatic FPV drone dive sweeping low past foreground geometry', comfyParams: { motionType: 'fpv_dive', strength: 1.0, zoomDelta: 0.34, panX: 0.18, panY: 0.22, tiltDeg: 6 }, cssCurve: { scaleFrom: 0.96, scaleTo: 1.32, txFrom: -24, txTo: 20, tyFrom: -32, tyTo: 14, rotFrom: -4.2, rotTo: 1.2, easing: 'easeOutCubic' } },
  { id: 'drone_flyover', name: 'Drone Flyover', category: 'aerial', lensMm: 24, aperture: 'f/8', intensity: 'subtle', promptModifier: 'calm high-altitude aerial flyover forward with atmospheric depth haze', comfyParams: { motionType: 'zoom_in', strength: 0.55, zoomDelta: 0.16, panX: 0.08, panY: -0.08, tiltDeg: 0 }, cssCurve: { scaleFrom: 1.02, scaleTo: 1.18, txFrom: -16, txTo: 16, tyFrom: 14, tyTo: -14, rotFrom: 0, rotTo: 0, easing: 'linear' } },
  { id: 'handheld_doc', name: 'Handheld Documentary', category: 'handheld', lensMm: 35, aperture: 'f/2.0', intensity: 'subtle', promptModifier: 'organic shoulder-rig documentary handheld micro-breathing, authentic cinema verite', comfyParams: { motionType: 'handheld', strength: 0.42, zoomDelta: 0.05, panX: 0.04, panY: 0.03, tiltDeg: 1 }, cssCurve: { scaleFrom: 1.05, scaleTo: 1.1, txFrom: -8, txTo: 8, tyFrom: 4, tyTo: -4, rotFrom: -0.6, rotTo: 0.6, easing: 'linear', shakePx: 3.5 } },
  { id: 'handheld_urgent', name: 'Handheld Urgent', category: 'handheld', lensMm: 35, aperture: 'f/2.8', intensity: 'dynamic', promptModifier: 'tense handheld chase camera breathing with slight urgency and natural inertia', comfyParams: { motionType: 'handheld', strength: 0.78, zoomDelta: 0.12, panX: 0.08, panY: 0.06, tiltDeg: 2 }, cssCurve: { scaleFrom: 1.08, scaleTo: 1.16, txFrom: -14, txTo: 14, tyFrom: 8, tyTo: -8, rotFrom: -1.3, rotTo: 1.3, easing: 'linear', shakePx: 7.5 } },
  { id: 'snorricam_lock', name: 'Snorricam Lock', category: 'handheld', lensMm: 24, aperture: 'f/2.8', intensity: 'dynamic', promptModifier: 'chest-mounted snorricam keeping subject centered while background rotates dynamically', comfyParams: { motionType: 'snorricam', strength: 0.85, zoomDelta: 0.1, panX: 0, panY: 0, tiltDeg: 4 }, cssCurve: { scaleFrom: 1.12, scaleTo: 1.18, txFrom: 0, txTo: 0, tyFrom: 0, tyTo: 0, rotFrom: -2.8, rotTo: 2.8, easing: 'easeInOutCubic', shakePx: 4 } },
  { id: 'rack_focus_in', name: 'Rack Focus Pull', category: 'optical', lensMm: 85, aperture: 'f/1.4', intensity: 'subtle', promptModifier: 'silky optical rack focus shifting from blurred foreground object to razor-sharp subject', comfyParams: { motionType: 'rack_focus', strength: 0.4, zoomDelta: 0.06, panX: 0, panY: 0, tiltDeg: 0 }, cssCurve: { scaleFrom: 1.0, scaleTo: 1.07, txFrom: 0, txTo: 0, tyFrom: 0, tyTo: 0, rotFrom: 0, rotTo: 0, easing: 'easeOutCubic' } },
  { id: 'anamorphic_glide', name: 'Anamorphic Glide', category: 'optical', lensMm: 50, aperture: 'f/2.0', intensity: 'medium', promptModifier: 'wide anamorphic 2.39:1 horizontal glide with subtle blue-amber edge flare', comfyParams: { motionType: 'pan_right', strength: 0.6, zoomDelta: 0.08, panX: 0.2, panY: 0, tiltDeg: 0 }, cssCurve: { scaleFrom: 1.1, scaleTo: 1.14, txFrom: -26, txTo: 26, tyFrom: 0, tyTo: -4, rotFrom: 0, rotTo: 0, easing: 'easeInOutCubic' } },
  { id: 'tilt_shift_mini', name: 'Tilt-Shift Miniature', category: 'optical', lensMm: 85, aperture: 'f/2.8', intensity: 'subtle', promptModifier: 'selective plane tilt-shift lens aesthetic giving clean architectural diorama feel', comfyParams: { motionType: 'tilt_down', strength: 0.45, zoomDelta: 0.06, panX: 0, panY: 0.14, tiltDeg: 0 }, cssCurve: { scaleFrom: 1.04, scaleTo: 1.12, txFrom: -10, txTo: 10, tyFrom: -10, tyTo: 10, rotFrom: 0, rotTo: 0, easing: 'linear' } },
  { id: 'dutch_angle_noir', name: 'Dutch Angle Noir', category: 'dramatic', lensMm: 35, aperture: 'f/2.0', intensity: 'medium', promptModifier: 'cinematic canted Dutch angle tilt with dramatic chiaroscuro rim lighting', comfyParams: { motionType: 'dutch_tilt', strength: 0.72, zoomDelta: 0.1, panX: -0.06, panY: 0, tiltDeg: -7 }, cssCurve: { scaleFrom: 1.12, scaleTo: 1.2, txFrom: -12, txTo: 12, tyFrom: 6, tyTo: -8, rotFrom: -4.8, rotTo: -2.0, easing: 'easeOutCubic' } },
  { id: 'low_angle_power', name: 'Low-Angle Power', category: 'dramatic', lensMm: 24, aperture: 'f/2.8', intensity: 'medium', promptModifier: 'imposing low-angle hero framing pushing slightly upward toward towering figure', comfyParams: { motionType: 'tilt_up', strength: 0.65, zoomDelta: 0.12, panX: 0, panY: -0.18, tiltDeg: 0 }, cssCurve: { scaleFrom: 1.04, scaleTo: 1.16, txFrom: 0, txTo: 0, tyFrom: 22, tyTo: -16, rotFrom: 0, rotTo: 0, easing: 'easeOutCubic' } },
  { id: 'overhead_godseye', name: 'Overhead God’s-Eye', category: 'dramatic', lensMm: 24, aperture: 'f/8', intensity: 'subtle', promptModifier: 'symmetrical top-down 90-degree overhead shot rotating gently like a blueprint reveal', comfyParams: { motionType: 'rotate_cw', strength: 0.55, zoomDelta: 0.08, panX: 0, panY: 0, tiltDeg: 8 }, cssCurve: { scaleFrom: 1.1, scaleTo: 1.16, txFrom: 0, txTo: 0, tyFrom: 0, tyTo: 0, rotFrom: -3.0, rotTo: 3.0, easing: 'easeInOutCubic' } },
  { id: 'static_tripod_lock', name: 'Static Tripod Lock', category: 'optical', lensMm: 50, aperture: 'f/5.6', intensity: 'subtle', promptModifier: 'locked-off commercial cinema tripod frame, rock-solid editorial precision', comfyParams: { motionType: 'static', strength: 0.0, zoomDelta: 0.0, panX: 0, panY: 0, tiltDeg: 0 }, cssCurve: { scaleFrom: 1.0, scaleTo: 1.02, txFrom: 0, txTo: 0, tyFrom: 0, tyTo: 0, rotFrom: 0, rotTo: 0, easing: 'linear' } },
];

export function getCameraPresetById(id: string): CameraPresetSpec {
  return CAMERA_PRESETS.find((p) => p.id === id) || CAMERA_PRESETS[0]!;
}
