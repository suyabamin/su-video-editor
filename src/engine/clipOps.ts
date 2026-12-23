import type { Clip, ClipId } from './types.ts';

export const MIN_CLIP_SEC = 0.1;
const EPSILON = 1e-9;
export const SPEED_PRESETS = [0.5, 1, 2] as const;

function getSafeSpeed(c: Clip): number {
  const s = c.speed ?? 1;
  return Number.isFinite(s) && s > 0 ? s : 1;
}

/** Return the raw source duration of a clip in seconds (outPoint - inPoint). */
export function clipDuration(c: Clip): number {
  return Math.max(0, c.outPoint - c.inPoint);
}

/** Return the duration of a clip on the timeline in seconds ((outPoint - inPoint) / speed). */
export function clipTimelineDuration(c: Clip): number {
  return clipDuration(c) / getSafeSpeed(c);
}

/** Return the timeline end position (seconds) of a clip. */
export function clipEnd(c: Clip): number {
  return c.startOnTimeline + clipTimelineDuration(c);
}

/** Return the maximum end time across all clips, or 0 if there are none. */
export function timelineEnd(clips: Clip[]): number {
  let maxEnd = 0;
  for (const clip of clips) {
    const end = clipEnd(clip);
    if (end > maxEnd) {
      maxEnd = end;
    }
  }
  return maxEnd;
}

/** Return the clip on the given track whose range [start, end) contains t. */
export function clipAtTime(clips: Clip[], trackClipIds: ClipId[], t: number): Clip | undefined {
  const trackSet = new Set(trackClipIds);
  for (const clip of clips) {
    if (!trackSet.has(clip.id)) continue;
    if (t >= clip.startOnTimeline - EPSILON && t < clipEnd(clip) - EPSILON) {
      return clip;
    }
  }
  return undefined;
}

/** Return source media time (seconds) corresponding to the given timeline playhead. */
export function sourceTimeAt(c: Clip, playhead: number): number {
  return c.inPoint + (playhead - c.startOnTimeline) * getSafeSpeed(c);
}

/** Snap and set clip speed to the nearest preset of [0.5, 1, 2]. */
export function setSpeed(c: Clip, speed: number): Clip {
  if (!Number.isFinite(speed)) {
    return c;
  }
  let nearest: number = SPEED_PRESETS[0];
  let bestDiff = Math.abs(speed - nearest);
  for (const preset of SPEED_PRESETS) {
    const diff = Math.abs(speed - preset);
    if (diff < bestDiff) {
      bestDiff = diff;
      nearest = preset;
    }
  }
  return {
    ...c,
    speed: nearest,
  };
}

/** Trim the left edge of a clip, clamping to source bounds and MIN_CLIP_SEC. */
export function trimLeft(c: Clip, newStart: number, sourceDuration: number): Clip {
  void sourceDuration;
  const speed = getSafeSpeed(c);
  const end = clipEnd(c);
  const minStart = Math.max(0, c.startOnTimeline - c.inPoint / speed);
  const maxStart = Math.max(minStart, end - MIN_CLIP_SEC);
  const clampedStart = Number.isFinite(newStart)
    ? Math.min(maxStart, Math.max(minStart, newStart))
    : c.startOnTimeline;
  const delta = clampedStart - c.startOnTimeline;
  const inPoint = Math.max(0, c.inPoint + delta * speed);

  return {
    ...c,
    startOnTimeline: clampedStart,
    inPoint,
  };
}

/** Trim the right edge of a clip, clamping to source bounds and MIN_CLIP_SEC. */
export function trimRight(c: Clip, newEnd: number, sourceDuration: number): Clip {
  const speed = getSafeSpeed(c);
  const minEnd = c.startOnTimeline + MIN_CLIP_SEC;
  const maxEnd = Math.max(minEnd, c.startOnTimeline + (sourceDuration - c.inPoint) / speed);
  const clampedEnd = Number.isFinite(newEnd)
    ? Math.min(maxEnd, Math.max(minEnd, newEnd))
    : clipEnd(c);
  const outPoint = c.inPoint + (clampedEnd - c.startOnTimeline) * speed;

  return {
    ...c,
    outPoint,
  };
}

/** Split a clip at timeline time t if t is at least MIN_CLIP_SEC from both ends. */
export function splitAt(c: Clip, t: number, newId: ClipId): [Clip, Clip] | null {
  if (!Number.isFinite(t)) {
    return null;
  }
  const start = c.startOnTimeline;
  const end = clipEnd(c);
  if (t - start < MIN_CLIP_SEC - EPSILON || end - t < MIN_CLIP_SEC - EPSILON) {
    return null;
  }

  const splitSourceTime = sourceTimeAt(c, t);
  const left: Clip = {
    ...c,
    outPoint: splitSourceTime,
  };
  const right: Clip = {
    ...c,
    id: newId,
    startOnTimeline: t,
    inPoint: splitSourceTime,
  };
  return [left, right];
}

