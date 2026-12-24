import { create } from 'zustand';
import { withEffectDefaults, withTextDefaults } from '../engine/clipDefaults.ts';
import { clampEffects } from '../engine/effects.ts';
import { applyColorPreset, normalizeColorGrade } from '../engine/colorGrade.ts';
import { normalizeBlendMode, normalizeChromaKey, normalizeClipMask } from '../engine/compositing.ts';
import {
  cloneMasterAudio,
  cloneTrackAudioMix,
  defaultMasterAudio,
  normalizeMasterAudio,
  normalizeTrackAudioMix,
  trackMixFor,
} from '../engine/audioMix.ts';
import type { CubeLut } from '../engine/lut.ts';
import { DEFAULT_FONT_ID, FONTS } from '../engine/fonts.ts';
import {
  clipEnd,
  clipTimelineDuration,
  findOverlap,
  MIN_CLIP_SEC,
  moveClip,
  rotateClip,
  setFades,
  setSpeed,
  setVolume,
  splitAt,
  timelineEnd,
  toggleFlip,
  trimLeft,
  trimRight,
  rippleTrim,
  rollEdit,
  slipClip,
  slideClip,
} from '../engine/clipOps.ts';
import type {
  AudioEffectConfig,
  BlendMode,
  Caption,
  CaptionStyle,
  ChromaKey,
  Clip,
  ClipMask,
  ClipId,
  LeftPanelTab,
  MediaAsset,
  MediaId,
  ClipCrop,
  ColorGrade,
  KeyframeEasing,
  KeyframeProperty,
  MediaKind,
  MasterAudioSettings,
  MonitorMode,
  PreviewScale,
  RightPanelTab,
  TimelineTool,
  Track,
  TrackId,
  TrackAudioMix,
  TransitionKind,
  TrimMode,
  VideoEffectConfig,
} from '../engine/types.ts';
import { createBlobUrl, createBlobUrlFromBlob, revokeAllBlobUrls, revokeBlobUrl } from '../lib/blobUrls.ts';
import { DEFAULT_CAPTION_STYLE, normalizeCaption, normalizeCaptionStyle, parseSrt, sortCaptions } from '../engine/captions.ts';
import { proxyDimensions } from '../engine/proxy.ts';
import { EMPTY_FRAME_STATS, normalizePreviewScale, type FrameStats } from '../engine/performance.ts';
import { generateProxyBlob } from '../lib/proxyGenerator.ts';
import {
  DEFAULT_PANEL_SIZES,
  withPanelSize,
  WORKSPACE_PRESETS,
  type PanelKind,
  type PanelSizes,
  type WorkspacePreset,
} from '../lib/panelResize.ts';
import { validateMediaFile } from '../lib/fileValidation.ts';
import { generateThumbnails } from '../engine/thumbnails.ts';
import { generateWaveformPeaks } from '../engine/waveform.ts';
import { addMarker, nextMarker, prevMarker, removeMarker, type Marker } from '../engine/markers.ts';
import {
  clampKeyframeValue,
  keyframesFor,
  motionAt,
  moveKeyframe as moveKf,
  removeKeyframe as removeKf,
  upsertKeyframe,
} from '../engine/keyframes.ts';
export type { Marker };
import {
  createHistory,
  push,
  redo as redoHistory,
  undo as undoHistory,
  type HistoryState,
} from '../lib/snapshot.ts';

export interface MediaMetadata {
  durationSec: number;
  width?: number;
  height?: number;
}

export interface TimelineSnapshot {
  tracks: Track[];
  clips: Record<ClipId, Clip>;
  audioMaster: MasterAudioSettings;
  captions?: Caption[];
  captionStyle?: CaptionStyle;
}

export interface TextClipPatch {
  text?: string;
  fontSizePct?: number;
  color?: string;
  xPct?: number;
  yPct?: number;
  fadeInSec?: number;
  fadeOutSec?: number;
}

export type ClipEffectsPatch = Partial<{
  brightness: number;
  contrast: number;
  saturation: number;
  exposure: number;
  temperature: number;
  blurPx: number;
  glow: number;
}>;

const DEFAULT_IMAGE_DURATION_SEC = 10;
const DEFAULT_IMAGE_CLIP_SEC = 5;
const MIN_TIMELINE_WITH_CLIPS_SEC = 10;
const IMAGE_SOURCE_MAX_SEC = 3600;
const MIN_ZOOM = 10;
const MAX_ZOOM = 200;
const DEFAULT_ZOOM = 50;

function createDefaultTracks(): Track[] {
  return [
    { id: 'video-1', kind: 'video', name: 'Video 1', clipIds: [], muted: false, locked: false },
    { id: 'video-2', kind: 'video', name: 'Video 2', clipIds: [], muted: false, locked: false },
    { id: 'adjustment-1', kind: 'adjustment', name: 'Adjustment 1', clipIds: [], muted: false, locked: false },
    { id: 'audio-1', kind: 'audio', name: 'Audio 1', clipIds: [], muted: false, locked: false },
    { id: 'audio-2', kind: 'audio', name: 'Audio 2', clipIds: [], muted: false, locked: false },
    { id: 'text-1', kind: 'text', name: 'Text 1', clipIds: [], muted: false, locked: false },
  ];
}

function cloneSnapshot(
  tracks: Track[],
  clips: Record<ClipId, Clip>,
  audioMaster: MasterAudioSettings = defaultMasterAudio(),
  captions: Caption[] = [],
  captionStyle: CaptionStyle = DEFAULT_CAPTION_STYLE,
): TimelineSnapshot {
  const clonedClips: Record<ClipId, Clip> = {};
  for (const [id, clip] of Object.entries(clips)) {
    clonedClips[id] = {
      ...clip,
      transform: clip.transform ? { ...clip.transform } : undefined,
      crop: clip.crop ? { ...clip.crop } : undefined,
      colorGrade: clip.colorGrade
        ? {
            ...clip.colorGrade,
            wbGains: clip.colorGrade.wbGains ? { ...clip.colorGrade.wbGains } : undefined,
            hsl: Object.fromEntries(
              Object.entries(clip.colorGrade.hsl).map(([k, v]) => [k, v ? { ...v } : v]),
            ),
            curves: {
              master: clip.colorGrade.curves.master.map((pt) => ({ ...pt })),
              red: clip.colorGrade.curves.red.map((pt) => ({ ...pt })),
              green: clip.colorGrade.curves.green.map((pt) => ({ ...pt })),
              blue: clip.colorGrade.curves.blue.map((pt) => ({ ...pt })),
            },
          }
        : undefined,
      chromaKey: clip.chromaKey ? { ...clip.chromaKey } : undefined,
      mask: clip.mask ? { ...clip.mask } : undefined,
      nested: clip.nested
        ? {
            ...clip.nested,
            tracks: clip.nested.tracks.map((track) => ({ ...track, clipIds: [...track.clipIds] })),
            clips: Object.fromEntries(
              Object.entries(clip.nested.clips).map(([nestedId, nestedClip]) => [
                nestedId,
                {
                  ...nestedClip,
                  chromaKey: nestedClip.chromaKey ? { ...nestedClip.chromaKey } : undefined,
                  mask: nestedClip.mask ? { ...nestedClip.mask } : undefined,
                  transform: nestedClip.transform ? { ...nestedClip.transform } : undefined,
                  crop: nestedClip.crop ? { ...nestedClip.crop } : undefined,
                },
              ]),
            ),
          }
        : undefined,
      keyframes: clip.keyframes
        ? Object.fromEntries(
            Object.entries(clip.keyframes).map(([k, v]) => [k, v?.map((kf) => ({ ...kf }))]),
          )
        : undefined,
    };
  }
  return {
    tracks: tracks.map((track) => ({
      ...track,
      clipIds: [...track.clipIds],
      audioMix: cloneTrackAudioMix(track.audioMix),
    })),
    clips: clonedClips,
    audioMaster: cloneMasterAudio(audioMaster),
    captions: captions.map((c) => ({ ...c })),
    captionStyle: { ...captionStyle },
  };
}

function sortTrackClipIds(clipIds: ClipId[], clips: Record<ClipId, Clip>): ClipId[] {
  return [...clipIds].sort((a, b) => {
    const ca = clips[a];
    const cb = clips[b];
    if (!ca || !cb) return 0;
    return ca.startOnTimeline - cb.startOnTimeline;
  });
}

function computeTimelineDuration(
  clips: Record<ClipId, Clip>,
  media: Record<MediaId, MediaAsset>,
  selectedMediaId: MediaId | null,
  captions: Caption[] = [],
): number {
  const clipList = Object.values(clips);
  const captionEnd = captions.reduce((max, c) => Math.max(max, c.end), 0);
  if (clipList.length > 0 || captionEnd > 0) {
    return Math.max(timelineEnd(clipList), captionEnd, MIN_TIMELINE_WITH_CLIPS_SEC);
  }
  if (selectedMediaId !== null) {
    const asset = media[selectedMediaId];
    if (asset) {
      return asset.kind === 'image' ? DEFAULT_IMAGE_DURATION_SEC : Math.max(0, asset.durationSec);
    }
  }
  return 0;
}

function isMediaCompatibleWithTrack(mediaKind: MediaKind, trackKind: Track['kind']): boolean {
  if (trackKind === 'video') {
    return mediaKind === 'video' || mediaKind === 'image';
  }
  if (trackKind === 'audio') {
    return mediaKind === 'audio';
  }
  return false;
}

function getEffectiveSourceDuration(asset: MediaAsset | undefined): number {
  if (!asset) return IMAGE_SOURCE_MAX_SEC;
  if (asset.kind === 'image') return IMAGE_SOURCE_MAX_SEC;
  return asset.durationSec > 0 ? asset.durationSec : IMAGE_SOURCE_MAX_SEC;
}

function loadElementMetadata(file: File, kind: MediaKind): Promise<MediaMetadata> {
  return new Promise((resolve, reject) => {
    const tempUrl = URL.createObjectURL(file);

    if (kind === 'image') {
      const img = new Image();
      const cleanup = () => {
        img.onload = null;
        img.onerror = null;
        img.src = '';
        URL.revokeObjectURL(tempUrl);
      };
      img.onload = () => {
        const width = img.naturalWidth || undefined;
        const height = img.naturalHeight || undefined;
        cleanup();
        resolve({ durationSec: 0, width, height });
      };
      img.onerror = () => {
        cleanup();
        reject(new Error('Failed to load image metadata'));
      };
      img.src = tempUrl;
      return;
    }

    const mediaEl = document.createElement(kind === 'video' ? 'video' : 'audio');
    mediaEl.preload = 'metadata';

    const cleanup = () => {
      mediaEl.onloadedmetadata = null;
      mediaEl.onerror = null;
      mediaEl.removeAttribute('src');
      if (typeof mediaEl.load === 'function') {
        mediaEl.load();
      }
      URL.revokeObjectURL(tempUrl);
    };

    mediaEl.onloadedmetadata = () => {
      const rawDuration = mediaEl.duration;
      const durationSec = Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : 0;
      const metadata: MediaMetadata = { durationSec };
      if (kind === 'video' && mediaEl instanceof HTMLVideoElement) {
        if (mediaEl.videoWidth > 0) metadata.width = mediaEl.videoWidth;
        if (mediaEl.videoHeight > 0) metadata.height = mediaEl.videoHeight;
      }
      cleanup();
      resolve(metadata);
    };

    mediaEl.onerror = () => {
      cleanup();
      reject(new Error('Failed to load media metadata'));
    };

    mediaEl.src = tempUrl;
  });
}

