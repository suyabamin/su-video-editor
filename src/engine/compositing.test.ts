import { describe, expect, it } from 'vitest';
import {
  applyChromaKeyToRgba,
  applyMaskToRgba,
  maskAlphaAt,
  normalizeBlendMode,
  normalizeChromaKey,
  normalizeClipMask,
} from './compositing.ts';
import { buildExportPlan } from './exportPlan.ts';
import { buildFFmpegCommand } from './ffmpegCommand.ts';
import { resolvePreviewLayers } from './previewMapping.ts';
import type { Clip, MediaAsset, Track } from './types.ts';

const media: Record<string, MediaAsset> = {
  bg: { id: 'bg', name: 'bg.mp4', kind: 'video', mimeType: 'video/mp4', sizeBytes: 1, url: 'blob:bg', durationSec: 6 },
  fg: { id: 'fg', name: 'fg.mp4', kind: 'video', mimeType: 'video/mp4', sizeBytes: 1, url: 'blob:fg', durationSec: 6 },
};

function tracksAndClips() {
  const tracks: Track[] = [
    { id: 'video-1', kind: 'video', name: 'Video 1', clipIds: ['bg1'], muted: false, locked: false },
    { id: 'video-2', kind: 'video', name: 'Video 2', clipIds: ['fg1'], muted: false, locked: false },
    { id: 'adjustment-1', kind: 'adjustment', name: 'Adjustment 1', clipIds: ['adj1'], muted: false, locked: false },
  ];
  const clips: Record<string, Clip> = {
    bg1: { id: 'bg1', mediaId: 'bg', trackId: 'video-1', startOnTimeline: 0, inPoint: 0, outPoint: 6 },
    fg1: {
      id: 'fg1', mediaId: 'fg', trackId: 'video-2', startOnTimeline: 0, inPoint: 0, outPoint: 6,
      chromaKey: { enabled: true, color: '#00ff00', similarity: 0.3, smoothness: 0.1, spill: 0.7 },
      mask: { enabled: true, shape: 'ellipse', xPct: 50, yPct: 50, widthPct: 60, heightPct: 80, featherPct: 5, invert: false },
      blendMode: 'screen',
    },
    adj1: {
      id: 'adj1', mediaId: '', trackId: 'adjustment-1', startOnTimeline: 1, inPoint: 0, outPoint: 5,
      adjustment: true, brightness: 0.2, saturation: 0,
    },
  };
  return { tracks, clips };
}