/** Move a clip to a new timeline start time, clamping to >= 0. */
export function moveClip(c: Clip, newStart: number): Clip {
  const startOnTimeline = Number.isFinite(newStart) ? Math.max(0, newStart) : c.startOnTimeline;
  return {
    ...c,
    startOnTimeline,
  };
}

/** Return another clip on the same track whose range overlaps candidate, if any. */
export function findOverlap(clips: Clip[], candidate: Clip, excludeId?: ClipId): Clip | undefined {
  const candStart = candidate.startOnTimeline;
  const candEnd = clipEnd(candidate);

  for (const other of clips) {
    if (other.trackId !== candidate.trackId) continue;
    if (other.id === candidate.id) continue;
    if (excludeId !== undefined && other.id === excludeId) continue;

    const otherStart = other.startOnTimeline;
    const otherEnd = clipEnd(other);
    if (candStart < otherEnd - EPSILON && otherStart < candEnd - EPSILON) {
      return other;
    }
  }
  return undefined;
}

const ROTATION_STEPS: readonly (0 | 90 | 180 | 270)[] = [0, 90, 180, 270];

/** Clamp and set clip volume within [0, 2]. */
export function setVolume(c: Clip, v: number): Clip {
  const volume = Number.isFinite(v) ? Math.min(2, Math.max(0, v)) : (c.volume ?? 1);
  return {
    ...c,
    volume,
  };
}

/** Set audio fade-in and fade-out durations, scaling proportionally if they exceed duration. */
export function setFades(c: Clip, fadeIn: number, fadeOut: number, duration: number): Clip {
  const safeDur = Number.isFinite(duration) && duration > 0 ? duration : 0;
  let fIn = Number.isFinite(fadeIn) ? Math.max(0, fadeIn) : 0;
  let fOut = Number.isFinite(fadeOut) ? Math.max(0, fadeOut) : 0;

  const total = fIn + fOut;
  if (total > safeDur && total > 0) {
    const scale = safeDur / total;
    fIn = fIn * scale;
    fOut = fOut * scale;
  }

  return {
    ...c,
    fadeInSec: fIn,
    fadeOutSec: fOut,
  };
}

/** Cycle clip rotation by 90 degrees clockwise or counterclockwise. */
export function rotateClip(c: Clip, direction: 'cw' | 'ccw'): Clip {
  const current = c.rotation ?? 0;
  const idx = ROTATION_STEPS.indexOf(current);
  const step = direction === 'cw' ? 1 : -1;
  const nextIdx = (idx + step + ROTATION_STEPS.length) % ROTATION_STEPS.length;
  return {
    ...c,
    rotation: ROTATION_STEPS[nextIdx],
  };
}

/** Toggle horizontal or vertical flip on a clip. */
export function toggleFlip(c: Clip, axis: 'h' | 'v'): Clip {
  if (axis === 'h') {
    return {
      ...c,
      flipH: !(c.flipH ?? false),
    };
  }
  return {
    ...c,
    flipV: !(c.flipV ?? false),
  };
}

/** Return 0..1 gain at clip-local time t given fadeIn and fadeOut durations. */
export function fadeGain(
  t: number,
  clipDurationSec: number,
  fadeIn: number,
  fadeOut: number,
): number {
  if (!Number.isFinite(t) || !Number.isFinite(clipDurationSec) || clipDurationSec <= 0) {
    return 0;
  }
  const clampedT = Math.min(clipDurationSec, Math.max(0, t));
  const inGain = fadeIn > 0 ? Math.min(1, clampedT / fadeIn) : 1;
  const outGain = fadeOut > 0 ? Math.min(1, (clipDurationSec - clampedT) / fadeOut) : 1;
  return Math.max(0, Math.min(inGain, outGain));
}

export type TrimToolResult = Record<ClipId, Clip>;

function trackClipsSorted(clips: Record<ClipId, Clip>, trackClipIds: ClipId[]): Clip[] {
  return trackClipIds.map((id) => clips[id]).filter((c): c is Clip => Boolean(c))
    .sort((a, b) => a.startOnTimeline - b.startOnTimeline);
}

