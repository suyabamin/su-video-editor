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
    expect(joined).toContain('anullsrc=channel_layout=stereo:sample_rate=48000');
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
      '[1:a]atrim=start=1:duration=4,asetpts=PTS-STARTPTS,volume=1,aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,adelay=2000|2000,apad=whole_dur=8,atrim=0:8,asetpts=PTS-STARTPTS[a0]',
    );
    expect(joinedPartial).not.toContain('[2:a]');
    expect(joinedPartial).toContain('amix=inputs=1:duration=longest:normalize=0');
    expect(cmdPartial.args[cmdPartial.args.length - 1]).toBe('out.mp4');

    // Neither has audio -> silent fallback.
    const cmdSilent = buildFFmpegCommand(plan, new Set());
    const joinedSilent = cmdSilent.args.join(' ');
    expect(joinedSilent).toContain('anullsrc=channel_layout=stereo:sample_rate=48000');
    expect(joinedSilent).not.toContain('amix=');
    expect(cmdSilent.args[cmdSilent.args.length - 1]).toBe('out.mp4');
  });

  it('applies volume and afade filters when non-zero and omits fades when zero', () => {
    const plan: ExportPlan = {
      duration: 8,
      resolution: { width: 1280, height: 720 },
      videoSegments: [],
      audioSegments: [
        {
          mediaId: 'a1',
          sourceUrl: 'blob:a1',
          timelineStart: 0,
          timelineEnd: 6,
          sourceIn: 0,
          volume: 1.5,
          fadeInSec: 1,
          fadeOutSec: 2,
          clipDuration: 6,
        },
        {
          mediaId: 'a2',
          sourceUrl: 'blob:a2',
          timelineStart: 2,
          timelineEnd: 6,
          sourceIn: 0,
          volume: 0.75,
          fadeInSec: 0,
          fadeOutSec: 0,
          clipDuration: 4,
        },
      ],
      warnings: [],
    };

    const cmd = buildFFmpegCommand(plan);
    const joined = cmd.args.join(' ');
    expect(joined).toContain(
      '[1:a]atrim=start=0:duration=6,asetpts=PTS-STARTPTS,volume=1.5,afade=t=in:st=0:d=1,afade=t=out:st=4:d=2,aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,adelay=0|0,apad=whole_dur=8,atrim=0:8,asetpts=PTS-STARTPTS[a0]',
    );
    expect(joined).toContain(
      '[2:a]atrim=start=0:duration=4,asetpts=PTS-STARTPTS,volume=0.75,aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,adelay=2000|2000,apad=whole_dur=8,atrim=0:8,asetpts=PTS-STARTPTS[a1]',
    );
    expect(cmd.args[cmd.args.length - 1]).toBe('out.mp4');
  });

  it('applies transpose and flip before scale for rotated/flipped clips and omits transpose at 0 deg', () => {
    const plan: ExportPlan = {
      duration: 10,
      resolution: { width: 1280, height: 720 },
      videoSegments: [
        {
          mediaId: 'v1',
          sourceUrl: 'blob:v1',
          kind: 'video',
          timelineStart: 0,
          timelineEnd: 4,
          sourceIn: 0,
          rotation: 90,
          flipH: true,
          flipV: false,
        },
        {
          mediaId: 'img1',
          sourceUrl: 'blob:img1',
          kind: 'image',
          timelineStart: 4,
          timelineEnd: 8,
          sourceIn: 0,
          rotation: 270,
          flipH: false,
          flipV: true,
        },
        {
          mediaId: 'v2',
          sourceUrl: 'blob:v2',
          kind: 'video',
          timelineStart: 8,
          timelineEnd: 10,
          sourceIn: 0,
          rotation: 0,
          flipH: false,
          flipV: false,
        },
      ],
      audioSegments: [],
      warnings: [],
    };

    const cmd = buildFFmpegCommand(plan);
    const filterArg = cmd.args[cmd.args.indexOf('-filter_complex') + 1];
    const parts = filterArg.split(';');
    const v0 = parts.find((p) => p.startsWith('[1:v]'));
    const v1 = parts.find((p) => p.startsWith('[2:v]'));
    const v2 = parts.find((p) => p.startsWith('[3:v]'));

    expect(v0).toContain('fps=30,transpose=1,hflip,scale=1280:720');
    expect(v1).toContain('fps=30,transpose=2,vflip,scale=1280:720');
    expect(v2).toContain('fps=30,scale=1280:720');
    expect(v2).not.toContain('transpose');
    expect(cmd.args[cmd.args.length - 1]).toBe('out.mp4');
  });

  it('overlays text as looped PNG inputs with fade alpha, never using drawtext or inlining text', () => {
    const plan: ExportPlan = {
      duration: 6,
      resolution: { width: 1280, height: 720 },
      videoSegments: [],
      audioSegments: [],
      textSegments: [
        {
          text: 'Hello: 100%',
          fontId: 'tiro-bangla-regular',
          fontFamily: 'CF-tiro-bangla-regular',
          timelineStart: 1,
          timelineEnd: 4,
          fontPx: 72,
          color: '#ff0000',
          x: 640,
          y: 360,
          fadeIn: 0.5,
          fadeOut: 0.5,
        },
        {
          text: 'Plain static text',
          fontId: 'roboto-regular',
          fontFamily: 'CF-roboto-regular',
          timelineStart: 4,
          timelineEnd: 6,
          fontPx: 43.2,
          color: '#ffffff',
          x: 640,
          y: 612,
          fadeIn: 0,
          fadeOut: 0,
        },
      ],
      warnings: [],
    };

    const cmd = buildFFmpegCommand(plan);
    const filterArg = cmd.args[cmd.args.indexOf('-filter_complex') + 1];
    const joined = cmd.args.join(' ');

    expect(cmd.textPngs).toEqual([
      { name: 'txt0.png', index: 0 },
      { name: 'txt1.png', index: 1 },
    ]);
    expect(joined).not.toContain('drawtext');
    expect(joined).not.toContain('Hello: 100%');
    expect(joined).not.toContain('Plain static text');
    expect(joined).toContain('-loop 1 -t 4 -i txt0.png');
    expect(joined).toContain('-loop 1 -t 6 -i txt1.png');

    const parts = filterArg.split(';');
    const txt0Chain = parts.find((p) => p.endsWith('[txt0]'))!;
    const txt1Chain = parts.find((p) => p.endsWith('[txt1]'))!;
    expect(txt0Chain).toBe(
      '[1:v]setpts=PTS+1/TB,format=rgba,fade=t=in:st=1:d=0.5:alpha=1,fade=t=out:st=3.5:d=0.5:alpha=1[txt0]',
    );
    expect(txt1Chain).toBe('[2:v]setpts=PTS+4/TB,format=rgba[txt1]');
    expect(filterArg).toContain("[vout][txt0]overlay=0:0:enable='between(t,1,4)'[tout0]");
    expect(filterArg).toContain("[tout0][txt1]overlay=0:0:enable='between(t,4,6)'[tout1]");
    expect(cmd.args[cmd.args.length - 1]).toBe('out.mp4');
  });

  it('applies setpts speed for video and atempo speed for audio while keeping out.mp4 last', () => {
    const plan: ExportPlan = {
      duration: 8,
      resolution: { width: 1280, height: 720 },
      videoSegments: [
        {
          mediaId: 'v1',
          sourceUrl: 'blob:v1',
          kind: 'video',
          timelineStart: 0,
          timelineEnd: 5,
          sourceIn: 1,
          speed: 2,
        },
      ],
      audioSegments: [
        {
          mediaId: 'a1',
          sourceUrl: 'blob:a1',
          timelineStart: 0,
          timelineEnd: 8,
          sourceIn: 0,
          speed: 0.5,
          volume: 1,
          fadeInSec: 1,
          fadeOutSec: 1,
          clipDuration: 8,
        },
      ],
      warnings: [],
    };

    const cmd = buildFFmpegCommand(plan);
    const filterArg = cmd.args[cmd.args.indexOf('-filter_complex') + 1];
    expect(filterArg).toContain('trim=start=1:duration=10,setpts=(PTS-STARTPTS)/2+0/TB');
    expect(filterArg).toContain(
      'atrim=start=0:duration=4,asetpts=PTS-STARTPTS,atempo=0.5,volume=1,afade=t=in:st=0:d=1,afade=t=out:st=7:d=1,aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,adelay=0|0,apad=whole_dur=8,atrim=0:8,asetpts=PTS-STARTPTS[a0]',
    );
    expect(cmd.args[cmd.args.length - 1]).toBe('out.mp4');
  });

  it('applies eq, conditional colorchannelmixer, gblur, glow screen blend, and fade transition only for fade kind', () => {
    const plan: ExportPlan = {
      duration: 10,
      resolution: { width: 1280, height: 720 },
      videoSegments: [
        {
          mediaId: 'v1',
          sourceUrl: 'blob:v1',
          kind: 'video',
          timelineStart: 1,
          timelineEnd: 6,
          sourceIn: 0,
          brightness: -0.25,
          contrast: 1.2,
          saturation: 1.5,
          exposure: 1,
          temperature: 0.5,
          blurPx: 5,
          glow: 0.4,
          transitionIn: 'fade',
          transitionInSec: 1,
        },
        {
          mediaId: 'img1',
          sourceUrl: 'blob:img1',
          kind: 'image',
          timelineStart: 6,
          timelineEnd: 10,
          sourceIn: 0,
          brightness: 0.1,
          contrast: 1,
          saturation: 1,
          exposure: 0,
          temperature: 0,
          blurPx: 0,
          glow: 0,
          transitionIn: 'slide',
          transitionInSec: 1,
        },
      ],
      audioSegments: [],
      warnings: ['Slide and zoom transitions are preview only for now.'],
    };

    const cmd = buildFFmpegCommand(plan);
    const filterArg = cmd.args[cmd.args.indexOf('-filter_complex') + 1];
    const joined = cmd.args.join(' ');

    expect(joined).not.toContain('drawtext');
    expect(filterArg).toContain('eq=brightness=-0.25:contrast=1.2:saturation=1.5:gamma=2');
    expect(filterArg).toContain('colorchannelmixer=rr=1.1:gg=1:bb=0.9');
    expect(filterArg).toContain('gblur=sigma=2.5');
    expect(filterArg).toContain('gblur=sigma=12');
    expect(filterArg).toContain('blend=all_mode=screen:all_opacity=0.4');
    expect(filterArg).toContain('fade=t=in:st=1:d=1:alpha=1[v0]');

    // Second segment: temperature 0 omits colorchannelmixer, blur 0 omits gblur, slide omits fade.
    const v1Part = filterArg.split(';').find((p) => p.startsWith('[2:v]'))!;
    expect(v1Part).toContain('eq=brightness=0.1:contrast=1:saturation=1:gamma=1');
    expect(v1Part).not.toContain('colorchannelmixer');
    expect(v1Part).not.toContain('gblur');
    expect(v1Part).not.toContain('fade=t=in');
    expect(cmd.args[cmd.args.length - 1]).toBe('out.mp4');
  });
});

