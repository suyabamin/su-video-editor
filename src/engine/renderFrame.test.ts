import { describe, expect, it, vi } from 'vitest';
import { computeFitRect, computeRotatedFitRect, renderFrame } from './renderFrame.ts';

describe('computeFitRect', () => {
  it('letterboxes a wider source vertically', () => {
    const rect = computeFitRect(1920, 1080, 800, 600);
    expect(rect.w).toBeCloseTo(800, 6);
    expect(rect.h).toBeCloseTo(450, 6);
    expect(rect.x).toBeCloseTo(0, 6);
    expect(rect.y).toBeCloseTo(75, 6);
  });

  it('pillarboxes a taller source horizontally', () => {
    const rect = computeFitRect(1080, 1920, 800, 600);
    expect(rect.h).toBeCloseTo(600, 6);
    expect(rect.w).toBeCloseTo(337.5, 6);
    expect(rect.y).toBeCloseTo(0, 6);
    expect(rect.x).toBeCloseTo(231.25, 6);
  });

  it('fills completely when aspect ratios match', () => {
    expect(computeFitRect(1280, 720, 640, 360)).toEqual({
      x: 0,
      y: 0,
      w: 640,
      h: 360,
    });
  });

  it('returns a zero rect when source dimensions are zero or invalid', () => {
    expect(computeFitRect(0, 720, 640, 360)).toEqual({ x: 0, y: 0, w: 0, h: 0 });
    expect(computeFitRect(1280, 0, 640, 360)).toEqual({ x: 0, y: 0, w: 0, h: 0 });
    expect(computeFitRect(1280, 720, 0, 360)).toEqual({ x: 0, y: 0, w: 0, h: 0 });
  });
});

describe('computeRotatedFitRect', () => {
  it('swaps source dimensions for 90 and 270 degrees', () => {
    const r90 = computeRotatedFitRect(1920, 1080, 800, 600, 90);
    expect(r90.h).toBeCloseTo(600, 6);
    expect(r90.w).toBeCloseTo(337.5, 6);
    expect(r90.x).toBeCloseTo(231.25, 6);
    expect(r90.y).toBeCloseTo(0, 6);

    const r270 = computeRotatedFitRect(1920, 1080, 800, 600, 270);
    expect(r270).toEqual(r90);
  });

  it('keeps original dimensions for 0 and 180 degrees', () => {
    const r0 = computeRotatedFitRect(1920, 1080, 800, 600, 0);
    const r180 = computeRotatedFitRect(1920, 1080, 800, 600, 180);
    expect(r0.w).toBeCloseTo(800, 6);
    expect(r0.h).toBeCloseTo(450, 6);
    expect(r180).toEqual(r0);
  });
});

describe('renderFrame effects and glow', () => {
  it('draws base pass with filter/transition and a second screen glow pass when glow > 0', () => {
    const drawImage = vi.fn();
    const calls: Array<{ filter: string; alpha: number; composite: string }> = [];
    const ctx = {
      fillStyle: '#000000',
      filter: 'none',
      globalAlpha: 1,
      globalCompositeOperation: 'source-over',
      clearRect: vi.fn(),
      fillRect: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(() => {
        ctx.filter = 'none';
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }),
      translate: vi.fn(),
      scale: vi.fn(),
      rotate: vi.fn(),
      drawImage: (...args: unknown[]) => {
        calls.push({
          filter: ctx.filter,
          alpha: ctx.globalAlpha,
          composite: ctx.globalCompositeOperation,
        });
        drawImage(...args);
      },
    } as unknown as CanvasRenderingContext2D;

    const fakeSource = { width: 1280, height: 720 } as unknown as CanvasImageSource;
    renderFrame(
      ctx,
      fakeSource,
      640,
      360,
      { rotation: 0, flipH: false, flipV: false },
      {
        filter: 'brightness(1.2)',
        glow: 0.4,
        transition: { dx: 0, dy: 0, scale: 1, alpha: 0.5 },
      },
    );

    expect(drawImage).toHaveBeenCalledTimes(2);
    expect(calls[0]).toEqual({
      filter: 'brightness(1.2)',
      alpha: 0.5,
      composite: 'source-over',
    });
    expect(calls[1].filter).toBe('blur(12px)');
    expect(calls[1].alpha).toBeCloseTo(0.2, 6);
    expect(calls[1].composite).toBe('screen');
    expect(ctx.globalAlpha).toBe(1);
    expect(ctx.filter).toBe('none');
  });
});
