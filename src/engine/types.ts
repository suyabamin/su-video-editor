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
}

export type TrackId = string;
export type ClipId = string;
export type TrackKind = 'video' | 'audio' | 'text';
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
}

export interface Track {
  id: TrackId;
  kind: TrackKind;
  name: string; // e.g. "Video 1", "Audio 1", "Text 1"
  clipIds: ClipId[]; // ordered by startOnTimeline
  muted: boolean;
  locked: boolean;
}
