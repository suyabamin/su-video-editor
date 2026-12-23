import { applyLutRgb, type CubeLut } from './lut.ts';
import type { ColorCurves, ColorGrade, CurvePoint, HslHue } from './types.ts';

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
  return {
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
  return (
    scalars.every((v) => Math.abs(v) < 1e-6) &&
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

/** Original ClipForge looks (not copied from any vendor preset). */
export const COLOR_PRESETS: ColorPreset[] = [
  { id: 'neutral', label: 'Neutral', description: 'No grade', grade: {} },
  {
    id: 'warm-documentary', label: 'Warm Documentary', description: 'Warm skin tones, gentle contrast',
    grade: { temperature: 0.28, tint: 0.04, contrast: 0.12, highlights: -0.18, shadows: 0.12, saturation: 0.08, vibrance: 0.18 },
  },
  {
    id: 'cool-night', label: 'Cool Night', description: 'Blue shadows, protected highlights',
    grade: { temperature: -0.34, tint: -0.06, exposure: -0.08, contrast: 0.18, shadows: -0.12, blacks: -0.18, saturation: -0.05, vibrance: 0.12 },
  },
  {
    id: 'vivid-travel', label: 'Vivid Travel', description: 'Punchy color for outdoor footage',
    grade: { exposure: 0.06, contrast: 0.16, highlights: -0.22, shadows: 0.16, saturation: 0.22, vibrance: 0.34, sharpness: 0.25 },
  },
  {
    id: 'soft-portrait', label: 'Soft Portrait', description: 'Lower contrast, lifted shadows',
    grade: { temperature: 0.1, contrast: -0.14, highlights: -0.28, shadows: 0.24, whites: -0.12, saturation: -0.08, vibrance: 0.14 },
  },
  {
    id: 'mono-contrast', label: 'Mono Contrast', description: 'Black and white with deep blacks',
    grade: { contrast: 0.28, highlights: 0.08, shadows: -0.08, blacks: -0.24, saturation: -1, vibrance: -0.4 },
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
    lutId: current?.lutId,
    lutIntensity: current?.lutIntensity ?? 1,
    presetId: preset.id,
  });
}

/** Evaluate a curve with smoothstep interpolation between control points. */
export function evaluateCurve(points: CurvePoint[], x: number): number {
  const pts = normalizeCurve(points);
  const v = clamp(x, 0, 1);
  for (let i = 1; i < pts.length; i += 1) {
    if (v <= pts[i].x) {
      const a = pts[i - 1];
      const b = pts[i];
      const t = b.x === a.x ? 0 : (v - a.x) / (b.x - a.x);
      const smooth = t * t * (3 - 2 * t);
      return clamp(a.y + (b.y - a.y) * smooth, 0, 1);
    }
  }
  return pts[pts.length - 1].y;
}

function curveLut(points: CurvePoint[]): Float32Array {
  const lut = new Float32Array(256);
  for (let i = 0; i < 256; i += 1) lut[i] = evaluateCurve(points, i / 255);
  return lut;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
  else if (max === g) h = ((b - r) / d + 2) * 60;
  else h = ((r - g) / d + 4) * 60;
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
  return Math.max(0, 1 - diff / 45);
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/**
 * Apply the grade to RGBA pixels in place (preview). Export uses the same
 * parameter model mapped to FFmpeg filters; small differences are documented.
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
  const master = curveLut(g.curves.master);
  const redCurve = curveLut(g.curves.red);
  const greenCurve = curveLut(g.curves.green);
  const blueCurve = curveLut(g.curves.blue);
  const hasHsl = Object.values(g.hsl).some(
    (a) => a && (Math.abs(a.saturation) > 1e-6 || Math.abs(a.luminance) > 1e-6),
  );
  const exposureGain = 2 ** g.exposure;
  const contrastFactor = 1 + g.contrast;
  const saturationFactor = 1 + g.saturation;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    let r = data[i] / 255;
    let gr = data[i + 1] / 255;
    let b = data[i + 2] / 255;

    // White balance + exposure.
    r *= (1 + 0.22 * g.temperature) * exposureGain;
    gr *= (1 + 0.16 * g.tint) * exposureGain;
    b *= (1 - 0.22 * g.temperature) * exposureGain;

    // Contrast around middle grey.
    r = (r - 0.5) * contrastFactor + 0.5;
    gr = (gr - 0.5) * contrastFactor + 0.5;
    b = (b - 0.5) * contrastFactor + 0.5;

    // Tonal ranges weighted by luminance.
    const lum = clamp01(0.2126 * r + 0.7152 * gr + 0.0722 * b);
    const shadowW = (1 - lum) ** 2;
    const highlightW = lum ** 2;
    const whiteW = Math.max(0, (lum - 0.65) / 0.35) ** 2;
    const blackW = Math.max(0, (0.35 - lum) / 0.35) ** 2;
    const tonal =
      g.shadows * 0.22 * shadowW +
      g.highlights * 0.22 * highlightW +
      g.whites * 0.18 * whiteW +
      g.blacks * 0.18 * blackW;
    r += tonal;
    gr += tonal;
    b += tonal;

    // Saturation + vibrance (vibrance protects already-saturated pixels).
    const grey = 0.2126 * r + 0.7152 * gr + 0.0722 * b;
    const maxC = Math.max(r, gr, b);
    const minC = Math.min(r, gr, b);
    const satAmount = maxC - minC;
    const vibFactor = 1 + g.vibrance * (1 - clamp01(satAmount));
    const sat = saturationFactor * vibFactor;
    r = grey + (r - grey) * sat;
    gr = grey + (gr - grey) * sat;
    b = grey + (b - grey) * sat;

    if (hasHsl) {
      const [h, s, l] = rgbToHsl(clamp01(r), clamp01(gr), clamp01(b));
      let satDelta = 0;
      let lumDelta = 0;
      for (const { id, center } of HSL_HUES) {
        const adj = g.hsl[id];
        if (!adj) continue;
        const w = hueWeight(h, center);
        satDelta += adj.saturation * w;
        lumDelta += adj.luminance * w;
      }
      [r, gr, b] = hslToRgb(h, clamp01(s * (1 + satDelta)), clamp01(l + lumDelta * 0.18));
    }

    // Curves: channel first, then master.
    r = master[Math.round(clamp01(redCurve[Math.round(clamp01(r) * 255)]) * 255)];
    gr = master[Math.round(clamp01(greenCurve[Math.round(clamp01(gr) * 255)]) * 255)];
    b = master[Math.round(clamp01(blueCurve[Math.round(clamp01(b) * 255)]) * 255)];

    if (lut && g.lutId) {
      [r, gr, b] = applyLutRgb(lut, clamp01(r), clamp01(gr), clamp01(b), g.lutIntensity);
    }

    data[i] = clamp01(r) * 255;
    data[i + 1] = clamp01(gr) * 255;
    data[i + 2] = clamp01(b) * 255;
  }

  if (g.sharpness > 0 && width > 2 && height > 2) {
    const src = new Uint8ClampedArray(data);
    const amount = g.sharpness * 1.6;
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
