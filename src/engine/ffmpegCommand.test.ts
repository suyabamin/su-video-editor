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
      { name: 'in.0', mediaId: 'v1', sourceUrl: 'blob:v1', kind: 'video' },
      { name: 'in.1', mediaId: 'img1', sourceUrl: 'blob:img1', kind: 'image' },
      { name: 'in.2', mediaId: 'a1', sourceUrl: 'blob:a1', kind: 'audio' },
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

  it('excludes segments without audio and includes audio-capable embedded segments with adelay', () => {
    const plan: ExportPlan = {
      duration: 8,
      resolution: { width: 1280, height: 720 },
      videoSegments: [
        {
          mediaId: 'v1',
          sourceUrl: 'blob:v1',
          kind: 'video',
          timelineStart: 2,
          timelineEnd: 6,
          sourceIn: 1,
        },
        {
          mediaId: 'v2',
          sourceUrl: 'blob:v2',
          kind: 'video',
          timelineStart: 6,
          timelineEnd: 8,
          sourceIn: 0,
        },
      ],
      audioSegments: [
        {
          mediaId: 'v1',
          sourceUrl: 'blob:v1',
          timelineStart: 2,
          timelineEnd: 6,
          sourceIn: 1,
          fromVideoClipId: 'c1',
        },
        {
          mediaId: 'v2',
          sourceUrl: 'blob:v2',
          timelineStart: 6,
          timelineEnd: 8,
          sourceIn: 0,
          fromVideoClipId: 'c2',
        },
      ],
      warnings: [],
    };

    // Only in.0 has audio; in.1 is video-only.
    const cmdPartial = buildFFmpegCommand(plan, new Set(['in.0']));
    const joinedPartial = cmdPartial.args.join(' ');
    expect(joinedPartial).toContain(
      '[1:a]atrim=start=1:duration=4,asetpts=PTS-STARTPTS,adelay=2000|2000[a0]',
    );
    expect(joinedPartial).not.toContain('[2:a]');
    expect(joinedPartial).toContain('amix=inputs=1:duration=longest:normalize=0');
    expect(cmdPartial.args[cmdPartial.args.length - 1]).toBe('out.mp4');

    // Neither has audio -> silent fallback.
    const cmdSilent = buildFFmpegCommand(plan, new Set());
    const joinedSilent = cmdSilent.args.join(' ');
    expect(joinedSilent).toContain('anullsrc=channel_layout=stereo:sample_rate=44100');
    expect(joinedSilent).not.toContain('amix=');
    expect(cmdSilent.args[cmdSilent.args.length - 1]).toBe('out.mp4');
  });
});
