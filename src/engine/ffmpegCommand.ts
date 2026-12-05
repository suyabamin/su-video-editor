import { EXPORT_FPS, type ExportPlan } from './exportPlan.ts';
import type { MediaId } from './types.ts';

export interface FFmpegInputFile {
  name: string;
  mediaId: MediaId;
  sourceUrl: string;
}

export interface FFmpegCommandSpec {
  args: string[];
  inputs: FFmpegInputFile[];
  outputName: 'out.mp4';
}

function formatSeconds(sec: number): string {
  const safe = Number.isFinite(sec) && sec > 0 ? sec : 0;
  return Number(safe.toFixed(3)).toString();
}

/** Build pure FFmpeg arguments and input file mappings from an ExportPlan. */
export function buildFFmpegCommand(plan: ExportPlan): FFmpegCommandSpec {
  const duration = Math.max(0.1, plan.duration);
  const durationStr = formatSeconds(duration);
  const { width, height } = plan.resolution;

  const args: string[] = [];
  const inputs: FFmpegInputFile[] = [];
  const filters: string[] = [];

  // Input 0: black base canvas at target resolution and frame rate.
  args.push(
    '-f',
    'lavfi',
    '-i',
    `color=c=black:s=${width}x${height}:r=${EXPORT_FPS}:d=${durationStr}`,
  );

  // Inputs 1..V: video and image segments (Video 1 then Video 2).
  let nextFileIdx = 0;
  let currentVideoLabel = '0:v';

  for (let i = 0; i < plan.videoSegments.length; i += 1) {
    const seg = plan.videoSegments[i];
    const fileName = `in.${nextFileIdx}`;
    const streamIdx = 1 + i;
    nextFileIdx += 1;

    inputs.push({
      name: fileName,
      mediaId: seg.mediaId,
      sourceUrl: seg.sourceUrl,
    });

    const segDur = Math.max(0.01, seg.timelineEnd - seg.timelineStart);
    const segDurStr = formatSeconds(segDur);
    const startStr = formatSeconds(seg.timelineStart);
    const endStr = formatSeconds(seg.timelineEnd);

    if (seg.kind === 'image') {
      args.push('-loop', '1', '-t', segDurStr, '-i', fileName);
      filters.push(
        `[${streamIdx}:v]setpts=PTS-STARTPTS+${startStr}/TB,fps=${EXPORT_FPS},scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:black,setsar=1[v${i}]`,
      );
    } else {
      args.push('-i', fileName);
      filters.push(
        `[${streamIdx}:v]trim=start=${formatSeconds(seg.sourceIn)}:duration=${segDurStr},setpts=PTS-STARTPTS+${startStr}/TB,fps=${EXPORT_FPS},scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:black,setsar=1[v${i}]`,
      );
    }

    const outLabel = `vout${i}`;
    filters.push(
      `[${currentVideoLabel}][v${i}]overlay=0:0:enable='between(t,${startStr},${endStr})'[${outLabel}]`,
    );
    currentVideoLabel = outLabel;
  }

  if (plan.videoSegments.length === 0) {
    filters.push('[0:v]null[vout]');
    currentVideoLabel = 'vout';
  }

  // Audio inputs or silent fallback.
  if (plan.audioSegments.length > 0) {
    const audioLabels: string[] = [];
    for (let j = 0; j < plan.audioSegments.length; j += 1) {
      const aseg = plan.audioSegments[j];
      const fileName = `in.${nextFileIdx}`;
      const streamIdx = 1 + plan.videoSegments.length + j;
      nextFileIdx += 1;

      inputs.push({
        name: fileName,
        mediaId: aseg.mediaId,
        sourceUrl: aseg.sourceUrl,
      });
      args.push('-i', fileName);

      const segDur = Math.max(0.01, aseg.timelineEnd - aseg.timelineStart);
      const delayMs = Math.max(0, Math.round(aseg.timelineStart * 1000));
      const label = `a${j}`;
      filters.push(
        `[${streamIdx}:a]atrim=start=${formatSeconds(aseg.sourceIn)}:duration=${formatSeconds(segDur)},asetpts=PTS-STARTPTS,adelay=${delayMs}|${delayMs}[${label}]`,
      );
      audioLabels.push(`[${label}]`);
    }

    filters.push(
      `${audioLabels.join('')}amix=inputs=${plan.audioSegments.length}:duration=longest:normalize=0,apad,atrim=0:${durationStr}[aout]`,
    );
  } else {
    const silentStreamIdx = 1 + plan.videoSegments.length;
    args.push('-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100');
    filters.push(`[${silentStreamIdx}:a]atrim=0:${durationStr},asetpts=PTS-STARTPTS[aout]`);
  }

  const outputName = 'out.mp4' as const;

  args.push(
    '-filter_complex',
    filters.join(';'),
    '-map',
    `[${currentVideoLabel}]`,
    '-map',
    '[aout]',
    '-t',
    durationStr,
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '23',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    '-movflags',
    '+faststart',
    outputName,
  );

  return {
    args,
    inputs,
    outputName,
  };
}