export const mediaMetadataLoader = {
  load: loadElementMetadata,
};

export interface EditorState {
  media: Record<MediaId, MediaAsset>;
  mediaOrder: MediaId[];
  importErrors: string[];
  importWarnings: string[];
  editMessages: string[];
  selectedMediaId: MediaId | null;
  playhead: number;
  isPlaying: boolean;
  zoom: number;
  timelineDuration: number;
  tracks: Track[];
  clips: Record<ClipId, Clip>;
  selectedClipId: ClipId | null;
  lastAddedClipId: ClipId | null;
  history: HistoryState<TimelineSnapshot>;
  activeTool: TimelineTool;
  snapEnabled: boolean;
  leftTab: LeftPanelTab;
  rightTab: RightPanelTab;
  monitorMode: MonitorMode;
  sourceIn: number | null;
  sourceOut: number | null;
  sequenceMarkIn: number | null;
  sequenceMarkOut: number | null;
  showLeftPanel: boolean;
  showRightPanel: boolean;
  workspace: WorkspacePreset;
  panelSizes: PanelSizes;
  markers: Marker[];
  trimMode: TrimMode;
  /** Session-only imported .cube LUTs by id; never persisted. */
  luts: Record<string, CubeLut>;
  colorBypass: boolean;
  audioMaster: MasterAudioSettings;
  captions: Caption[];
  captionStyle: CaptionStyle;
  selectedCaptionId: string | null;
  captionsEnabled: boolean;
  burnInCaptions: boolean;
  previewScale: PreviewScale;
  useProxies: boolean;
  frameStats: FrameStats;
  importFiles: (files: File[]) => Promise<void>;
  removeMedia: (id: MediaId) => void;
  clearAll: () => void;
  clearImportMessages: () => void;
  clearEditMessages: () => void;
  selectMedia: (id: MediaId | null) => void;
  setPlayhead: (sec: number) => void;
  stepPlayheadFrame: (deltaFrames: number, fps?: number) => void;
  setIsPlaying: (v: boolean) => void;
  setZoom: (z: number) => void;
  setActiveTool: (tool: TimelineTool) => void;
  setSnapEnabled: (enabled: boolean) => void;
  setLeftTab: (tab: LeftPanelTab) => void;
  setRightTab: (tab: RightPanelTab) => void;
  setMonitorMode: (mode: MonitorMode) => void;
  setWorkspace: (workspace: WorkspacePreset) => void;
  setPanelSize: (kind: PanelKind, size: number) => void;
  setShowLeftPanel: (show: boolean) => void;
  setShowRightPanel: (show: boolean) => void;
  resetWorkspaceLayout: () => void;
  setSourceIn: (sec: number | null) => void;
  setSourceOut: (sec: number | null) => void;
  clearSourceRange: () => void;
  setSequenceMarkIn: (sec: number | null) => void;
  setSequenceMarkOut: (sec: number | null) => void;
  insertSourceRange: (trackId?: TrackId) => void;
  addClipToTrack: (mediaId: MediaId, trackId: TrackId, startOnTimeline?: number) => void;
  trimClip: (id: ClipId, edge: 'left' | 'right', newValue: number) => void;
  splitClipAtPlayhead: () => void;
  splitClipAt: (id: ClipId, timeSec: number) => void;
  duplicateSelectedClip: () => void;
  deleteSelectedClip: () => void;
  rippleDeleteSelectedClip: () => void;
  moveClipTo: (id: ClipId, newStart: number) => void;
  selectClip: (id: ClipId | null) => void;
  setClipVolume: (id: ClipId, v: number) => void;
  setClipFades: (id: ClipId, fadeIn: number, fadeOut: number) => void;
  rotateSelectedClip: (direction: 'cw' | 'ccw') => void;
  flipSelectedClip: (axis: 'h' | 'v') => void;
  setTrackMuted: (trackId: TrackId, muted: boolean) => void;
  setTrackLocked: (trackId: TrackId, locked: boolean) => void;
  setTrackHidden: (trackId: TrackId, hidden: boolean) => void;
  setTrackSolo: (trackId: TrackId, solo: boolean) => void;
  setTrackAudioMix: (trackId: TrackId, patch: Partial<TrackAudioMix>) => void;
  resetTrackAudioMix: (trackId: TrackId) => void;
  setMasterAudio: (patch: Partial<MasterAudioSettings>) => void;
  resetMasterAudio: () => void;
  setTrimMode: (mode: TrimMode) => void;
  addMarkerAtPlayhead: () => void;
  removeMarkerById: (id: string) => void;
  jumpToMarker: (direction: 'next' | 'prev') => void;
  applyTrimTool: (id: ClipId, edge: 'left' | 'right' | 'body', value: number) => void;
  rippleTrimSelectedToPlayhead: (edge: 'left' | 'right') => void;
  addTextClip: (startOnTimeline?: number) => void;
  addAdjustmentClip: (startOnTimeline?: number) => void;
  createNestedSequence: () => void;
  setClipCompositing: (
    id: ClipId,
    patch: { chromaKey?: Partial<ChromaKey>; mask?: Partial<ClipMask>; blendMode?: BlendMode },
  ) => void;
  resetClipCompositing: (id: ClipId) => void;
  setClipSpeed: (id: ClipId, speed: number) => void;
  setTextProps: (id: ClipId, patch: TextClipPatch) => void;
  setTextFont: (id: ClipId, fontId: string) => void;
  setClipEffects: (id: ClipId, patch: ClipEffectsPatch) => void;
  setClipTransition: (id: ClipId, kind: TransitionKind, seconds: number) => void;
  resetClipEffects: (id: ClipId) => void;
  setColorGrade: (id: ClipId, patch: Partial<ColorGrade>, opts?: { recordHistory?: boolean }) => void;
  applyColorPresetToClip: (id: ClipId, presetId: string) => void;
  resetColorGrade: (id: ClipId) => void;
  importLutForClip: (id: ClipId, lut: CubeLut) => void;
  setColorBypass: (bypass: boolean) => void;
  toggleClipEnhancement: (
    id: ClipId,
    enhancement:
      | { kind: 'audio'; config: AudioEffectConfig }
      | { kind: 'video'; config: VideoEffectConfig },
  ) => void;
  setMotionValue: (id: ClipId, prop: KeyframeProperty, value: number) => void;
  toggleKeyframeAtPlayhead: (id: ClipId, prop: KeyframeProperty) => void;
  removeKeyframeAt: (id: ClipId, prop: KeyframeProperty, time: number) => void;
  moveKeyframeAt: (id: ClipId, prop: KeyframeProperty, from: number, to: number) => void;
  setKeyframeEasing: (id: ClipId, prop: KeyframeProperty, time: number, easing: KeyframeEasing) => void;
  jumpToKeyframe: (id: ClipId, prop: KeyframeProperty, direction: 'next' | 'prev') => void;
  setClipCrop: (id: ClipId, crop: ClipCrop) => void;
  applyPanZoom: (id: ClipId, preset: 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right') => void;
  addCaption: (text?: string, start?: number, end?: number) => void;
  updateCaption: (id: string, patch: Partial<Omit<Caption, 'id'>>) => void;
  deleteCaption: (id: string) => void;
  selectCaption: (id: string | null) => void;
  importSrt: (content: string) => number;
  setCaptionStyle: (patch: Partial<CaptionStyle>) => void;
  setCaptionsEnabled: (enabled: boolean) => void;
  setBurnInCaptions: (enabled: boolean) => void;
  setPreviewScale: (scale: PreviewScale) => void;
  setUseProxies: (enabled: boolean) => void;
  generateProxy: (id: MediaId) => Promise<void>;
  removeProxy: (id: MediaId) => void;
  setFrameStats: (stats: FrameStats) => void;
  undo: () => void;
  redo: () => void;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export const useEditorStore = create<EditorState>((set, get) => ({
  media: {},
  mediaOrder: [],
  importErrors: [],
  importWarnings: [],
  editMessages: [],
  selectedMediaId: null,
  playhead: 0,
  isPlaying: false,
  zoom: DEFAULT_ZOOM,
  timelineDuration: 0,
  tracks: createDefaultTracks(),
  clips: {},
  selectedClipId: null,
  lastAddedClipId: null,
  history: createHistory<TimelineSnapshot>(),
  activeTool: 'select',
  snapEnabled: true,
  leftTab: 'project',
  rightTab: 'effects',
  monitorMode: 'dual',
  sourceIn: null,
  sourceOut: null,
  sequenceMarkIn: null,
  sequenceMarkOut: null,
  showLeftPanel: true,
  showRightPanel: true,
  workspace: 'editing',
  panelSizes: { ...DEFAULT_PANEL_SIZES },
  markers: [],
  trimMode: 'normal',
  luts: {},
  colorBypass: false,
  audioMaster: defaultMasterAudio(),
  captions: [],
  captionStyle: { ...DEFAULT_CAPTION_STYLE },
  selectedCaptionId: null,
  captionsEnabled: true,
  burnInCaptions: true,
  previewScale: 1,
  useProxies: true,
  frameStats: { ...EMPTY_FRAME_STATS },

  importFiles: async (files: File[]) => {
    const errors: string[] = [];
    const warnings: string[] = [];
    const addedAssets: MediaAsset[] = [];

    for (const file of files) {
      const validation = validateMediaFile(file);
      if (!validation.ok) {
        errors.push(validation.error);
        continue;
      }

      if (validation.warning) {
        warnings.push(validation.warning);
      }

      const url = createBlobUrl(file);
      let metadata: MediaMetadata = { durationSec: 0 };
      try {
        metadata = await mediaMetadataLoader.load(file, validation.kind);
      } catch {
        warnings.push(`Could not read metadata for ${file.name}.`);
      }

      addedAssets.push({
        id: crypto.randomUUID(),
        name: file.name,
        kind: validation.kind,
        mimeType: file.type,
        sizeBytes: file.size,
        url,
        durationSec: metadata.durationSec,
        width: metadata.width,
        height: metadata.height,
      });
    }

    set((state) => {
      if (addedAssets.length === 0) {
        return {
          importErrors: errors,
          importWarnings: warnings,
        };
      }

      const nextMedia = { ...state.media };
      const nextOrder = [...state.mediaOrder];
      for (const asset of addedAssets) {
        nextMedia[asset.id] = asset;
        nextOrder.push(asset.id);
      }

      return {
        media: nextMedia,
        mediaOrder: nextOrder,
        importErrors: errors,
        importWarnings: warnings,
      };
    });

    // Session-only visuals: thumbnails + waveform peaks in memory, never stored.
    for (const asset of addedAssets) {
      void (async () => {
        try {
          const [thumbnailUrls, peaks] = await Promise.all([
            generateThumbnails(asset),
            asset.kind === 'image' ? Promise.resolve([]) : generateWaveformPeaks(asset.url),
          ]);
          if (thumbnailUrls.length === 0 && peaks.length === 0) return;
          set((state) => {
            const current = state.media[asset.id];
            if (!current) return state;
            return { media: { ...state.media, [asset.id]: { ...current, thumbnailUrls, peaks } } };
          });
        } catch { /* visuals are optional */ }
      })();
    }
  },

  removeMedia: (id: MediaId) => {
    const state = get();
    const asset = state.media[id];
    if (!asset) {
      return;
    }

    const removedClipIds = new Set(
      Object.values(state.clips)
        .filter((clip) => clip.mediaId === id)
        .map((clip) => clip.id),
    );

    revokeBlobUrl(asset.url);
    if (asset.proxyUrl) revokeBlobUrl(asset.proxyUrl);

    set((curr) => {
      const nextMedia = { ...curr.media };
      delete nextMedia[id];

      let nextHistory = curr.history;
      let nextTracks = curr.tracks;
      let nextClips = curr.clips;
      let nextSelectedClipId = curr.selectedClipId;
      let nextEditMessages = curr.editMessages;

      if (removedClipIds.size > 0) {
        nextHistory = push(curr.history, cloneSnapshot(curr.tracks, curr.clips, curr.audioMaster, curr.captions, curr.captionStyle));
        nextClips = { ...curr.clips };
        for (const clipId of removedClipIds) {
          delete nextClips[clipId];
        }
        nextTracks = curr.tracks.map((track) => ({
          ...track,
          clipIds: track.clipIds.filter((cid) => !removedClipIds.has(cid)),
        }));
        if (nextSelectedClipId && removedClipIds.has(nextSelectedClipId)) {
          nextSelectedClipId = null;
        }
        nextEditMessages = [`Removed ${asset.name} and its clips from the timeline.`];
      }

      const wasSelectedMedia = curr.selectedMediaId === id;
      const nextSelectedMediaId = wasSelectedMedia ? null : curr.selectedMediaId;
      const nextTimelineDuration = computeTimelineDuration(
        nextClips,
        nextMedia,
        nextSelectedMediaId,
      );

      return {
        media: nextMedia,
        mediaOrder: curr.mediaOrder.filter((itemId) => itemId !== id),
        tracks: nextTracks,
        clips: nextClips,
        history: nextHistory,
        selectedClipId: nextSelectedClipId,
        lastAddedClipId: null,
        editMessages: nextEditMessages,
        selectedMediaId: nextSelectedMediaId,
        isPlaying: wasSelectedMedia ? false : curr.isPlaying,
        timelineDuration: nextTimelineDuration,
        playhead: wasSelectedMedia ? 0 : clamp(curr.playhead, 0, nextTimelineDuration),
      };
    });
  },

  clearAll: () => {
    revokeAllBlobUrls();
    set({
      media: {},
      mediaOrder: [],
      importErrors: [],
      importWarnings: [],
      editMessages: [],
      selectedMediaId: null,
      playhead: 0,
      isPlaying: false,
      zoom: DEFAULT_ZOOM,
      timelineDuration: 0,
      tracks: createDefaultTracks(),
      clips: {},
      selectedClipId: null,
      lastAddedClipId: null,
      history: createHistory<TimelineSnapshot>(),
      sourceIn: null,
      sourceOut: null,
      sequenceMarkIn: null,
      sequenceMarkOut: null,
      markers: [],
      luts: {},
      colorBypass: false,
      audioMaster: defaultMasterAudio(),
      captions: [],
      captionStyle: { ...DEFAULT_CAPTION_STYLE },
      selectedCaptionId: null,
      captionsEnabled: true,
      burnInCaptions: true,
      previewScale: 1,
      useProxies: true,
      frameStats: { ...EMPTY_FRAME_STATS },
    });
  },

  clearImportMessages: () => {
    set({
      importErrors: [],
      importWarnings: [],
    });
  },

  clearEditMessages: () => {
    set({
      editMessages: [],
    });
  },

  selectMedia: (id: MediaId | null) => {
    const state = get();
    if (id === null || !state.media[id]) {
      const nextTimelineDuration = computeTimelineDuration(state.clips, state.media, null);
      set({
        selectedMediaId: null,
        lastAddedClipId: null,
        playhead: 0,
        isPlaying: false,
        timelineDuration: nextTimelineDuration,
      });
      return;
    }

    const nextTimelineDuration = computeTimelineDuration(state.clips, state.media, id);
    set({
      selectedMediaId: id,
      lastAddedClipId: null,
      playhead: 0,
      isPlaying: false,
      sourceIn: null,
      sourceOut: null,
      timelineDuration: nextTimelineDuration,
    });
  },

  setPlayhead: (sec: number) => {
    set((state) => ({
      playhead: clamp(sec, 0, state.timelineDuration),
    }));
  },

  stepPlayheadFrame: (deltaFrames: number, fps = 30) => {
    const safeFps = Number.isFinite(fps) && fps > 0 ? fps : 30;
    set((state) => ({
      isPlaying: false,
      playhead: clamp(state.playhead + deltaFrames / safeFps, 0, state.timelineDuration),
    }));
  },

  setIsPlaying: (v: boolean) => {
    set({ isPlaying: v });
  },

  setZoom: (z: number) => {
    set({ zoom: clamp(z, MIN_ZOOM, MAX_ZOOM) });
  },

  setActiveTool: (tool: TimelineTool) => {
    set({ activeTool: tool });
  },

  setSnapEnabled: (enabled: boolean) => {
    set({ snapEnabled: enabled });
  },

  setLeftTab: (tab: LeftPanelTab) => {
    set({ leftTab: tab, showLeftPanel: true });
  },

  setRightTab: (tab: RightPanelTab) => {
    set({ rightTab: tab, showRightPanel: true });
  },

  setMonitorMode: (mode: MonitorMode) => {
    set({ monitorMode: mode });
  },

  setShowLeftPanel: (show: boolean) => {
    set({ showLeftPanel: show });
  },

  setShowRightPanel: (show: boolean) => {
    set({ showRightPanel: show });
  },

  setWorkspace: (workspace: WorkspacePreset) => {
    const preset = WORKSPACE_PRESETS[workspace];
    set({
      workspace,
      panelSizes: {
        leftWidth: preset.leftWidth,
        rightWidth: preset.rightWidth,
        timelineHeight: preset.timelineHeight,
      },
      showLeftPanel: preset.showLeftPanel,
      showRightPanel: preset.showRightPanel,
      monitorMode: preset.monitorMode,
      leftTab: preset.leftTab,
      rightTab: preset.rightTab,
    });
  },

  setPanelSize: (kind: PanelKind, size: number) => {
    set((state) => ({ panelSizes: withPanelSize(state.panelSizes, kind, size) }));
  },

  resetWorkspaceLayout: () => {
    const preset = WORKSPACE_PRESETS.editing;
    set({
      workspace: 'editing',
      panelSizes: { ...DEFAULT_PANEL_SIZES },
      leftTab: preset.leftTab,
      rightTab: preset.rightTab,
      monitorMode: preset.monitorMode,
      showLeftPanel: preset.showLeftPanel,
      showRightPanel: preset.showRightPanel,
      activeTool: 'select',
      snapEnabled: true,
    });
  },

  setSourceIn: (sec: number | null) => {
    const state = get();
    if (sec === null) {
      set({ sourceIn: null });
      return;
    }
    const asset = state.selectedMediaId ? state.media[state.selectedMediaId] : undefined;
    const maxSec = getEffectiveSourceDuration(asset);
    const clamped = clamp(sec, 0, maxSec);
    if (state.sourceOut !== null && clamped >= state.sourceOut) {
      set({ sourceIn: clamped, sourceOut: null });
      return;
    }
    set({ sourceIn: clamped });
  },

  setSourceOut: (sec: number | null) => {
    const state = get();
    if (sec === null) {
      set({ sourceOut: null });
      return;
    }
    const asset = state.selectedMediaId ? state.media[state.selectedMediaId] : undefined;
    const maxSec = getEffectiveSourceDuration(asset);
    const clamped = clamp(sec, 0, maxSec);
    const minOut = (state.sourceIn ?? 0) + MIN_CLIP_SEC;
    if (clamped < minOut) {
      set({ editMessages: ['Source Out must be after Source In.'] });
      return;
    }
    set({ sourceOut: clamped, editMessages: [] });
  },

  clearSourceRange: () => {
    set({ sourceIn: null, sourceOut: null });
  },

  setSequenceMarkIn: (sec: number | null) => {
    if (sec === null) {
      set({ sequenceMarkIn: null });
      return;
    }
    const state = get();
    const clamped = clamp(sec, 0, state.timelineDuration);
    if (state.sequenceMarkOut !== null && clamped >= state.sequenceMarkOut) {
      set({ sequenceMarkIn: clamped, sequenceMarkOut: null });
      return;
    }
    set({ sequenceMarkIn: clamped });
  },

  setSequenceMarkOut: (sec: number | null) => {
    if (sec === null) {
      set({ sequenceMarkOut: null });
      return;
    }
    const state = get();
    const clamped = clamp(sec, 0, state.timelineDuration);
    if (state.sequenceMarkIn !== null && clamped <= state.sequenceMarkIn) {
      set({ editMessages: ['Sequence Out must be after Sequence In.'] });
      return;
    }
    set({ sequenceMarkOut: clamped, editMessages: [] });
  },

  insertSourceRange: (trackId?: TrackId) => {
    const state = get();
    const asset = state.selectedMediaId ? state.media[state.selectedMediaId] : undefined;
    if (!asset) {
      set({ editMessages: ['Select a media asset in the Source Monitor first.'] });
      return;
    }
    const targetKind = asset.kind === 'audio' ? 'audio' : 'video';
    const track =
      (trackId ? state.tracks.find((t) => t.id === trackId) : undefined) ??
      state.tracks.find((t) => t.kind === targetKind && !t.locked);
    if (!track) {
      set({ editMessages: [`No unlocked ${targetKind} track available.`] });
      return;
    }
    if (track.locked) {
      set({ editMessages: [`${track.name} is locked.`] });
      return;
    }

    const defaultOut =
      asset.kind === 'image'
        ? DEFAULT_IMAGE_CLIP_SEC
        : asset.durationSec > MIN_CLIP_SEC
          ? asset.durationSec
          : DEFAULT_IMAGE_CLIP_SEC;
    const inPt = asset.kind === 'image' ? 0 : Math.max(0, state.sourceIn ?? 0);
    const maxOut = asset.kind === 'image' ? DEFAULT_IMAGE_CLIP_SEC : getEffectiveSourceDuration(asset);
    const rawOut = asset.kind === 'image' ? defaultOut : (state.sourceOut ?? defaultOut);
    const outPt = Math.min(maxOut, Math.max(inPt + MIN_CLIP_SEC, rawOut));

    let trackMaxEnd = 0;
    for (const cid of track.clipIds) {
      const existing = state.clips[cid];
      if (existing) {
        trackMaxEnd = Math.max(trackMaxEnd, clipEnd(existing));
      }
    }
    const startAt = state.playhead > 0 ? state.playhead : trackMaxEnd;

    let candidate: Clip = {
      id: crypto.randomUUID(),
      mediaId: asset.id,
      trackId: track.id,
      startOnTimeline: Math.max(0, startAt),
      inPoint: inPt,
      outPoint: outPt,
    };

    const allClips = Object.values(state.clips);
    let overlap = findOverlap(allClips, candidate);
    let lastOverlap = overlap;
    while (overlap) {
      lastOverlap = overlap;
      candidate = moveClip(candidate, clipEnd(overlap));
      overlap = findOverlap(allClips, candidate);
    }

    const placementMessages = lastOverlap
      ? [
          `${asset.name} was placed after ${state.media[lastOverlap.mediaId]?.name ?? 'existing clip'} on ${track.name}.`,
        ]
      : [];

    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    const nextClips = { ...state.clips, [candidate.id]: candidate };
    const nextTracks = state.tracks.map((t) =>
      t.id === track.id
        ? { ...t, clipIds: sortTrackClipIds([...t.clipIds, candidate.id], nextClips) }
        : t,
    );
    const nextTimelineDuration = computeTimelineDuration(
      nextClips,
      state.media,
      state.selectedMediaId,
    );

    set({
      tracks: nextTracks,
      clips: nextClips,
      selectedClipId: candidate.id,
      lastAddedClipId: candidate.id,
      history: nextHistory,
      timelineDuration: nextTimelineDuration,
      editMessages: placementMessages,
    });
  },

  addClipToTrack: (mediaId: MediaId, trackId: TrackId, startOnTimeline?: number) => {
    const state = get();
    const asset = state.media[mediaId];
    const track = state.tracks.find((t) => t.id === trackId);
    if (!asset || !track) {
      set({ editMessages: ['Media or target track not found.'] });
      return;
    }

    if (!isMediaCompatibleWithTrack(asset.kind, track.kind)) {
      set({
        editMessages: [`Cannot place ${asset.kind} media on a ${track.kind} track.`],
      });
      return;
    }

    const outPoint =
      asset.kind === 'image'
        ? DEFAULT_IMAGE_CLIP_SEC
        : asset.durationSec > MIN_CLIP_SEC
          ? asset.durationSec
          : DEFAULT_IMAGE_CLIP_SEC;

    let initialStart = startOnTimeline;
    if (initialStart === undefined) {
      let trackMaxEnd = 0;
      for (const cid of track.clipIds) {
        const existing = state.clips[cid];
        if (existing) {
          trackMaxEnd = Math.max(trackMaxEnd, clipEnd(existing));
        }
      }
      initialStart = trackMaxEnd;
    }

    let candidate: Clip = {
      id: crypto.randomUUID(),
      mediaId,
      trackId,
      startOnTimeline: Math.max(0, initialStart),
      inPoint: 0,
      outPoint,
    };

    const allClips = Object.values(state.clips);
    let overlap = findOverlap(allClips, candidate);
    let lastOverlap = overlap;
    while (overlap) {
      lastOverlap = overlap;
      candidate = moveClip(candidate, clipEnd(overlap));
      overlap = findOverlap(allClips, candidate);
    }

    const placementMessages = lastOverlap
      ? [
          `${asset.name} was placed after ${state.media[lastOverlap.mediaId]?.name ?? 'existing clip'} on ${track.name}.`,
        ]
      : [];

    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    const nextClips = { ...state.clips, [candidate.id]: candidate };
    const nextTracks = state.tracks.map((t) =>
      t.id === trackId
        ? { ...t, clipIds: sortTrackClipIds([...t.clipIds, candidate.id], nextClips) }
        : t,
    );
    const nextTimelineDuration = computeTimelineDuration(
      nextClips,
      state.media,
      state.selectedMediaId,
    );

    set({
      tracks: nextTracks,
      clips: nextClips,
      lastAddedClipId: candidate.id,
      history: nextHistory,
      timelineDuration: nextTimelineDuration,
      editMessages: placementMessages,
    });
  },

  trimClip: (id: ClipId, edge: 'left' | 'right', newValue: number) => {
    const state = get();
    const clip = state.clips[id];
    if (!clip) return;
    const track = state.tracks.find((t) => t.id === clip.trackId);
    if (track?.locked) {
      set({ editMessages: [`${track.name} is locked.`], lastAddedClipId: null });
      return;
    }

    const sourceDuration = getEffectiveSourceDuration(state.media[clip.mediaId]);
    const trimmed =
      edge === 'left'
        ? trimLeft(clip, newValue, sourceDuration)
        : trimRight(clip, newValue, sourceDuration);

    if (
      trimmed.startOnTimeline === clip.startOnTimeline &&
      trimmed.inPoint === clip.inPoint &&
      trimmed.outPoint === clip.outPoint
    ) {
      return;
    }

    const overlap = findOverlap(Object.values(state.clips), trimmed, id);
    if (overlap) {
      set({ editMessages: ['Trimmed clip cannot overlap another clip on the same track.'] });
      return;
    }

    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    const nextClips = { ...state.clips, [id]: trimmed };
    const nextTracks = state.tracks.map((t) =>
      t.id === clip.trackId ? { ...t, clipIds: sortTrackClipIds(t.clipIds, nextClips) } : t,
    );
    const nextTimelineDuration = computeTimelineDuration(
      nextClips,
      state.media,
      state.selectedMediaId,
    );

    set({
      tracks: nextTracks,
      clips: nextClips,
      lastAddedClipId: null,
      history: nextHistory,
      timelineDuration: nextTimelineDuration,
      playhead: clamp(state.playhead, 0, nextTimelineDuration),
      editMessages: [],
    });
  },

  splitClipAtPlayhead: () => {
    const state = get();
    const selectedId = state.selectedClipId;
    if (!selectedId) {
      set({ editMessages: ['Select a clip to split.'] });
      return;
    }
    const clip = state.clips[selectedId];
    if (!clip) return;
    const track = state.tracks.find((t) => t.id === clip.trackId);
    if (track?.locked) {
      set({ editMessages: [`${track.name} is locked.`], lastAddedClipId: null });
      return;
    }

    const splitResult = splitAt(clip, state.playhead, crypto.randomUUID());
    if (!splitResult) {
      set({ editMessages: ['Playhead must be inside the selected clip to split.'] });
      return;
    }

    const [left, right] = splitResult;
    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    const nextClips = {
      ...state.clips,
      [left.id]: left,
      [right.id]: right,
    };
    const nextTracks = state.tracks.map((t) =>
      t.id === clip.trackId
        ? { ...t, clipIds: sortTrackClipIds([...t.clipIds, right.id], nextClips) }
        : t,
    );

    set({
      tracks: nextTracks,
      clips: nextClips,
      lastAddedClipId: null,
      history: nextHistory,
      editMessages: [],
    });
  },

  splitClipAt: (id: ClipId, timeSec: number) => {
    const state = get();
    const clip = state.clips[id];
    if (!clip) return;
    const track = state.tracks.find((t) => t.id === clip.trackId);
    if (track?.locked) {
      set({ editMessages: [`${track.name} is locked.`], lastAddedClipId: null });
      return;
    }

    const splitResult = splitAt(clip, timeSec, crypto.randomUUID());
    if (!splitResult) {
      set({ editMessages: ['Click inside a clip to split it with the Razor tool.'] });
      return;
    }

    const [left, right] = splitResult;
    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    const nextClips = {
      ...state.clips,
      [left.id]: left,
      [right.id]: right,
    };
    const nextTracks = state.tracks.map((t) =>
      t.id === clip.trackId
        ? { ...t, clipIds: sortTrackClipIds([...t.clipIds, right.id], nextClips) }
        : t,
    );

    set({
      tracks: nextTracks,
      clips: nextClips,
      selectedClipId: right.id,
      lastAddedClipId: null,
      history: nextHistory,
      editMessages: [],
    });
  },

  duplicateSelectedClip: () => {
    const state = get();
    const selectedId = state.selectedClipId;
    if (!selectedId) {
      set({ editMessages: ['Select a clip to duplicate.'] });
      return;
    }
    const clip = state.clips[selectedId];
    if (!clip) return;
    const track = state.tracks.find((t) => t.id === clip.trackId);
    if (!track) return;
    if (track.locked) {
      set({ editMessages: [`${track.name} is locked.`], lastAddedClipId: null });
      return;
    }

    let copy: Clip = {
      ...clip,
      id: crypto.randomUUID(),
      startOnTimeline: clipEnd(clip),
    };

    const allClips = Object.values(state.clips);
    let overlap = findOverlap(allClips, copy);
    while (overlap) {
      copy = moveClip(copy, clipEnd(overlap));
      overlap = findOverlap(allClips, copy);
    }

    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    const nextClips = { ...state.clips, [copy.id]: copy };
    const nextTracks = state.tracks.map((t) =>
      t.id === track.id
        ? { ...t, clipIds: sortTrackClipIds([...t.clipIds, copy.id], nextClips) }
        : t,
    );
    const nextTimelineDuration = computeTimelineDuration(
      nextClips,
      state.media,
      state.selectedMediaId,
    );

    set({
      tracks: nextTracks,
      clips: nextClips,
      selectedClipId: copy.id,
      lastAddedClipId: copy.id,
      history: nextHistory,
      timelineDuration: nextTimelineDuration,
      editMessages: [],
    });
  },

  deleteSelectedClip: () => {
    const state = get();
    const selectedId = state.selectedClipId;
    if (!selectedId) return;
    const clip = state.clips[selectedId];
    if (!clip) return;
    const track = state.tracks.find((t) => t.id === clip.trackId);
    if (track?.locked) {
      set({ editMessages: [`${track.name} is locked.`], lastAddedClipId: null });
      return;
    }

    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    const nextClips = { ...state.clips };
    delete nextClips[selectedId];
    const nextTracks = state.tracks.map((t) =>
      t.id === clip.trackId ? { ...t, clipIds: t.clipIds.filter((cid) => cid !== selectedId) } : t,
    );
    const nextTimelineDuration = computeTimelineDuration(
      nextClips,
      state.media,
      state.selectedMediaId,
    );

    set({
      tracks: nextTracks,
      clips: nextClips,
      selectedClipId: null,
      lastAddedClipId: null,
      history: nextHistory,
      timelineDuration: nextTimelineDuration,
      playhead: clamp(state.playhead, 0, nextTimelineDuration),
      editMessages: [],
    });
  },

  rippleDeleteSelectedClip: () => {
    const state = get();
    const selectedId = state.selectedClipId;
    if (!selectedId) return;
    const clip = state.clips[selectedId];
    if (!clip) return;
    const track = state.tracks.find((t) => t.id === clip.trackId);
    if (!track) return;
    if (track.locked) {
      set({ editMessages: [`${track.name} is locked.`], lastAddedClipId: null });
      return;
    }

    const gapDuration = clipTimelineDuration(clip);
    const removedStart = clip.startOnTimeline;

    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    const nextClips: Record<ClipId, Clip> = { ...state.clips };
    delete nextClips[selectedId];

    for (const cid of track.clipIds) {
      if (cid === selectedId) continue;
      const other = nextClips[cid];
      if (other && other.startOnTimeline > removedStart) {
        nextClips[cid] = moveClip(other, Math.max(0, other.startOnTimeline - gapDuration));
      }
    }

    const nextTracks = state.tracks.map((t) =>
      t.id === clip.trackId
        ? {
            ...t,
            clipIds: sortTrackClipIds(
              t.clipIds.filter((cid) => cid !== selectedId),
              nextClips,
            ),
          }
        : t,
    );
    const nextTimelineDuration = computeTimelineDuration(
      nextClips,
      state.media,
      state.selectedMediaId,
    );

    set({
      tracks: nextTracks,
      clips: nextClips,
      selectedClipId: null,
      lastAddedClipId: null,
      history: nextHistory,
      timelineDuration: nextTimelineDuration,
      playhead: clamp(state.playhead, 0, nextTimelineDuration),
      editMessages: [],
    });
  },

  moveClipTo: (id: ClipId, newStart: number) => {
    const state = get();
    const clip = state.clips[id];
    if (!clip) return;
    const track = state.tracks.find((t) => t.id === clip.trackId);
    if (track?.locked) {
      set({ editMessages: [`${track.name} is locked.`], lastAddedClipId: null });
      return;
    }

    const moved = moveClip(clip, newStart);
    if (moved.startOnTimeline === clip.startOnTimeline) {
      return;
    }

    const overlap = findOverlap(Object.values(state.clips), moved, id);
    if (overlap) {
      set({ editMessages: ['Cannot move clip onto an existing clip on the same track.'] });
      return;
    }

    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    const nextClips = { ...state.clips, [id]: moved };
    const nextTracks = state.tracks.map((t) =>
      t.id === clip.trackId ? { ...t, clipIds: sortTrackClipIds(t.clipIds, nextClips) } : t,
    );
    const nextTimelineDuration = computeTimelineDuration(
      nextClips,
      state.media,
      state.selectedMediaId,
    );

    set({
      tracks: nextTracks,
      clips: nextClips,
      lastAddedClipId: null,
      history: nextHistory,
      timelineDuration: nextTimelineDuration,
      playhead: clamp(state.playhead, 0, nextTimelineDuration),
      editMessages: [],
    });
  },

  selectClip: (id: ClipId | null) => {
    set({ selectedClipId: id, lastAddedClipId: null });
  },

  setClipVolume: (id: ClipId, v: number) => {
    const state = get();
    const clip = state.clips[id];
    if (!clip) return;
    const updated = setVolume(clip, v);
    if ((clip.volume ?? 1) === updated.volume) return;
    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    set({
      clips: { ...state.clips, [id]: updated },
      history: nextHistory,
      lastAddedClipId: null,
      editMessages: [],
    });
  },

  setClipFades: (id: ClipId, fadeIn: number, fadeOut: number) => {
    const state = get();
    const clip = state.clips[id];
    if (!clip) return;
    const updated = setFades(clip, fadeIn, fadeOut, clipTimelineDuration(clip));
    if (
      (clip.fadeInSec ?? 0) === updated.fadeInSec &&
      (clip.fadeOutSec ?? 0) === updated.fadeOutSec
    ) {
      return;
    }
    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    set({
      clips: { ...state.clips, [id]: updated },
      history: nextHistory,
      lastAddedClipId: null,
      editMessages: [],
    });
  },

  rotateSelectedClip: (direction: 'cw' | 'ccw') => {
    const state = get();
    if (!state.selectedClipId) return;
    const clip = state.clips[state.selectedClipId];
    if (!clip) return;
    const updated = rotateClip(clip, direction);
    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    set({
      clips: { ...state.clips, [clip.id]: updated },
      history: nextHistory,
      lastAddedClipId: null,
      editMessages: [],
    });
  },

  flipSelectedClip: (axis: 'h' | 'v') => {
    const state = get();
    if (!state.selectedClipId) return;
    const clip = state.clips[state.selectedClipId];
    if (!clip) return;
    const updated = toggleFlip(clip, axis);
    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    set({
      clips: { ...state.clips, [clip.id]: updated },
      history: nextHistory,
      lastAddedClipId: null,
      editMessages: [],
    });
  },

  setTrackMuted: (trackId: TrackId, muted: boolean) => {
    const state = get();
    const track = state.tracks.find((t) => t.id === trackId);
    if (!track || track.muted === muted) return;
    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    set({
      tracks: state.tracks.map((t) => (t.id === trackId ? { ...t, muted } : t)),
      history: nextHistory,
      lastAddedClipId: null,
      editMessages: [],
    });
  },

  setTrackLocked: (trackId: TrackId, locked: boolean) => {
    const state = get();
    const track = state.tracks.find((t) => t.id === trackId);
    if (!track || track.locked === locked) return;
    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    set({
      tracks: state.tracks.map((t) => (t.id === trackId ? { ...t, locked } : t)),
      history: nextHistory,
      lastAddedClipId: null,
      editMessages: [],
    });
  },

  setTrackHidden: (trackId: TrackId, hidden: boolean) => {
    const state = get();
    const track = state.tracks.find((t) => t.id === trackId);
    if (!track || Boolean(track.hidden) === hidden) return;
    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    set({
      tracks: state.tracks.map((t) => (t.id === trackId ? { ...t, hidden } : t)),
      history: nextHistory,
      lastAddedClipId: null,
      editMessages: [],
    });
  },

  setTrackSolo: (trackId: TrackId, solo: boolean) => {
    const state = get();
    const track = state.tracks.find((t) => t.id === trackId);
    if (!track || Boolean(track.solo) === solo) return;
    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    set({
      tracks: state.tracks.map((t) => (t.id === trackId ? { ...t, solo } : t)),
      history: nextHistory, lastAddedClipId: null, editMessages: [],
    });
  },

  setTrackAudioMix: (trackId, patch) => {
    const state = get();
    const track = state.tracks.find((t) => t.id === trackId);
    if (!track || track.kind === 'text') return;
    const nextMix = normalizeTrackAudioMix({ ...trackMixFor(track), ...patch });
    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    set({
      tracks: state.tracks.map((t) => (t.id === trackId ? { ...t, audioMix: nextMix } : t)),
      history: nextHistory,
      lastAddedClipId: null,
      editMessages: [],
    });
  },

  resetTrackAudioMix: (trackId) => {
    const state = get();
    const track = state.tracks.find((t) => t.id === trackId);
    if (!track || !track.audioMix) return;
    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    set({
      tracks: state.tracks.map((t) => {
        if (t.id !== trackId) return t;
        const next = { ...t };
        delete next.audioMix;
        return next;
      }),
      history: nextHistory,
      lastAddedClipId: null,
      editMessages: [],
    });
  },

  setMasterAudio: (patch) => {
    const state = get();
    const nextMaster = normalizeMasterAudio({ ...state.audioMaster, ...patch });
    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    set({ audioMaster: nextMaster, history: nextHistory, lastAddedClipId: null, editMessages: [] });
  },

  resetMasterAudio: () => {
    const state = get();
    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    set({ audioMaster: defaultMasterAudio(), history: nextHistory, lastAddedClipId: null, editMessages: [] });
  },

  setTrimMode: (mode: TrimMode) => set({ trimMode: mode }),

  addMarkerAtPlayhead: () => {
    const state = get();
    const marker = { id: crypto.randomUUID(), time: state.playhead, label: `Marker ${state.markers.length + 1}` };
    set({ markers: addMarker(state.markers, marker) });
  },

  removeMarkerById: (id: string) => set((state) => ({ markers: removeMarker(state.markers, id) })),

  jumpToMarker: (direction: 'next' | 'prev') => {
    const state = get();
    const target = direction === 'next' ? nextMarker(state.markers, state.playhead) : prevMarker(state.markers, state.playhead);
    if (target) set({ playhead: clamp(target.time, 0, state.timelineDuration), isPlaying: false });
  },

  applyTrimTool: (id: ClipId, edge: 'left' | 'right' | 'body', value: number) => {
    const state = get();
    const clip = state.clips[id];
    if (!clip) return;
    const track = state.tracks.find((t) => t.id === clip.trackId);
    if (track?.locked) { set({ editMessages: [`${track.name} is locked.`] }); return; }
    const sourceDurations: Record<ClipId, number> = {};
    for (const c of Object.values(state.clips)) sourceDurations[c.id] = getEffectiveSourceDuration(state.media[c.mediaId]);
    let nextClips: Record<ClipId, Clip> | null = null;
    if (state.trimMode === 'ripple' && edge !== 'body') {
      nextClips = rippleTrim(state.clips, track?.clipIds ?? [], id, edge, value, sourceDurations[id]);
    } else if (state.trimMode === 'roll' && edge !== 'body') {
      nextClips = rollEdit(state.clips, track?.clipIds ?? [], id, edge, value, sourceDurations);
    } else if (state.trimMode === 'slip' && edge === 'body') {
      const slipped = slipClip(clip, value, sourceDurations[id]);
      if (slipped) nextClips = { ...state.clips, [id]: slipped };
    } else if (state.trimMode === 'slide' && edge === 'body') {
      nextClips = slideClip(state.clips, track?.clipIds ?? [], id, value, sourceDurations);
    }
    if (!nextClips) { set({ editMessages: ['That trim is not possible here (source limits or no adjacent clip).'] }); return; }
    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    const nextTracks = state.tracks.map((t) => t.id === clip.trackId ? { ...t, clipIds: sortTrackClipIds(t.clipIds, nextClips!) } : t);
    const nextTimelineDuration = computeTimelineDuration(nextClips, state.media, state.selectedMediaId);
    set({ clips: nextClips, tracks: nextTracks, history: nextHistory, timelineDuration: nextTimelineDuration,
      playhead: clamp(state.playhead, 0, nextTimelineDuration), lastAddedClipId: null, editMessages: [] });
  },

  rippleTrimSelectedToPlayhead: (edge: 'left' | 'right') => {
    const state = get();
    if (!state.selectedClipId) return;
    const prevMode = state.trimMode;
    set({ trimMode: 'ripple' });
    get().applyTrimTool(state.selectedClipId, edge, state.playhead);
    set({ trimMode: prevMode });
  },

  addTextClip: (startOnTimeline?: number) => {
    const state = get();
    const track =
      state.tracks.find((t) => t.id === 'text-1') ?? state.tracks.find((t) => t.kind === 'text');
    if (!track) return;
    if (track.locked) {
      set({ editMessages: [`${track.name} is locked.`], lastAddedClipId: null });
      return;
    }

    const start = Math.max(0, startOnTimeline ?? state.playhead);
    let candidate: Clip = {
      id: crypto.randomUUID(),
      mediaId: '',
      trackId: track.id,
      startOnTimeline: start,
      inPoint: 0,
      outPoint: 3,
      text: 'Your text',
      fontSizePct: 6,
      color: '#ffffff',
      xPct: 50,
      yPct: 85,
      fadeInSec: 0.3,
      fadeOutSec: 0.3,
      fontId: DEFAULT_FONT_ID,
    };

    const allClips = Object.values(state.clips);
    let overlap = findOverlap(allClips, candidate);
    let lastOverlap = overlap;
    while (overlap) {
      lastOverlap = overlap;
      candidate = moveClip(candidate, clipEnd(overlap));
      overlap = findOverlap(allClips, candidate);
    }

    const placementMessages = lastOverlap
      ? [`Text clip was placed after ${lastOverlap.text ?? 'existing clip'} on ${track.name}.`]
      : [];

    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    const nextClips = { ...state.clips, [candidate.id]: candidate };
    const nextTracks = state.tracks.map((t) =>
      t.id === track.id
        ? { ...t, clipIds: sortTrackClipIds([...t.clipIds, candidate.id], nextClips) }
        : t,
    );
    const nextTimelineDuration = computeTimelineDuration(
      nextClips,
      state.media,
      state.selectedMediaId,
    );

    set({
      tracks: nextTracks,
      clips: nextClips,
      selectedClipId: candidate.id,
      lastAddedClipId: null,
      history: nextHistory,
      timelineDuration: nextTimelineDuration,
      editMessages: placementMessages,
    });
  },


  addAdjustmentClip: (startOnTimeline?: number) => {
    const state = get();
    const track = state.tracks.find((t) => t.kind === 'adjustment');
    if (!track) return;
    if (track.locked) {
      set({ editMessages: [`${track.name} is locked.`], lastAddedClipId: null });
      return;
    }
    let candidate: Clip = {
      id: crypto.randomUUID(),
      mediaId: '',
      trackId: track.id,
      startOnTimeline: Math.max(0, startOnTimeline ?? state.playhead),
      inPoint: 0,
      outPoint: 5,
      adjustment: true,
      brightness: 0,
      contrast: 1,
      saturation: 1,
    };
    const allClips = Object.values(state.clips);
    let overlap = findOverlap(allClips, candidate);
    while (overlap) {
      candidate = moveClip(candidate, clipEnd(overlap));
      overlap = findOverlap(allClips, candidate);
    }
    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    const nextClips = { ...state.clips, [candidate.id]: candidate };
    const nextTracks = state.tracks.map((t) =>
      t.id === track.id ? { ...t, clipIds: sortTrackClipIds([...t.clipIds, candidate.id], nextClips) } : t,
    );
    set({
      tracks: nextTracks,
      clips: nextClips,
      selectedClipId: candidate.id,
      lastAddedClipId: null,
      history: nextHistory,
      timelineDuration: computeTimelineDuration(nextClips, state.media, state.selectedMediaId),
      editMessages: ['Adjustment layer added. Use Color and Compositing controls to grade clips below it.'],
    });
  },

  createNestedSequence: () => {
    const state = get();
    const sourceClips = Object.values(state.clips).filter((clip) => !clip.nested);
    if (sourceClips.length === 0) {
      set({ editMessages: ['Add clips before creating a nested sequence.'] });
      return;
    }
    const track = state.tracks.find((t) => t.id === 'video-2') ?? state.tracks.find((t) => t.kind === 'video');
    if (!track || track.locked) {
      set({ editMessages: ['Video 2 is locked or unavailable for the nested sequence.'] });
      return;
    }
    const duration = Math.max(0.1, timelineEnd(sourceClips));
    const snapshot = cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle);
    // Snapshot only non-nested source clips to avoid recursive self-reference.
    const nestedClips: Record<ClipId, Clip> = {};
    for (const clip of Object.values(snapshot.clips)) {
      if (!clip.nested) nestedClips[clip.id] = clip;
    }
    const nestedTracks = snapshot.tracks.map((t) => ({
      ...t,
      clipIds: t.clipIds.filter((id) => nestedClips[id]),
    }));
    let candidate: Clip = {
      id: crypto.randomUUID(),
      mediaId: '',
      trackId: track.id,
      startOnTimeline: Math.max(0, state.playhead),
      inPoint: 0,
      outPoint: duration,
      nested: {
        name: `Nested Sequence ${Object.values(state.clips).filter((c) => c.nested).length + 1}`,
        duration,
        tracks: nestedTracks,
        clips: nestedClips,
      },
    };
    const allClips = Object.values(state.clips);
    let overlap = findOverlap(allClips, candidate);
    while (overlap) {
      candidate = moveClip(candidate, clipEnd(overlap));
      overlap = findOverlap(allClips, candidate);
    }
    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    const nextClips = { ...state.clips, [candidate.id]: candidate };
    const nextTracks = state.tracks.map((t) =>
      t.id === track.id ? { ...t, clipIds: sortTrackClipIds([...t.clipIds, candidate.id], nextClips) } : t,
    );
    set({
      tracks: nextTracks,
      clips: nextClips,
      selectedClipId: candidate.id,
      lastAddedClipId: null,
      history: nextHistory,
      timelineDuration: computeTimelineDuration(nextClips, state.media, state.selectedMediaId),
      editMessages: ['Nested sequence created from the current timeline snapshot. Original clips remain in place.'],
    });
  },

  setClipCompositing: (id, patch) => {
    const state = get();
    const clip = state.clips[id];
    if (!clip) return;
    const track = state.tracks.find((t) => t.id === clip.trackId);
    if (track?.locked) {
      set({ editMessages: [`${track.name} is locked.`], lastAddedClipId: null });
      return;
    }
    const updated: Clip = {
      ...clip,
      chromaKey: patch.chromaKey
        ? normalizeChromaKey({ ...normalizeChromaKey(clip.chromaKey), ...patch.chromaKey })
        : clip.chromaKey,
      mask: patch.mask
        ? normalizeClipMask({ ...normalizeClipMask(clip.mask), ...patch.mask })
        : clip.mask,
      blendMode: patch.blendMode ? normalizeBlendMode(patch.blendMode) : clip.blendMode,
    };
    if (JSON.stringify(updated) === JSON.stringify(clip)) return;
    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    set({
      clips: { ...state.clips, [id]: updated },
      history: nextHistory,
      lastAddedClipId: null,
      editMessages: [],
    });
  },

  resetClipCompositing: (id) => {
    const state = get();
    const clip = state.clips[id];
    if (!clip) return;
    const updated = { ...clip };
    delete updated.chromaKey;
    delete updated.mask;
    delete updated.blendMode;
    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    set({
      clips: { ...state.clips, [id]: updated },
      history: nextHistory,
      lastAddedClipId: null,
      editMessages: [],
    });
  },

  setClipSpeed: (id: ClipId, speed: number) => {
    const state = get();
    const clip = state.clips[id];
    if (!clip) return;
    const track = state.tracks.find((t) => t.id === clip.trackId);
    if (track?.locked) {
      set({ editMessages: [`${track.name} is locked.`], lastAddedClipId: null });
      return;
    }

    const asset = clip.mediaId ? state.media[clip.mediaId] : undefined;
    if (track?.kind === 'text' || clip.mediaId === '' || asset?.kind === 'image') {
      set({
        editMessages: ['Speed is only supported for video and audio clips.'],
        lastAddedClipId: null,
      });
      return;
    }

    const updated = setSpeed(clip, speed);
    if ((clip.speed ?? 1) === updated.speed) {
      return;
    }

    const overlap = findOverlap(Object.values(state.clips), updated, id);
    if (overlap) {
      set({
        editMessages: ['Changing speed cannot overlap another clip on the same track.'],
        lastAddedClipId: null,
      });
      return;
    }

    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    const nextClips = { ...state.clips, [id]: updated };
    const nextTimelineDuration = computeTimelineDuration(
      nextClips,
      state.media,
      state.selectedMediaId,
    );

    set({
      clips: nextClips,
      history: nextHistory,
      timelineDuration: nextTimelineDuration,
      playhead: clamp(state.playhead, 0, nextTimelineDuration),
      lastAddedClipId: null,
      editMessages: [],
    });
  },

  setTextProps: (id: ClipId, patch: TextClipPatch) => {
    const state = get();
    const clip = state.clips[id];
    if (!clip) return;
    const track = state.tracks.find((t) => t.id === clip.trackId);
    if (track?.locked) {
      set({ editMessages: [`${track.name} is locked.`], lastAddedClipId: null });
      return;
    }
    if (track?.kind !== 'text' && clip.mediaId !== '') {
      return;
    }

    if (patch.color !== undefined && !/^#[0-9a-fA-F]{6}$/.test(patch.color)) {
      set({
        editMessages: ['Text color must be a valid hex color like #ffffff.'],
        lastAddedClipId: null,
      });
      return;
    }

    const base = withTextDefaults(clip);
    const nextText =
      patch.text !== undefined ? (patch.text.trim().length === 0 ? 'Text' : patch.text) : base.text;
    const nextFontSizePct =
      patch.fontSizePct !== undefined ? clamp(patch.fontSizePct, 2, 20) : base.fontSizePct;
    const nextColor = patch.color !== undefined ? patch.color : base.color;
    const nextXPct = patch.xPct !== undefined ? clamp(patch.xPct, 0, 100) : base.xPct;
    const nextYPct = patch.yPct !== undefined ? clamp(patch.yPct, 0, 100) : base.yPct;

    const rawFadeIn = patch.fadeInSec !== undefined ? patch.fadeInSec : base.fadeInSec;
    const rawFadeOut = patch.fadeOutSec !== undefined ? patch.fadeOutSec : base.fadeOutSec;
    const faded = setFades(clip, rawFadeIn, rawFadeOut, clipTimelineDuration(clip));

    const updated: Clip = {
      ...clip,
      text: nextText,
      fontSizePct: nextFontSizePct,
      color: nextColor,
      xPct: nextXPct,
      yPct: nextYPct,
      fadeInSec: faded.fadeInSec,
      fadeOutSec: faded.fadeOutSec,
    };

    if (
      clip.text === updated.text &&
      clip.fontSizePct === updated.fontSizePct &&
      clip.color === updated.color &&
      clip.xPct === updated.xPct &&
      clip.yPct === updated.yPct &&
      (clip.fadeInSec ?? 0) === updated.fadeInSec &&
      (clip.fadeOutSec ?? 0) === updated.fadeOutSec
    ) {
      return;
    }

    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    set({
      clips: { ...state.clips, [id]: updated },
      history: nextHistory,
      lastAddedClipId: null,
      editMessages: [],
    });
  },

  setTextFont: (id: ClipId, fontId: string) => {
    const state = get();
    const clip = state.clips[id];
    if (!clip) return;
    const track = state.tracks.find((t) => t.id === clip.trackId);
    if (track?.locked) {
      set({ editMessages: [`${track.name} is locked.`], lastAddedClipId: null });
      return;
    }
    if (track?.kind !== 'text' && clip.mediaId !== '') {
      return;
    }
    if (!FONTS.some((f) => f.id === fontId)) {
      set({ editMessages: ['Unknown font.'], lastAddedClipId: null });
      return;
    }
    if ((clip.fontId ?? DEFAULT_FONT_ID) === fontId) {
      return;
    }

    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    set({
      clips: { ...state.clips, [id]: { ...clip, fontId } },
      history: nextHistory,
      lastAddedClipId: null,
      editMessages: [],
    });
  },

  setClipEffects: (id: ClipId, patch: ClipEffectsPatch) => {
    const state = get();
    const clip = state.clips[id];
    if (!clip) return;
    const track = state.tracks.find((t) => t.id === clip.trackId);
    if (track?.locked) {
      set({ editMessages: [`${track.name} is locked.`], lastAddedClipId: null });
      return;
    }
    const asset = clip.mediaId ? state.media[clip.mediaId] : undefined;
    if (track?.kind !== 'video' || !asset || (asset.kind !== 'video' && asset.kind !== 'image')) {
      return;
    }

    const prev = withEffectDefaults(clip);
    const clamped = clampEffects({ ...prev, ...patch });
    if (
      prev.brightness === clamped.brightness &&
      prev.contrast === clamped.contrast &&
      prev.saturation === clamped.saturation &&
      prev.exposure === clamped.exposure &&
      prev.temperature === clamped.temperature &&
      prev.blurPx === clamped.blurPx &&
      prev.glow === clamped.glow
    ) {
      return;
    }

    const updated: Clip = {
      ...clip,
      brightness: clamped.brightness,
      contrast: clamped.contrast,
      saturation: clamped.saturation,
      exposure: clamped.exposure,
      temperature: clamped.temperature,
      blurPx: clamped.blurPx,
      glow: clamped.glow,
    };
    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    set({
      clips: { ...state.clips, [id]: updated },
      history: nextHistory,
      lastAddedClipId: null,
      editMessages: [],
    });
  },

  setClipTransition: (id: ClipId, kind: TransitionKind, seconds: number) => {
    const state = get();
    const clip = state.clips[id];
    if (!clip) return;
    const track = state.tracks.find((t) => t.id === clip.trackId);
    if (track?.locked) {
      set({ editMessages: [`${track.name} is locked.`], lastAddedClipId: null });
      return;
    }
    const asset = clip.mediaId ? state.media[clip.mediaId] : undefined;
    if (track?.kind !== 'video' || !asset || (asset.kind !== 'video' && asset.kind !== 'image')) {
      set({
        editMessages: ['Transitions work on video and image clips.'],
        lastAddedClipId: null,
      });
      return;
    }

    const prev = withEffectDefaults(clip);
    const maxSec = Math.min(2, clipTimelineDuration(clip) / 2);
    const rawSec = Number.isFinite(seconds) ? seconds : prev.transitionInSec;
    const clampedSec = Math.max(0, Math.min(maxSec, rawSec));
    const normalized = clampEffects({
      ...prev,
      transitionIn: kind,
      transitionInSec: clampedSec,
    });

    if (
      prev.transitionIn === normalized.transitionIn &&
      prev.transitionInSec === normalized.transitionInSec
    ) {
      return;
    }

    const updated: Clip = {
      ...clip,
      transitionIn: normalized.transitionIn,
      transitionInSec: normalized.transitionInSec,
    };
    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    set({
      clips: { ...state.clips, [id]: updated },
      history: nextHistory,
      lastAddedClipId: null,
      editMessages: [],
    });
  },

  resetClipEffects: (id: ClipId) => {
    const state = get();
    const clip = state.clips[id];
    if (!clip) return;
    const track = state.tracks.find((t) => t.id === clip.trackId);
    if (track?.locked) {
      set({ editMessages: [`${track.name} is locked.`], lastAddedClipId: null });
      return;
    }

    const prev = withEffectDefaults(clip);
    if (
      prev.brightness === 0 &&
      prev.contrast === 1 &&
      prev.saturation === 1 &&
      prev.exposure === 0 &&
      prev.temperature === 0 &&
      prev.blurPx === 0 &&
      prev.glow === 0 &&
      prev.transitionIn === 'none' &&
      prev.transitionInSec === 0
    ) {
      return;
    }

    const updated: Clip = {
      ...clip,
      brightness: 0,
      contrast: 1,
      saturation: 1,
      exposure: 0,
      temperature: 0,
      blurPx: 0,
      glow: 0,
      transitionIn: 'none',
      transitionInSec: 0,
    };
    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    set({
      clips: { ...state.clips, [id]: updated },
      history: nextHistory,
      lastAddedClipId: null,
      editMessages: [],
    });
  },

  setColorGrade: (id: ClipId, patch: Partial<ColorGrade>, opts?: { recordHistory?: boolean }) => {
    const state = get();
    const clip = state.clips[id];
    if (!clip) return;
    const track = state.tracks.find((t) => t.id === clip.trackId);
    if (track?.locked) {
      set({ editMessages: [`${track.name} is locked.`], lastAddedClipId: null });
      return;
    }
    const asset = clip.mediaId ? state.media[clip.mediaId] : undefined;
    if (track?.kind === 'adjustment' || clip.adjustment) {
      // Adjustment clips grade everything below them; no media required.
    } else if (track?.kind !== 'video' || !asset || (asset.kind !== 'video' && asset.kind !== 'image')) return;
    const current = normalizeColorGrade(clip.colorGrade);
    const merged: ColorGrade = normalizeColorGrade({
      ...current,
      ...patch,
      hsl: patch.hsl ? { ...current.hsl, ...patch.hsl } : current.hsl,
      curves: patch.curves ? { ...current.curves, ...patch.curves } : current.curves,
      presetId: patch.presetId ?? current.presetId,
    });
    if (JSON.stringify(current) === JSON.stringify(merged)) return;
    // Live slider drags record history once (first move), then update freely.
    const nextHistory = opts?.recordHistory === false
      ? state.history
      : push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    set({
      clips: { ...state.clips, [id]: { ...clip, colorGrade: merged } },
      history: nextHistory,
      lastAddedClipId: null,
      editMessages: [],
    });
  },

  applyColorPresetToClip: (id: ClipId, presetId: string) => {
    const clip = get().clips[id];
    if (!clip) return;
    get().setColorGrade(id, applyColorPreset(presetId, clip.colorGrade));
  },

  resetColorGrade: (id: ClipId) => {
    const state = get();
    const clip = state.clips[id];
    if (!clip?.colorGrade) return;
    const track = state.tracks.find((t) => t.id === clip.trackId);
    if (track?.locked) {
      set({ editMessages: [`${track.name} is locked.`], lastAddedClipId: null });
      return;
    }
    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    const updated = { ...clip };
    delete updated.colorGrade;
    set({
      clips: { ...state.clips, [id]: updated },
      history: nextHistory,
      colorBypass: false,
      lastAddedClipId: null,
      editMessages: [],
    });
  },

  importLutForClip: (id: ClipId, lut: CubeLut) => {
    const state = get();
    const clip = state.clips[id];
    if (!clip) return;
    const track = state.tracks.find((t) => t.id === clip.trackId);
    if (track?.locked) {
      set({ editMessages: [`${track.name} is locked.`], lastAddedClipId: null });
      return;
    }
    set({ luts: { ...state.luts, [lut.id]: lut } });
    get().setColorGrade(id, { lutId: lut.id, lutIntensity: clip.colorGrade?.lutIntensity ?? 1 });
  },

  setColorBypass: (bypass: boolean) => {
    set({ colorBypass: bypass });
  },

  toggleClipEnhancement: (id, enhancement) => {
    const state = get();
    const clip = state.clips[id];
    if (!clip) return;
    const track = state.tracks.find((t) => t.id === clip.trackId);
    if (track?.locked) {
      set({ editMessages: [`${track.name} is locked.`], lastAddedClipId: null });
      return;
    }
    let updated: Clip;
    if (enhancement.kind === 'audio') {
      const existing = clip.audioEffects ?? [];
      const found = existing.find((c) => c.type === enhancement.config.type);
      const audioEffects = found
        ? existing.map((c) =>
            c.type === enhancement.config.type ? { ...c, enabled: !c.enabled } : c,
          )
        : [...existing, enhancement.config];
      updated = { ...clip, audioEffects };
    } else {
      const existing = clip.videoEffects ?? [];
      const found = existing.find((c) => c.type === enhancement.config.type);
      const videoEffects = found
        ? existing.map((c) =>
            c.type === enhancement.config.type ? { ...c, enabled: !c.enabled } : c,
          )
        : [...existing, enhancement.config];
      updated = { ...clip, videoEffects };
    }
    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    set({
      clips: { ...state.clips, [id]: updated },
      history: nextHistory,
      lastAddedClipId: null,
      editMessages: [],
    });
  },


  setMotionValue: (id, prop, value) => {
    const state = get();
    const clip = state.clips[id];
    if (!clip) return;
    const track = state.tracks.find((t) => t.id === clip.trackId);
    if (track?.locked) return;
    const v = clampKeyframeValue(prop, value);
    const dur = clipTimelineDuration(clip);
    const local = Math.min(dur, Math.max(0, state.playhead - clip.startOnTimeline));
    let updated: Clip;
    if (keyframesFor(clip, prop).length > 0) {
      updated = upsertKeyframe(clip, prop, local, v);
    } else if (prop === 'volume') {
      updated = { ...clip, volume: v };
    } else {
      const tr = { ...clip.transform };
      if (prop === 'positionX') tr.xPct = v;
      if (prop === 'positionY') tr.yPct = v;
      if (prop === 'scale') tr.scale = v;
      if (prop === 'rotation') tr.rotationDeg = v;
      if (prop === 'opacity') tr.opacity = v;
      updated = { ...clip, transform: tr };
    }
    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    set({ clips: { ...state.clips, [id]: updated }, history: nextHistory, lastAddedClipId: null, editMessages: [] });
  },

  toggleKeyframeAtPlayhead: (id, prop) => {
    const state = get();
    const clip = state.clips[id];
    if (!clip) return;
    const track = state.tracks.find((t) => t.id === clip.trackId);
    if (track?.locked) return;
    const dur = clipTimelineDuration(clip);
    const local = Math.min(dur, Math.max(0, state.playhead - clip.startOnTimeline));
    const existing = keyframesFor(clip, prop).find((kf) => Math.abs(kf.time - local) <= 0.01);
    const updated = existing
      ? removeKf(clip, prop, existing.time)
      : upsertKeyframe(clip, prop, local, motionAt(clip, local)[prop]);
    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    set({ clips: { ...state.clips, [id]: updated }, history: nextHistory, lastAddedClipId: null, editMessages: [] });
  },

  removeKeyframeAt: (id, prop, time) => {
    const state = get();
    const clip = state.clips[id];
    if (!clip) return;
    const updated = removeKf(clip, prop, time);
    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    set({ clips: { ...state.clips, [id]: updated }, history: nextHistory, lastAddedClipId: null, editMessages: [] });
  },

  moveKeyframeAt: (id, prop, from, to) => {
    const state = get();
    const clip = state.clips[id];
    if (!clip) return;
    const dur = clipTimelineDuration(clip);
    const updated = moveKf(clip, prop, from, Math.min(dur, Math.max(0, to)));
    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    set({ clips: { ...state.clips, [id]: updated }, history: nextHistory, lastAddedClipId: null, editMessages: [] });
  },

  setKeyframeEasing: (id, prop, time, easing) => {
    const state = get();
    const clip = state.clips[id];
    if (!clip) return;
    const found = keyframesFor(clip, prop).find((kf) => Math.abs(kf.time - time) <= 0.01);
    if (!found) return;
    const updated = upsertKeyframe(clip, prop, found.time, found.value, easing);
    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    set({ clips: { ...state.clips, [id]: updated }, history: nextHistory, lastAddedClipId: null, editMessages: [] });
  },

  jumpToKeyframe: (id, prop, direction) => {
    const state = get();
    const clip = state.clips[id];
    if (!clip) return;
    const local = state.playhead - clip.startOnTimeline;
    const times = keyframesFor(clip, prop).map((kf) => kf.time);
    const target =
      direction === 'next'
        ? times.find((t) => t > local + 0.01)
        : [...times].reverse().find((t) => t < local - 0.01);
    if (target !== undefined) set({ playhead: clip.startOnTimeline + target });
  },

  setClipCrop: (id, crop) => {
    const state = get();
    const clip = state.clips[id];
    if (!clip) return;
    const track = state.tracks.find((t) => t.id === clip.trackId);
    if (track?.locked) return;
    const clampSide = (n: number) => Math.min(45, Math.max(0, Number.isFinite(n) ? n : 0));
    const updated: Clip = {
      ...clip,
      crop: {
        left: clampSide(crop.left),
        right: clampSide(crop.right),
        top: clampSide(crop.top),
        bottom: clampSide(crop.bottom),
      },
    };
    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    set({ clips: { ...state.clips, [id]: updated }, history: nextHistory, lastAddedClipId: null, editMessages: [] });
  },

  applyPanZoom: (id, preset) => {
    const state = get();
    const clip = state.clips[id];
    if (!clip) return;
    const dur = clipTimelineDuration(clip);
    let updated = clip;
    if (preset === 'zoom-in') {
      updated = upsertKeyframe(upsertKeyframe(updated, 'scale', 0, 1, 'ease-in-out'), 'scale', dur, 1.3);
    } else if (preset === 'zoom-out') {
      updated = upsertKeyframe(upsertKeyframe(updated, 'scale', 0, 1.3, 'ease-in-out'), 'scale', dur, 1);
    } else if (preset === 'pan-left') {
      updated = upsertKeyframe(upsertKeyframe(updated, 'scale', 0, 1.2), 'scale', dur, 1.2);
      updated = upsertKeyframe(upsertKeyframe(updated, 'positionX', 0, 6, 'ease-in-out'), 'positionX', dur, -6);
    } else {
      updated = upsertKeyframe(upsertKeyframe(updated, 'scale', 0, 1.2), 'scale', dur, 1.2);
      updated = upsertKeyframe(upsertKeyframe(updated, 'positionX', 0, -6, 'ease-in-out'), 'positionX', dur, 6);
    }
    const nextHistory = push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    set({ clips: { ...state.clips, [id]: updated }, history: nextHistory, lastAddedClipId: null, editMessages: [] });
  },


  addCaption: (text = 'New caption', start, end) => {
    const state = get();
    const caption = normalizeCaption({
      id: crypto.randomUUID(),
      start: start ?? state.playhead,
      end: end ?? (start ?? state.playhead) + 2.5,
      text,
    });
    const captions = sortCaptions([...state.captions, caption]);
    set({
      captions,
      selectedCaptionId: caption.id,
      captionsEnabled: true,
      history: push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle)),
      timelineDuration: computeTimelineDuration(state.clips, state.media, state.selectedMediaId, captions),
      editMessages: [],
    });
  },

  updateCaption: (id, patch) => {
    const state = get();
    const existing = state.captions.find((c) => c.id === id);
    if (!existing) return;
    const captions = sortCaptions(state.captions.map((c) => c.id === id ? normalizeCaption({ ...c, ...patch, id }) : c));
    set({
      captions,
      history: push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle)),
      timelineDuration: computeTimelineDuration(state.clips, state.media, state.selectedMediaId, captions),
      editMessages: [],
    });
  },

  deleteCaption: (id) => {
    const state = get();
    const captions = state.captions.filter((c) => c.id !== id);
    set({
      captions,
      selectedCaptionId: state.selectedCaptionId === id ? null : state.selectedCaptionId,
      history: push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle)),
      timelineDuration: computeTimelineDuration(state.clips, state.media, state.selectedMediaId, captions),
    });
  },

  selectCaption: (id) => set({ selectedCaptionId: id }),

  importSrt: (content) => {
    const parsed = parseSrt(content, `srt-${Date.now()}`);
    if (parsed.length === 0) {
      set({ editMessages: ['No valid captions found in that SRT file.'] });
      return 0;
    }
    const state = get();
    const captions = sortCaptions(parsed.map((c) => ({ ...c, id: crypto.randomUUID() })));
    set({
      captions,
      selectedCaptionId: captions[0]?.id ?? null,
      captionsEnabled: true,
      history: push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle)),
      timelineDuration: computeTimelineDuration(state.clips, state.media, state.selectedMediaId, captions),
      editMessages: [`Imported ${captions.length} caption${captions.length === 1 ? '' : 's'} from SRT.`],
    });
    return captions.length;
  },

  setCaptionStyle: (patch) => {
    const state = get();
    const captionStyle = normalizeCaptionStyle({ ...state.captionStyle, ...patch });
    set({
      captionStyle,
      history: push(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle)),
    });
  },

  setCaptionsEnabled: (enabled) => set({ captionsEnabled: enabled }),
  setBurnInCaptions: (enabled) => set({ burnInCaptions: enabled }),
  setPreviewScale: (scale) => set({ previewScale: normalizePreviewScale(scale) }),
  setUseProxies: (enabled) => set({ useProxies: enabled }),
  setFrameStats: (stats) => set({ frameStats: stats }),

  generateProxy: async (id) => {
    const asset = get().media[id];
    if (!asset || asset.kind !== 'video' || asset.proxyStatus === 'generating') return;
    set((state) => ({ media: { ...state.media, [id]: { ...state.media[id], proxyStatus: 'generating', proxyError: undefined } } }));
    try {
      const blob = await generateProxyBlob(asset);
      const current = get().media[id];
      if (!current) return;
      if (current.proxyUrl) revokeBlobUrl(current.proxyUrl);
      const dims = proxyDimensions(asset.width, asset.height);
      set((state) => ({
        useProxies: true,
        media: {
          ...state.media,
          [id]: {
            ...state.media[id],
            proxyUrl: createBlobUrlFromBlob(blob),
            proxyWidth: dims.width,
            proxyHeight: dims.height,
            proxySizeBytes: blob.size,
            proxyStatus: 'ready',
            proxyError: undefined,
          },
        },
        editMessages: [`Proxy ready for ${asset.name} (${dims.width}×${dims.height}). Export still uses the original.`],
      }));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Proxy generation failed.';
      set((state) => state.media[id] ? {
        media: { ...state.media, [id]: { ...state.media[id], proxyStatus: 'error', proxyError: message } },
        editMessages: [`Proxy failed for ${asset.name}: ${message}`],
      } : state);
    }
  },

  removeProxy: (id) => {
    const asset = get().media[id];
    if (!asset) return;
    if (asset.proxyUrl) revokeBlobUrl(asset.proxyUrl);
    set((state) => ({
      media: {
        ...state.media,
        [id]: { ...state.media[id], proxyUrl: undefined, proxyWidth: undefined, proxyHeight: undefined, proxySizeBytes: undefined, proxyStatus: 'none', proxyError: undefined },
      },
    }));
  },

  undo: () => {
    const state = get();
    const result = undoHistory(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    if (!result) return;

    const nextClips = result.value.clips;
    const nextTracks = result.value.tracks;
    const nextSelectedClipId =
      state.selectedClipId && nextClips[state.selectedClipId] ? state.selectedClipId : null;
    const nextCaptions = result.value.captions ?? state.captions;
    const nextTimelineDuration = computeTimelineDuration(
      nextClips,
      state.media,
      state.selectedMediaId,
      nextCaptions,
    );

    set({
      tracks: nextTracks,
      clips: nextClips,
      captions: nextCaptions.map((c) => ({ ...c })),
      captionStyle: normalizeCaptionStyle(result.value.captionStyle ?? state.captionStyle),
      audioMaster: cloneMasterAudio(result.value.audioMaster ?? state.audioMaster),
      history: result.history,
      selectedClipId: nextSelectedClipId,
      lastAddedClipId: null,
      timelineDuration: nextTimelineDuration,
      playhead: clamp(state.playhead, 0, nextTimelineDuration),
      editMessages: [],
    });
  },

  redo: () => {
    const state = get();
    const result = redoHistory(state.history, cloneSnapshot(state.tracks, state.clips, state.audioMaster, state.captions, state.captionStyle));
    if (!result) return;

    const nextClips = result.value.clips;
    const nextTracks = result.value.tracks;
    const nextSelectedClipId =
      state.selectedClipId && nextClips[state.selectedClipId] ? state.selectedClipId : null;
    const nextCaptions = result.value.captions ?? state.captions;
    const nextTimelineDuration = computeTimelineDuration(
      nextClips,
      state.media,
      state.selectedMediaId,
      nextCaptions,
    );

    set({
      tracks: nextTracks,
      clips: nextClips,
      captions: nextCaptions.map((c) => ({ ...c })),
      captionStyle: normalizeCaptionStyle(result.value.captionStyle ?? state.captionStyle),
      audioMaster: cloneMasterAudio(result.value.audioMaster ?? state.audioMaster),
      history: result.history,
      selectedClipId: nextSelectedClipId,
      lastAddedClipId: null,
      timelineDuration: nextTimelineDuration,
      playhead: clamp(state.playhead, 0, nextTimelineDuration),
      editMessages: [],
    });
  },
}));
