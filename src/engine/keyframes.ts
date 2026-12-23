import type { Clip, Keyframe, KeyframeEasing, KeyframeProperty } from './types.ts';

export const KEYFRAME_PROPERTIES: KeyframeProperty[] = [
  'positionX',
  'positionY',
  'scale',
  'rotation',
  'opacity',
  'volume',
];

export const KEYFRAME_DEFAULTS: Record<KeyframeProperty, number> = {
  positionX: 0, // percent of frame width offset from center
  positionY: 0, // percent of frame height offset from center
  scale: 1,
  rotation: 0, // degrees, on top of static 0/90/180/270 rotation
  opacity: 1,
  volume: 1,
};

export const KEYFRAME_RANGES: Record<KeyframeProperty, { min: number; max: number }> = {
  positionX: { min: -100, max: 100 },
  positionY: { min: -100, max: 100 },
  scale: { min: 0.1, max: 4 },
  rotation: { min: -360, max: 360 },
  opacity: { min: 0, max: 1 },
  volume: { min: 0, max: 2 },
};

export function clampKeyframeValue(prop: KeyframeProperty, value: number): number {
  const { min, max } = KEYFRAME_RANGES[prop];
  if (!Number.isFinite(value)) return KEYFRAME_DEFAULTS[prop];
  return Math.min(max, Math.max(min, value));
}

function applyEasing(easing: KeyframeEasing | undefined, p: number): number {
  switch (easing) {
    case 'ease-in':
      return p * p;
    case 'ease-out':
      return 1 - (1 - p) * (1 - p);
    case 'ease-in-out':
      return p * p * (3 - 2 * p);
    default:
      return p;
  }
}

/** Sort by time and drop duplicates (last one wins), clamping values. */
export function normalizeKeyframes(
  prop: KeyframeProperty,
  list: Keyframe[] | undefined,
): Keyframe[] {
  if (!list || list.length === 0) return [];
  const byTime = new Map<number, Keyframe>();
  for (const kf of list) {
    if (!Number.isFinite(kf.time) || !Number.isFinite(kf.value)) continue;
    const time = Math.max(0, Math.round(kf.time * 1000) / 1000);
    byTime.set(time, {
      time,
      value: clampKeyframeValue(prop, kf.value),
      easing: kf.easing ?? 'linear',
    });
  }
  return [...byTime.values()].sort((a, b) => a.time - b.time);
}

export function keyframesFor(clip: Clip, prop: KeyframeProperty): Keyframe[] {
  return normalizeKeyframes(prop, clip.keyframes?.[prop]);
}

export function hasKeyframes(clip: Clip, prop?: KeyframeProperty): boolean {
  if (!clip.keyframes) return false;
  if (prop) return (clip.keyframes[prop]?.length ?? 0) > 0;
  return KEYFRAME_PROPERTIES.some((p) => (clip.keyframes?.[p]?.length ?? 0) > 0);
}

/** Interpolated value at clip-local time; fallback when no keyframes. */
export function keyframeValueAt(
  list: Keyframe[] | undefined,
  localTime: number,
  fallback: number,
): number {
  if (!list || list.length === 0) return fallback;
  const sorted = [...list].sort((a, b) => a.time - b.time);
  const t = Number.isFinite(localTime) ? localTime : 0;
  if (t <= sorted[0].time) return sorted[0].value;
  const last = sorted[sorted.length - 1];
  if (t >= last.time) return last.value;
  for (let i = 0; i < sorted.length - 1; i += 1) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (t >= a.time && t <= b.time) {
      const span = b.time - a.time;
      const p = span <= 0 ? 1 : (t - a.time) / span;
      return a.value + (b.value - a.value) * applyEasing(a.easing, p);
    }
  }
  return last.value;
}

export interface MotionState {
  positionX: number;
  positionY: number;
  scale: number;
  rotation: number;
  opacity: number;
  volume: number;
}

