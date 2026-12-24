import {
  withClipDefaults,
  withEffectDefaults,
  withSpeedDefault,
  withTextDefaults,
} from './clipDefaults.ts';
import { clipEnd, clipTimelineDuration, setFades } from './clipOps.ts';
import { fontById } from './fonts.ts';
import { textBox } from './textOverlay.ts';
import { bakeGradeLutCube, isNeutralColorGrade, normalizeColorGrade } from './colorGrade.ts';
import type { CubeLut } from './lut.ts';
import { normalizeBlendMode, normalizeChromaKey, normalizeClipMask } from './compositing.ts';
import { cloneMasterAudio, cloneTrackAudioMix, defaultMasterAudio, trackMixFor } from './audioMix.ts';
import {
  exportSettingsWarnings,
  normalizeExportSettings,
  type ExportSettings,
} from './exportSettings.ts';
import { normalizeCaptionStyle, sortCaptions } from './captions.ts';
import type {
  AudioEffectConfig,
  Caption,
  CaptionStyle,
  BlendMode,
  ChromaKey,
  Clip,
  ClipMask,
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
  order?: number;
  chromaKey?: ChromaKey;
  mask?: ClipMask;
  blendMode?: BlendMode;
}

export interface AdjustmentSegment {
  timelineStart: number;
  timelineEnd: number;
  order: number;
  brightness?: number;
  contrast?: number;
  saturation?: number;
  exposure?: number;
  temperature?: number;
  blurPx?: number;
  glow?: number;
  colorGrade?: ColorGrade;
  lutFile?: string;
  chromaKey?: ChromaKey;
  mask?: ClipMask;
  blendMode?: BlendMode;
  opacity?: number;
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
  backgroundColor?: string;
  backgroundOpacity?: number;
  maxWidth?: number;
  fontWeight?: number;
  isCaption?: boolean;
}

export interface ExportLutFile {
  name: string;
  content: string;
}

export interface ExportPlan {
  duration: number;
  settings?: ExportSettings;
  lutFiles?: ExportLutFile[];
  resolution: ExportResolution;
  videoSegments: VideoSegment[];
  adjustmentSegments?: AdjustmentSegment[];
  audioSegments: AudioSegment[];
  textSegments?: TextSegment[];
  audioMaster?: MasterAudioSettings;
  warnings: string[];
}

export interface BuildExportPlanInput {
  tracks: Track[];
  clips: Record<ClipId, Clip>;
  media: Record<MediaId, MediaAsset>;
  resolution?: ResolutionPreset;
  settings?: Partial<ExportSettings>;
  luts?: Record<string, CubeLut>;
  audioMaster?: MasterAudioSettings;
  captions?: Caption[];
  captionStyle?: Partial<CaptionStyle>;
  burnInCaptions?: boolean;
}