describe('enhancement effects and slide/zoom export', () => {
  it('builds sanitized audio/video enhancement filters without invalid params', () => {
    const plan: ExportPlan = {
      duration: 4,
      resolution: { width: 1280, height: 720 },
      videoSegments: [
        {
          mediaId: 'v1',
          sourceUrl: 'blob:v1',
          kind: 'video',
          timelineStart: 0,
          timelineEnd: 4,
          sourceIn: 0,
          videoEffects: [{ type: 'stabilizer', enabled: true, strength: 0.5, cropZoom: 0.1 }],
        },
      ],
      audioSegments: [
        {
          mediaId: 'v1',
          sourceUrl: 'blob:v1',
          timelineStart: 0,
          timelineEnd: 4,
          sourceIn: 0,
          fromVideoClipId: 'c1',
          audioEffects: [
            { type: 'stabilizer', enabled: true, targetLoudness: -16 },
            { type: 'noise-remover', enabled: true, noiseThreshold: 80 },
            { type: 'compressor', enabled: true, maxPeak: 0.5 },
            { type: 'equalizer', enabled: true, strength: 0.5 },
          ],
        },
      ],
      warnings: [],
    };
    const joined = buildFFmpegCommand(plan).args.join(' ');
    expect(joined).toContain('loudnorm=I=-16:TP=-1.5');
    expect(joined).not.toContain(':P=');
    expect(joined).toContain('highpass=f=80');
    expect(joined).toContain('acompressor=threshold=0.5:ratio=4:attack=20:release=250');
    expect(joined).toContain('equalizer=frequency=100:width_type=q:width=1:gain=3');
    expect(joined).toContain("crop=w='trunc(iw*0.9/2)*2'");
  });

  it('exports slide and zoom transitions with floored tiny durations', () => {
    const plan: ExportPlan = {
      duration: 6,
      resolution: { width: 1280, height: 720 },
      videoSegments: [
        {
          mediaId: 'v1',
          sourceUrl: 'blob:v1',
          kind: 'video',
          timelineStart: 0,
          timelineEnd: 3,
          sourceIn: 0,
          transitionIn: 'slide',
          transitionInSec: 0.0004,
        },
        {
          mediaId: 'v2',
          sourceUrl: 'blob:v2',
          kind: 'video',
          timelineStart: 3,
          timelineEnd: 6,
          sourceIn: 0,
          transitionIn: 'zoom',
          transitionInSec: 0.5,
        },
      ],
      audioSegments: [],
      warnings: [],
    };
    const joined = buildFFmpegCommand(plan).args.join(' ');
    expect(joined).toContain("x='max(0,main_w*(1-(t-0)/0.01))'");
    expect(joined).not.toContain('/0)');
    expect(joined).toContain('eval=frame');
    expect(joined).toContain("x='(main_w-overlay_w)/2'");
  });
});
