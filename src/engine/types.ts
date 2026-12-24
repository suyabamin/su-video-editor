export type MediaId = string;
export type MediaKind = 'video' | 'audio' | 'image';

export interface MediaAsset {
  id: MediaId;
  name: string;
  kind: MediaKind;
  mimeType: string;
  sizeBytes: number;
  url: string; // Blob URL, revoked on remove
  durationSec: number; // 0 for images until metadata loads
  width?: number;
  height?: number;
  thumbnailUrls?: string[]; // in-memory data URLs, session-only
  peaks?: number[]; // waveform peaks 0..1, session-only
  /** Phase 8 low-resolution preview proxy (session Blob URL only). */
  proxyUrl?: string;
  proxyWidth?: number;
  proxyHeight?: number;
  proxySizeBytes?: number;
  proxyStatus?: 'none' | 'generating' | 'ready' | 'error';
  proxyError?: string;
}

export interface Caption {
  id: string;
  start: number; // timeline seconds
  end: number; // timeline seconds, > start
  text: string;
}

export interface CaptionStyle {
  fontSizePct: number; // percent of frame height
  color: string;
  backgroundColor: string;
  backgroundOpacity: number; // 0..1
  yPct: number; // center y, percent of frame height
  fontId: string;
}

export type PreviewScale = 1 | 0.5 | 0.25;

export type TrackId = string;
export type ClipId = string;
export type TrackKind = 'video' | 'audio' | 'text' | 'adjustment';
export type TransitionKind = 'none' | 'fade' | 'slide' | 'zoom';

export interface Clip {
  id: ClipId;
  /** Empty string "" for text clips; otherwise references a MediaAsset id. */
  mediaId: MediaId;
  trackId: TrackId;
  startOnTimeline: number; // seconds
  inPoint: number; // seconds within source
  outPoint: number; // seconds within source, > inPoint
  volume?: number; // 0..2, default 1
  fadeInSec?: number; // audio or text fade in, default 0
  fadeOutSec?: number; // audio or text fade out, default 0
  rotation?: 0 | 90 | 180 | 270; // default 0
  flipH?: boolean; // default false
  flipV?: boolean; // default false
  speed?: number; // 0.5 | 1 | 2, default 1 (video and audio only)
  text?: string; // text clips only
  fontSizePct?: number; // percent of frame height, default 6
  color?: string; // hex like "#ffffff", default "#ffffff"
  xPct?: number; // center x in percent of frame width, default 50
  yPct?: number; // center y in percent of frame height, default 85
  fontId?: string; // font registry id, default "roboto-regular"
  brightness?: number; // -1..1, default 0
  contrast?: number; // 0..2, default 1
  saturation?: number; // 0..2, default 1
  exposure?: number; // -1..1, default 0 (maps to eq gamma in export)
  temperature?: number; // -1..1, default 0 (warm positive, cool negative)
  blurPx?: number; // 0..20, default 0
  glow?: number; // 0..1, default 0
  transitionIn?: TransitionKind; // default 'none'
  transitionInSec?: number; // 0..2, default 0
  audioEffects?: AudioEffectConfig[];
  videoEffects?: VideoEffectConfig[];
  /** Static motion transform; keyframes override per property. */
  transform?: ClipTransform;
  /** Keyframes per property, times are clip-local seconds. */
  keyframes?: Partial<Record<KeyframeProperty, Keyframe[]>>;
  /** Crop as percent of source width/height removed from each side (0..45). */
  crop?: ClipCrop;
  /** Phase 4 professional color grade (session-only LUT referenced by id). */
  colorGrade?: ColorGrade;
  /** Phase 6 compositing controls (preview + export). */
  chromaKey?: ChromaKey;
  mask?: ClipMask;
  blendMode?: BlendMode;
  /** Adjustment clips carry no media; nested clips carry a session snapshot. */
  adjustment?: boolean;
  nested?: NestedSequence;
  targetLoudness?: number; // LUFS for loudnorm (audio stabilizer)
  maxPeak?: number; // 0..1 for compressor/noise reducer
  noiseReduction?: number; // 0..1 noise reduction amount
  stabilizerStrength?: number; // 0..1 stabilizer processing strength
}

export type AudioSegment = {
  id: string;
  mediaId: MediaId;
  timelineStart: number;
  timelineEnd: number;
  sourceIn: number;
  sourceOut: number;
  kind: 'audio';
  volume?: number;
  speed?: number;
  fadeInSec?: number;
  fadeOutSec?: number;
};

export interface Track {
  id: TrackId;
  kind: TrackKind;
  name: string; // e.g. "Video 1", "Audio 1", "Text 1"
  clipIds: ClipId[]; // ordered by startOnTimeline
  muted: boolean;
  locked: boolean;
  hidden?: boolean; // video/text visibility toggle (default visible)
  solo?: boolean; // audio solo (default off)
  /** Phase 5 track mixer chain (session-only project state). */
  audioMix?: TrackAudioMix;
}

export type AudioTrackRole = 'none' | 'voice' | 'music';
export type EqBandType = 'lowshelf' | 'peaking' | 'highshelf';

