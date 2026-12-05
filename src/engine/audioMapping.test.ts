import { describe, expect, it } from 'vitest';
import { resolveAudioSource } from './audioMapping.ts';
import type { Clip, Track } from './types.ts';

const clips: Record<string, Clip> = {
  a1: {
    id: 'a1',
    mediaId: 'm-audio-1',
    trackId: 'audio-1',
    startOnTimeline: 2,
    inPoint: 1,
    outPoint: 6,
  },
  a2: {
    id: 'a2',
    mediaId: 'm-audio-2',
    trackId: 'audio-2',
    startOnTimeline: 4,
    inPoint: 0,
    outPoint: 8,
  },
};

describe('resolveAudioSource', () => {
  it('returns clip on Audio 1 when present at playhead', () => {
    const tracks: Track[] = [
      {
        id: 'audio-1',
        kind: 'audio',
        name: 'Audio 1',
        clipIds: ['a1'],
        muted: false,
        locked: false,
      },
      {
        id: 'audio-2',
        kind: 'audio',
        name: 'Audio 2',
        clipIds: ['a2'],
        muted: false,
        locked: false,
      },
    ];

    expect(resolveAudioSource({ tracks, clips }, 4.5)).toEqual({
      clipId: 'a1',
      mediaId: 'm-audio-1',
      sourceTime: 3.5,
      speed: 1,
    });
  });

  it('falls back to Audio 2 when Audio 1 has no clip at playhead', () => {
    const tracks: Track[] = [
      {
        id: 'audio-1',
        kind: 'audio',
        name: 'Audio 1',
        clipIds: ['a1'],
        muted: false,
        locked: false,
      },
      {
        id: 'audio-2',
        kind: 'audio',
        name: 'Audio 2',
        clipIds: ['a2'],
        muted: false,
        locked: false,
      },
    ];

    expect(resolveAudioSource({ tracks, clips }, 8)).toEqual({
      clipId: 'a2',
      mediaId: 'm-audio-2',
      sourceTime: 4,
      speed: 1,
    });
  });

  it('returns null when no audio clip covers playhead', () => {
    const tracks: Track[] = [
      {
        id: 'audio-1',
        kind: 'audio',
        name: 'Audio 1',
        clipIds: ['a1'],
        muted: false,
        locked: false,
      },
      {
        id: 'audio-2',
        kind: 'audio',
        name: 'Audio 2',
        clipIds: ['a2'],
        muted: false,
        locked: false,
      },
    ];

    expect(resolveAudioSource({ tracks, clips }, 0.5)).toBeNull();
    expect(resolveAudioSource({ tracks, clips }, 15)).toBeNull();
  });

  it('ignores muted audio tracks', () => {
    const tracks: Track[] = [
      {
        id: 'audio-1',
        kind: 'audio',
        name: 'Audio 1',
        clipIds: ['a1'],
        muted: true,
        locked: false,
      },
      {
        id: 'audio-2',
        kind: 'audio',
        name: 'Audio 2',
        clipIds: ['a2'],
        muted: false,
        locked: false,
      },
    ];

    expect(resolveAudioSource({ tracks, clips }, 4.5)).toEqual({
      clipId: 'a2',
      mediaId: 'm-audio-2',
      sourceTime: 0.5,
      speed: 1,
    });

    expect(resolveAudioSource({ tracks, clips }, 2.5)).toBeNull();
  });

  it('scales sourceTime and exposes speed for 2x audio clips', () => {
    const tracks: Track[] = [
      {
        id: 'audio-1',
        kind: 'audio',
        name: 'Audio 1',
        clipIds: ['a1'],
        muted: false,
        locked: false,
      },
    ];
    const fastClips: Record<string, Clip> = {
      a1: { ...clips.a1, speed: 2 },
    };

    expect(resolveAudioSource({ tracks, clips: fastClips }, 3.5)).toEqual({
      clipId: 'a1',
      mediaId: 'm-audio-1',
      sourceTime: 4,
      speed: 2,
    });
  });
});
