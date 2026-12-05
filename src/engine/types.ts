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

export interface Clip {
  id: ClipId;
  mediaId: MediaId; // ignored for text clips in this phase
  trackId: TrackId;
  startOnTimeline: number; // seconds
  inPoint: number; // seconds within source
  outPoint: number; // seconds within source, > inPoint
  volume?: number; // 0..2, default 1
  fadeInSec?: number; // audio fade in, default 0
  fadeOutSec?: number; // audio fade out, default 0
  rotation?: 0 | 90 | 180 | 270; // default 0
  flipH?: boolean; // default false
  flipV?: boolean; // default false
}

export interface Track {
  id: TrackId;
  kind: TrackKind;
  name: string; // e.g. "Video 1", "Audio 1", "Text 1"
  clipIds: ClipId[]; // ordered by startOnTimeline
  muted: boolean;
  locked: boolean;
}
