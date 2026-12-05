import { EXPORT_FPS, type AudioSegment, type ExportPlan, type VideoSegment } from './exportPlan.ts';
import type { MediaId } from './types.ts';

export interface FFmpegInputFile {
  name: string;
  mediaId: MediaId;
  sourceUrl: string;
  kind?: 'video' | 'image' | 'audio';
}

export interface FFmpegTextFile {
  name: string;
  content: string;
}

export interface FFmpegCommandSpec {
  args: string[];
  inputs: FFmpegInputFile[];
  textFiles: FFmpegTextFile[];
  outputName: 'out.mp4';
}

interface VideoInputEntry {
  name: string;
  streamIdx: number;
  segment: VideoSegment;
}

function formatSeconds(sec: number): string {
  const safe = Number.isFinite(sec) && sec > 0 ? sec : 0;
  return Number(safe.toFixed(3)).toString();
}

function buildVideoTransformFilters(seg: VideoSegment): string[] {
  const ops: string[] = [];
  if (seg.rotation === 90) {
    ops.push('transpose=1');
  } else if (seg.rotation === 180) {
    ops.push('transpose=1', 'transpose=1');
  } else if (seg.rotation === 270) {
    ops.push('transpose=2');
  }
  if (seg.flipH) {
    ops.push('hflip');
  }
  if (seg.flipV) {
    ops.push('vflip');
  }
  return ops;
}

function getSafeSpeed(rawSpeed: number | undefined): number {
  if (rawSpeed === undefined || !Number.isFinite(rawSpeed) || rawSpeed <= 0) {
    return 1;
  }
  return Math.min(2, Math.max(0.5, rawSpeed));
}

function buildAudioTransformFilters(aseg: AudioSegment, segDur: number): string[] {
  const ops: string[] = [];
  const speed = getSafeSpeed(aseg.speed);
  if (speed !== 1) {
    ops.push(`atempo=${formatSeconds(speed)}`);
  }
  const volume =
    aseg.volume !== undefined && Number.isFinite(aseg.volume)
      ? Math.max(0, Math.min(2, aseg.volume))
      : 1;
  ops.push(`volume=${formatSeconds(volume)}`);
  const clipDur =
    aseg.clipDuration !== undefined && aseg.clipDuration > 0 ? aseg.clipDuration : segDur;
  const fadeIn = Math.max(0, Math.min(aseg.fadeInSec ?? 0, clipDur));
  const fadeOut = Math.max(0, Math.min(aseg.fadeOutSec ?? 0, clipDur));
  if (fadeIn > 0) {
    ops.push(`afade=t=in:st=0:d=${formatSeconds(fadeIn)}`);
  }
  if (fadeOut > 0) {
    const fadeOutStart = Math.max(0, clipDur - fadeOut);
    ops.push(`afade=t=out:st=${formatSeconds(fadeOutStart)}:d=${formatSeconds(fadeOut)}`);
  }
  return ops;
}

function buildTextAlphaOption(
  startStr: string,
  endStr: string,
  fadeIn: number,
  fadeOut: number,
): string {
  const fIn = formatSeconds(fadeIn);
  const fOut = formatSeconds(fadeOut);
  if (fadeIn > 0 && fadeOut > 0) {
    return `:alpha='if(lt(t-${startStr},${fIn}),(t-${startStr})/${fIn},if(gt(t-${endStr}+${fOut},0),(${endStr}-t)/${fOut},1))'`;
  }
  if (fadeIn > 0) {
    return `:alpha='if(lt(t-${startStr},${fIn}),(t-${startStr})/${fIn},1)'`;
  }
  if (fadeOut > 0) {
    return `:alpha='if(gt(t-${endStr}+${fOut},0),(${endStr}-t)/${fOut},1)'`;
  }
  return '';
}

function findMatchingVideoEntry(
  entries: VideoInputEntry[],
  mediaId: MediaId,
  timelineStart: number,
  timelineEnd: number,
  sourceIn: number,
): VideoInputEntry | undefined {
  return (
    entries.find(
      (e) =>
        e.segment.mediaId === mediaId &&
        e.segment.timelineStart === timelineStart &&
        e.segment.timelineEnd === timelineEnd &&
        e.segment.sourceIn === sourceIn,
    ) ?? entries.find((e) => e.segment.mediaId === mediaId)
  );
}

