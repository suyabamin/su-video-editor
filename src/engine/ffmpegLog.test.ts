import { describe, expect, it } from 'vitest';
import { parseHasAudio } from './ffmpegLog.ts';

describe('parseHasAudio', () => {
  it('returns true when FFmpeg logs contain an Audio stream line', () => {
    const logs = [
      'Input #0, mov,mp4,m4a,3gp,3g2,mj2, from "in.0":',
      '  Stream #0:0(und): Video: h264 (High), yuv420p, 1280x720, 30 fps',
      '  Stream #0:1(und): Audio: aac (LC) (mp4a / 0x6134706D), 44100 Hz, stereo, fltp, 128 kb/s',
    ];
    expect(parseHasAudio(logs)).toBe(true);
  });

  it('returns false for video-only logs', () => {
    const logs = [
      'Input #0, mov,mp4,m4a,3gp,3g2,mj2, from "in.0":',
      '  Stream #0:0(und): Video: h264 (High), yuv420p, 1920x1080, 30 fps',
    ];
    expect(parseHasAudio(logs)).toBe(false);
  });

  it('returns false for an empty log list', () => {
    expect(parseHasAudio([])).toBe(false);
  });
});
