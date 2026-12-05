import { describe, expect, it } from 'vitest';
import { buildTicks, chooseTickStep, pixelsToSeconds, secondsToPixels } from './timeline.ts';

describe('timeline math helpers', () => {
  it('converts seconds to pixels and back cleanly', () => {
    for (const zoom of [10, 50, 125, 200]) {
      const px = secondsToPixels(12.5, zoom);
      expect(pixelsToSeconds(px, zoom)).toBeCloseTo(12.5, 6);
    }
  });

  it('selects tick steps at zoom 10, 50, and 200', () => {
    expect(chooseTickStep(10)).toBe(10);
    expect(chooseTickStep(50)).toBe(2);
    expect(chooseTickStep(200)).toBe(0.5);
  });

  it('returns empty ticks when duration is zero or negative', () => {
    expect(buildTicks(0, 50)).toEqual([]);
    expect(buildTicks(-5, 50)).toEqual([]);
  });

  it('builds 6 ticks for 10 seconds at zoom 50', () => {
    const ticks = buildTicks(10, 50);
    expect(ticks).toHaveLength(6);
    expect(ticks.map((t) => t.sec)).toEqual([0, 2, 4, 6, 8, 10]);
    expect(ticks.every((t) => t.major && typeof t.label === 'string')).toBe(true);
  });

  it('places labels on major ticks only', () => {
    const ticks = buildTicks(2, 200);
    expect(ticks.map((t) => t.sec)).toEqual([0, 0.5, 1, 1.5, 2]);
    expect(ticks[0]).toEqual({ sec: 0, major: true, label: '00:00' });
    expect(ticks[1]).toEqual({ sec: 0.5, major: false });
    expect(ticks[2]).toEqual({ sec: 1, major: true, label: '00:01' });
    expect(ticks[3]).toEqual({ sec: 1.5, major: false });
    expect(ticks[4]).toEqual({ sec: 2, major: true, label: '00:02' });
  });
});
