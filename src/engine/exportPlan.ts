import { withClipDefaults } from './clipDefaults.ts';
import { clipDuration, clipEnd } from './clipOps.ts';
import type { Clip, ClipId, MediaAsset, MediaId, Track } from './types.ts';

export type ExportResolution = { width: number; height: number };

export const RESOLUTIONS = {
  '720p': { width: 1280, height: 720 },
  '1080p': { width: 1920, height: 1080 },
} as const;

export type ResolutionPreset = keyof typeof RESOLUTIONS;

export const EXPORT_FPS = 30;
export const MAX_EXPORT_SECONDS = 600; // warn above 10 minutes

export interface VideoSegment {
  mediaId: MediaId;
  sourceUrl: string;
  kind: 'video' | 'image';
  timelineStart: number;
  timelineEnd: number;
  sourceIn: number;
  rotation?: 0 | 90 | 180 | 270;
  flipH?: boolean;
  flipV?: boolean;
}

export interface AudioSegment {
  mediaId: MediaId;
  sourceUrl: string;
  timelineStart: number;
  timelineEnd: number;
  sourceIn: number;
  fromVideoClipId?: ClipId;
  volume?: number;
  fadeInSec?: number;
  fadeOutSec?: number;
  clipDuration?: number;
}

export interface ExportPlan {
  duration: number;
  resolution: ExportResolution;
  videoSegments: VideoSegment[];
  audioSegments: AudioSegment[];
  warnings: string[];
}

export interface BuildExportPlanInput {
  tracks: Track[];
  clips: Record<ClipId, Clip>;
  media: Record<MediaId, MediaAsset>;
  resolution: ResolutionPreset;
}

/** Build a pure serializable ExportPlan from tracks, clips, and media metadata. */
export function buildExportPlan(input: BuildExportPlanInput): ExportPlan | { error: string } {
  const allClipCount = Object.keys(input.clips).length;
  if (allClipCount === 0) {
    return { error: 'Add at least one clip before exporting.' };
  }

  const videoSegments: VideoSegment[] = [];
  const audioSegments: AudioSegment[] = [];
  const warnings: string[] = [];
  let hasTextClips = false;
  let maxDuration = 0;

  for (const track of input.tracks) {
    if (track.kind === 'text') {
      if (track.clipIds.length > 0) {
        hasTextClips = true;
      }
      continue;
    }

    if (track.muted) {
      continue;
    }

    const trackClips = track.clipIds
      .map((id) => input.clips[id])
      .filter((clip): clip is Clip => clip !== undefined)
      .sort((a, b) => a.startOnTimeline - b.startOnTimeline);

    for (const clip of trackClips) {
      const asset = input.media[clip.mediaId];
      if (!asset) {
        continue;
      }

      const normalized = withClipDefaults(clip);
      const dur = clipDuration(clip);
      const start = clip.startOnTimeline;
      const end = clipEnd(clip);
      if (end > maxDuration) {
        maxDuration = end;
      }

      if (track.kind === 'video' && (asset.kind === 'video' || asset.kind === 'image')) {
        videoSegments.push({
          mediaId: asset.id,
          sourceUrl: asset.url,
          kind: asset.kind,
          timelineStart: start,
          timelineEnd: end,
          sourceIn: asset.kind === 'image' ? 0 : clip.inPoint,
          rotation: normalized.rotation,
          flipH: normalized.flipH,
          flipV: normalized.flipV,
        });
        if (asset.kind === 'video') {
          audioSegments.push({
            mediaId: asset.id,
            sourceUrl: asset.url,
            timelineStart: start,
            timelineEnd: end,
            sourceIn: clip.inPoint,
            fromVideoClipId: clip.id,
            volume: normalized.volume,
            fadeInSec: normalized.fadeInSec,
            fadeOutSec: normalized.fadeOutSec,
            clipDuration: dur,
          });
        }
      } else if (track.kind === 'audio' && asset.kind === 'audio') {
        audioSegments.push({
          mediaId: asset.id,
          sourceUrl: asset.url,
          timelineStart: start,
          timelineEnd: end,
          sourceIn: clip.inPoint,
          volume: normalized.volume,
          fadeInSec: normalized.fadeInSec,
          fadeOutSec: normalized.fadeOutSec,
          clipDuration: dur,
        });
      }
    }
  }

  if (hasTextClips) {
    warnings.push('Text clips are not exported yet.');
  }

  if (maxDuration > MAX_EXPORT_SECONDS) {
    warnings.push('Long export: this may take several minutes or run out of memory.');
  }

  return {
    duration: maxDuration,
    resolution: RESOLUTIONS[input.resolution],
    videoSegments,
    audioSegments,
    warnings,
  };
}
