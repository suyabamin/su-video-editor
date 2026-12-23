import { describe, expect, it } from 'vitest';
import { computePeaks, peaksForRange } from './waveform.ts';
import { addMarker, nextMarker, prevMarker, removeMarker } from './markers.ts';
import { thumbnailTimes } from './thumbnails.ts';

describe('waveform peaks', () => {
  it('computes normalized buckets', () => {
    const peaks = computePeaks([0, 0.5, -1, 0.25, 0, 0], 3);
    expect(peaks).toHaveLength(3);
    expect(Math.max(...peaks)).toBeCloseTo(1);
    expect(peaks[0]).toBeCloseTo(0.5);
  });
  it('handles empty and slices range', () => {
    expect(computePeaks([], 4)).toEqual([0, 0, 0, 0]);
    expect(peaksForRange([0.1, 0.2, 0.3, 0.4], 4, 1, 3)).toEqual([0.2, 0.3]);
    expect(peaksForRange(undefined, 4, 0, 1)).toEqual([]);
  });
});
describe('markers', () => {
  it('adds sorted, dedupes, navigates, removes', () => {
    let m = addMarker([], { id: 'b', time: 5, label: 'B' });
    m = addMarker(m, { id: 'a', time: 2, label: 'A' });
    m = addMarker(m, { id: 'dup', time: 5, label: 'dup' });
    expect(m.map((x) => x.id)).toEqual(['a', 'b']);
    expect(nextMarker(m, 2)?.id).toBe('b');
    expect(prevMarker(m, 5)?.id).toBe('a');
    expect(removeMarker(m, 'a').map((x) => x.id)).toEqual(['b']);
  });
});
describe('thumbnail times', () => {
  it('spaces captures inside duration', () => {
    const t = thumbnailTimes(12, 6);
    expect(t).toHaveLength(6);
    expect(t[0]).toBeGreaterThan(0);
    expect(t[5]).toBeLessThan(12);
    expect(thumbnailTimes(0)).toEqual([0]);
  });
});
