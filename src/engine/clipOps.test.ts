import { describe, expect, it } from 'vitest';
import {
  MIN_CLIP_SEC,
  clipAtTime,
  clipDuration,
  clipEnd,
  findOverlap,
  moveClip,
  splitAt,
  timelineEnd,
  trimLeft,
  trimRight,
} from './clipOps.ts';
import type { Clip } from './types.ts';

const baseClip: Clip = {
  id: 'c1',
  mediaId: 'm1',
  trackId: 'video-1',
  startOnTimeline: 5,
  inPoint: 2,
  outPoint: 8,
};

describe('clipOps', () => {
  it('computes duration, end, and timelineEnd', () => {
    expect(clipDuration(baseClip)).toBe(6);
    expect(clipEnd(baseClip)).toBe(11);
    expect(timelineEnd([])).toBe(0);
    expect(timelineEnd([baseClip, { ...baseClip, id: 'c2', startOnTimeline: 12 }])).toBe(18);
  });

  it('finds the clip containing time t on a track', () => {
    const c2: Clip = { ...baseClip, id: 'c2', trackId: 'video-2', startOnTimeline: 4 };
    expect(clipAtTime([baseClip, c2], ['c1'], 5)).toEqual(baseClip);
    expect(clipAtTime([baseClip, c2], ['c1'], 10.9)).toEqual(baseClip);
    expect(clipAtTime([baseClip, c2], ['c1'], 11)).toBeUndefined();
    expect(clipAtTime([baseClip, c2], ['c1'], 4)).toBeUndefined();
  });

  it('clamps trimLeft at source start and MIN_CLIP_SEC', () => {
    // Can only extend left by inPoint (2s) -> startOnTimeline >= 3, inPoint = 0
    const extended = trimLeft(baseClip, 0, 12);
    expect(extended.startOnTimeline).toBe(3);
    expect(extended.inPoint).toBe(0);
    expect(clipEnd(extended)).toBe(11);

    // Cannot trim past clipEnd - MIN_CLIP_SEC (11 - 0.1 = 10.9)
    const shrunk = trimLeft(baseClip, 20, 12);
    expect(shrunk.startOnTimeline).toBeCloseTo(11 - MIN_CLIP_SEC, 6);
    expect(clipDuration(shrunk)).toBeCloseTo(MIN_CLIP_SEC, 6);
  });

  it('clamps trimRight at source duration and MIN_CLIP_SEC', () => {
    // sourceDuration = 10, inPoint = 2 -> max duration = 8 -> maxEnd = 5 + 8 = 13
    const extended = trimRight(baseClip, 20, 10);
    expect(extended.outPoint).toBe(10);
    expect(clipEnd(extended)).toBe(13);

    const shrunk = trimRight(baseClip, 1, 10);
    expect(clipEnd(shrunk)).toBeCloseTo(5 + MIN_CLIP_SEC, 6);
    expect(shrunk.outPoint).toBeCloseTo(2 + MIN_CLIP_SEC, 6);
  });

  it('splits in the middle and returns null near or outside edges', () => {
    expect(splitAt(baseClip, 5, 'c2')).toBeNull();
    expect(splitAt(baseClip, 5.05, 'c2')).toBeNull();
    expect(splitAt(baseClip, 10.95, 'c2')).toBeNull();
    expect(splitAt(baseClip, 11, 'c2')).toBeNull();

    const result = splitAt(baseClip, 8, 'c2');
    expect(result).not.toBeNull();
    const [left, right] = result!;
    expect(left).toEqual({ ...baseClip, outPoint: 5 });
    expect(right).toEqual({
      ...baseClip,
      id: 'c2',
      startOnTimeline: 8,
      inPoint: 5,
      outPoint: 8,
    });
    expect(right.inPoint).toBe(left.outPoint);
  });

  it('clamps moveClip start to >= 0', () => {
    expect(moveClip(baseClip, -3).startOnTimeline).toBe(0);
    expect(moveClip(baseClip, 9).startOnTimeline).toBe(9);
  });

  it('detects overlap on the same track and respects excludeId', () => {
    const other: Clip = { ...baseClip, id: 'c2', startOnTimeline: 10, inPoint: 0, outPoint: 4 };
    const candidate: Clip = { ...baseClip, id: 'c3', startOnTimeline: 8, inPoint: 0, outPoint: 3 };
    expect(findOverlap([other], candidate)).toEqual(other);
    expect(findOverlap([other], candidate, 'c2')).toBeUndefined();

    // Adjacent back-to-back clips do not overlap
    const adjacent: Clip = { ...baseClip, id: 'c4', startOnTimeline: 14, inPoint: 0, outPoint: 2 };
    expect(findOverlap([other], adjacent)).toBeUndefined();
  });
});
