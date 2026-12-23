import type { BlendMode, ChromaKey, Clip, ClipMask } from './types.ts';

export const BLEND_MODES: Array<{ id: BlendMode; label: string }> = [
  { id: 'normal', label: 'Normal' },
  { id: 'multiply', label: 'Multiply' },
  { id: 'screen', label: 'Screen' },
  { id: 'overlay', label: 'Overlay' },
  { id: 'darken', label: 'Darken' },
  { id: 'lighten', label: 'Lighten' },
  { id: 'color-dodge', label: 'Color Dodge' },
  { id: 'color-burn', label: 'Color Burn' },
  { id: 'hard-light', label: 'Hard Light' },
  { id: 'soft-light', label: 'Soft Light' },
  { id: 'difference', label: 'Difference' },
  { id: 'exclusion', label: 'Exclusion' },
];

export const DEFAULT_CHROMA_KEY: ChromaKey = {
  enabled: false,
  color: '#00ff00',
  similarity: 0.28,
  smoothness: 0.12,
  spill: 0.65,
};

export const DEFAULT_CLIP_MASK: ClipMask = {
  enabled: false,
  shape: 'rectangle',
  xPct: 50,
  yPct: 50,
  widthPct: 70,
  heightPct: 70,
  featherPct: 4,
  invert: false,
};

