import type { PreviewScale } from './types.ts';

export const PREVIEW_SCALES: PreviewScale[] = [1, 0.5, 0.25];

export function normalizePreviewScale(value: number): PreviewScale {
  if (value <= 0.375) return 0.25;
  if (value <= 0.75) return 0.5;
  return 1;
}

export function previewCanvasSize(scale: PreviewScale, baseWidth = 640, baseHeight = 360) {
  return {
    width: Math.max(160, Math.round(baseWidth * scale)),
    height: Math.max(90, Math.round(baseHeight * scale)),
  };
}

export interface FrameStats {
  fps: number;
  frameMs: number;
  cacheHits: number;
  renderedFrames: number;
}

export const EMPTY_FRAME_STATS: FrameStats = { fps: 0, frameMs: 0, cacheHits: 0, renderedFrames: 0 };

/** Exponential moving average frame-time meter; pure and unit-testable. */
export function updateFrameStats(prev: FrameStats, intervalMs: number, rendered: boolean, renderMs?: number): FrameStats {
  const safeInterval = Number.isFinite(intervalMs) && intervalMs > 0 ? Math.min(intervalMs, 1000) : 0;
  const safeRender = Number.isFinite(renderMs) && (renderMs as number) >= 0 ? Math.min(renderMs as number, 1000) : safeInterval;
  const frameAvg = !rendered ? prev.frameMs : prev.frameMs === 0 ? safeRender : prev.frameMs * 0.85 + safeRender * 0.15;
  return {
    frameMs: frameAvg,
    fps: safeInterval > 0 ? Math.min(240, prev.fps === 0 ? 1000 / safeInterval : prev.fps * 0.85 + (1000 / safeInterval) * 0.15) : prev.fps,
    cacheHits: prev.cacheHits + (rendered ? 0 : 1),
    renderedFrames: prev.renderedFrames + (rendered ? 1 : 0),
  };
}

export function estimateSessionBytes(items: readonly { sizeBytes: number; proxySizeBytes?: number }[]): number {
  return items.reduce((sum, item) => sum + Math.max(0, item.sizeBytes) + Math.max(0, item.proxySizeBytes ?? 0), 0);
}
