import {
  withClipDefaults,
  withEffectDefaults,
  withSpeedDefault,
  withTextDefaults,
} from './clipDefaults.ts';
import { clipEnd, clipTimelineDuration, setFades } from './clipOps.ts';
import { fontById } from './fonts.ts';
import { textBox } from './textOverlay.ts';
import { normalizeColorGrade } from './colorGrade.ts';
import { serializeCubeLut, type CubeLut } from './lut.ts';
import { cloneMasterAudio, cloneTrackAudioMix, defaultMasterAudio, trackMixFor } from './audioMix.ts';
import type {
  AudioEffectConfig,
  Clip,
  ClipCrop,
  ColorGrade,
  ClipTransform,
  Keyframe,
  KeyframeProperty,
  ClipId,
  MediaAsset,
  MasterAudioSettings,
  MediaId,
  Track,
  TrackAudioMix,
  TrackId,
  TransitionKind,
  VideoEffectConfig,
} from './types.ts';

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
  speed?: number;
  rotation?: 0 | 90 | 180 | 270;
  flipH?: boolean;
  flipV?: boolean;
  brightness?: number;
  contrast?: number;
  saturation?: number;
  exposure?: number;
  temperature?: number;
  blurPx?: number;
  glow?: number;
  transitionIn?: TransitionKind;
  transitionInSec?: number;
  videoEffects?: VideoEffectConfig[];
  transform?: ClipTransform;
  keyframes?: Partial<Record<KeyframeProperty, Keyframe[]>>;
  crop?: ClipCrop;
  colorGrade?: ColorGrade;
  lutFile?: string;
}

export interface AudioSegment {
  mediaId: MediaId;
  sourceUrl: string;
  timelineStart: number;
  timelineEnd: number;
  sourceIn: number;
  fromVideoClipId?: ClipId;
  speed?: number;
  volume?: number;
  fadeInSec?: number;
  fadeOutSec?: number;
  clipDuration?: number;
  audioEffects?: AudioEffectConfig[];
  volumeKeyframes?: Keyframe[];
  trackId?: TrackId;
  trackMix?: TrackAudioMix;
}

export interface TextSegment {
  text: string;
  fontId: string;
  fontFamily: string;
  timelineStart: number;
  timelineEnd: number;
  fontPx: number;
  color: string;
  x: number;
  y: number;
  fadeIn: number;
  fadeOut: number;
}

export interface ExportLutFile {
  name: string;
  content: string;
}

export interface ExportPlan {
  duration: number;
  lutFiles?: ExportLutFile[];
  resolution: ExportResolution;
  videoSegments: VideoSegment[];
  audioSegments: AudioSegment[];
  textSegments?: TextSegment[];
  audioMaster?: MasterAudioSettings;
  warnings: string[];
}

export interface BuildExportPlanInput {
  tracks: Track[];
  clips: Record<ClipId, Clip>;
  media: Record<MediaId, MediaAsset>;
  resolution: ResolutionPreset;
  luts?: Record<string, CubeLut>;
  audioMaster?: MasterAudioSettings;
}

