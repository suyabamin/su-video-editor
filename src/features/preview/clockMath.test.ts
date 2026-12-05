import { describe, expect, it } from 'vitest';
import { advancePlayhead } from './clockMath.ts';

describe('advancePlayhead', () => {
  it('advances playhead by deltaSec before reaching duration', () => {
    expect(advancePlayhead(2, 0.5, 10)).toEqual({
      playhead: 2.5,
      ended: false,
    });
  });

  it('clamps at duration and marks ended true at or past the end', () => {
    expect(advancePlayhead(9.8, 0.5, 10)).toEqual({
      playhead: 10,
      ended: true,
    });
    expect(advancePlayhead(10, 0.1, 10)).toEqual({
      playhead: 10,
      ended: true,
    });
  });

  it('handles zero or invalid duration cleanly', () => {
    expect(advancePlayhead(0, 0.5, 0)).toEqual({ playhead: 0, ended: true });
    expect(advancePlayhead(1, 0.5, -2)).toEqual({ playhead: 0, ended: true });
  });
});
