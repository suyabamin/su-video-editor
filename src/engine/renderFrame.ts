import { applyColorGradeToRgba } from './colorGrade.ts';
import type { FrameEffects, TransitionTransform } from './effects.ts';

export interface FitRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface FrameTransform {
  rotation?: 0 | 90 | 180 | 270;
  flipH?: boolean;
  flipV?: boolean;
  /** Keyframed/static motion (Phase 3). */
  offsetXPct?: number;
  offsetYPct?: number;
  scale?: number;
  rotationDeg?: number;
  opacity?: number;
  crop?: { left: number; right: number; top: number; bottom: number };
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

/** Compute aspect-fit rectangle after applying 0/90/180/270-degree rotation. */
export function computeRotatedFitRect(
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  rotation: 0 | 90 | 180 | 270 = 0,
): FitRect {
  if (rotation === 90 || rotation === 270) {
    return computeFitRect(srcH, srcW, dstW, dstH);
  }
  return computeFitRect(srcW, srcH, dstW, dstH);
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

function drawFittedPass(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  width: number,
  height: number,
  drawW: number,
  drawH: number,
  rotation: 0 | 90 | 180 | 270,
  flipH: boolean,
  flipV: boolean,
  transition: TransitionTransform | undefined,
  alpha: number,
  composite: GlobalCompositeOperation | undefined,
  filterStr: string | undefined,
  motion?: FrameTransform,
  srcRect?: { sx: number; sy: number; sw: number; sh: number },
): void {
  ctx.save();
  if (composite) {
    ctx.globalCompositeOperation = composite;
  }
  ctx.globalAlpha = Math.min(1, Math.max(0, alpha));
  ctx.translate(
    width / 2 + (transition?.dx ?? 0) + ((motion?.offsetXPct ?? 0) / 100) * width,
    height / 2 + (transition?.dy ?? 0) + ((motion?.offsetYPct ?? 0) / 100) * height,
  );
  const totalScale = (transition?.scale ?? 1) * (motion?.scale ?? 1);
  if (totalScale !== 1) {
    ctx.scale(totalScale, totalScale);
  }
  ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
  ctx.rotate(((rotation + (motion?.rotationDeg ?? 0)) * Math.PI) / 180);
  if (filterStr && filterStr !== 'none' && 'filter' in ctx) {
    ctx.filter = filterStr;
  }
  if (srcRect) {
    ctx.drawImage(
      source,
      srcRect.sx,
      srcRect.sy,
      srcRect.sw,
      srcRect.sh,
      -drawW / 2,
      -drawH / 2,
      drawW,
      drawH,
    );
  } else {
    ctx.drawImage(source, -drawW / 2, -drawH / 2, drawW, drawH);
  }
  ctx.restore();
}

/** Clear the canvas, fill black, and draw source fitted inside width x height with transform and effects. */
export function renderFrame(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  width: number,
  height: number,
  transform?: FrameTransform,
  effects?: FrameEffects,
): void {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, width, height);

  const { width: srcW, height: srcH } = getSourceDimensions(source);
  const rotation = transform?.rotation ?? 0;
  const flipH = transform?.flipH ?? false;
  const flipV = transform?.flipV ?? false;
  const crop = transform?.crop;
  const srcRect = crop
    ? {
        sx: (Math.min(45, Math.max(0, crop.left)) / 100) * srcW,
        sy: (Math.min(45, Math.max(0, crop.top)) / 100) * srcH,
        sw:
          srcW *
          (1 -
            (Math.min(45, Math.max(0, crop.left)) + Math.min(45, Math.max(0, crop.right))) /
              100),
        sh:
          srcH *
          (1 -
            (Math.min(45, Math.max(0, crop.top)) + Math.min(45, Math.max(0, crop.bottom))) /
              100),
      }
    : undefined;

  const rect = computeRotatedFitRect(srcRect?.sw ?? srcW, srcRect?.sh ?? srcH, width, height, rotation);
  if (rect.w <= 0 || rect.h <= 0) {
    return;
  }

  const drawW = rotation === 90 || rotation === 270 ? rect.h : rect.w;
  const drawH = rotation === 90 || rotation === 270 ? rect.w : rect.h;
  const transition = effects?.transition;
  const baseAlpha = (transition?.alpha ?? 1) * (transform?.opacity ?? 1);

  if (effects?.colorGrade && typeof document !== 'undefined') {
    // Grade on a transparent offscreen so letterbox black is not lifted.
    const off = document.createElement('canvas');
    off.width = width;
    off.height = height;
    const offCtx = off.getContext('2d');
    if (offCtx) {
      drawFittedPass(
        offCtx, source, width, height, drawW, drawH, rotation, flipH, flipV,
        transition, baseAlpha, undefined, effects.filter, transform, srcRect,
      );
      try {
        const image = offCtx.getImageData(0, 0, width, height);
        applyColorGradeToRgba(image.data, width, height, effects.colorGrade, effects.lut);
        offCtx.putImageData(image, 0, 0);
      } catch {
        // Canvas tainting should not happen for blob media; fall through ungraded.
      }
      ctx.drawImage(off, 0, 0);
    } else {
      drawFittedPass(ctx, source, width, height, drawW, drawH, rotation, flipH, flipV,
        transition, baseAlpha, undefined, effects.filter, transform, srcRect);
    }
  } else {
    drawFittedPass(
      ctx,
      source,
      width,
      height,
      drawW,
      drawH,
      rotation,
      flipH,
      flipV,
      transition,
      baseAlpha,
      undefined,
      effects?.filter,
      transform,
      srcRect,
    );
  }

  if (effects && effects.glow > 0) {
    drawFittedPass(
      ctx,
      source,
      width,
      height,
      drawW,
      drawH,
      rotation,
      flipH,
      flipV,
      transition,
      baseAlpha * effects.glow,
      'screen',
      'blur(12px)',
      transform,
      srcRect,
    );
  }
}
