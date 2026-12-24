import { describe, expect, it } from 'vitest';
import { activeCaptionAt, parseSrt, serializeSrt, transcriptToCaptions } from './captions.ts';
import { buildExportPlan } from './exportPlan.ts';
import { EMPTY_FRAME_STATS, previewCanvasSize, updateFrameStats } from './performance.ts';
import { buildProxyArgs, previewMediaUrl, proxyDimensions, shouldSuggestProxy } from './proxy.ts';
import type { MediaAsset } from './types.ts';

const asset: MediaAsset = {
  id: 'v1', name: 'big.mp4', kind: 'video', mimeType: 'video/mp4', sizeBytes: 200_000_000,
  url: 'blob:original', durationSec: 4, width: 3840, height: 2160,
  proxyUrl: 'blob:proxy', proxyStatus: 'ready',
};

describe('phase 8 captions', () => {
  it('round-trips SRT including Bangla and multiline text', () => {
    const srt = '1\n00:00:00,500 --> 00:00:02,000\nবাংলা caption\nদ্বিতীয় লাইন\n\n2\n00:00:02,500 --> 00:00:04,000\nHello world\n';
    const parsed = parseSrt(srt);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toMatchObject({ start: 0.5, end: 2, text: 'বাংলা caption\nদ্বিতীয় লাইন' });
    expect(parseSrt(serializeSrt(parsed)).map(({ start, end, text }) => ({ start, end, text })))
      .toEqual(parsed.map(({ start, end, text }) => ({ start, end, text })));
    expect(activeCaptionAt(parsed, 1)?.text).toContain('বাংলা');
    expect(activeCaptionAt(parsed, 2.2)).toBeUndefined();
  });

  it('skips invalid SRT blocks and chunks transcripts', () => {
    expect(parseSrt('bad\nno timing\n\n1\n00:00:01,000 --> 00:00:00,500\nbackwards\n')).toEqual([]);
    expect(transcriptToCaptions('one two three four five six seven eight', 1, 4, 2)).toHaveLength(2);
  });

  it('burns captions into export text segments with background style', () => {
    const plan = buildExportPlan({
      tracks: [{ id: 'video-1', kind: 'video', name: 'Video 1', clipIds: ['c1'], muted: false, locked: false }],
      clips: { c1: { id: 'c1', mediaId: 'v1', trackId: 'video-1', startOnTimeline: 0, inPoint: 0, outPoint: 4 } },
      media: { v1: asset },
      resolution: '720p',
      captions: [{ id: 'cap1', start: 0.5, end: 2, text: 'Burn this caption' }],
    });
    if ('error' in plan) throw new Error(plan.error);
    const caption = plan.textSegments?.find((s) => s.isCaption);
    expect(caption).toMatchObject({ text: 'Burn this caption', timelineStart: 0.5, timelineEnd: 2, backgroundColor: '#000000' });
    expect(plan.videoSegments[0].sourceUrl).toBe('blob:original');
  });
});

describe('phase 8 proxy and performance', () => {
  it('caps proxy dimensions, builds silent low-res args, and preview toggles source', () => {
    expect(proxyDimensions(3840, 2160)).toEqual({ width: 640, height: 360 });
    expect(proxyDimensions(720, 1280)).toEqual({ width: 202, height: 360 });
    expect(buildProxyArgs('in', 'out.mp4', 3840, 2160).join(' ')).toContain('scale=640:360');
    expect(buildProxyArgs('in', 'out.mp4')).toContain('-an');
    expect(shouldSuggestProxy(asset)).toBe(true);
    expect(previewMediaUrl(asset, true)).toBe('blob:proxy');
    expect(previewMediaUrl(asset, false)).toBe('blob:original');
  });

  it('scales preview canvas and tracks fps/cache hits', () => {
    expect(previewCanvasSize(1)).toEqual({ width: 640, height: 360 });
    expect(previewCanvasSize(0.5)).toEqual({ width: 320, height: 180 });
    expect(previewCanvasSize(0.25)).toEqual({ width: 160, height: 90 });
    const rendered = updateFrameStats(EMPTY_FRAME_STATS, 16.7, true);
    const cached = updateFrameStats(rendered, 16.7, false);
    expect(cached.fps).toBeGreaterThan(55);
    expect(cached.cacheHits).toBe(1);
    expect(cached.renderedFrames).toBe(1);
  });
});
