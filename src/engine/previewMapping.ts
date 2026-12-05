import { clipAtTime } from './clipOps.ts';
import type { Clip, ClipId, MediaId, Track } from './types.ts';

export interface PreviewSource {
  clipId: ClipId;
  mediaId: MediaId;
  sourceTime: number;
}

export interface PreviewMappingInput {
  tracks: Track[];
  clips: Record<ClipId, Clip>;
}

/** Resolve the active visual clip and source timestamp for the given playhead. */
export function resolvePreviewSource(
  state: PreviewMappingInput,
  playhead: number,
): PreviewSource | null {
  const allClips = Object.values(state.clips);
  const videoTracks = state.tracks.filter((track) => track.kind === 'video');

  for (const track of videoTracks) {
    const clip = clipAtTime(allClips, track.clipIds, playhead);
    if (clip) {
      return {
        clipId: clip.id,
        mediaId: clip.mediaId,
        sourceTime: clip.inPoint + (playhead - clip.startOnTimeline),
      };
    }
  }

  return null;
}