/** Full motion state of a clip at clip-local time (keyframes over static transform). */
export function motionAt(clip: Clip, localTime: number): MotionState {
  const tr = clip.transform ?? {};
  return {
    positionX: keyframeValueAt(clip.keyframes?.positionX, localTime, tr.xPct ?? 0),
    positionY: keyframeValueAt(clip.keyframes?.positionY, localTime, tr.yPct ?? 0),
    scale: keyframeValueAt(clip.keyframes?.scale, localTime, tr.scale ?? 1),
    rotation: keyframeValueAt(clip.keyframes?.rotation, localTime, tr.rotationDeg ?? 0),
    opacity: keyframeValueAt(clip.keyframes?.opacity, localTime, tr.opacity ?? 1),
    volume: keyframeValueAt(clip.keyframes?.volume, localTime, clip.volume ?? 1),
  };
}

export function upsertKeyframe(
  clip: Clip,
  prop: KeyframeProperty,
  time: number,
  value: number,
  easing: KeyframeEasing = 'linear',
): Clip {
  const existing = keyframesFor(clip, prop).filter(
    (kf) => Math.abs(kf.time - time) > 0.001,
  );
  const next = normalizeKeyframes(prop, [
    ...existing,
    { time: Math.max(0, time), value, easing },
  ]);
  return { ...clip, keyframes: { ...clip.keyframes, [prop]: next } };
}

export function removeKeyframe(clip: Clip, prop: KeyframeProperty, time: number): Clip {
  const next = keyframesFor(clip, prop).filter((kf) => Math.abs(kf.time - time) > 0.001);
  const keyframes = { ...clip.keyframes };
  if (next.length === 0) delete keyframes[prop];
  else keyframes[prop] = next;
  return { ...clip, keyframes };
}

export function moveKeyframe(
  clip: Clip,
  prop: KeyframeProperty,
  fromTime: number,
  toTime: number,
): Clip {
  const list = keyframesFor(clip, prop);
  const found = list.find((kf) => Math.abs(kf.time - fromTime) <= 0.001);
  if (!found) return clip;
  const rest = list.filter((kf) => Math.abs(kf.time - fromTime) > 0.001);
  const next = normalizeKeyframes(prop, [...rest, { ...found, time: Math.max(0, toTime) }]);
  return { ...clip, keyframes: { ...clip.keyframes, [prop]: next } };
}

function fmt(n: number): string {
  const r = Number(n.toFixed(4));
  return Object.is(r, -0) ? '0' : r.toString();
}

function easingExpr(easing: KeyframeEasing | undefined, p: string): string {
  switch (easing) {
    case 'ease-in':
      return `((${p})*(${p}))`;
    case 'ease-out':
      return `(1-(1-(${p}))*(1-(${p})))`;
    case 'ease-in-out':
      return `((${p})*(${p})*(3-2*(${p})))`;
    default:
      return `(${p})`;
  }
}

/**
 * FFmpeg expression (variable `t`) matching keyframeValueAt.
 * offsetSec shifts clip-local keyframe times to the expression's time base
 * (timeline-absolute for video overlay/scale, clip-local for audio volume).
 */
export function ffmpegKeyframeExpression(
  prop: KeyframeProperty,
  list: Keyframe[] | undefined,
  offsetSec: number,
  fallback: number,
): string {
  const sorted = normalizeKeyframes(prop, list);
  if (sorted.length === 0) return fmt(fallback);
  let expr = fmt(sorted[sorted.length - 1].value);
  for (let i = sorted.length - 2; i >= 0; i -= 1) {
    const a = sorted[i];
    const b = sorted[i + 1];
    const t0 = a.time + offsetSec;
    const t1 = b.time + offsetSec;
    const p = `(t-${fmt(t0)})/${fmt(Math.max(0.001, t1 - t0))}`;
    const seg = `(${fmt(a.value)}+(${fmt(b.value - a.value)})*${easingExpr(a.easing, p)})`;
    expr = `if(lt(t,${fmt(t1)}),${seg},${expr})`;
  }
  const firstT = sorted[0].time + offsetSec;
  return `if(lt(t,${fmt(firstT)}),${fmt(sorted[0].value)},${expr})`;
}
