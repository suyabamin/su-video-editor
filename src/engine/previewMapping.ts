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

export interface PreviewLayer {
  /** Stable render key, including nested path. */
  key: string;
  clip: Clip;
  track: Track;
  mediaId?: MediaId;
  kind: PreviewVisualKind | 'adjustment';
  sourceTime: number;
  speed: number;
  /** Effective timeline start after nested offsets (for transitions/motion). */
  timelineStart: number;
  parentClip?: Clip;
}

/**
 * Resolve every visual layer at playhead, bottom-to-top. Adjustment layers
 * and nested sequences are flattened in track order so preview compositing
 * follows the same order as the export filtergraph.
 */
export function resolvePreviewLayers(
  state: PreviewMappingInput,
  playhead: number,
): PreviewLayer[] {
  const layers: PreviewLayer[] = [];

  const visit = (
    tracks: Track[],
    clips: Record<ClipId, Clip>,
    localPlayhead: number,
    timelineOffset: number,
    parentClip: Clip | undefined,
    path: string,
    depth: number,
  ) => {
    if (depth > 4) return;
    const allClips = Object.values(clips);
    for (const track of tracks) {
      if (track.hidden) continue;
      if (track.kind !== 'video' && track.kind !== 'adjustment') continue;
      const clip = clipAtTime(allClips, track.clipIds, localPlayhead);
      if (!clip) continue;
      const timelineStart = timelineOffset + clip.startOnTimeline;
      if (clip.nested) {
        const nestedLocal = clip.inPoint + (localPlayhead - clip.startOnTimeline) * withSpeedDefault(clip).speed;
        visit(
          clip.nested.tracks,
          clip.nested.clips,
          nestedLocal,
          timelineStart - clip.inPoint / withSpeedDefault(clip).speed,
          clip,
          `${path}/${clip.id}`,
          depth + 1,
        );
        continue;
      }
      if (track.kind === 'adjustment' || clip.adjustment) {
        layers.push({
          key: `${path}/${clip.id}`,
          clip,
          track,
          kind: 'adjustment',
          sourceTime: 0,
          speed: 1,
          timelineStart,
          parentClip,
        });
        continue;
      }
      const asset = state.media[clip.mediaId];
      if (!asset || (asset.kind !== 'video' && asset.kind !== 'image')) continue;
      layers.push({
        key: `${path}/${clip.id}`,
        clip,
        track,
        mediaId: clip.mediaId,
        kind: asset.kind,
        sourceTime: sourceTimeAt(clip, localPlayhead),
        speed: withSpeedDefault(clip).speed,
        timelineStart,
        parentClip,
      });
    }
  };

  visit(state.tracks, state.clips, playhead, 0, undefined, 'root', 0);
  return layers;
}
