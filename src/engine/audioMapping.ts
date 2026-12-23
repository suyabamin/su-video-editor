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

/**
 * Resolve one active audio source per audible track (embedded video audio
 * plus standalone audio tracks) for the multi-track preview mixer.
 * Hidden video tracks still contribute audio, matching export behaviour.
 */
export function resolveAudioSources(
  state: AudioMappingInput & { media: Record<MediaId, { kind: string }> },
  playhead: number,
): Array<AudioSource & { trackId: string }> {
  const allClips = Object.values(state.clips);
  const anySolo = state.tracks.some((t) => t.solo);
  const sources: Array<AudioSource & { trackId: string }> = [];
  for (const track of state.tracks) {
    if (track.kind === 'text' || track.muted || (anySolo && !track.solo)) continue;
    const clip = clipAtTime(allClips, track.clipIds, playhead);
    if (!clip) continue;
    const asset = state.media[clip.mediaId];
    if (!asset || asset.kind === 'image') continue;
    sources.push({
      clipId: clip.id,
      mediaId: clip.mediaId,
      trackId: track.id,
      sourceTime: sourceTimeAt(clip, playhead),
      speed: withSpeedDefault(clip).speed,
    });
  }
  return sources;
}