/** Build pure FFmpeg arguments and input file mappings from an ExportPlan. */
export function buildFFmpegCommand(
  plan: ExportPlan,
  hasAudioInputNames?: Set<string>,
): FFmpegCommandSpec {
  const duration = Math.max(0.1, plan.duration);
  const durationStr = formatSeconds(duration);
  const { width, height } = plan.resolution;

  const args: string[] = [];
  const inputs: FFmpegInputFile[] = [];
  const textFiles: FFmpegTextFile[] = [];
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
  let nextStreamIdx = 1;
  let currentVideoLabel = '0:v';
  const videoEntries: VideoInputEntry[] = [];

  for (let i = 0; i < plan.videoSegments.length; i += 1) {
    const seg = plan.videoSegments[i];
    const fileName = `in.${nextFileIdx}`;
    const streamIdx = nextStreamIdx;
    nextFileIdx += 1;
    nextStreamIdx += 1;

    inputs.push({
      name: fileName,
      mediaId: seg.mediaId,
      sourceUrl: seg.sourceUrl,
      kind: seg.kind,
    });
    videoEntries.push({ name: fileName, streamIdx, segment: seg });

    const segDur = Math.max(0.01, seg.timelineEnd - seg.timelineStart);
    const segDurStr = formatSeconds(segDur);
    const startStr = formatSeconds(seg.timelineStart);
    const endStr = formatSeconds(seg.timelineEnd);
    const speed = seg.kind === 'video' ? getSafeSpeed(seg.speed) : 1;
    const sourceDurStr = formatSeconds(segDur * speed);
    const setptsExpr =
      speed !== 1
        ? `setpts=(PTS-STARTPTS)/${formatSeconds(speed)}+${startStr}/TB`
        : `setpts=PTS-STARTPTS+${startStr}/TB`;

    const transformOps = buildVideoTransformFilters(seg);
    const scalePad = `scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:black,setsar=1`;
    const videoTail = [setptsExpr, `fps=${EXPORT_FPS}`, ...transformOps, scalePad].join(',');

    if (seg.kind === 'image') {
      args.push('-loop', '1', '-t', segDurStr, '-i', fileName);
      filters.push(`[${streamIdx}:v]${videoTail}[v${i}]`);
    } else {
      args.push('-i', fileName);
      filters.push(
        `[${streamIdx}:v]trim=start=${formatSeconds(seg.sourceIn)}:duration=${sourceDurStr},${videoTail}[v${i}]`,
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

  // Text overlays: burn each TextSegment with drawtext referencing txt<N>.txt in FFmpeg FS.
  const textSegments = plan.textSegments ?? [];
  for (let tIdx = 0; tIdx < textSegments.length; tIdx += 1) {
    const tseg = textSegments[tIdx];
    const textFileName = `txt${tIdx}.txt`;
    textFiles.push({ name: textFileName, content: tseg.text });

    const startStr = formatSeconds(tseg.timelineStart);
    const endStr = formatSeconds(tseg.timelineEnd);
    const segDur = Math.max(0.01, tseg.timelineEnd - tseg.timelineStart);
    const fadeIn = Math.max(0, Math.min(tseg.fadeIn, segDur));
    const fadeOut = Math.max(0, Math.min(tseg.fadeOut, Math.max(0, segDur - fadeIn)));
    const alphaOption = buildTextAlphaOption(startStr, endStr, fadeIn, fadeOut);
    const outLabel = `tout${tIdx}`;

    filters.push(
      `[${currentVideoLabel}]drawtext=fontfile=/font.ttf:textfile=${textFileName}:fontsize=${formatSeconds(tseg.fontPx)}:fontcolor=${tseg.color}:x=${formatSeconds(tseg.x)}-text_w/2:y=${formatSeconds(tseg.y)}-text_h/2${alphaOption}:enable='between(t,${startStr},${endStr})'[${outLabel}]`,
    );
    currentVideoLabel = outLabel;
  }

  // Audio segments: reuse video input for embedded audio or register standalone audio input.
  const audioLabels: string[] = [];

  for (const aseg of plan.audioSegments) {
    let inputName: string;
    let streamIdx: number;
    let isStandalone = false;

    if (aseg.fromVideoClipId !== undefined) {
      const matched = findMatchingVideoEntry(
        videoEntries,
        aseg.mediaId,
        aseg.timelineStart,
        aseg.timelineEnd,
        aseg.sourceIn,
      );
      if (!matched) continue;
      inputName = matched.name;
      streamIdx = matched.streamIdx;
    } else {
      isStandalone = true;
      inputName = `in.${nextFileIdx}`;
      nextFileIdx += 1;
      inputs.push({
        name: inputName,
        mediaId: aseg.mediaId,
        sourceUrl: aseg.sourceUrl,
        kind: 'audio',
      });
      streamIdx = nextStreamIdx;
    }

    const isAudioCapable = hasAudioInputNames === undefined || hasAudioInputNames.has(inputName);
    if (!isAudioCapable) {
      continue;
    }

    if (isStandalone) {
      nextStreamIdx += 1;
      args.push('-i', inputName);
    }

    const segDur = Math.max(0.01, aseg.timelineEnd - aseg.timelineStart);
    const audioSpeed = getSafeSpeed(aseg.speed);
    const sourceDur = segDur * audioSpeed;
    const delayMs = Math.max(0, Math.round(aseg.timelineStart * 1000));
    const audioOps = buildAudioTransformFilters(aseg, segDur).join(',');
    const label = `a${audioLabels.length}`;
    filters.push(
      `[${streamIdx}:a]atrim=start=${formatSeconds(aseg.sourceIn)}:duration=${formatSeconds(sourceDur)},asetpts=PTS-STARTPTS,${audioOps},adelay=${delayMs}|${delayMs}[${label}]`,
    );
    audioLabels.push(`[${label}]`);
  }

  if (audioLabels.length > 0) {
    filters.push(
      `${audioLabels.join('')}amix=inputs=${audioLabels.length}:duration=longest:normalize=0,apad,atrim=0:${durationStr}[aout]`,
    );
  } else {
    const silentStreamIdx = nextStreamIdx;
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
    textFiles,
    outputName,
  };
}
