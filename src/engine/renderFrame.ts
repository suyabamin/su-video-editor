export interface FitRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Compute an aspect-preserving letterboxed rectangle inside dstW x dstH. */
export function computeFitRect(srcW: number, srcH: number, dstW: number, dstH: number): FitRect {
  if (
    !Number.isFinite(srcW) ||
    !Number.isFinite(srcH) ||
    !Number.isFinite(dstW) ||
    !Number.isFinite(dstH) ||
    srcW <= 0 ||
    srcH <= 0 ||
    dstW <= 0 ||
    dstH <= 0
  ) {
    return { x: 0, y: 0, w: 0, h: 0 };
  }

  const scale = Math.min(dstW / srcW, dstH / srcH);
  const w = srcW * scale;
  const h = srcH * scale;
  const x = (dstW - w) / 2;
  const y = (dstH - h) / 2;
  return { x, y, w, h };
}

function getSourceDimensions(source: CanvasImageSource): { width: number; height: number } {
  if (source instanceof HTMLVideoElement) {
    return { width: source.videoWidth, height: source.videoHeight };
  }
  if (source instanceof HTMLImageElement) {
    return { width: source.naturalWidth, height: source.naturalHeight };
  }
  if (typeof VideoFrame !== 'undefined' && source instanceof VideoFrame) {
    return { width: source.displayWidth, height: source.displayHeight };
  }
  if ('width' in source && 'height' in source) {
    const w = typeof source.width === 'number' ? source.width : 0;
    const h = typeof source.height === 'number' ? source.height : 0;
    return { width: w, height: h };
  }
  return { width: 0, height: 0 };
}

/** Clear the canvas, fill black, and draw source fitted inside width x height. */
export function renderFrame(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  width: number,
  height: number,
): void {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, width, height);

  const { width: srcW, height: srcH } = getSourceDimensions(source);
  const rect = computeFitRect(srcW, srcH, width, height);
  if (rect.w > 0 && rect.h > 0) {
    ctx.drawImage(source, rect.x, rect.y, rect.w, rect.h);
  }
}
