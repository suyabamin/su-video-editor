import { describe, expect, it } from 'vitest';
import { effectiveVolume } from './playbackGain.ts';
import type { Clip, Track } from './types.ts';

const baseTrack: Track = {
  id: 'audio-1',
  kind: 'audio',
  name: 'Audio 1',
  clipIds: ['c1'],
  muted: false,
  locked: false,
};

const baseClip: Clip = {
  id: 'c1',
  mediaId: 'm1',
  trackId: 'audio-1',
  startOnTimeline: 0,
  inPoint: 0,
  outPoint: 10,
  volume: 1.5,
  fadeInSec: 2,
  fadeOutSec: 2,
};

describe('effectiveVolume', () => {
  it('returns 0 when the track is muted', () => {
    expect(effectiveVolume(baseClip, { ...baseTrack, muted: true }, 5, 10)).toBe(0);
  });

  it('multiplies clip volume by fadeGain at start, middle, and end', () => {
    expect(effectiveVolume(baseClip, baseTrack, 0, 10)).toBe(0);
    expect(effectiveVolume(baseClip, baseTrack, 1, 10)).toBeCloseTo(0.75, 6);
    expect(effectiveVolume(baseClip, baseTrack, 5, 10)).toBeCloseTo(1.5, 6);
    expect(effectiveVolume(baseClip, baseTrack, 9, 10)).toBeCloseTo(0.75, 6);
    expect(effectiveVolume(baseClip, baseTrack, 10, 10)).toBe(0);
  });
});
