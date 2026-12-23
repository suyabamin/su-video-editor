import { describe, expect, it } from 'vitest';
import { MAX_EXPORT_SECONDS, RESOLUTIONS, buildExportPlan } from './exportPlan.ts';
import type { Clip, MediaAsset, Track } from './types.ts';

const baseMedia: Record<string, MediaAsset> = {
  v1: {
    id: 'v1',
    name: 'video1.mp4',
    kind: 'video',
    mimeType: 'video/mp4',
    sizeBytes: 1000,
    url: 'blob:v1',
    durationSec: 20,
  },
  img1: {
    id: 'img1',
    name: 'title.png',
    kind: 'image',
    mimeType: 'image/png',
    sizeBytes: 500,
    url: 'blob:img1',
    durationSec: 0,
  },
  a1: {
    id: 'a1',
    name: 'music.mp3',
    kind: 'audio',
    mimeType: 'audio/mpeg',
    sizeBytes: 800,
    url: 'blob:a1',
    durationSec: 30,
  },
};

describe('buildExportPlan', () => {
  it('returns an error when there are no clips', () => {
    const tracks: Track[] = [
      { id: 'video-1', kind: 'video', name: 'Video 1', clipIds: [], muted: false, locked: false },
    ];
    expect(buildExportPlan({ tracks, clips: {}, media: baseMedia, resolution: '720p' })).toEqual({
      error: 'Add at least one clip before exporting.',
    });
  });

  it('skips muted tracks and preserves Video 1 before Video 2 order', () => {
    const tracks: Track[] = [
      {
        id: 'video-1',
        kind: 'video',
        name: 'Video 1',
        clipIds: ['c1'],
        muted: false,
        locked: false,
      },
      {
        id: 'video-2',
        kind: 'video',
        name: 'Video 2',
        clipIds: ['c2'],
        muted: false,
        locked: false,
      },
      {
        id: 'audio-1',
        kind: 'audio',
        name: 'Audio 1',
        clipIds: ['c3'],
        muted: true,
        locked: false,
      },
    ];
    const clips: Record<string, Clip> = {
      c1: {
        id: 'c1',
        mediaId: 'v1',
        trackId: 'video-1',
        startOnTimeline: 0,
        inPoint: 2,
        outPoint: 8,
      },
      c2: {
        id: 'c2',
        mediaId: 'img1',
        trackId: 'video-2',
        startOnTimeline: 3,
        inPoint: 0,
        outPoint: 5,
      },
      c3: {
        id: 'c3',
        mediaId: 'a1',
        trackId: 'audio-1',
        startOnTimeline: 0,
        inPoint: 0,
        outPoint: 15,
      },
    };

    const result = buildExportPlan({ tracks, clips, media: baseMedia, resolution: '1080p' });
    expect('error' in result).toBe(false);
    if ('error' in result) return;

    expect(result.resolution).toEqual(RESOLUTIONS['1080p']);
    // Unmuted Video 1 clip produces its embedded audio segment; muted Audio 1 is skipped.
    expect(result.audioSegments).toMatchObject([
      {
        mediaId: 'v1',
        sourceUrl: 'blob:v1',
        timelineStart: 0,
        timelineEnd: 6,
        sourceIn: 2,
        fromVideoClipId: 'c1',
        speed: 1,
        volume: 1,
        fadeInSec: 0,
        fadeOutSec: 0,
        clipDuration: 6,
      },
    ]);
    expect(result.videoSegments).toMatchObject([
      {
        mediaId: 'v1',
        sourceUrl: 'blob:v1',
        kind: 'video',
        timelineStart: 0,
        timelineEnd: 6,
        sourceIn: 2,
        speed: 1,
        rotation: 0,
        flipH: false,
        flipV: false,
        brightness: 0,
        contrast: 1,
        saturation: 1,
        exposure: 0,
        temperature: 0,
        blurPx: 0,
        glow: 0,
        transitionIn: 'none',
        transitionInSec: 0,
      },
      {
        mediaId: 'img1',
        sourceUrl: 'blob:img1',
        kind: 'image',
        timelineStart: 3,
        timelineEnd: 8,
        sourceIn: 0,
        speed: 1,
        rotation: 0,
        flipH: false,
        flipV: false,
        brightness: 0,
        contrast: 1,
        saturation: 1,
        exposure: 0,
        temperature: 0,
        blurPx: 0,
        glow: 0,
        transitionIn: 'none',
        transitionInSec: 0,
      },
    ]);
    expect(result.duration).toBe(8);
  });

  it('warns on long exports over MAX_EXPORT_SECONDS and includes text clips in textSegments', () => {
    const tracks: Track[] = [
      {
        id: 'video-1',
        kind: 'video',
        name: 'Video 1',
        clipIds: ['c1'],
        muted: false,
        locked: false,
      },
      {
        id: 'text-1',
        kind: 'text',
        name: 'Text 1',
        clipIds: ['t1'],
        muted: false,
        locked: false,
      },
    ];
    const clips: Record<string, Clip> = {
      c1: {
        id: 'c1',
        mediaId: 'v1',
        trackId: 'video-1',
        startOnTimeline: 0,
        inPoint: 0,
        outPoint: MAX_EXPORT_SECONDS + 5,
      },
      t1: {
        id: 't1',
        mediaId: '',
        trackId: 'text-1',
        startOnTimeline: 1,
        inPoint: 0,
        outPoint: 4,
        text: 'Overlay',
      },
    };

    const result = buildExportPlan({ tracks, clips, media: baseMedia, resolution: '720p' });
    expect('error' in result).toBe(false);
    if ('error' in result) return;

    expect(result.duration).toBe(MAX_EXPORT_SECONDS + 5);
    expect(result.textSegments).toHaveLength(1);
    expect(result.warnings).toContain(
      'Long export: this may take several minutes or run out of memory.',
    );
  });

  it('produces no embedded audio for muted Video 1 and does not double Audio 1 clips', () => {
    const tracks: Track[] = [
      {
        id: 'video-1',
        kind: 'video',
        name: 'Video 1',
        clipIds: ['c1'],
        muted: true,
        locked: false,
      },
      {
        id: 'video-2',
        kind: 'video',
        name: 'Video 2',
        clipIds: ['c2'],
        muted: false,
        locked: false,
      },
      {
        id: 'audio-1',
        kind: 'audio',
        name: 'Audio 1',
        clipIds: ['c3'],
        muted: false,
        locked: false,
      },
    ];
    const clips: Record<string, Clip> = {
      c1: {
        id: 'c1',
        mediaId: 'v1',
        trackId: 'video-1',
        startOnTimeline: 0,
        inPoint: 0,
        outPoint: 5,
      },
      c2: {
        id: 'c2',
        mediaId: 'img1',
        trackId: 'video-2',
        startOnTimeline: 0,
        inPoint: 0,
        outPoint: 5,
      },
      c3: {
        id: 'c3',
        mediaId: 'a1',
        trackId: 'audio-1',
        startOnTimeline: 1,
        inPoint: 0,
        outPoint: 7,
      },
    };

    const result = buildExportPlan({ tracks, clips, media: baseMedia, resolution: '720p' });
    expect('error' in result).toBe(false);
    if ('error' in result) return;

    // Muting a video track silences its embedded audio but keeps the picture.
    expect(result.videoSegments).toHaveLength(2);
    expect(result.videoSegments.map((s) => s.kind)).toEqual(['video', 'image']);
    expect(result.audioSegments).toMatchObject([
      {
        mediaId: 'a1',
        sourceUrl: 'blob:a1',
        timelineStart: 1,
        timelineEnd: 8,
        sourceIn: 0,
        speed: 1,
        volume: 1,
        fadeInSec: 0,
        fadeOutSec: 0,
        clipDuration: 7,
      },
    ]);
  });

  it('propagates volume, fades, rotation, and flip into export segments', () => {
    const tracks: Track[] = [
      {
        id: 'video-1',
        kind: 'video',
        name: 'Video 1',
        clipIds: ['c1'],
        muted: false,
        locked: false,
      },
      {
        id: 'audio-1',
        kind: 'audio',
        name: 'Audio 1',
        clipIds: ['c2'],
        muted: false,
        locked: false,
      },
    ];
    const clips: Record<string, Clip> = {
      c1: {
        id: 'c1',
        mediaId: 'v1',
        trackId: 'video-1',
        startOnTimeline: 0,
        inPoint: 1,
        outPoint: 6,
        volume: 1.5,
        fadeInSec: 0.5,
        fadeOutSec: 1,
        rotation: 90,
        flipH: true,
        flipV: false,
      },
      c2: {
        id: 'c2',
        mediaId: 'a1',
        trackId: 'audio-1',
        startOnTimeline: 2,
        inPoint: 0,
        outPoint: 8,
        volume: 0.6,
        fadeInSec: 1.25,
        fadeOutSec: 0,
      },
    };

    const result = buildExportPlan({ tracks, clips, media: baseMedia, resolution: '720p' });
    expect('error' in result).toBe(false);
    if ('error' in result) return;

    expect(result.videoSegments[0]).toMatchObject({
      rotation: 90,
      flipH: true,
      flipV: false,
    });
    expect(result.audioSegments).toMatchObject([
      {
        mediaId: 'v1',
        sourceUrl: 'blob:v1',
        timelineStart: 0,
        timelineEnd: 5,
        sourceIn: 1,
        fromVideoClipId: 'c1',
        speed: 1,
        volume: 1.5,
        fadeInSec: 0.5,
        fadeOutSec: 1,
        clipDuration: 5,
      },
      {
        mediaId: 'a1',
        sourceUrl: 'blob:a1',
        timelineStart: 2,
        timelineEnd: 10,
        sourceIn: 0,
        speed: 1,
        volume: 0.6,
        fadeInSec: 1.25,
        fadeOutSec: 0,
        clipDuration: 8,
      },
    ]);
  });

  it('produces textSegments with scaled pixel size for 720p and 1080p, skips muted text, and applies speed', () => {
    const tracks: Track[] = [
      {
        id: 'video-1',
        kind: 'video',
        name: 'Video 1',
        clipIds: ['vclip'],
        muted: false,
        locked: false,
      },
      {
        id: 'text-1',
        kind: 'text',
        name: 'Text 1',
        clipIds: ['tclip'],
        muted: false,
        locked: false,
      },
      {
        id: 'text-2',
        kind: 'text',
        name: 'Text 2',
        clipIds: ['tmuted'],
        muted: true,
        locked: false,
      },
    ];
    const clips: Record<string, Clip> = {
      vclip: {
        id: 'vclip',
        mediaId: 'v1',
        trackId: 'video-1',
        startOnTimeline: 0,
        inPoint: 0,
        outPoint: 10,
        speed: 2,
      },
      tclip: {
        id: 'tclip',
        mediaId: '',
        trackId: 'text-1',
        startOnTimeline: 1,
        inPoint: 0,
        outPoint: 4,
        text: 'Hello: 100%',
        fontId: 'tiro-bangla-regular',
        fontSizePct: 10,
        color: '#ff0000',
        xPct: 50,
        yPct: 50,
        fadeInSec: 0.5,
        fadeOutSec: 0.5,
      },
      tmuted: {
        id: 'tmuted',
        mediaId: '',
        trackId: 'text-2',
        startOnTimeline: 0,
        inPoint: 0,
        outPoint: 3,
        text: 'Hidden',
      },
    };

    const plan720 = buildExportPlan({ tracks, clips, media: baseMedia, resolution: '720p' });
    expect('error' in plan720).toBe(false);
    if ('error' in plan720) return;

    expect(plan720.videoSegments[0].speed).toBe(2);
    expect(plan720.videoSegments[0].timelineEnd).toBe(5);
    expect(plan720.audioSegments[0].speed).toBe(2);
    expect(plan720.audioSegments[0].clipDuration).toBe(5);
    expect(plan720.textSegments).toEqual([
      {
        text: 'Hello: 100%',
        fontId: 'tiro-bangla-regular',
        fontFamily: 'CF-tiro-bangla-regular',
        timelineStart: 1,
        timelineEnd: 5,
        fontPx: 72,
        color: '#ff0000',
        x: 640,
        y: 360,
        fadeIn: 0.5,
        fadeOut: 0.5,
      },
    ]);

    const plan1080 = buildExportPlan({ tracks, clips, media: baseMedia, resolution: '1080p' });
    expect('error' in plan1080).toBe(false);
    if ('error' in plan1080) return;

    expect(plan1080.textSegments?.[0]).toMatchObject({
      fontPx: 108,
      x: 960,
      y: 540,
    });
  });

  it('exports slide and zoom transitions without preview-only warning and propagates color effects', () => {
    const tracks: Track[] = [
      {
        id: 'video-1',
        kind: 'video',
        name: 'Video 1',
        clipIds: ['c1'],
        muted: false,
        locked: false,
      },
    ];
    const clips: Record<string, Clip> = {
      c1: {
        id: 'c1',
        mediaId: 'v1',
        trackId: 'video-1',
        startOnTimeline: 0,
        inPoint: 0,
        outPoint: 6,
        brightness: -0.2,
        contrast: 1.4,
        saturation: 0.9,
        exposure: 1,
        temperature: 0.5,
        blurPx: 6,
        glow: 0.3,
        transitionIn: 'slide',
        transitionInSec: 1,
      },
    };

    const result = buildExportPlan({ tracks, clips, media: baseMedia, resolution: '720p' });
    expect('error' in result).toBe(false);
    if ('error' in result) return;

    expect(result.warnings).not.toContain('Slide and zoom transitions are preview only for now.');
    expect(result.videoSegments[0]).toMatchObject({
      brightness: -0.2,
      contrast: 1.4,
      saturation: 0.9,
      exposure: 1,
      temperature: 0.5,
      blurPx: 6,
      glow: 0.3,
      transitionIn: 'slide',
      transitionInSec: 1,
    });
  });
});

