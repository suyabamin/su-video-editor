import { describe, expect, it } from 'vitest';
import {
  MIN_CLIP_SEC,
  clipAtTime,
  clipDuration,
  clipEnd,
  clipTimelineDuration,
  fadeGain,
  findOverlap,
  moveClip,
  rotateClip,
  setFades,
  setSpeed,
  setVolume,
  sourceTimeAt,
  splitAt,
  timelineEnd,
  toggleFlip,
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

  it('clamps volume to [0, 2]', () => {
    expect(setVolume(baseClip, -0.5).volume).toBe(0);
    expect(setVolume(baseClip, 3.5).volume).toBe(2);
    expect(setVolume(baseClip, 1.25).volume).toBe(1.25);
  });

  it('scales fadeIn and fadeOut proportionally when they exceed duration', () => {
    const fitted = setFades(baseClip, 3, 2, 10);
    expect(fitted.fadeInSec).toBe(3);
    expect(fitted.fadeOutSec).toBe(2);

    const scaled = setFades(baseClip, 6, 4, 5);
    expect(scaled.fadeInSec).toBeCloseTo(3, 6);
    expect(scaled.fadeOutSec).toBeCloseTo(2, 6);
    expect((scaled.fadeInSec ?? 0) + (scaled.fadeOutSec ?? 0)).toBeCloseTo(5, 6);
  });

  it('cycles rotation through 0, 90, 180, 270 in both directions', () => {
    let c = baseClip;
    c = rotateClip(c, 'cw');
    expect(c.rotation).toBe(90);
    c = rotateClip(c, 'cw');
    expect(c.rotation).toBe(180);
    c = rotateClip(c, 'cw');
    expect(c.rotation).toBe(270);
    c = rotateClip(c, 'cw');
    expect(c.rotation).toBe(0);

    c = rotateClip(c, 'ccw');
    expect(c.rotation).toBe(270);
    c = rotateClip(c, 'ccw');
    expect(c.rotation).toBe(180);
    c = rotateClip(c, 'ccw');
    expect(c.rotation).toBe(90);
    c = rotateClip(c, 'ccw');
    expect(c.rotation).toBe(0);
  });

  it('toggles only the requested flip axis', () => {
    const flippedH = toggleFlip(baseClip, 'h');
    expect(flippedH.flipH).toBe(true);
    expect(flippedH.flipV).toBeFalsy();

    const flippedBoth = toggleFlip(flippedH, 'v');
    expect(flippedBoth.flipH).toBe(true);
    expect(flippedBoth.flipV).toBe(true);

    const unflippedH = toggleFlip(flippedBoth, 'h');
    expect(unflippedH.flipH).toBe(false);
    expect(unflippedH.flipV).toBe(true);
  });

  it('computes fadeGain linearly at start, middle, end, and without fades', () => {
    expect(fadeGain(0, 10, 2, 2)).toBe(0);
    expect(fadeGain(1, 10, 2, 2)).toBeCloseTo(0.5, 6);
    expect(fadeGain(5, 10, 2, 2)).toBe(1);
    expect(fadeGain(9, 10, 2, 2)).toBeCloseTo(0.5, 6);
    expect(fadeGain(10, 10, 2, 2)).toBe(0);
    expect(fadeGain(0, 10, 0, 0)).toBe(1);
    expect(fadeGain(10, 10, 0, 0)).toBe(1);
  });

  it('computes clipTimelineDuration at 0.5x, 1x, and 2x speed and updates timelineEnd', () => {
    const base1x: Clip = { ...baseClip, inPoint: 0, outPoint: 10, startOnTimeline: 0 };
    expect(clipTimelineDuration(base1x)).toBe(10);
    expect(clipTimelineDuration({ ...base1x, speed: 0.5 })).toBe(20);
    expect(clipTimelineDuration({ ...base1x, speed: 2 })).toBe(5);

    expect(timelineEnd([base1x])).toBe(10);
    expect(timelineEnd([{ ...base1x, speed: 2 }])).toBe(5);
    expect(timelineEnd([{ ...base1x, speed: 0.5 }])).toBe(20);
  });

  it('maps playhead to sourceTimeAt at 2x speed', () => {
    const fastClip: Clip = {
      ...baseClip,
      startOnTimeline: 5,
      inPoint: 2,
      outPoint: 12,
      speed: 2,
    };
    expect(sourceTimeAt(fastClip, 5)).toBe(2);
    expect(sourceTimeAt(fastClip, 7)).toBe(6);
    expect(sourceTimeAt(fastClip, 10)).toBe(12);
  });

  it('snaps setSpeed to nearest preset of [0.5, 1, 2]', () => {
    expect(setSpeed(baseClip, 0.7).speed).toBe(0.5);
    expect(setSpeed(baseClip, 1.6).speed).toBe(2);
    expect(setSpeed(baseClip, 1.1).speed).toBe(1);
  });
});

import { rippleTrim, rollEdit, slipClip, slideClip } from './clipOps.ts';
describe('trim tools', () => {
  const mk = (id: string, start: number, inP: number, outP: number): Clip => ({
    id, mediaId: 'm', trackId: 'video-1', startOnTimeline: start, inPoint: inP, outPoint: outP,
  });
  const clips = () => ({ a: mk('a', 0, 0, 4), b: mk('b', 4, 0, 4), c: mk('c', 8, 0, 4) });
  it('ripple trim shifts later clips', () => {
    const r = rippleTrim(clips(), ['a', 'b', 'c'], 'a', 'right', 3, 10)!;
    expect(r.a.outPoint).toBe(3);
    expect(r.b.startOnTimeline).toBe(3);
    expect(r.c.startOnTimeline).toBe(7);
  });
  it('roll edit moves shared boundary', () => {
    const r = rollEdit(clips(), ['a', 'b', 'c'], 'a', 'right', 5, { a: 10, b: 10 })!;
    expect(r.a.outPoint).toBe(5);
    expect(r.b.startOnTimeline).toBe(5);
    expect(r.b.inPoint).toBe(1);
    expect(r.c.startOnTimeline).toBe(8);
  });
  it('slip shifts source window only', () => {
    const r = slipClip(mk('a', 2, 1, 5), 1.5, 10)!;
    expect(r.startOnTimeline).toBe(2);
    expect(r.inPoint).toBe(2.5);
    expect(r.outPoint).toBe(6.5);
    expect(slipClip(mk('a', 0, 6, 10), 1, 10)).toBeNull();
  });
  it('slide moves clip and adjusts neighbours', () => {
    const r = slideClip(clips(), ['a', 'b', 'c'], 'b', 1, { a: 10, b: 10, c: 10 })!;
    expect(r.b.startOnTimeline).toBe(5);
    expect(r.a.outPoint).toBe(5);
    expect(r.c.startOnTimeline).toBe(9);
    expect(r.c.inPoint).toBe(1);
  });
});