describe('phase 6 compositing engine', () => {
  it('normalizes invalid compositing values', () => {
    expect(normalizeChromaKey({ color: 'green', similarity: 4 }).color).toBe('#00ff00');
    expect(normalizeChromaKey({ similarity: 4 }).similarity).toBe(1);
    expect(normalizeClipMask({ widthPct: 0, featherPct: 99 }).widthPct).toBe(1);
    expect(normalizeClipMask({ featherPct: 99 }).featherPct).toBe(25);
    expect(normalizeBlendMode('hue')).toBe('normal');
    expect(normalizeBlendMode('multiply')).toBe('multiply');
  });

  it('keys green to transparent, preserves subject and suppresses spill', () => {
    const data = new Uint8ClampedArray([
      0, 255, 0, 255,       // pure green screen
      220, 40, 30, 255,     // red subject
      80, 190, 70, 255,     // green spill edge
    ]);
    applyChromaKeyToRgba(data, {
      enabled: true, color: '#00ff00', similarity: 0.28, smoothness: 0.12, spill: 0.8,
    });
    expect(data[3]).toBe(0);
    expect(data[7]).toBe(255);
    expect(data[5]).toBe(40);
    expect(data[9]).toBeLessThan(190);
  });

  it('applies feathered rectangle/ellipse masks and invert', () => {
    const mask = {
      enabled: true, shape: 'ellipse' as const, xPct: 50, yPct: 50,
      widthPct: 50, heightPct: 50, featherPct: 10, invert: false,
    };
    expect(maskAlphaAt(mask, 50, 50, 100, 100)).toBe(1);
    expect(maskAlphaAt(mask, 0, 0, 100, 100)).toBe(0);
    const edge = maskAlphaAt(mask, 74, 50, 100, 100);
    expect(edge).toBeGreaterThan(0);
    expect(edge).toBeLessThan(1);
    expect(maskAlphaAt({ ...mask, invert: true }, 50, 50, 100, 100)).toBe(0);

    const data = new Uint8ClampedArray(4 * 4 * 4).fill(255);
    applyMaskToRgba(data, 4, 4, { ...mask, shape: 'rectangle', featherPct: 0 });
    expect(data[3]).toBe(0);
  });

  it('resolves preview layers bottom-to-top including adjustment', () => {
    const { tracks, clips } = tracksAndClips();
    const layers = resolvePreviewLayers({ tracks, clips, media }, 2);
    expect(layers.map((layer) => layer.clip.id)).toEqual(['bg1', 'fg1', 'adj1']);
    expect(layers[2].kind).toBe('adjustment');
  });

  it('export plan preserves compositing order and adjustment segment', () => {
    const { tracks, clips } = tracksAndClips();
    const plan = buildExportPlan({ tracks, clips, media, resolution: '720p' });
    if ('error' in plan) throw new Error(plan.error);
    expect(plan.videoSegments.map((segment) => segment.order)).toEqual([0, 1]);
    expect(plan.videoSegments[1].chromaKey?.enabled).toBe(true);
    expect(plan.videoSegments[1].mask?.shape).toBe('ellipse');
    expect(plan.videoSegments[1].blendMode).toBe('screen');
    expect(plan.adjustmentSegments).toHaveLength(1);
    expect(plan.adjustmentSegments?.[0].order).toBe(2);
    expect(plan.adjustmentSegments?.[0].saturation).toBe(0);
  });

  it('ffmpeg graph contains chromakey, despill, mask geq, blend and adjustment', () => {
    const { tracks, clips } = tracksAndClips();
    const plan = buildExportPlan({ tracks, clips, media, resolution: '720p' });
    if ('error' in plan) throw new Error(plan.error);
    const joined = buildFFmpegCommand(plan).args.join(' ');
    expect(joined).toContain('chromakey=color=0x00ff00');
    expect(joined).toContain('despill=type=green');
    expect(joined).toContain('geq=lum=');
    expect(joined).toContain('blend=all_mode=screen');
    expect(joined).toContain('[adjlayer0]');
    expect(joined).toContain("enable='between(t,1,6)'");
    expect(joined).not.toMatch(/\]\[v\d+\];/);
    expect(joined).not.toMatch(/\]\[adjlayer\d+\];/);
    expect(joined).toContain(']format=rgba,split');
    expect(joined).not.toContain('],null');
    expect(joined).not.toContain('],format');
  });

  it('nested sequence expands to export segments with offset and parent blend', () => {
    const { tracks, clips } = tracksAndClips();
    const nestedClip: Clip = {
      id: 'nest1', mediaId: '', trackId: 'video-2', startOnTimeline: 10, inPoint: 1, outPoint: 4,
      blendMode: 'multiply',
      nested: { name: 'Nested Sequence 1', duration: 6, tracks, clips },
    };
    const outerTracks: Track[] = [
      { id: 'video-2', kind: 'video', name: 'Video 2', clipIds: ['nest1'], muted: false, locked: false },
    ];
    const plan = buildExportPlan({
      tracks: outerTracks,
      clips: { nest1: nestedClip },
      media,
      resolution: '720p',
    });
    if ('error' in plan) throw new Error(plan.error);
    expect(plan.duration).toBe(13);
    expect(plan.videoSegments.length).toBeGreaterThanOrEqual(2);
    expect(plan.videoSegments[0].timelineStart).toBe(10);
    expect(plan.videoSegments[0].timelineEnd).toBe(13);
    expect(plan.videoSegments[0].sourceIn).toBe(1);
    expect(plan.adjustmentSegments?.[0].timelineStart).toBe(10);
    expect(plan.videoSegments[0].blendMode).toBe('multiply');
  });
});
