import type { Clip } from './types.ts';

export type ClipWithDefaults = Required<
  Pick<Clip, 'volume' | 'fadeInSec' | 'fadeOutSec' | 'rotation' | 'flipH' | 'flipV'>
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
