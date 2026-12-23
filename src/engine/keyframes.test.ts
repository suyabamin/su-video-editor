import { describe, expect, it } from 'vitest';
import {
  ffmpegKeyframeExpression,
  keyframeValueAt,
  motionAt,
  moveKeyframe,
  removeKeyframe,
  upsertKeyframe,
} from './keyframes.ts';
import type { Clip } from './types.ts';

const clip: Clip = {
  id: 'c1',
  mediaId: 'm1',
  trackId: 'v1',
  startOnTimeline: 2,
  inPoint: 0,
  outPoint: 4,
};

describe('keyframe interpolation', () => {
  it('interpolates linearly and clamps outside range', () => {
    const list = [
      { time: 0, value: 0 },
      { time: 2, value: 100 },
    ];
    expect(keyframeValueAt(list, -1, 5)).toBe(0);
    expect(keyframeValueAt(list, 1, 5)).toBe(50);
    expect(keyframeValueAt(list, 3, 5)).toBe(100);
    expect(keyframeValueAt([], 1, 5)).toBe(5);
    expect(keyframeValueAt(undefined, 1, 5)).toBe(5);
  });

  it('applies easing', () => {
    const easeIn = [
      { time: 0, value: 0, easing: 'ease-in' as const },
      { time: 2, value: 100 },
    ];
    expect(keyframeValueAt(easeIn, 1, 0)).toBe(25);
    const easeOut = [
      { time: 0, value: 0, easing: 'ease-out' as const },
      { time: 2, value: 100 },
    ];
    expect(keyframeValueAt(easeOut, 1, 0)).toBe(75);
  });

  it('motionAt combines static transform and keyframes', () => {
    const c: Clip = {
      ...clip,
      transform: { scale: 2, opacity: 0.5 },
      keyframes: { positionX: [{ time: 0, value: -10 }, { time: 4, value: 10 }] },
    };
    const m = motionAt(c, 2);
    expect(m.positionX).toBe(0);
    expect(m.scale).toBe(2);
    expect(m.opacity).toBe(0.5);
    expect(m.volume).toBe(1);
  });

  it('upsert/remove/move keep sorted unique keyframes', () => {
    let c = upsertKeyframe(clip, 'scale', 2, 2);
    c = upsertKeyframe(c, 'scale', 0, 1);
    c = upsertKeyframe(c, 'scale', 2, 3);
    expect(c.keyframes?.scale).toEqual([
      { time: 0, value: 1, easing: 'linear' },
      { time: 2, value: 3, easing: 'linear' },
    ]);
    c = moveKeyframe(c, 'scale', 2, 3);
    expect(c.keyframes?.scale?.[1].time).toBe(3);
    c = removeKeyframe(c, 'scale', 0);
    expect(c.keyframes?.scale).toHaveLength(1);
    c = removeKeyframe(c, 'scale', 3);
    expect(c.keyframes?.scale).toBeUndefined();
  });

  it('clamps values to property range', () => {
    const c = upsertKeyframe(clip, 'opacity', 0, 5);
    expect(c.keyframes?.opacity?.[0].value).toBe(1);
  });

  it('builds ffmpeg expression matching interpolation', () => {
    const expr = ffmpegKeyframeExpression(
      'scale',
      [
        { time: 0, value: 1 },
        { time: 4, value: 2 },
      ],
      2,
      1,
    );
    expect(expr).toContain('if(lt(t,2),1,');
    expect(expr).toContain('if(lt(t,6),(1+(1)*((t-2)/4)),2)');
    expect(ffmpegKeyframeExpression('scale', [], 0, 1.5)).toBe('1.5');
  });
});
