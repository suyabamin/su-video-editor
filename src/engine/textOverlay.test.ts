import { describe, expect, it } from 'vitest';
import { activeTextClips, textBox, textOpacity } from './textOverlay.ts';
import type { Clip, Track } from './types.ts';

describe('textOverlay', () => {
  const tracks: Track[] = [
    { id: 'video-1', kind: 'video', name: 'Video 1', clipIds: ['v1'], muted: false, locked: false },
    {
      id: 'text-1',
      kind: 'text',
      name: 'Text 1',
      clipIds: ['t1', 't2'],
      muted: false,
      locked: false,
    },
    { id: 'text-2', kind: 'text', name: 'Text 2', clipIds: ['t3'], muted: false, locked: false },
  ];

  const clips: Record<string, Clip> = {
    v1: {
      id: 'v1',
      mediaId: 'm1',
      trackId: 'video-1',
      startOnTimeline: 0,
      inPoint: 0,
      outPoint: 10,
    },
    t1: {
      id: 't1',
      mediaId: '',
      trackId: 'text-1',
      startOnTimeline: 1,
      inPoint: 0,
      outPoint: 4,
      text: 'Intro',
      fadeInSec: 1,
      fadeOutSec: 1,
    },
    t2: {
      id: 't2',
      mediaId: '',
      trackId: 'text-1',
      startOnTimeline: 5,
      inPoint: 0,
      outPoint: 8,
      text: 'Later',
    },
    t3: {
      id: 't3',
      mediaId: '',
      trackId: 'text-2',
      startOnTimeline: 2,
      inPoint: 0,
      outPoint: 5,
      text: 'Subtitle',
    },
  };

  it('returns activeTextClips in track order and skips muted text tracks', () => {
    expect(activeTextClips(clips, tracks, 2.5).map((c) => c.id)).toEqual(['t1', 't3']);
    expect(activeTextClips(clips, tracks, 0.5)).toEqual([]);

    const mutedTracks = tracks.map((t) => (t.id === 'text-2' ? { ...t, muted: true } : t));
    expect(activeTextClips(clips, mutedTracks, 2.5).map((c) => c.id)).toEqual(['t1']);
  });

  it('computes textOpacity linearly during fade in and fade out', () => {
    const clip = clips.t1;
    expect(textOpacity(clip, 1)).toBe(0);
    expect(textOpacity(clip, 1.5)).toBeCloseTo(0.5, 6);
    expect(textOpacity(clip, 3)).toBe(1);
    expect(textOpacity(clip, 4.5)).toBeCloseTo(0.5, 6);
    expect(textOpacity(clip, 5)).toBe(0);
    expect(textOpacity(clip, 0.5)).toBe(0);
  });

  it('computes textBox pixel coordinates and fontPx from frame dimensions', () => {
    const defaultBox = textBox(clips.t1, 1280, 720);
    expect(defaultBox.x).toBeCloseTo(640, 6);
    expect(defaultBox.y).toBeCloseTo(612, 6);
    expect(defaultBox.fontPx).toBeCloseTo(43.2, 6);

    const customClip: Clip = {
      ...clips.t1,
      fontSizePct: 10,
      xPct: 25,
      yPct: 50,
    };
    expect(textBox(customClip, 1920, 1080)).toEqual({
      x: 480,
      y: 540,
      fontPx: 108,
    });
  });
});