export interface EqBand {
  id: string;
  type: EqBandType;
  frequency: number; // Hz
  gainDb: number; // -15..15
  q: number; // 0.3..10
  enabled: boolean;
}

export interface TrackAudioMix {
  volumeDb: number; // fader, -60..12
  pan: number; // -1 left .. 1 right
  role: AudioTrackRole;
  eq: EqBand[];
  reverb: { enabled: boolean; mix: number; roomSize: number }; // mix/room 0..1
  compressor: {
    enabled: boolean;
    thresholdDb: number;
    ratio: number;
    attackMs: number;
    releaseMs: number;
  };
}

export interface MasterAudioSettings {
  volumeDb: number; // -60..12
  normalize: { enabled: boolean; targetLufs: number };
  limiter: { enabled: boolean; ceilingDb: number };
  ducking: {
    enabled: boolean;
    amountDb: number; // target reduction 0..24
    thresholdDb: number;
    attackMs: number;
    releaseMs: number;
  };
}

export type TimelineTool = 'select' | 'razor' | 'hand' | 'zoom' | 'text';
export type LeftPanelTab = 'project' | 'effects';
export type RightPanelTab = 'properties' | 'effects' | 'color' | 'audio' | 'captions';
export type MonitorMode = 'dual' | 'source' | 'program';

export type AudioEffectType = 'stabilizer' | 'noise-remover' | 'compressor' | 'equalizer';
export type VideoEffectType = 'stabilizer' | 'brightness' | 'contrast' | 'saturation';
export type ClipEffect = AudioEffectType | VideoEffectType;

export interface AudioEffectConfig {
  type: AudioEffectType;
  enabled: boolean;
  targetLoudness?: number; // LUFS for loudnorm
  maxPeak?: number; // 0..1 for compressor
  reductionAmount?: number; // 0..100 for noise remover
  noiseThreshold?: number; // dB threshold
  strength?: number; // 0..1 processing strength
}

export interface VideoEffectConfig {
  type: VideoEffectType;
  enabled: boolean;
  strength?: number; // 0..1 stabilization strength
  cropZoom?: number; // 0..1 crop/zoom amount
}
export type TrimMode = 'normal' | 'ripple' | 'roll' | 'slip' | 'slide';

export type KeyframeProperty =
  | 'positionX'
  | 'positionY'
  | 'scale'
  | 'rotation'
  | 'opacity'
  | 'volume';

export type KeyframeEasing = 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out';

export interface Keyframe {
  time: number; // clip-local seconds
  value: number;
  easing?: KeyframeEasing;
}

export interface ClipTransform {
  xPct?: number; // offset percent of frame width, default 0
  yPct?: number; // offset percent of frame height, default 0
  scale?: number; // default 1
  rotationDeg?: number; // default 0, on top of static rotation
  opacity?: number; // 0..1, default 1
}

export interface ClipCrop {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export type HslHue = 'red' | 'orange' | 'yellow' | 'green' | 'cyan' | 'blue' | 'purple' | 'magenta';

export interface HslAdjustment {
  saturation: number; // -1..1
  luminance: number; // -1..1
}

export interface CurvePoint {
  x: number; // 0..1
  y: number; // 0..1
}

export interface ColorCurves {
  master: CurvePoint[];
  red: CurvePoint[];
  green: CurvePoint[];
  blue: CurvePoint[];
}

export type InputColorSpace = 'rec709' | 'slog3' | 'vlog' | 'logc' | 'dlog';

/** Original ClipForge color-grade model; all scalar controls are -1..1 unless noted. */
export interface ColorGrade {
  /** Source encoding decoded before grading; default rec709 (display-referred). */
  inputSpace?: InputColorSpace;
  /** Eyedropper white-balance gains in linear RGB (green normalized to 1). */
  wbGains?: { r: number; g: number; b: number };
  temperature: number;
  tint: number;
  exposure: number;
  contrast: number;
  highlights: number;
  shadows: number;
  whites: number;
  blacks: number;
  saturation: number;
  vibrance: number;
  sharpness: number; // 0..1
  hsl: Partial<Record<HslHue, HslAdjustment>>;
  curves: ColorCurves;
  lutId?: string;
  lutIntensity: number; // 0..1
  presetId?: string;
}

export type BlendMode =
  | 'normal'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'color-dodge'
  | 'color-burn'
  | 'hard-light'
  | 'soft-light'
  | 'difference'
  | 'exclusion'
;

export interface ChromaKey {
  enabled: boolean;
  color: string; // #rrggbb key color
  similarity: number; // 0..1
  smoothness: number; // 0..1 alpha edge width
  spill: number; // 0..1 spill suppression
}

export interface ClipMask {
  enabled: boolean;
  shape: 'rectangle' | 'ellipse';
  xPct: number; // center, percent of frame width
  yPct: number; // center, percent of frame height
  widthPct: number; // percent of frame width
  heightPct: number; // percent of frame height
  featherPct: number; // 0..25, percent of frame width
  invert: boolean;
}

export interface NestedSequence {
  name: string;
  duration: number;
  tracks: Track[];
  clips: Record<ClipId, Clip>;
}
