import { describe, expect, it } from 'vitest';
import type { ExportPlan } from './exportPlan.ts';
import { buildFFmpegCommand } from './ffmpegCommand.ts';

describe('buildFFmpegCommand', () => {
  it('builds args with target resolution, one input per segment, overlay ranges, and out.mp4', () => {
    const plan: ExportPlan = {
      duration: 10,
      resolution: { width: 1280, height: 720 },
      videoSegments: [
        {
          mediaId: 'v1',
          sourceUrl: 'blob:v1',
          kind: 'video',
          timelineStart: 0,
          timelineEnd: 6,
          sourceIn: 1,
        },
        {
          mediaId: 'img1',
          sourceUrl: 'blob:img1',
          kind: 'image',
          timelineStart: 2.5,
          timelineEnd: 7.5,
          sourceIn: 0,
        },
      ],
      audioSegments: [
        {
          mediaId: 'a1',
          sourceUrl: 'blob:a1',
          timelineStart: 1,
          timelineEnd: 9,
          sourceIn: 0,
        },
      ],
      warnings: [],
    };

    const cmd = buildFFmpegCommand(plan);
    expect(cmd.outputName).toBe('out.mp4');
    expect(cmd.args[cmd.args.length - 1]).toBe('out.mp4');
    expect(cmd.inputs).toEqual([
      { name: 'in.0', mediaId: 'v1', sourceUrl: 'blob:v1' },
      { name: 'in.1', mediaId: 'img1', sourceUrl: 'blob:img1' },
      { name: 'in.2', mediaId: 'a1', sourceUrl: 'blob:a1' },
    ]);

    const joined = cmd.args.join(' ');
    expect(joined).toContain('1280x720');
    expect(joined).toContain("enable='between(t,0,6)'");
    expect(joined).toContain("enable='between(t,2.5,7.5)'");
    expect(joined).toContain('-loop 1 -t 5 -i in.1');
    expect(joined).toContain('adelay=1000|1000');
    expect(joined).toContain('amix=inputs=1:duration=longest:normalize=0');
  });

  it('adds silent anullsrc audio fallback when there are no audio segments', () => {
    const plan: ExportPlan = {
      duration: 5,
      resolution: { width: 1920, height: 1080 },
      videoSegments: [
        {
          mediaId: 'v1',
          sourceUrl: 'blob:v1',
          kind: 'video',
          timelineStart: 0,
          timelineEnd: 5,
          sourceIn: 0,
        },
      ],
      audioSegments: [],
      warnings: [],
    };

    const cmd = buildFFmpegCommand(plan);
    expect(cmd.inputs).toHaveLength(1);
    expect(cmd.args[cmd.args.length - 1]).toBe('out.mp4');

    const joined = cmd.args.join(' ');
    expect(joined).toContain('1920x1080');
    expect(joined).toContain('anullsrc=channel_layout=stereo:sample_rate=44100');
  });
});
