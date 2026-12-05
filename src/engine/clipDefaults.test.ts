import { describe, expect, it } from 'vitest';
import { withClipDefaults } from './clipDefaults.ts';
import type { Clip } from './types.ts';

describe('withClipDefaults', () => {
  const base: Clip = {
    id: 'c1',
    mediaId: 'm1',
    trackId: 'video-1',
    startOnTimeline: 0,
    inPoint: 0,
    outPoint: 5,
  };

  it('fills default volume, fades, rotation, and flips when omitted', () => {
    expect(withClipDefaults(base)).toEqual({
      ...base,
      volume: 1,
      fadeInSec: 0,
      fadeOutSec: 0,
      rotation: 0,
      flipH: false,
      flipV: false,
    });
  });

  it('preserves explicit properties including zero volume', () => {
    const custom: Clip = {
      ...base,
      volume: 0,
      fadeInSec: 1.5,
      fadeOutSec: 2,
      rotation: 270,
      flipH: true,
      flipV: false,
    };
    expect(withClipDefaults(custom)).toEqual(custom);
  });
});
