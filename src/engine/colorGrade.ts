import { applyLutRgb, type CubeLut } from './lut.ts';
import type { ColorCurves, ColorGrade, CurvePoint, HslHue, InputColorSpace } from './types.ts';

/**
 * ClipForge color engine v2.
 *
 * One shared float pipeline drives BOTH preview and export:
 *   input transform (Rec.709 / log decode)
 *   -> white balance + exposure in linear RGB
 *   -> display encode (ACES filmic for log sources)
 *   -> filmic tonal curve (contrast / highlights / shadows / whites / blacks)
 *   -> saturation + vibrance -> HSL secondary -> RGB curves
 *   -> imported .cube LUT (stacked last, before sharpness)
 * Export bakes this exact math into a 33^3 .cube LUT applied with FFmpeg
 * lut3d (tetrahedral), so preview and export use the same transform instead
 * of two different filter approximations. Sharpness is spatial and stays a
 * separate convolution/unsharp step in both paths.
 */

export const HSL_HUES: Array<{ id: HslHue; label: string; center: number }> = [
  { id: 'red', label: 'Red', center: 0 },
  { id: 'orange', label: 'Orange', center: 30 },
  { id: 'yellow', label: 'Yellow', center: 60 },
  { id: 'green', label: 'Green', center: 120 },
  { id: 'cyan', label: 'Cyan', center: 180 },
  { id: 'blue', label: 'Blue', center: 240 },
  { id: 'purple', label: 'Purple', center: 270 },
  { id: 'magenta', label: 'Magenta', center: 300 },
];

export const INPUT_SPACES: Array<{ id: InputColorSpace; label: string }> = [
  { id: 'rec709', label: 'Rec.709 (normal video)' },
  { id: 'slog3', label: 'Sony S-Log3' },
  { id: 'vlog', label: 'Panasonic V-Log' },
  { id: 'logc', label: 'ARRI LogC3' },
  { id: 'dlog', label: 'DJI D-Log (approx)' },
];

export function identityCurve(): CurvePoint[] {
  return [
    { x: 0, y: 0 },
    { x: 0.25, y: 0.25 },
    { x: 0.5, y: 0.5 },
    { x: 0.75, y: 0.75 },
    { x: 1, y: 1 },
  ];
}

export function defaultColorGrade(): ColorGrade {
  return {
    inputSpace: 'rec709',
    temperature: 0,
    tint: 0,
    exposure: 0,
    contrast: 0,
    highlights: 0,
    shadows: 0,
    whites: 0,
    blacks: 0,
    saturation: 0,
    vibrance: 0,
    sharpness: 0,
    hsl: {},
    curves: {
      master: identityCurve(),
      red: identityCurve(),
      green: identityCurve(),
      blue: identityCurve(),
    },
    lutIntensity: 1,
  };
}

