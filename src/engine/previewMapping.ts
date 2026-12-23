import { withSpeedDefault } from './clipDefaults.ts';
import { clipAtTime, sourceTimeAt } from './clipOps.ts';
import type { Clip, ClipId, MediaAsset, MediaId, Track } from './types.ts';

export type PreviewVisualKind = 'video' | 'image';

export interface PreviewSource {
  clipId: ClipId;
  mediaId: MediaId;
  kind: PreviewVisualKind;
  sourceTime: number;
  speed: number;
}

export interface PreviewMappingInput {
  tracks: Track[];
  clips: Record<ClipId, Clip>;
  media: Record<MediaId, MediaAsset>;
}

/** Resolve the active top-most visual clip (Video 2 over Video 1) at playhead. */
export function resolvePreviewSource(
  state: PreviewMappingInput,
  playhead: number,
): PreviewSource | null {
  const allClips = Object.values(state.clips);
  // Higher video tracks render on top: check Video 2 before Video 1.
  const videoTracksTopFirst = state.tracks
    .filter((track) => track.kind === 'video' && !track.hidden)
    .reverse();

  for (const track of videoTracksTopFirst) {
    const clip = clipAtTime(allClips, track.clipIds, playhead);
    if (!clip) continue;
    const asset = state.media[clip.mediaId];
    if (!asset || (asset.kind !== 'video' && asset.kind !== 'image')) continue;
    return {
      clipId: clip.id,
      mediaId: clip.mediaId,
      kind: asset.kind,
      sourceTime: sourceTimeAt(clip, playhead),
      speed: withSpeedDefault(clip).speed,
    };
  }

  return null;
}
