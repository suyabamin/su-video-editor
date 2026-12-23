import { describe, expect, it } from 'vitest';
import {
  applyColorGradeToRgba,
  applyColorPreset,
  computeHistogram,
  computeWaveform,
  defaultColorGrade,
  evaluateCurve,
  isNeutralColorGrade,
  normalizeColorGrade,
} from './colorGrade.ts';
import { applyLutRgb, parseCubeLut, serializeCubeLut } from './lut.ts';

const IDENTITY_2 = `TITLE "Identity"
LUT_3D_SIZE 2
0 0 0
1 0 0
0 1 0
1 1 0
0 0 1
1 0 1
0 1 1
1 1 1
`;

const SWAP_RB_2 = `LUT_3D_SIZE 2
DOMAIN_MIN 0 0 0
DOMAIN_MAX 1 1 1
0 0 0
0 0 1
0 1 0
0 1 1
1 0 0
1 0 1
1 1 0
1 1 1
`;

describe('cube LUT parser', () => {
  it('parses size, title, domain and data', () => {
    const lut = parseCubeLut(IDENTITY_2, 'identity.cube', 'lut-1');
    expect(lut).toMatchObject({ id: 'lut-1', name: 'Identity', size: 2 });
    expect(lut.data).toHaveLength(24);
    expect(applyLutRgb(lut, 0.25, 0.5, 0.75)).toEqual([0.25, 0.5, 0.75]);
  });

  it('applies channel-swap LUT with intensity blending', () => {
    const lut = parseCubeLut(SWAP_RB_2, 'swap.cube', 'lut-2');
    expect(applyLutRgb(lut, 1, 0.5, 0)).toEqual([0, 0.5, 1]);
    expect(applyLutRgb(lut, 1, 0.5, 0, 0.5)).toEqual([0.5, 0.5, 0.5]);
    expect(applyLutRgb(lut, 1, 0.5, 0, 0)).toEqual([1, 0.5, 0]);
  });

  it('rejects wrong entry count, 1D LUTs and oversize LUTs', () => {
    expect(() => parseCubeLut('LUT_3D_SIZE 2\n0 0 0\n', 'bad.cube')).toThrow(/expected 8/);
    expect(() => parseCubeLut('LUT_1D_SIZE 2\n0 0 0\n1 1 1\n', 'bad.cube')).toThrow(/Only 3D/);
    expect(() => parseCubeLut('LUT_3D_SIZE 128\n', 'bad.cube')).toThrow(/between 2 and 64/);
  });

  it('serializes with intensity baked toward identity', () => {
    const lut = parseCubeLut(SWAP_RB_2, 'swap.cube', 'lut-2');
    const roundTrip = parseCubeLut(serializeCubeLut(lut, 0.5), 'round.cube', 'lut-3');
    expect(applyLutRgb(roundTrip, 1, 0.5, 0)).toEqual([0.5, 0.5, 0.5]);
  });
});

describe('color grade engine', () => {
  it('normalizes and detects neutral grades', () => {
    expect(isNeutralColorGrade(undefined)).toBe(true);
    expect(isNeutralColorGrade(defaultColorGrade())).toBe(true);
    expect(normalizeColorGrade({ exposure: 5, sharpness: -1 }).exposure).toBe(1);
    expect(normalizeColorGrade({ sharpness: -1 }).sharpness).toBe(0);
    expect(isNeutralColorGrade({ ...defaultColorGrade(), shadows: 0.2 })).toBe(false);
  });

  it('presets produce non-neutral grades except neutral, preserving LUT', () => {
    const current = { ...defaultColorGrade(), lutId: 'lut-1', lutIntensity: 0.7 };
    const warm = applyColorPreset('warm-documentary', current);
    expect(warm.temperature).toBeGreaterThan(0);
    expect(warm.lutId).toBe('lut-1');
    expect(warm.lutIntensity).toBe(0.7);
    expect(isNeutralColorGrade(applyColorPreset('neutral'))).toBe(true);
  });

  it('evaluates curves through control points', () => {
    const points = [
      { x: 0, y: 0 },
      { x: 0.5, y: 0.75 },
      { x: 1, y: 1 },
    ];
    expect(evaluateCurve(points, 0)).toBe(0);
    expect(evaluateCurve(points, 0.5)).toBeCloseTo(0.75, 6);
    expect(evaluateCurve(points, 1)).toBe(1);
  });

  it('exposure and temperature move pixels in the expected direction', () => {
    const px = new Uint8ClampedArray([100, 100, 100, 255]);
    applyColorGradeToRgba(px, 1, 1, { ...defaultColorGrade(), exposure: 0.5, temperature: 0.5 });
    expect(px[0]).toBeGreaterThan(140);
    expect(px[0]).toBeGreaterThan(px[2]);
  });

  it('shadows lift dark pixels more than highlights; saturation -1 makes grey', () => {
    const dark = new Uint8ClampedArray([30, 30, 30, 255]);
    const bright = new Uint8ClampedArray([220, 220, 220, 255]);
    const grade = { ...defaultColorGrade(), shadows: 1 };
    applyColorGradeToRgba(dark, 1, 1, grade);
    applyColorGradeToRgba(bright, 1, 1, grade);
    expect(dark[0] - 30).toBeGreaterThan(bright[0] - 220);

    const color = new Uint8ClampedArray([200, 40, 40, 255]);
    applyColorGradeToRgba(color, 1, 1, { ...defaultColorGrade(), saturation: -1 });
    expect(Math.abs(color[0] - color[1])).toBeLessThanOrEqual(1);
    expect(Math.abs(color[1] - color[2])).toBeLessThanOrEqual(1);
  });

  it('HSL secondary targets reds and LUT applies through grade', () => {
    const red = new Uint8ClampedArray([220, 30, 30, 255]);
    applyColorGradeToRgba(red, 1, 1, {
      ...defaultColorGrade(),
      hsl: { red: { saturation: -1, luminance: 0 } },
    });
    expect(red[0] - red[1]).toBeLessThan(120);

    const lut = parseCubeLut(SWAP_RB_2, 'swap.cube', 'lut-2');
    const px = new Uint8ClampedArray([255, 128, 0, 255]);
    applyColorGradeToRgba(px, 1, 1, { ...defaultColorGrade(), lutId: 'lut-2' }, lut);
    expect(px[0]).toBeLessThan(10);
    expect(px[2]).toBeGreaterThan(245);
  });

  it('computes histogram and waveform from pixels', () => {
    const data = new Uint8ClampedArray([
      255, 0, 0, 255, 0, 255, 0, 255,
      0, 0, 255, 255, 255, 255, 255, 255,
    ]);
    const hist = computeHistogram(data, 1);
    expect(hist.red[63]).toBe(2);
    expect(hist.max).toBeGreaterThan(0);
    const wave = computeWaveform(data, 2, 2, 2);
    expect(wave[1].max).toBeGreaterThan(0.9);
  });
});
