import { DEFAULT_FONT_ID } from './fonts.ts';
import type { Clip, TransitionKind } from './types.ts';

export type ClipWithDefaults = Required<
  Pick<Clip, 'volume' | 'fadeInSec' | 'fadeOutSec' | 'rotation' | 'flipH' | 'flipV'>
> &
  Clip;

export type ClipWithSpeedDefault = Required<Pick<Clip, 'speed'>> & Clip;

export type TextClipWithDefaults = Required<
  Pick<
    Clip,
    'text' | 'fontSizePct' | 'color' | 'xPct' | 'yPct' | 'fadeInSec' | 'fadeOutSec' | 'fontId'
  >
> &
  Clip;

export type ClipWithEffectDefaults = Required<
  Pick<
    Clip,
    | 'brightness'
    | 'contrast'
    | 'saturation'
    | 'exposure'
    | 'temperature'
    | 'blurPx'
    | 'glow'
    | 'transitionIn'
    | 'transitionInSec'
    | 'targetLoudness'
    | 'maxPeak'
    | 'noiseReduction'
    | 'stabilizerStrength'
  >
> &
  Clip;

function clampEffectValue(
  value: number | undefined,
  min: number,
  max: number,
  fallback: number,
): number {
  if (value === undefined || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, value));
}

function normalizeTransitionKind(kind: TransitionKind | undefined): TransitionKind {
  if (kind === 'fade' || kind === 'slide' || kind === 'zoom' || kind === 'none') {
    return kind;
  }
  return 'none';
}

/** Fill optional audio and transform properties on a Clip with safe defaults. */
export function withClipDefaults(c: Clip): ClipWithDefaults {
  return {
    ...c,
    volume: c.volume ?? 1,
    fadeInSec: c.fadeInSec ?? 0,
    fadeOutSec: c.fadeOutSec ?? 0,
    rotation: c.rotation ?? 0,
    flipH: c.flipH ?? false,
    flipV: c.flipV ?? false,
  };
}

/** Fill optional speed property on a Clip with its default (1x). */
export function withSpeedDefault(c: Clip): ClipWithSpeedDefault {
  return {
    ...c,
    speed: c.speed ?? 1,
  };
}

/** Fill optional text overlay properties on a Clip with safe defaults. */
export function withTextDefaults(c: Clip): TextClipWithDefaults {
  return {
    ...c,
    text: c.text ?? 'Your text',
    fontSizePct: c.fontSizePct ?? 6,
    color: c.color ?? '#ffffff',
    xPct: c.xPct ?? 50,
    yPct: c.yPct ?? 85,
    fadeInSec: c.fadeInSec ?? 0,
    fadeOutSec: c.fadeOutSec ?? 0,
    fontId: c.fontId ?? DEFAULT_FONT_ID,
  };
}

/** Fill and clamp optional color, effect, and transition fields on a Clip. */
export function withEffectDefaults(c: Clip): ClipWithEffectDefaults {
  return {
    ...c,
    brightness: clampEffectValue(c.brightness, -1, 1, 0),
    contrast: clampEffectValue(c.contrast, 0, 2, 1),
    saturation: clampEffectValue(c.saturation, 0, 2, 1),
    exposure: clampEffectValue(c.exposure, -1, 1, 0),
    temperature: clampEffectValue(c.temperature, -1, 1, 0),
    blurPx: clampEffectValue(c.blurPx, 0, 20, 0),
    glow: clampEffectValue(c.glow, 0, 1, 0),
    transitionIn: normalizeTransitionKind(c.transitionIn),
    transitionInSec: clampEffectValue(c.transitionInSec, 0, 2, 0),
    targetLoudness: clampEffectValue(c.targetLoudness, -50, -10, -20),
    maxPeak: clampEffectValue(c.maxPeak, -1, 1, 0.5),
    noiseReduction: clampEffectValue(c.noiseReduction, 0, 1, 0),
    stabilizerStrength: clampEffectValue(c.stabilizerStrength, 0, 1, 0),
  };
}