/** Build a pure serializable ExportPlan from tracks, clips, and media metadata. */
export function buildExportPlan(input: BuildExportPlanInput): ExportPlan | { error: string } {
  const allClipCount = Object.keys(input.clips).length;
  if (allClipCount === 0) {
    return { error: 'Add at least one clip before exporting.' };
  }

  const settings = normalizeExportSettings(
    input.settings ??
      (input.resolution
        ? {
            presetId: input.resolution,
            width: RESOLUTIONS[input.resolution].width,
            height: RESOLUTIONS[input.resolution].height,
          }
        : undefined),
  );
  const targetResolution = { width: settings.width, height: settings.height };
  const videoSegments: VideoSegment[] = [];
  const audioSegments: AudioSegment[] = [];
  const textSegments: TextSegment[] = [];
  const adjustmentSegments: AdjustmentSegment[] = [];
  let compositingOrder = 0;
  const warnings: string[] = [];
  const lutFiles: ExportLutFile[] = [];
  const lutFileByKey = new Map<string, string>();
  // Bake the full shared grade math (incl. imported LUT) into one 33^3 cube
  // per distinct grade, so export lut3d matches the preview pipeline.
  const bakedGradeLutFile = (grade: ColorGrade | undefined): string | undefined => {
    if (!grade) return undefined;
    const lut = grade.lutId ? input.luts?.[grade.lutId] : undefined;
    if (grade.lutId && !lut) {
      warnings.push('A clip references a LUT that is no longer in this session; exported without it.');
    }
    if (isNeutralColorGrade(grade) && !lut) return undefined;
    const key = JSON.stringify(grade);
    let file = lutFileByKey.get(key);
    if (!file) {
      file = `lut${lutFiles.length}.cube`;
      lutFileByKey.set(key, file);
      lutFiles.push({ name: file, content: bakeGradeLutCube(grade, lut, 33) });
    }
    return file;
  };
  let maxDuration = 0;

  const anySolo = input.tracks.some((t) => t.solo);
  const processTracks = (
    tracksList: Track[],
    clipsMap: Record<ClipId, Clip>,
    timeOffset: number,
    timeScale: number,
    parentClip: Clip | undefined,
    depth: number,
    windowStart = 0,
    windowEnd = Number.POSITIVE_INFINITY,
  ): void => {
  if (depth > 4) return;
  for (const track of tracksList) {
    if (track.muted && track.kind !== 'video') {
      continue;
    }
    // Solo: only solo tracks contribute audio; hidden video/text excluded below.
    const audioAudible = !anySolo || Boolean(track.solo);

    const trackClips = track.clipIds
      .map((id) => clipsMap[id])
      .filter((clip): clip is Clip => clip !== undefined)
      .sort((a, b) => a.startOnTimeline - b.startOnTimeline);

    if (track.kind === 'text') {
      if (track.hidden) {
        for (const clip of trackClips) maxDuration = Math.max(maxDuration, clipEnd(clip));
        continue;
      }
      for (const clip of trackClips) {
        const rawStart = timeOffset + clip.startOnTimeline * timeScale;
        const rawEnd = rawStart + clipTimelineDuration(clip) * timeScale;
        const start = Math.max(rawStart, windowStart);
        const end = Math.min(rawEnd, windowEnd);
        if (end <= start) continue;
        if (end > maxDuration) {
          maxDuration = end;
        }
        const defaults = withTextDefaults(clip);
        const fontEntry = fontById(defaults.fontId);
        const box = textBox(clip, targetResolution.width, targetResolution.height);
        const dur = end - start;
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
      const normalized = withClipDefaults(clip);
      const effects = withEffectDefaults(clip);
      const speed = withSpeedDefault(clip).speed / timeScale;
      const rawStart = timeOffset + clip.startOnTimeline * timeScale;
      const rawEnd = rawStart + clipTimelineDuration(clip) * timeScale;
      const start = Math.max(rawStart, windowStart);
      const end = Math.min(rawEnd, windowEnd);
      const dur = end - start;
      if (dur <= 0) continue;
      const sourceIn = clip.inPoint + Math.max(0, start - rawStart) * speed;
      if (end > maxDuration) maxDuration = end;

      if (clip.nested) {
        const parentSpeed = withSpeedDefault(clip).speed;
        processTracks(
          clip.nested.tracks,
          clip.nested.clips,
          start - (clip.inPoint * timeScale) / parentSpeed,
          timeScale / parentSpeed,
          clip,
          depth + 1,
          start,
          end,
        );
        continue;
      }

      if (track.kind === 'adjustment' || clip.adjustment) {
        if (!track.hidden) {
          const grade = clip.colorGrade ? normalizeColorGrade(clip.colorGrade) : undefined;
          const lutFile = bakedGradeLutFile(grade);
          adjustmentSegments.push({
            timelineStart: start,
            timelineEnd: end,
            order: compositingOrder++,
            brightness: effects.brightness,
            contrast: effects.contrast,
            saturation: effects.saturation,
            exposure: effects.exposure,
            temperature: effects.temperature,
            blurPx: effects.blurPx,
            glow: effects.glow,
            colorGrade: grade,
            lutFile,
            chromaKey: normalizeChromaKey(clip.chromaKey?.enabled ? clip.chromaKey : parentClip?.chromaKey),
            mask: normalizeClipMask(clip.mask?.enabled ? clip.mask : parentClip?.mask),
            blendMode: normalizeBlendMode(clip.blendMode && clip.blendMode !== 'normal' ? clip.blendMode : parentClip?.blendMode),
            opacity: clip.transform?.opacity,
          });
        }
        continue;
      }

      const asset = input.media[clip.mediaId];
      if (!asset) {
        continue;
      }
      if (track.kind === 'video' && !track.hidden && (asset.kind === 'video' || asset.kind === 'image')) {
        const safeTransitionSec = Math.min(effects.transitionInSec, dur / 2);
        const grade = clip.colorGrade ? normalizeColorGrade(clip.colorGrade) : undefined;
        const lutFile = bakedGradeLutFile(grade);
        videoSegments.push({
          mediaId: asset.id,
          sourceUrl: asset.url,
          kind: asset.kind,
          timelineStart: start,
          timelineEnd: end,
          sourceIn: asset.kind === 'image' ? 0 : sourceIn,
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
          order: compositingOrder++,
          chromaKey: normalizeChromaKey(clip.chromaKey?.enabled ? clip.chromaKey : parentClip?.chromaKey),
          mask: normalizeClipMask(clip.mask?.enabled ? clip.mask : parentClip?.mask),
          blendMode: normalizeBlendMode(clip.blendMode && clip.blendMode !== 'normal' ? clip.blendMode : parentClip?.blendMode),
        });
        if (asset.kind === 'video' && !track.muted && audioAudible) {
          audioSegments.push({
            mediaId: asset.id,
            sourceUrl: asset.url,
            timelineStart: start,
            timelineEnd: end,
            sourceIn,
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
          sourceIn,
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
  };
  processTracks(input.tracks, input.clips, 0, 1, undefined, 0);

  // Phase 8 captions burn in through the same text-PNG pipeline as text clips.
  if (input.burnInCaptions !== false && input.captions?.length) {
    const style = normalizeCaptionStyle(input.captionStyle);
    const fontEntry = fontById(style.fontId);
    for (const caption of sortCaptions(input.captions)) {
      maxDuration = Math.max(maxDuration, caption.end);
      textSegments.push({
        text: caption.text,
        fontId: fontEntry.id,
        fontFamily: fontEntry.family,
        timelineStart: caption.start,
        timelineEnd: caption.end,
        fontPx: (style.fontSizePct / 100) * targetResolution.height,
        color: style.color,
        x: targetResolution.width / 2,
        y: (style.yPct / 100) * targetResolution.height,
        fadeIn: 0,
        fadeOut: 0,
        backgroundColor: style.backgroundColor,
        backgroundOpacity: style.backgroundOpacity,
        maxWidth: targetResolution.width * 0.88,
        fontWeight: 600,
        isCaption: true,
      });
    }
  }

  // Optional In-Out range export: clip every segment to the range and
  // shift the timeline so the range starts at 0.
  const rangeStart = settings.rangeStartSec ?? 0;
  const rangeEnd = Math.min(settings.rangeEndSec ?? maxDuration, maxDuration);
  let duration = maxDuration;
  if (rangeStart > 0 || rangeEnd < maxDuration) {
    if (rangeEnd <= rangeStart) {
      return { error: 'Export range is empty. Check the range start and end times.' };
    }
    const clipRange = <T extends { timelineStart: number; timelineEnd: number }>(seg: T): T | null => {
      const start = Math.max(seg.timelineStart, rangeStart);
      const end = Math.min(seg.timelineEnd, rangeEnd);
      if (end <= start) return null;
      return { ...seg, timelineStart: start - rangeStart, timelineEnd: end - rangeStart };
    };
    const shiftKeyframes = (
      keyframes: VideoSegment['keyframes'],
      cutSec: number,
    ): VideoSegment['keyframes'] => {
      if (!keyframes || cutSec <= 0) return keyframes;
      const out: NonNullable<VideoSegment['keyframes']> = {};
      for (const [prop, list] of Object.entries(keyframes)) {
        if (list) {
          out[prop as KeyframeProperty] = list.map((kf) => ({ ...kf, time: kf.time - cutSec }));
        }
      }
      return out;
    };
    for (let i = videoSegments.length - 1; i >= 0; i -= 1) {
      const seg = videoSegments[i];
      const cut = Math.max(0, rangeStart - seg.timelineStart);
      const clipped = clipRange(seg);
      if (!clipped) { videoSegments.splice(i, 1); continue; }
      clipped.sourceIn = seg.kind === 'image' ? 0 : seg.sourceIn + cut * (seg.speed ?? 1);
      clipped.keyframes = shiftKeyframes(seg.keyframes, cut);
      videoSegments[i] = clipped;
    }
    for (let i = audioSegments.length - 1; i >= 0; i -= 1) {
      const seg = audioSegments[i];
      const cut = Math.max(0, rangeStart - seg.timelineStart);
      const clipped = clipRange(seg);
      if (!clipped) { audioSegments.splice(i, 1); continue; }
      clipped.sourceIn = seg.sourceIn + cut * (seg.speed ?? 1);
      clipped.clipDuration = clipped.timelineEnd - clipped.timelineStart;
      if (seg.volumeKeyframes) {
        clipped.volumeKeyframes = seg.volumeKeyframes.map((kf) => ({ ...kf, time: kf.time - cut }));
      }
      audioSegments[i] = clipped;
    }
    for (let i = textSegments.length - 1; i >= 0; i -= 1) {
      const clipped = clipRange(textSegments[i]);
      if (!clipped) textSegments.splice(i, 1); else textSegments[i] = clipped;
    }
    for (let i = adjustmentSegments.length - 1; i >= 0; i -= 1) {
      const clipped = clipRange(adjustmentSegments[i]);
      if (!clipped) adjustmentSegments.splice(i, 1); else adjustmentSegments[i] = clipped;
    }
    duration = rangeEnd - rangeStart;
  }

  if (duration > MAX_EXPORT_SECONDS) {
    warnings.push('Long export: this may take several minutes or run out of memory.');
  }
  warnings.push(...exportSettingsWarnings(settings, duration));

  return {
    duration,
    settings,
    resolution: targetResolution,
    videoSegments,
    adjustmentSegments,
    audioSegments,
    textSegments,
    lutFiles,
    audioMaster: cloneMasterAudio(input.audioMaster ?? defaultMasterAudio()),
    warnings,
  };
}