function clamp(value: number, min: number, max: number, fallback: number): number {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

export function normalizeChromaKey(input?: Partial<ChromaKey> | null): ChromaKey {
  const color = input?.color && /^#[0-9a-fA-F]{6}$/.test(input.color)
    ? input.color.toLowerCase()
    : DEFAULT_CHROMA_KEY.color;
  return {
    enabled: Boolean(input?.enabled),
    color,
    similarity: clamp(input?.similarity ?? DEFAULT_CHROMA_KEY.similarity, 0, 1, DEFAULT_CHROMA_KEY.similarity),
    smoothness: clamp(input?.smoothness ?? DEFAULT_CHROMA_KEY.smoothness, 0, 1, DEFAULT_CHROMA_KEY.smoothness),
    spill: clamp(input?.spill ?? DEFAULT_CHROMA_KEY.spill, 0, 1, DEFAULT_CHROMA_KEY.spill),
  };
}

export function normalizeClipMask(input?: Partial<ClipMask> | null): ClipMask {
  return {
    enabled: Boolean(input?.enabled),
    shape: input?.shape === 'ellipse' ? 'ellipse' : 'rectangle',
    xPct: clamp(input?.xPct ?? DEFAULT_CLIP_MASK.xPct, 0, 100, DEFAULT_CLIP_MASK.xPct),
    yPct: clamp(input?.yPct ?? DEFAULT_CLIP_MASK.yPct, 0, 100, DEFAULT_CLIP_MASK.yPct),
    widthPct: clamp(input?.widthPct ?? DEFAULT_CLIP_MASK.widthPct, 1, 200, DEFAULT_CLIP_MASK.widthPct),
    heightPct: clamp(input?.heightPct ?? DEFAULT_CLIP_MASK.heightPct, 1, 200, DEFAULT_CLIP_MASK.heightPct),
    featherPct: clamp(input?.featherPct ?? DEFAULT_CLIP_MASK.featherPct, 0, 25, DEFAULT_CLIP_MASK.featherPct),
    invert: Boolean(input?.invert),
  };
}

export function normalizeBlendMode(input?: string | null): BlendMode {
  return BLEND_MODES.some((mode) => mode.id === input) ? (input as BlendMode) : 'normal';
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const safe = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#00ff00';
  return {
    r: Number.parseInt(safe.slice(1, 3), 16),
    g: Number.parseInt(safe.slice(3, 5), 16),
    b: Number.parseInt(safe.slice(5, 7), 16),
  };
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  if (edge1 <= edge0) return value >= edge1 ? 1 : 0;
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Apply chroma keying in-place to RGBA pixels. Distance is measured in a
 * chroma-weighted RGB space so a pure green screen keys cleanly while skin
 * and neutral colors remain opaque at the default similarity.
 */
export function applyChromaKeyToRgba(data: Uint8ClampedArray, input: ChromaKey): void {
  const key = normalizeChromaKey(input);
  if (!key.enabled) return;
  const target = hexToRgb(key.color);
  const dominant = target.g >= target.r && target.g >= target.b ? 1 : target.b >= target.r ? 2 : 0;
  const inner = key.similarity * 0.62;
  const outer = inner + 0.03 + key.smoothness * 0.42;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const dr = (r - target.r) / 255;
    const dg = (g - target.g) / 255;
    const db = (b - target.b) / 255;
    // Weight chroma differences more than a shared brightness offset.
    const distance = Math.sqrt(0.3 * dr * dr + 0.59 * dg * dg + 0.11 * db * db);
    const keep = smoothstep(inner, outer, distance);
    data[i + 3] = Math.round(data[i + 3] * keep);

    if (key.spill > 0 && keep > 0) {
      const channels = [r, g, b];
      const others = channels.filter((_, index) => index !== dominant);
      const spillLimit = Math.max(...others);
      if (channels[dominant] > spillLimit) {
        channels[dominant] = Math.round(
          channels[dominant] - (channels[dominant] - spillLimit) * key.spill * (1 - keep * 0.35),
        );
        data[i] = channels[0];
        data[i + 1] = channels[1];
        data[i + 2] = channels[2];
      }
    }
  }
}

/** Signed mask distance in pixels; negative is inside the shape. */
export function maskSignedDistance(
  maskInput: ClipMask,
  x: number,
  y: number,
  width: number,
  height: number,
): number {
  const mask = normalizeClipMask(maskInput);
  const cx = (mask.xPct / 100) * width;
  const cy = (mask.yPct / 100) * height;
  const halfW = Math.max(1, (mask.widthPct / 100) * width) / 2;
  const halfH = Math.max(1, (mask.heightPct / 100) * height) / 2;
  const dx = Math.abs(x + 0.5 - cx);
  const dy = Math.abs(y + 0.5 - cy);
  if (mask.shape === 'rectangle') {
    const qx = dx - halfW;
    const qy = dy - halfH;
    const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
    const inside = Math.min(Math.max(qx, qy), 0);
    return outside + inside;
  }
  const normalized = Math.sqrt((dx / halfW) ** 2 + (dy / halfH) ** 2);
  return (normalized - 1) * Math.min(halfW, halfH);
}

export function maskAlphaAt(
  maskInput: ClipMask,
  x: number,
  y: number,
  width: number,
  height: number,
): number {
  const mask = normalizeClipMask(maskInput);
  if (!mask.enabled) return 1;
  const featherPx = Math.max(0, (mask.featherPct / 100) * width);
  const distance = maskSignedDistance(mask, x, y, width, height);
  const alpha = featherPx <= 0.01
    ? (distance <= 0 ? 1 : 0)
    : 1 - smoothstep(-featherPx / 2, featherPx / 2, distance);
  return mask.invert ? 1 - alpha : alpha;
}

export function applyMaskToRgba(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  input: ClipMask,
): void {
  const mask = normalizeClipMask(input);
  if (!mask.enabled) return;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      data[i + 3] = Math.round(data[i + 3] * maskAlphaAt(mask, x, y, width, height));
    }
  }
}

export function clipCompositing(clip: Clip): {
  chromaKey: ChromaKey;
  mask: ClipMask;
  blendMode: BlendMode;
} {
  return {
    chromaKey: normalizeChromaKey(clip.chromaKey),
    mask: normalizeClipMask(clip.mask),
    blendMode: normalizeBlendMode(clip.blendMode),
  };
}

export function cloneCompositing(clip: Clip): Pick<Clip, 'chromaKey' | 'mask' | 'blendMode'> {
  return {
    chromaKey: clip.chromaKey ? { ...clip.chromaKey } : undefined,
    mask: clip.mask ? { ...clip.mask } : undefined,
    blendMode: clip.blendMode,
  };
}