/** Ripple trim: trim edge and shift all later clips on the track by the delta. */
export function rippleTrim(
  clips: Record<ClipId, Clip>, trackClipIds: ClipId[], id: ClipId,
  edge: 'left' | 'right', newValue: number, sourceDuration: number,
): TrimToolResult | null {
  const clip = clips[id]; if (!clip) return null;
  const trimmed = edge === 'left' ? trimLeft(clip, newValue, sourceDuration) : trimRight(clip, newValue, sourceDuration);
  const delta = edge === 'left' ? trimmed.startOnTimeline - clip.startOnTimeline : clipEnd(trimmed) - clipEnd(clip);
  if (delta === 0) return null;
  const next: TrimToolResult = { ...clips, [id]: edge === 'left' ? { ...trimmed, startOnTimeline: clip.startOnTimeline } : trimmed };
  // For left ripple, clip start stays and later clips shift by -delta duration change.
  const shift = edge === 'left' ? -delta : delta;
  for (const other of trackClipsSorted(clips, trackClipIds)) {
    if (other.id === id) continue;
    if (other.startOnTimeline >= clipEnd(clip) - EPSILON) {
      next[other.id] = { ...other, startOnTimeline: Math.max(0, other.startOnTimeline + shift) };
    }
  }
  return next;
}

/** Roll edit: move the shared edit point between adjacent clips. */
export function rollEdit(
  clips: Record<ClipId, Clip>, trackClipIds: ClipId[], id: ClipId,
  edge: 'left' | 'right', newValue: number, sourceDurations: Record<ClipId, number>,
): TrimToolResult | null {
  const sorted = trackClipsSorted(clips, trackClipIds);
  const idx = sorted.findIndex((c) => c.id === id);
  if (idx < 0) return null;
  const left = edge === 'right' ? sorted[idx] : sorted[idx - 1];
  const right = edge === 'right' ? sorted[idx + 1] : sorted[idx];
  if (!left || !right) return null;
  const boundary = clipEnd(left);
  if (Math.abs(right.startOnTimeline - boundary) > 0.001) return null;
  const newLeft = trimRight(left, newValue, sourceDurations[left.id] ?? Number.MAX_SAFE_INTEGER);
  const actual = clipEnd(newLeft);
  const newRight = trimLeft(right, actual, sourceDurations[right.id] ?? Number.MAX_SAFE_INTEGER);
  if (Math.abs(clipEnd(newLeft) - boundary) < EPSILON) return null;
  if (Math.abs(newRight.startOnTimeline - actual) > 0.001) return null;
  return { ...clips, [left.id]: newLeft, [right.id]: newRight };
}

/** Slip: shift source window, timeline position/duration unchanged. */
export function slipClip(clip: Clip, deltaSec: number, sourceDuration: number): Clip | null {
  const speed = getSafeSpeed(clip);
  const delta = deltaSec * speed;
  const dur = clipDuration(clip);
  const maxIn = Math.max(0, sourceDuration - dur);
  const inPoint = Math.min(maxIn, Math.max(0, clip.inPoint + delta));
  if (Math.abs(inPoint - clip.inPoint) < EPSILON) return null;
  return { ...clip, inPoint, outPoint: inPoint + dur };
}

/** Slide: move clip, previous clip out-point and next clip in-point/start adjust. */
export function slideClip(
  clips: Record<ClipId, Clip>, trackClipIds: ClipId[], id: ClipId,
  deltaSec: number, sourceDurations: Record<ClipId, number>,
): TrimToolResult | null {
  const sorted = trackClipsSorted(clips, trackClipIds);
  const idx = sorted.findIndex((c) => c.id === id);
  if (idx < 0 || deltaSec === 0) return null;
  const clip = sorted[idx];
  const prev = sorted[idx - 1];
  const next = sorted[idx + 1];
  let delta = deltaSec;
  if (prev) {
    const maxDelta = ((sourceDurations[prev.id] ?? Number.MAX_SAFE_INTEGER) - prev.outPoint) / getSafeSpeed(prev);
    const minDelta = -(clipTimelineDuration(prev) - MIN_CLIP_SEC);
    delta = Math.min(maxDelta, Math.max(minDelta, delta));
  } else {
    delta = Math.max(-clip.startOnTimeline, delta);
  }
  if (next) {
    const maxDelta = clipTimelineDuration(next) - MIN_CLIP_SEC;
    const minDelta = -next.inPoint / getSafeSpeed(next);
    delta = Math.min(maxDelta, Math.max(minDelta, delta));
  }
  if (Math.abs(delta) < EPSILON) return null;
  const result: TrimToolResult = { ...clips, [id]: { ...clip, startOnTimeline: clip.startOnTimeline + delta } };
  if (prev) result[prev.id] = { ...prev, outPoint: prev.outPoint + delta * getSafeSpeed(prev) };
  if (next) {
    const inPoint = next.inPoint + delta * getSafeSpeed(next);
    result[next.id] = { ...next, startOnTimeline: next.startOnTimeline + delta, inPoint };
  }
  return result;
}
