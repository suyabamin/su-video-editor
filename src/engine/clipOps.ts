import type { Clip, ClipId } from './types.ts';

export const MIN_CLIP_SEC = 0.1;
const EPSILON = 1e-9;

/** Return the duration of a clip on the timeline in seconds. */
export function clipDuration(c: Clip): number {
  return Math.max(0, c.outPoint - c.inPoint);
}

/** Return the timeline end position (seconds) of a clip. */
export function clipEnd(c: Clip): number {
  return c.startOnTimeline + clipDuration(c);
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

/** Trim the left edge of a clip, clamping to source bounds and MIN_CLIP_SEC. */
export function trimLeft(c: Clip, newStart: number, sourceDuration: number): Clip {
  void sourceDuration;
  const end = clipEnd(c);
  const minStart = Math.max(0, c.startOnTimeline - c.inPoint);
  const maxStart = Math.max(minStart, end - MIN_CLIP_SEC);
  const clampedStart = Number.isFinite(newStart)
    ? Math.min(maxStart, Math.max(minStart, newStart))
    : c.startOnTimeline;
  const delta = clampedStart - c.startOnTimeline;
  const inPoint = Math.max(0, c.inPoint + delta);

  return {
    ...c,
    startOnTimeline: clampedStart,
    inPoint,
  };
}

/** Trim the right edge of a clip, clamping to source bounds and MIN_CLIP_SEC. */
export function trimRight(c: Clip, newEnd: number, sourceDuration: number): Clip {
  const minEnd = c.startOnTimeline + MIN_CLIP_SEC;
  const maxEnd = Math.max(minEnd, c.startOnTimeline + (sourceDuration - c.inPoint));
  const clampedEnd = Number.isFinite(newEnd)
    ? Math.min(maxEnd, Math.max(minEnd, newEnd))
    : clipEnd(c);
  const outPoint = c.inPoint + (clampedEnd - c.startOnTimeline);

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

  const splitSourceTime = c.inPoint + (t - start);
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
