export interface CubeLut {
  id: string;
  name: string;
  size: number;
  domainMin: [number, number, number];
  domainMax: [number, number, number];
  /** RGB triples in .cube order: red varies fastest, then green, then blue. */
  data: number[];
}

const MAX_LUT_SIZE = 64;

function finiteTriple(parts: string[]): [number, number, number] | null {
  if (parts.length !== 3) return null;
  const values = parts.map(Number);
  return values.every(Number.isFinite) ? (values as [number, number, number]) : null;
}

/** Parse an Adobe/IRIDAS .cube 3D LUT. Throws a user-readable Error on invalid input. */
export function parseCubeLut(text: string, name: string, id?: string): CubeLut {
  let size = 0;
  let title = name.replace(/\.cube$/i, '');
  let domainMin: [number, number, number] = [0, 0, 0];
  let domainMax: [number, number, number] = [1, 1, 1];
  const data: number[] = [];

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const upper = line.toUpperCase();
    if (upper.startsWith('TITLE')) {
      const match = line.match(/"([^"]+)"/);
      if (match) title = match[1];
      continue;
    }
    if (upper.startsWith('LUT_3D_SIZE')) {
      size = Number(line.split(/\s+/)[1]);
      continue;
    }
    if (upper.startsWith('LUT_1D_SIZE')) {
      throw new Error('Only 3D .cube LUTs are supported (LUT_3D_SIZE).');
    }
    if (upper.startsWith('DOMAIN_MIN')) {
      const parsed = finiteTriple(line.split(/\s+/).slice(1));
      if (!parsed) throw new Error('Invalid DOMAIN_MIN in .cube LUT.');
      domainMin = parsed;
      continue;
    }
    if (upper.startsWith('DOMAIN_MAX')) {
      const parsed = finiteTriple(line.split(/\s+/).slice(1));
      if (!parsed) throw new Error('Invalid DOMAIN_MAX in .cube LUT.');
      domainMax = parsed;
      continue;
    }
    if (/^[A-Z_]+/.test(upper) && !/^[-\d.]/.test(line)) continue;
    const triple = finiteTriple(line.split(/\s+/));
    if (!triple) throw new Error(`Invalid LUT data line: ${line.slice(0, 60)}`);
    data.push(...triple);
  }

  if (!Number.isInteger(size) || size < 2 || size > MAX_LUT_SIZE) {
    throw new Error(`LUT_3D_SIZE must be between 2 and ${MAX_LUT_SIZE}.`);
  }
  const expected = size * size * size * 3;
  if (data.length !== expected) {
    throw new Error(`LUT data has ${data.length / 3} entries; expected ${expected / 3} for size ${size}.`);
  }
  for (let i = 0; i < 3; i += 1) {
    if (!(domainMax[i] > domainMin[i])) throw new Error('LUT domain max must exceed domain min.');
  }
  return {
    id: id ?? `lut-${Math.random().toString(36).slice(2, 10)}`,
    name: title || name,
    size,
    domainMin,
    domainMax,
    data,
  };
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

function lutEntry(lut: CubeLut, r: number, g: number, b: number): [number, number, number] {
  const idx = ((b * lut.size + g) * lut.size + r) * 3;
  return [lut.data[idx], lut.data[idx + 1], lut.data[idx + 2]];
}

/** Trilinear LUT lookup for normalized RGB, blended by intensity 0..1. */
export function applyLutRgb(
  lut: CubeLut,
  r: number,
  g: number,
  b: number,
  intensity = 1,
): [number, number, number] {
  const amount = clamp01(intensity);
  if (amount === 0) return [r, g, b];
  const coords = [r, g, b].map((v, i) =>
    clamp01((v - lut.domainMin[i]) / (lut.domainMax[i] - lut.domainMin[i])) * (lut.size - 1),
  );
  const lo = coords.map((v) => Math.floor(v));
  const hi = lo.map((v) => Math.min(lut.size - 1, v + 1));
  const f = coords.map((v, i) => v - lo[i]);
  const out: [number, number, number] = [0, 0, 0];
  for (let db = 0; db <= 1; db += 1) {
    for (let dg = 0; dg <= 1; dg += 1) {
      for (let dr = 0; dr <= 1; dr += 1) {
        const weight =
          (dr ? f[0] : 1 - f[0]) * (dg ? f[1] : 1 - f[1]) * (db ? f[2] : 1 - f[2]);
        if (weight === 0) continue;
        const entry = lutEntry(lut, dr ? hi[0] : lo[0], dg ? hi[1] : lo[1], db ? hi[2] : lo[2]);
        out[0] += entry[0] * weight;
        out[1] += entry[1] * weight;
        out[2] += entry[2] * weight;
      }
    }
  }
  return [
    r + (clamp01(out[0]) - r) * amount,
    g + (clamp01(out[1]) - g) * amount,
    b + (clamp01(out[2]) - b) * amount,
  ];
}

/**
 * Serialize for FFmpeg lut3d. Intensity is baked in by blending each entry
 * toward its identity coordinate, so export matches preview blending.
 */
export function serializeCubeLut(lut: CubeLut, intensity = 1): string {
  const amount = clamp01(intensity);
  const lines = [
    `TITLE "${lut.name.replace(/"/g, '')}"`,
    `LUT_3D_SIZE ${lut.size}`,
    `DOMAIN_MIN ${lut.domainMin.join(' ')}`,
    `DOMAIN_MAX ${lut.domainMax.join(' ')}`,
  ];
  const denom = lut.size - 1;
  let idx = 0;
  for (let b = 0; b < lut.size; b += 1) {
    for (let g = 0; g < lut.size; g += 1) {
      for (let r = 0; r < lut.size; r += 1) {
        const identity = [
          lut.domainMin[0] + (r / denom) * (lut.domainMax[0] - lut.domainMin[0]),
          lut.domainMin[1] + (g / denom) * (lut.domainMax[1] - lut.domainMin[1]),
          lut.domainMin[2] + (b / denom) * (lut.domainMax[2] - lut.domainMin[2]),
        ];
        const vals = [0, 1, 2].map((c) => {
          const v = identity[c] + (lut.data[idx + c] - identity[c]) * amount;
          return Number(v.toFixed(6)).toString();
        });
        lines.push(vals.join(' '));
        idx += 3;
      }
    }
  }
  return `${lines.join('\n')}\n`;
}