describe('hidden and solo export parity', () => {
  const clip = (id: string, trackId: string, mediaId: string): Clip => ({
    id, trackId, mediaId, startOnTimeline: 0, inPoint: 0, outPoint: 4,
  });
  it('hidden video track exports no picture but keeps audio and duration', () => {
    const tracks: Track[] = [{ id: 'video-1', kind: 'video', name: 'Video 1', clipIds: ['c1'], muted: false, locked: false, hidden: true }];
    const plan = buildExportPlan({ tracks, clips: { c1: clip('c1', 'video-1', 'v1') }, media: baseMedia, resolution: '720p' });
    if ('error' in plan) throw new Error(plan.error);
    expect(plan.videoSegments).toHaveLength(0);
    expect(plan.audioSegments).toHaveLength(1);
    expect(plan.duration).toBe(4);
  });
  it('solo audio track silences other audio in export', () => {
    const tracks: Track[] = [
      { id: 'audio-1', kind: 'audio', name: 'Audio 1', clipIds: ['c1'], muted: false, locked: false, solo: true },
      { id: 'audio-2', kind: 'audio', name: 'Audio 2', clipIds: ['c2'], muted: false, locked: false },
    ];
    const plan = buildExportPlan({ tracks, clips: { c1: clip('c1', 'audio-1', 'a1'), c2: clip('c2', 'audio-2', 'a1') }, media: baseMedia, resolution: '720p' });
    if ('error' in plan) throw new Error(plan.error);
    expect(plan.audioSegments).toHaveLength(1);
    expect(plan.audioSegments[0].timelineStart).toBe(0);
  });
});
