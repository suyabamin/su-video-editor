import { DEFAULT_FONT_ID } from './fonts.ts';
import type { Clip } from './types.ts';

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
