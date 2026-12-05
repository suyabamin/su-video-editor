import { clipAtTime } from './clipOps.ts';
import type { Clip, ClipId, MediaId, Track } from './types.ts';

export interface AudioSource {
  clipId: ClipId;
  mediaId: MediaId;
  sourceTime: number;
}

export interface AudioMappingInput {
  tracks: Track[];
  clips: Record<ClipId, Clip>;
}

/** Resolve the first unmuted audio clip (Audio 1 then Audio 2) at playhead. */
export function resolveAudioSource(
  state: AudioMappingInput,
  playhead: number,
): AudioSource | null {
  const allClips = Object.values(state.clips);
  const audioTracks = state.tracks.filter((track) => track.kind === 'audio' && !track.muted);

  for (const track of audioTracks) {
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
