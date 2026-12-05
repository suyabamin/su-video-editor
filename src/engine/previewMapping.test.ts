import { describe, expect, it } from 'vitest';
import { resolvePreviewSource } from './previewMapping.ts';
import type { Clip, Track } from './types.ts';

const tracks: Track[] = [
  { id: 'video-1', kind: 'video', name: 'Video 1', clipIds: ['c1'], muted: false, locked: false },
  { id: 'video-2', kind: 'video', name: 'Video 2', clipIds: ['c2'], muted: false, locked: false },
  { id: 'audio-1', kind: 'audio', name: 'Audio 1', clipIds: ['c3'], muted: false, locked: false },
];

const clips: Record<string, Clip> = {
  c1: {
    id: 'c1',
    mediaId: 'm-video-1',
    trackId: 'video-1',
    startOnTimeline: 2,
    inPoint: 1,
    outPoint: 6,
  },
  c2: {
    id: 'c2',
    mediaId: 'm-video-2',
    trackId: 'video-2',
    startOnTimeline: 8,
    inPoint: 0,
    outPoint: 4,
  },
  c3: {
    id: 'c3',
    mediaId: 'm-audio-1',
    trackId: 'audio-1',
    startOnTimeline: 0,
    inPoint: 0,
    outPoint: 10,
  },
};

describe('resolvePreviewSource', () => {
  it('maps playhead to sourceTime on Video 1', () => {
    expect(resolvePreviewSource({ tracks, clips }, 4.5)).toEqual({
      clipId: 'c1',
      mediaId: 'm-video-1',
      sourceTime: 3.5,
    });
  });

  it('falls back to Video 2 when Video 1 has no clip at playhead', () => {
    expect(resolvePreviewSource({ tracks, clips }, 9.25)).toEqual({
      clipId: 'c2',
      mediaId: 'm-video-2',
      sourceTime: 1.25,
    });
  });

  it('returns null when no video clip covers playhead even if audio does', () => {
    expect(resolvePreviewSource({ tracks, clips }, 0.5)).toBeNull();
    expect(resolvePreviewSource({ tracks, clips }, 15)).toBeNull();
  });
});
