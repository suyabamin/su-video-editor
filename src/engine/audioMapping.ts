import { withSpeedDefault } from './clipDefaults.ts';
import { clipAtTime, sourceTimeAt } from './clipOps.ts';
import type { Clip, ClipId, MediaId, Track } from './types.ts';

export interface AudioSource {
  clipId: ClipId;
  mediaId: MediaId;
  sourceTime: number;
  speed: number;
}

export interface AudioMappingInput {
  tracks: Track[];
  clips: Record<ClipId, Clip>;
}

/** Resolve the first unmuted audio clip (Audio 1 then Audio 2) at playhead. */
export function resolveAudioSource(state: AudioMappingInput, playhead: number): AudioSource | null {
  const allClips = Object.values(state.clips);
  const anySolo = state.tracks.some((t) => t.solo);
  const audioTracks = state.tracks.filter(
    (track) => track.kind === 'audio' && !track.muted && (!anySolo || track.solo),
  );

  for (const track of audioTracks) {
    const clip = clipAtTime(allClips, track.clipIds, playhead);
    if (clip) {
      return {
        clipId: clip.id,
        mediaId: clip.mediaId,
        sourceTime: sourceTimeAt(clip, playhead),
        speed: withSpeedDefault(clip).speed,
      };
    }
  }

  return null;
}
