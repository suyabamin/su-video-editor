import { describe, expect, it } from 'vitest';
import {
  applyColorGradeToRgba,
  applyColorPreset,
  bakeGradeLutCube,
  computeHistogram,
  computeWaveform,
  decodeLogToLinear,
  defaultColorGrade,
  evaluateCurve,
  gradePixelFloat,
  isNeutralColorGrade,
  normalizeColorGrade,
  sliderResponse,
  tonalCurveValue,
  whiteBalanceGains,
  whiteBalanceGainsFromSample,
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
    expect(px[0]).toBeGreaterThan(115);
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

describe('color engine v2 math', () => {
  it('neutral grade is identity across the range', () => {
    for (const v of [0, 0.05, 0.18, 0.5, 0.85, 1]) {
      const [r, g, b] = gradePixelFloat(v, v * 0.8, v * 0.6, defaultColorGrade());
      expect(r).toBeCloseTo(v, 5);
      expect(g).toBeCloseTo(v * 0.8, 5);
      expect(b).toBeCloseTo(v * 0.6, 5);
    }
  });

  it('slider response is gentle near centre, full at the ends', () => {
    expect(sliderResponse(0)).toBe(0);
    expect(sliderResponse(1)).toBeCloseTo(1, 6);
    expect(Math.abs(sliderResponse(0.25))).toBeLessThan(0.14);
    // A +25 exposure move on mid grey is a small, professional step.
    const base = gradePixelFloat(0.5, 0.5, 0.5, defaultColorGrade())[0];
    const moved = gradePixelFloat(0.5, 0.5, 0.5, { ...defaultColorGrade(), exposure: 0.25 })[0];
    expect(moved - base).toBeGreaterThan(0.02);
    expect(moved - base).toBeLessThan(0.09);
    const temp = gradePixelFloat(0.5, 0.5, 0.5, { ...defaultColorGrade(), temperature: 0.25 });
    expect(Math.abs(temp[0] - temp[2])).toBeLessThan(0.06);
  });

  it('tonal curve is monotonic even at extreme combinations', () => {
    const extremes = [
      { contrast: 1, highlights: 1, shadows: 1, whites: 1, blacks: 1 },
      { contrast: 1, highlights: -1, shadows: -1, whites: -1, blacks: -1 },
      { contrast: -1, highlights: -1, shadows: 1, whites: -1, blacks: 1 },
      { contrast: 1, highlights: -1, shadows: 1, whites: 1, blacks: 1 },
    ];
    for (const combo of extremes) {
      const grade = { ...defaultColorGrade(), ...combo };
      let prev = -Infinity;
      for (let i = 0; i <= 200; i += 1) {
        const y = tonalCurveValue(i / 200, grade);
        expect(y).toBeGreaterThanOrEqual(prev - 1e-9);
        prev = y;
      }
    }
  });

  it('highlight rolloff recovers brights without hard clipping or grey mush', () => {
    const grade = { ...defaultColorGrade(), exposure: 0.6, highlights: -1 };
    const bright = gradePixelFloat(0.95, 0.9, 0.85, grade);
    const mid = gradePixelFloat(0.5, 0.5, 0.5, grade);
    expect(bright[0]).toBeLessThan(1);
    expect(bright[0]).toBeGreaterThan(0.75);
    expect(bright[0]).toBeGreaterThan(bright[2]); // hue separation survives
    expect(mid[0]).toBeGreaterThan(0.55); // exposure still lifts midtones
    // Gradient stays ordered (no banding inversion) through the shoulder.
    let prev = -1;
    for (let i = 0; i <= 40; i += 1) {
      const v = 0.6 + (i / 40) * 0.4;
      const out = gradePixelFloat(v, v, v, grade)[0];
      expect(out).toBeGreaterThan(prev);
      prev = out;
    }
  });

  it('eyedropper gains neutralise an orange cast', () => {
    const cast: [number, number, number] = [0.72, 0.55, 0.38];
    const gains = whiteBalanceGainsFromSample(...cast);
    expect(gains).not.toBeNull();
    const fixed = gradePixelFloat(...cast, { ...defaultColorGrade(), wbGains: gains ?? undefined });
    expect(Math.abs(fixed[0] - fixed[1])).toBeLessThan(0.02);
    expect(Math.abs(fixed[1] - fixed[2])).toBeLessThan(0.02);
    expect(whiteBalanceGainsFromSample(0.01, 0.01, 0.01)).toBeNull();
    const warm = whiteBalanceGains(1, 0);
    expect(warm.r).toBeGreaterThan(1.1);
    expect(warm.b).toBeLessThan(0.9);
    expect(whiteBalanceGains(0, 0)).toEqual({ r: 1, g: 1, b: 1 });
  });

  it('log transforms decode middle grey near 0.18 linear', () => {
    expect(decodeLogToLinear('slog3', 420 / 1023)).toBeCloseTo(0.18, 3);
    expect(decodeLogToLinear('vlog', 0.423)).toBeCloseTo(0.18, 2);
    expect(decodeLogToLinear('logc', 0.385537 + 0.247189 * Math.log10(5.555556 * 0.18 + 0.052272))).toBeCloseTo(0.18, 3);
    // S-Log3 grey through the full pipeline lands near display middle grey,
    // and log highlights roll off below clipping.
    const grey = gradePixelFloat(420 / 1023, 420 / 1023, 420 / 1023, {
      ...defaultColorGrade(), inputSpace: 'slog3',
    });
    expect(grey[0]).toBeGreaterThan(0.4);
    expect(grey[0]).toBeLessThan(0.6);
    const hi = gradePixelFloat(0.95, 0.95, 0.95, { ...defaultColorGrade(), inputSpace: 'slog3' });
    expect(hi[0]).toBeLessThanOrEqual(1);
    expect(hi[0]).toBeGreaterThan(grey[0]);
  });

  it('baked grade LUT matches the preview math within interpolation error', () => {
    const grade = {
      ...defaultColorGrade(),
      temperature: 0.4, exposure: 0.3, contrast: 0.4, highlights: -0.5,
      shadows: 0.3, saturation: 0.3, vibrance: 0.2,
    };
    const baked = parseCubeLut(bakeGradeLutCube(grade, undefined, 33), 'baked.cube', 'baked');
    expect(baked.size).toBe(33);
    for (const [r, g, b] of [[0.2, 0.4, 0.6], [0.8, 0.5, 0.3], [0.5, 0.5, 0.5], [0.95, 0.9, 0.85]] as const) {
      const preview = gradePixelFloat(r, g, b, grade);
      const exported = applyLutRgb(baked, r, g, b);
      for (let c = 0; c < 3; c += 1) {
        expect(Math.abs(preview[c] - exported[c])).toBeLessThan(0.02);
      }
    }
  });
});
