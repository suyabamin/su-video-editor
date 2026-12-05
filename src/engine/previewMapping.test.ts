import { describe, expect, it } from 'vitest';
import { resolvePreviewSource } from './previewMapping.ts';
import type { Clip, MediaAsset, Track } from './types.ts';

const tracks: Track[] = [
  { id: 'video-1', kind: 'video', name: 'Video 1', clipIds: ['c1'], muted: false, locked: false },
  { id: 'video-2', kind: 'video', name: 'Video 2', clipIds: ['c2'], muted: false, locked: false },
  { id: 'audio-1', kind: 'audio', name: 'Audio 1', clipIds: ['c3'], muted: false, locked: false },
];

const media: Record<string, MediaAsset> = {
  'm-video-1': {
    id: 'm-video-1',
    name: 'clip1.mp4',
    kind: 'video',
    mimeType: 'video/mp4',
    sizeBytes: 1000,
    url: 'blob:1',
    durationSec: 10,
  },
  'm-image-2': {
    id: 'm-image-2',
    name: 'overlay.png',
    kind: 'image',
    mimeType: 'image/png',
    sizeBytes: 500,
    url: 'blob:2',
    durationSec: 0,
  },
  'm-audio-1': {
    id: 'm-audio-1',
    name: 'bgm.mp3',
    kind: 'audio',
    mimeType: 'audio/mpeg',
    sizeBytes: 800,
    url: 'blob:3',
    durationSec: 10,
  },
};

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
    mediaId: 'm-image-2',
    trackId: 'video-2',
    startOnTimeline: 4,
    inPoint: 0,
    outPoint: 5,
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
  it('maps playhead to sourceTime and kind on Video 1 when Video 2 is empty', () => {
    expect(resolvePreviewSource({ tracks, clips, media }, 2.5)).toEqual({
      clipId: 'c1',
      mediaId: 'm-video-1',
      kind: 'video',
      sourceTime: 1.5,
      speed: 1,
    });
  });

  it('prefers Video 2 over Video 1 when both overlap and returns image kind', () => {
    expect(resolvePreviewSource({ tracks, clips, media }, 4.5)).toEqual({
      clipId: 'c2',
      mediaId: 'm-image-2',
      kind: 'image',
      sourceTime: 0.5,
      speed: 1,
    });
  });

  it('scales sourceTime and exposes speed for 2x clips', () => {
    const fastClips: Record<string, Clip> = {
      ...clips,
      c1: { ...clips.c1, speed: 2 },
    };
    expect(resolvePreviewSource({ tracks, clips: fastClips, media }, 3)).toEqual({
      clipId: 'c1',
      mediaId: 'm-video-1',
      kind: 'video',
      sourceTime: 3,
      speed: 2,
    });
  });

  it('returns null when no video clip covers playhead even if audio does', () => {
    expect(resolvePreviewSource({ tracks, clips, media }, 0.5)).toBeNull();
    expect(resolvePreviewSource({ tracks, clips, media }, 15)).toBeNull();
  });
});