function clamp(v: number, min: number, max: number, fallback = 0): number {
  return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/**
 * Perceptual slider response: fine control near the centre (derivative 0.32),
 * full authority at the ends. A ±25 move is a subtle professional adjustment,
 * not a quarter of the total destruction range.
 */
export function sliderResponse(v: number): number {
  const a = Math.min(1, Math.abs(v));
  return Math.sign(v) * (0.32 * a + 0.68 * a * a);
}

function normalizeCurve(points: CurvePoint[] | undefined): CurvePoint[] {
  if (!points || points.length < 2) return identityCurve();
  const clean = points
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
    .map((p) => ({ x: clamp(p.x, 0, 1), y: clamp(p.y, 0, 1) }))
    .sort((a, b) => a.x - b.x);
  if (clean.length < 2) return identityCurve();
  if (clean[0].x > 0) clean.unshift({ x: 0, y: clean[0].y });
  if (clean[clean.length - 1].x < 1) clean.push({ x: 1, y: clean[clean.length - 1].y });
  return clean;
}

const INPUT_SPACE_IDS: InputColorSpace[] = ['rec709', 'slog3', 'vlog', 'logc', 'dlog'];

export function normalizeColorGrade(input?: Partial<ColorGrade> | null): ColorGrade {
  const d = defaultColorGrade();
  if (!input) return d;
  const hsl: ColorGrade['hsl'] = {};
  for (const { id } of HSL_HUES) {
    const adj = input.hsl?.[id];
    if (adj) {
      hsl[id] = {
        saturation: clamp(adj.saturation, -1, 1),
        luminance: clamp(adj.luminance, -1, 1),
      };
    }
  }
  const wb = input.wbGains;
  const wbGains = wb && [wb.r, wb.g, wb.b].every((v) => Number.isFinite(v) && v > 0)
    ? { r: clamp(wb.r, 0.2, 5, 1), g: clamp(wb.g, 0.2, 5, 1), b: clamp(wb.b, 0.2, 5, 1) }
    : undefined;
  return {
    inputSpace: INPUT_SPACE_IDS.includes(input.inputSpace as InputColorSpace)
      ? (input.inputSpace as InputColorSpace)
      : 'rec709',
    wbGains,
    temperature: clamp(input.temperature ?? 0, -1, 1),
    tint: clamp(input.tint ?? 0, -1, 1),
    exposure: clamp(input.exposure ?? 0, -1, 1),
    contrast: clamp(input.contrast ?? 0, -1, 1),
    highlights: clamp(input.highlights ?? 0, -1, 1),
    shadows: clamp(input.shadows ?? 0, -1, 1),
    whites: clamp(input.whites ?? 0, -1, 1),
    blacks: clamp(input.blacks ?? 0, -1, 1),
    saturation: clamp(input.saturation ?? 0, -1, 1),
    vibrance: clamp(input.vibrance ?? 0, -1, 1),
    sharpness: clamp(input.sharpness ?? 0, 0, 1),
    hsl,
    curves: {
      master: normalizeCurve(input.curves?.master),
      red: normalizeCurve(input.curves?.red),
      green: normalizeCurve(input.curves?.green),
      blue: normalizeCurve(input.curves?.blue),
    },
    lutId: input.lutId,
    lutIntensity: clamp(input.lutIntensity ?? 1, 0, 1, 1),
    presetId: input.presetId,
  };
}

function curveIsIdentity(points: CurvePoint[]): boolean {
  return points.every((p) => Math.abs(p.x - p.y) < 1e-6);
}

export function isNeutralColorGrade(input?: Partial<ColorGrade> | null): boolean {
  if (!input) return true;
  const g = normalizeColorGrade(input);
  const scalars = [
    g.temperature, g.tint, g.exposure, g.contrast, g.highlights, g.shadows,
    g.whites, g.blacks, g.saturation, g.vibrance, g.sharpness,
  ];
  const wbNeutral = !g.wbGains
    || [g.wbGains.r, g.wbGains.g, g.wbGains.b].every((v) => Math.abs(v - 1) < 1e-6);
  return (
    scalars.every((v) => Math.abs(v) < 1e-6) &&
    (g.inputSpace ?? 'rec709') === 'rec709' &&
    wbNeutral &&
    !g.lutId &&
    Object.values(g.hsl).every((a) => !a || (Math.abs(a.saturation) < 1e-6 && Math.abs(a.luminance) < 1e-6)) &&
    (Object.keys(g.curves) as Array<keyof ColorCurves>).every((k) => curveIsIdentity(g.curves[k]))
  );
}

export interface ColorPreset {
  id: string;
  label: string;
  description: string;
  grade: Partial<ColorGrade>;
}

/** Original ClipForge looks, retuned for the gentler v2 slider response. */
export const COLOR_PRESETS: ColorPreset[] = [
  { id: 'neutral', label: 'Neutral', description: 'No grade', grade: {} },
  {
    id: 'warm-documentary', label: 'Warm Documentary', description: 'Warm skin tones, gentle contrast',
    grade: { temperature: 0.45, tint: 0.06, contrast: 0.25, highlights: -0.35, shadows: 0.25, saturation: 0.15, vibrance: 0.3 },
  },
  {
    id: 'cool-night', label: 'Cool Night', description: 'Blue shadows, protected highlights',
    grade: { temperature: -0.5, tint: -0.08, exposure: -0.12, contrast: 0.35, shadows: -0.2, blacks: -0.3, saturation: -0.08, vibrance: 0.2 },
  },
  {
    id: 'vivid-travel', label: 'Vivid Travel', description: 'Punchy color for outdoor footage',
    grade: { exposure: 0.1, contrast: 0.3, highlights: -0.4, shadows: 0.3, saturation: 0.35, vibrance: 0.5, sharpness: 0.25 },
  },
  {
    id: 'soft-portrait', label: 'Soft Portrait', description: 'Lower contrast, lifted shadows',
    grade: { temperature: 0.18, contrast: -0.28, highlights: -0.5, shadows: 0.42, whites: -0.2, saturation: -0.12, vibrance: 0.22 },
  },
  {
    id: 'mono-contrast', label: 'Mono Contrast', description: 'Black and white with deep blacks',
    grade: { contrast: 0.5, highlights: 0.15, shadows: -0.15, blacks: -0.4, saturation: -1, vibrance: -0.4 },
  },
];

export function applyColorPreset(presetId: string, current?: ColorGrade): ColorGrade {
  const preset = COLOR_PRESETS.find((p) => p.id === presetId) ?? COLOR_PRESETS[0];
  const base = defaultColorGrade();
  return normalizeColorGrade({
    ...base,
    ...preset.grade,
    curves: base.curves,
    hsl: {},
    inputSpace: current?.inputSpace ?? 'rec709',
    wbGains: current?.wbGains,
    lutId: current?.lutId,
    lutIntensity: current?.lutIntensity ?? 1,
    presetId: preset.id,
  });
}

/**
 * Evaluate a curve with monotone cubic (Fritsch-Carlson) interpolation.
 * Identity control points reproduce the identity exactly, and the curve
 * can never overshoot or invert between points.
 */
export function evaluateCurve(points: CurvePoint[], x: number): number {
  const pts = normalizeCurve(points);
  const v = clamp(x, 0, 1);
  const n = pts.length;
  const secants: number[] = [];
  for (let i = 0; i < n - 1; i += 1) {
    const dx = pts[i + 1].x - pts[i].x;
    secants.push(dx === 0 ? 0 : (pts[i + 1].y - pts[i].y) / dx);
  }
  const tangents: number[] = new Array(n).fill(0);
  tangents[0] = secants[0] ?? 0;
  tangents[n - 1] = secants[n - 2] ?? 0;
  for (let i = 1; i < n - 1; i += 1) {
    const d0 = secants[i - 1];
    const d1 = secants[i];
    if (d0 * d1 <= 0) {
      tangents[i] = 0;
    } else {
      const w1 = 2 * (pts[i + 1].x - pts[i].x) + (pts[i].x - pts[i - 1].x);
      const w2 = (pts[i + 1].x - pts[i].x) + 2 * (pts[i].x - pts[i - 1].x);
      tangents[i] = (w1 + w2) / (w1 / d0 + w2 / d1);
    }
  }
  for (let i = 0; i < n - 1; i += 1) {
    if (v <= pts[i + 1].x || i === n - 2) {
      const dx = pts[i + 1].x - pts[i].x;
      if (dx === 0) return clamp(pts[i + 1].y, 0, 1);
      const t = (v - pts[i].x) / dx;
      const t2 = t * t;
      const t3 = t2 * t;
      const h00 = 2 * t3 - 3 * t2 + 1;
      const h10 = t3 - 2 * t2 + t;
      const h01 = -2 * t3 + 3 * t2;
      const h11 = t3 - t2;
      return clamp(
        h00 * pts[i].y + h10 * dx * tangents[i] + h01 * pts[i + 1].y + h11 * dx * tangents[i + 1],
        0,
        1,
      );
    }
  }
  return pts[n - 1].y;
}

/* ------------------------------------------------------------------ */
/* Colour science primitives                                           */
/* ------------------------------------------------------------------ */

export function srgbToLinear(v: number): number {
  const x = Math.max(0, v);
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
}

export function linearToSrgb(v: number): number {
  const x = Math.max(0, v);
  return x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055;
}

/** ACES fitted filmic tone mapping (Narkowicz approximation). */
export function acesFilmic(x: number): number {
  const v = Math.max(0, x);
  return clamp01((v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14));
}

/**
 * Decode a log-encoded channel (0..1) to linear scene reflectance
 * (middle grey = 0.18). Formulas are the published camera curves;
 * D-Log is an approximation and labelled as such in the UI.
 */
export function decodeLogToLinear(space: InputColorSpace, v: number): number {
  const x = clamp01(v);
  switch (space) {
    case 'slog3':
      // Sony S-Log3: V = (420 + 261.5*log10((L+0.01)/0.19)) / 1023
      return Math.max(0, 0.19 * 10 ** ((x * 1023 - 420) / 261.5) - 0.01);
    case 'vlog':
      // Panasonic V-Log
      return x < 0.181
        ? Math.max(0, (x - 0.125) / 5.6)
        : Math.max(0, 10 ** ((x - 0.598206) / 0.241514) - 0.00873);
    case 'logc': {
      // ARRI LogC3 (EI 800): V = c*log10(a*L+b)+d, linear toe below cut
      const cut = 0.149658;
      return x > cut
        ? Math.max(0, (10 ** ((x - 0.385537) / 0.247189) - 0.052272) / 5.555556)
        : Math.max(0, (x - 0.092809) / 5.367655);
    }
    case 'dlog':
      // DJI D-Log approximation (log curve, middle grey near 0.42 code value)
      return Math.max(0, 10 ** ((x - 0.584555) / 0.256663) - 0.0099);
    default:
      return srgbToLinear(x);
  }
}

/** Planckian-locus RGB approximation (Tanner Helland) for a colour temperature. */
export function kelvinToRgb(kelvin: number): [number, number, number] {
  const t = clamp(kelvin, 1000, 40000) / 100;
  const r = t <= 66 ? 255 : 329.698727446 * (t - 60) ** -0.1332047592;
  const g = t <= 66
    ? 99.4708025861 * Math.log(t) - 161.1195681661
    : 288.1221695283 * (t - 60) ** -0.0755148492;
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  return [clamp(r, 0, 255) / 255, clamp(g, 0, 255) / 255, clamp(b, 0, 255) / 255];
}

/**
 * White-balance gains for the temperature/tint sliders. Positive temperature
 * warms the image by multiplying with a lower-Kelvin illuminant colour
 * relative to D65 (6500K), normalised so green stays 1 (no exposure shift).
 */
export function whiteBalanceGains(temperature: number, tint: number): { r: number; g: number; b: number } {
  const s = sliderResponse(temperature);
  const kelvin = s >= 0 ? 6500 - 2200 * s : 6500 - 3500 * s;
  const target = kelvinToRgb(kelvin);
  const d65 = kelvinToRgb(6500);
  const raw: [number, number, number] = [
    target[0] / Math.max(1e-4, d65[0]),
    target[1] / Math.max(1e-4, d65[1]),
    target[2] / Math.max(1e-4, d65[2]),
  ];
  const tintS = sliderResponse(tint);
  return {
    r: (raw[0] / raw[1]) * (1 + 0.1 * tintS),
    g: 1 - 0.16 * tintS,
    b: (raw[2] / raw[1]) * (1 + 0.1 * tintS),
  };
}

/**
 * Eyedropper white balance: given a sampled display-referred RGB triple that
 * should be neutral, return linear gains (green = 1) that neutralise it.
 * Returns null for samples too dark to judge.
 */
export function whiteBalanceGainsFromSample(
  r: number,
  g: number,
  b: number,
): { r: number; g: number; b: number } | null {
  const lr = srgbToLinear(clamp01(r));
  const lg = srgbToLinear(clamp01(g));
  const lb = srgbToLinear(clamp01(b));
  if (lg < 0.004 || lr < 0.001 || lb < 0.001) return null;
  return {
    r: clamp(lg / lr, 0.25, 4, 1),
    g: 1,
    b: clamp(lg / lb, 0.25, 4, 1),
  };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** Soft highlight shoulder: identity below the knee, asymptotic above it. */
export function softShoulder(x: number): number {
  if (x <= 0.75) return x;
  return 0.75 + 0.27 * Math.tanh((x - 0.75) / 0.27);
}

function softToe(x: number): number {
  if (x >= 0) return x;
  return -0.05 * Math.tanh(-x / 0.05);
}

/**
 * Filmic tonal curve for one display-referred channel. Contrast is an
 * S-curve with soft shoulders; highlights/shadows/whites/blacks are smooth
 * basis functions whose slopes keep the total curve monotonic even at
 * extreme combinations (verified by unit test).
 */
export function tonalCurveValue(u: number, g: ColorGrade): number {
  const x = clamp01(u);
  const base = u; // keep >1 headroom monotonic instead of plateauing at 1
  const contrast = sliderResponse(g.contrast);
  const highlights = sliderResponse(g.highlights);
  const shadows = sliderResponse(g.shadows);
  const whites = sliderResponse(g.whites);
  const blacks = sliderResponse(g.blacks);
  let y = base;
  y += contrast * 1.2 * x * (1 - x) * (x - 0.5);
  y += highlights * 0.13 * smoothstep(0.35, 1, x);
  y += shadows * 0.12 * (1 - smoothstep(0, 0.65, x));
  y += whites * 0.08 * smoothstep(0.7, 1, x);
  y += blacks * 0.08 * (1 - smoothstep(0, 0.3, x));
  return y;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r
    ? ((g - b) / d + (g < b ? 6 : 0)) * 60
    : max === g
      ? ((b - r) / d + 2) * 60
      : ((r - g) / d + 4) * 60;
  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hue = ((h % 360) + 360) % 360 / 360;
  if (s === 0) return [l, l, l];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const channel = (t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return [channel(hue + 1 / 3), channel(hue), channel(hue - 1 / 3)];
}

function hueWeight(hue: number, center: number): number {
  const diff = Math.min(Math.abs(hue - center), 360 - Math.abs(hue - center));
  // Cosine falloff: smoother hue isolation than a linear tent.
  return diff >= 45 ? 0 : 0.5 * (1 + Math.cos((diff / 45) * Math.PI));
}

/* ------------------------------------------------------------------ */
/* Shared grade pipeline                                               */
/* ------------------------------------------------------------------ */

interface PreparedGrade {
  g: ColorGrade;
  lut?: CubeLut;
  gains: { r: number; g: number; b: number };
  exposureGain: number;
  isLog: boolean;
  hasTonal: boolean;
  hasHsl: boolean;
  masterCurve: Float32Array;
  redCurve: Float32Array;
  greenCurve: Float32Array;
  blueCurve: Float32Array;
}

function curveLut(points: CurvePoint[]): Float32Array {
  const lut = new Float32Array(1024);
  for (let i = 0; i < 1024; i += 1) lut[i] = evaluateCurve(points, i / 1023);
  return lut;
}

function sampleCurve(lut: Float32Array, x: number): number {
  const pos = clamp01(x) * 1023;
  const lo = Math.floor(pos);
  const hi = Math.min(1023, lo + 1);
  return lut[lo] + (lut[hi] - lut[lo]) * (pos - lo);
}

export function prepareGrade(input: ColorGrade, lut?: CubeLut): PreparedGrade {
  const g = normalizeColorGrade(input);
  const wb = whiteBalanceGains(g.temperature, g.tint);
  const eye = g.wbGains ?? { r: 1, g: 1, b: 1 };
  return {
    g,
    lut,
    gains: { r: wb.r * eye.r, g: wb.g * eye.g, b: wb.b * eye.b },
    // Exposure slider is in stops, shaped so ±25 ≈ ±0.2 stop.
    exposureGain: 2 ** (sliderResponse(g.exposure) * 1.6),
    isLog: (g.inputSpace ?? 'rec709') !== 'rec709',
    hasTonal:
      g.contrast !== 0 || g.highlights !== 0 || g.shadows !== 0 || g.whites !== 0 || g.blacks !== 0,
    hasHsl: Object.values(g.hsl).some(
      (a) => a && (Math.abs(a.saturation) > 1e-6 || Math.abs(a.luminance) > 1e-6),
    ),
    masterCurve: curveLut(g.curves.master),
    redCurve: curveLut(g.curves.red),
    greenCurve: curveLut(g.curves.green),
    blueCurve: curveLut(g.curves.blue),
  };
}

/** Grade one display/log-encoded RGB triple (0..1) through the shared math. */
export function gradePixelPrepared(
  p: PreparedGrade,
  rIn: number,
  gIn: number,
  bIn: number,
): [number, number, number] {
  const { g } = p;
  const space = g.inputSpace ?? 'rec709';

  // 1) Input transform to linear, white balance + exposure in linear light.
  let r = decodeLogToLinear(space, rIn) * p.gains.r * p.exposureGain;
  let gr = decodeLogToLinear(space, gIn) * p.gains.g * p.exposureGain;
  let b = decodeLogToLinear(space, bIn) * p.gains.b * p.exposureGain;

  // 2) Display encode. Log sources go through an ACES filmic transform so
  //    highlights roll off instead of clipping; Rec.709 is identity at zero.
  if (p.isLog) {
    r = linearToSrgb(acesFilmic(r * 0.85));
    gr = linearToSrgb(acesFilmic(gr * 0.85));
    b = linearToSrgb(acesFilmic(b * 0.85));
  } else {
    r = linearToSrgb(r);
    gr = linearToSrgb(gr);
    b = linearToSrgb(b);
  }

  // 3) Filmic soft shoulder/toe when light/WB/tonal controls are active
  //    (neutral and LUT-only grades stay bit-exact), then the tonal curve.
  const shoulderActive =
    p.isLog || p.hasTonal || Math.abs(p.exposureGain - 1) > 1e-9 ||
    Math.abs(p.gains.r - 1) > 1e-9 || Math.abs(p.gains.g - 1) > 1e-9 ||
    Math.abs(p.gains.b - 1) > 1e-9;
  if (shoulderActive) {
    r = softToe(softShoulder(r));
    gr = softToe(softShoulder(gr));
    b = softToe(softShoulder(b));
  }
  if (p.hasTonal) {
    r = tonalCurveValue(r, g);
    gr = tonalCurveValue(gr, g);
    b = tonalCurveValue(b, g);
  }

  // 4) Saturation + vibrance around Rec.709 luma. Negative saturation can
  //    reach true mono; positive is capped so colours do not explode.
  if (g.saturation !== 0 || g.vibrance !== 0) {
    const grey = 0.2126 * r + 0.7152 * gr + 0.0722 * b;
    const satAmount = Math.max(r, gr, b) - Math.min(r, gr, b);
    const satShaped = sliderResponse(g.saturation);
    const satFactor = satShaped >= 0 ? 1 + satShaped * 0.8 : 1 + satShaped;
    const vibFactor = 1 + sliderResponse(g.vibrance) * 0.6 * (1 - clamp01(satAmount));
    const sat = satFactor * vibFactor;
    r = grey + (r - grey) * sat;
    gr = grey + (gr - grey) * sat;
    b = grey + (b - grey) * sat;
  }

  // 5) HSL secondary with cosine hue falloff.
  if (p.hasHsl) {
    const [h, s, l] = rgbToHsl(clamp01(r), clamp01(gr), clamp01(b));
    let satDelta = 0;
    let lumDelta = 0;
    for (const { id, center } of HSL_HUES) {
      const adj = g.hsl[id];
      if (!adj) continue;
      const w = hueWeight(h, center);
      satDelta += sliderResponse(adj.saturation) * 0.7 * w;
      lumDelta += sliderResponse(adj.luminance) * w;
    }
    [r, gr, b] = hslToRgb(h, clamp01(s * (1 + satDelta)), clamp01(l + lumDelta * 0.12));
  }

  // 6) RGB curves: channel first, then master.
  r = sampleCurve(p.masterCurve, sampleCurve(p.redCurve, r));
  gr = sampleCurve(p.masterCurve, sampleCurve(p.greenCurve, gr));
  b = sampleCurve(p.masterCurve, sampleCurve(p.blueCurve, b));

  // 7) Imported LUT stacks after the grade (documented order).
  if (p.lut && g.lutId) {
    [r, gr, b] = applyLutRgb(p.lut, clamp01(r), clamp01(gr), clamp01(b), g.lutIntensity);
  }

  return [clamp01(r), clamp01(gr), clamp01(b)];
}

export function gradePixelFloat(
  r: number,
  g: number,
  b: number,
  input: ColorGrade,
  lut?: CubeLut,
): [number, number, number] {
  return gradePixelPrepared(prepareGrade(input, lut), r, g, b);
}

/**
 * Bake the full grade (including imported LUT) into a .cube LUT for export.
 * FFmpeg lut3d with tetrahedral interpolation then applies the identical
 * transform the preview CPU pipeline uses. Sharpness is spatial and is not
 * baked; export applies unsharp separately, preview a convolution.
 */
export function bakeGradeLutCube(input: ColorGrade, lut?: CubeLut, size = 33): string {
  const prepared = prepareGrade(input, lut);
  const lines = [
    'TITLE "ClipForge baked grade"',
    `LUT_3D_SIZE ${size}`,
    'DOMAIN_MIN 0 0 0',
    'DOMAIN_MAX 1 1 1',
  ];
  const denom = size - 1;
  for (let b = 0; b < size; b += 1) {
    for (let g = 0; g < size; g += 1) {
      for (let r = 0; r < size; r += 1) {
        const [or, og, ob] = gradePixelPrepared(prepared, r / denom, g / denom, b / denom);
        lines.push(
          `${Number(or.toFixed(6))} ${Number(og.toFixed(6))} ${Number(ob.toFixed(6))}`,
        );
      }
    }
  }
  return `${lines.join('\n')}\n`;
}

/**
 * Apply the grade to RGBA pixels in place (preview). Uses the same shared
 * math that export bakes into a LUT, so the two match within LUT
 * interpolation error (measured in verification, a few code values).
 */
export function applyColorGradeToRgba(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  input: ColorGrade,
  lut?: CubeLut,
): void {
  const g = normalizeColorGrade(input);
  if (isNeutralColorGrade(g) && !lut) return;
  const prepared = prepareGrade(g, lut);

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const [r, gr, b] = gradePixelPrepared(
      prepared,
      data[i] / 255,
      data[i + 1] / 255,
      data[i + 2] / 255,
    );
    data[i] = r * 255;
    data[i + 1] = gr * 255;
    data[i + 2] = b * 255;
  }

  if (g.sharpness > 0 && width > 2 && height > 2) {
    const src = new Uint8ClampedArray(data);
    const amount = sliderResponse(g.sharpness) * 0.9;
    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        const idx = (y * width + x) * 4;
        if (src[idx + 3] === 0) continue;
        for (let c = 0; c < 3; c += 1) {
          const center = src[idx + c];
          const neighbors =
            src[idx - 4 + c] + src[idx + 4 + c] + src[idx - width * 4 + c] + src[idx + width * 4 + c];
          data[idx + c] = center + (center - neighbors / 4) * amount;
        }
      }
    }
  }
}

