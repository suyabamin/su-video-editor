import { describe, expect, it } from 'vitest';
import {
  canvasFilterFor,
  clampEffects,
  colorMatrixFor,
  computeTransitionState,
  transitionProgress,
  transitionTransform,
} from './effects.ts';
import type { Clip } from './types.ts';

const baseClip: Clip = {
  id: 'c1',
  mediaId: 'm1',
  trackId: 'video-1',
  startOnTimeline: 2,
  inPoint: 0,
  outPoint: 8,
};

describe('effects', () => {
  it('clamps out-of-range effect and transition values', () => {
    const clamped = clampEffects({
      ...baseClip,
      brightness: 3,
      contrast: -2,
      saturation: 9,
      exposure: -4,
      temperature: 2,
      blurPx: 50,
      glow: -1,
      transitionInSec: 10,
    });
    expect(clamped).toMatchObject({
      brightness: 1,
      contrast: 0,
      saturation: 2,
      exposure: -1,
      temperature: 1,
      blurPx: 20,
      glow: 0,
      transitionIn: 'none',
      transitionInSec: 2,
    });
  });

  it('produces identity colorMatrixFor defaults and scales temperature/exposure', () => {
    expect(colorMatrixFor(baseClip)).toEqual({
      brightness: 0,
      contrast: 1,
      saturation: 1,
      gamma: 1,
      redScale: 1,
      blueScale: 1,
    });

    const warmExposed = colorMatrixFor({ ...baseClip, temperature: 0.5, exposure: 1 });
    expect(warmExposed.redScale).toBeCloseTo(1.1, 6);
    expect(warmExposed.blueScale).toBeCloseTo(0.9, 6);
    expect(warmExposed.gamma).toBeCloseTo(0.5, 6);

    const cool = colorMatrixFor({ ...baseClip, temperature: -1 });
    expect(cool.redScale).toBeCloseTo(0.8, 6);
    expect(cool.blueScale).toBeCloseTo(1.2, 6);
  });

  it('builds CSS canvasFilterFor string and omits neutral filters', () => {
    expect(canvasFilterFor(baseClip)).toBe('none');
    expect(
      canvasFilterFor({ ...baseClip, brightness: 0.25, contrast: 1.5, saturation: 0.8, blurPx: 4 }),
    ).toBe('brightness(1.25) contrast(1.5) saturate(0.8) blur(4px)');
  });

  it('computes transitionProgress and transitionTransform at 0 and 1 for every kind', () => {
    expect(transitionProgress(0, 2)).toBe(0);
    expect(transitionProgress(1, 2)).toBe(0.5);
    expect(transitionProgress(3, 2)).toBe(1);
    expect(transitionProgress(0.5, 0)).toBe(1);

    expect(transitionTransform('none', 0, 640, 360)).toEqual({ dx: 0, dy: 0, scale: 1, alpha: 1 });
    expect(transitionTransform('fade', 0, 640, 360)).toEqual({ dx: 0, dy: 0, scale: 1, alpha: 0 });
    expect(transitionTransform('fade', 1, 640, 360)).toEqual({ dx: 0, dy: 0, scale: 1, alpha: 1 });

    expect(transitionTransform('slide', 0, 640, 360)).toEqual({
      dx: 640,
      dy: 0,
      scale: 1,
      alpha: 1,
    });
    expect(transitionTransform('slide', 1, 640, 360)).toEqual({
      dx: 0,
      dy: 0,
      scale: 1,
      alpha: 1,
    });

    expect(transitionTransform('zoom', 0, 640, 360)).toEqual({
      dx: 0,
      dy: 0,
      scale: 0.8,
      alpha: 0,
    });
    expect(transitionTransform('zoom', 1, 640, 360)).toEqual({ dx: 0, dy: 0, scale: 1, alpha: 1 });
  });

  it('computes computeTransitionState from clip start and playhead', () => {
    const clip: Clip = { ...baseClip, transitionIn: 'slide', transitionInSec: 2 };
    expect(computeTransitionState(clip, 2, 640, 360)).toEqual({
      dx: 640,
      dy: 0,
      scale: 1,
      alpha: 1,
    });
    expect(computeTransitionState(clip, 3, 640, 360)).toEqual({
      dx: 320,
      dy: 0,
      scale: 1,
      alpha: 1,
    });
    expect(computeTransitionState(clip, 4.5, 640, 360)).toEqual({
      dx: 0,
      dy: 0,
      scale: 1,
      alpha: 1,
    });
  });
});