/** Build a pure serializable ExportPlan from tracks, clips, and media metadata. */
export function buildExportPlan(input: BuildExportPlanInput): ExportPlan | { error: string } {
  const allClipCount = Object.keys(input.clips).length;
  if (allClipCount === 0) {
    return { error: 'Add at least one clip before exporting.' };
  }

  const targetResolution = RESOLUTIONS[input.resolution];
  const videoSegments: VideoSegment[] = [];
  const audioSegments: AudioSegment[] = [];
  const textSegments: TextSegment[] = [];
  const warnings: string[] = [];
  const lutFiles: ExportLutFile[] = [];
  const lutFileByKey = new Map<string, string>();
  let maxDuration = 0;

  const anySolo = input.tracks.some((t) => t.solo);
  for (const track of input.tracks) {
    if (track.muted && track.kind !== 'video') {
      continue;
    }
    // Solo: only solo tracks contribute audio; hidden video/text excluded below.
    const audioAudible = !anySolo || Boolean(track.solo);

    const trackClips = track.clipIds
      .map((id) => input.clips[id])
      .filter((clip): clip is Clip => clip !== undefined)
      .sort((a, b) => a.startOnTimeline - b.startOnTimeline);

    if (track.kind === 'text') {
      if (track.hidden) {
        for (const clip of trackClips) maxDuration = Math.max(maxDuration, clipEnd(clip));
        continue;
      }
      for (const clip of trackClips) {
        const start = clip.startOnTimeline;
        const end = clipEnd(clip);
        if (end > maxDuration) {
          maxDuration = end;
        }
        const defaults = withTextDefaults(clip);
        const fontEntry = fontById(defaults.fontId);
        const box = textBox(clip, targetResolution.width, targetResolution.height);
        const dur = clipTimelineDuration(clip);
        const faded = setFades(clip, defaults.fadeInSec, defaults.fadeOutSec, dur);
        textSegments.push({
          text: defaults.text,
          fontId: fontEntry.id,
          fontFamily: fontEntry.family,
          timelineStart: start,
          timelineEnd: end,
          fontPx: box.fontPx,
          color: defaults.color,
          x: box.x,
          y: box.y,
          fadeIn: faded.fadeInSec ?? 0,
          fadeOut: faded.fadeOutSec ?? 0,
        });
      }
      continue;
    }

    for (const clip of trackClips) {
      const asset = input.media[clip.mediaId];
      if (!asset) {
        continue;
      }

      const normalized = withClipDefaults(clip);
      const effects = withEffectDefaults(clip);
      const speed = withSpeedDefault(clip).speed;
      const dur = clipTimelineDuration(clip);
      const start = clip.startOnTimeline;
      const end = clipEnd(clip);
      if (end > maxDuration) {
        maxDuration = end;
      }

      if (track.kind === 'video' && !track.hidden && (asset.kind === 'video' || asset.kind === 'image')) {
        const safeTransitionSec = Math.min(effects.transitionInSec, dur / 2);
        const grade = clip.colorGrade ? normalizeColorGrade(clip.colorGrade) : undefined;
        let lutFile: string | undefined;
        if (grade?.lutId) {
          const lut = input.luts?.[grade.lutId];
          if (lut) {
            const key = `${grade.lutId}:${grade.lutIntensity}`;
            lutFile = lutFileByKey.get(key);
            if (!lutFile) {
              lutFile = `lut${lutFiles.length}.cube`;
              lutFileByKey.set(key, lutFile);
              lutFiles.push({ name: lutFile, content: serializeCubeLut(lut, grade.lutIntensity) });
            }
          } else {
            warnings.push('A clip references a LUT that is no longer in this session; exported without it.');
          }
        }
        videoSegments.push({
          mediaId: asset.id,
          sourceUrl: asset.url,
          kind: asset.kind,
          timelineStart: start,
          timelineEnd: end,
          sourceIn: asset.kind === 'image' ? 0 : clip.inPoint,
          speed: asset.kind === 'video' ? speed : 1,
          rotation: normalized.rotation,
          flipH: normalized.flipH,
          flipV: normalized.flipV,
          brightness: effects.brightness,
          contrast: effects.contrast,
          saturation: effects.saturation,
          exposure: effects.exposure,
          temperature: effects.temperature,
          blurPx: effects.blurPx,
          glow: effects.glow,
          transitionIn: effects.transitionIn,
          transitionInSec: safeTransitionSec,
          videoEffects: clip.videoEffects,
          transform: clip.transform,
          keyframes: clip.keyframes,
          crop: clip.crop,
          colorGrade: grade,
          lutFile,
        });
        if (asset.kind === 'video' && !track.muted && audioAudible) {
          audioSegments.push({
            mediaId: asset.id,
            sourceUrl: asset.url,
            timelineStart: start,
            timelineEnd: end,
            sourceIn: clip.inPoint,
            fromVideoClipId: clip.id,
            speed,
            volume: normalized.volume,
            fadeInSec: normalized.fadeInSec,
            fadeOutSec: normalized.fadeOutSec,
            clipDuration: dur,
            audioEffects: clip.audioEffects,
            volumeKeyframes: clip.keyframes?.volume,
            trackId: track.id,
            trackMix: cloneTrackAudioMix(trackMixFor(track)),
          });
        }
      } else if (
        (track.kind === 'audio' && asset.kind === 'audio' && audioAudible) ||
        (track.kind === 'video' && track.hidden && asset.kind === 'video' && !track.muted && audioAudible)
      ) {
        audioSegments.push({
          mediaId: asset.id,
          sourceUrl: asset.url,
          timelineStart: start,
          timelineEnd: end,
          sourceIn: clip.inPoint,
          speed,
          volume: normalized.volume,
          fadeInSec: normalized.fadeInSec,
          fadeOutSec: normalized.fadeOutSec,
          clipDuration: dur,
          audioEffects: clip.audioEffects,
          volumeKeyframes: clip.keyframes?.volume,
          trackId: track.id,
          trackMix: cloneTrackAudioMix(trackMixFor(track)),
        });
      }
    }
  }

  if (maxDuration > MAX_EXPORT_SECONDS) {
    warnings.push('Long export: this may take several minutes or run out of memory.');
  }

  return {
    duration: maxDuration,
    resolution: targetResolution,
    videoSegments,
    audioSegments,
    textSegments,
    lutFiles,
    audioMaster: cloneMasterAudio(input.audioMaster ?? defaultMasterAudio()),
    warnings,
  };
}