export interface HistogramData {
  red: number[];
  green: number[];
  blue: number[];
  luma: number[];
  max: number;
}

export function computeHistogram(data: Uint8ClampedArray, sampleStep = 4): HistogramData {
  const red = new Array<number>(64).fill(0);
  const green = new Array<number>(64).fill(0);
  const blue = new Array<number>(64).fill(0);
  const luma = new Array<number>(64).fill(0);
  const step = Math.max(1, sampleStep) * 4;
  for (let i = 0; i < data.length; i += step) {
    if (data[i + 3] === 0) continue;
    red[data[i] >> 2] += 1;
    green[data[i + 1] >> 2] += 1;
    blue[data[i + 2] >> 2] += 1;
    luma[Math.round(0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) >> 2] += 1;
  }
  return { red, green, blue, luma, max: Math.max(1, ...red, ...green, ...blue, ...luma) };
}

/** Waveform: per output column, normalized min/max luma (0..1, top = bright). */
export function computeWaveform(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  columns = 96,
): Array<{ min: number; max: number }> {
  const out = Array.from({ length: columns }, () => ({ min: 1, max: 0 }));
  if (width <= 0 || height <= 0) return out;
  const step = Math.max(1, Math.floor(Math.max(width, height) / 320));
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const i = (y * width + x) * 4;
      if (data[i + 3] === 0) continue;
      const luma = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
      const col = Math.min(columns - 1, Math.floor((x / width) * columns));
      if (luma < out[col].min) out[col].min = luma;
      if (luma > out[col].max) out[col].max = luma;
    }
  }
  return out.map((c) => (c.max < c.min ? { min: 0, max: 0 } : c));
}
