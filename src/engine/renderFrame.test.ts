import { describe, expect, it } from 'vitest';
import { computeFitRect } from './renderFrame.ts';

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
