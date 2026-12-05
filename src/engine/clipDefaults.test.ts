import { describe, expect, it } from 'vitest';
import { withClipDefaults, withSpeedDefault, withTextDefaults } from './clipDefaults.ts';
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

describe('withSpeedDefault', () => {
  const base: Clip = {
    id: 'c1',
    mediaId: 'm1',
    trackId: 'video-1',
    startOnTimeline: 0,
    inPoint: 0,
    outPoint: 5,
  };

  it('defaults speed to 1 and preserves explicit speed', () => {
    expect(withSpeedDefault(base).speed).toBe(1);
    expect(withSpeedDefault({ ...base, speed: 2 }).speed).toBe(2);
    expect(withSpeedDefault({ ...base, speed: 0.5 }).speed).toBe(0.5);
  });
});

describe('withTextDefaults', () => {
  const textBase: Clip = {
    id: 't1',
    mediaId: '',
    trackId: 'text-1',
    startOnTimeline: 1,
    inPoint: 0,
    outPoint: 3,
  };

  it('fills default text content, style, position, fades, and fontId when omitted', () => {
    expect(withTextDefaults(textBase)).toEqual({
      ...textBase,
      text: 'Your text',
      fontSizePct: 6,
      color: '#ffffff',
      xPct: 50,
      yPct: 85,
      fadeInSec: 0,
      fadeOutSec: 0,
      fontId: 'roboto-regular',
    });
  });

  it('preserves explicit text properties', () => {
    const custom: Clip = {
      ...textBase,
      text: 'Hello',
      fontSizePct: 10,
      color: '#ff0000',
      xPct: 25,
      yPct: 40,
      fadeInSec: 0.3,
      fadeOutSec: 0.5,
      fontId: 'tiro-bangla-regular',
    };
    expect(withTextDefaults(custom)).toEqual(custom);
  });
});
