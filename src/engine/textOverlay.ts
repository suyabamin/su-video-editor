import { withTextDefaults } from './clipDefaults.ts';
import { clipEnd, clipTimelineDuration, fadeGain } from './clipOps.ts';
import type { Clip, ClipId, Track } from './types.ts';

const EPSILON = 1e-9;

export interface TextBox {
  x: number;
  y: number;
  fontPx: number;
}

/** Return all active text clips across unmuted text tracks at playhead, in track order. */
export function activeTextClips(
  clips: Record<ClipId, Clip> | Clip[],
  tracks: Track[],
  playhead: number,
): Clip[] {
  const clipMap: Record<ClipId, Clip> = Array.isArray(clips)
    ? Object.fromEntries(clips.map((clip) => [clip.id, clip]))
    : clips;

  const active: Clip[] = [];
  for (const track of tracks) {
    if (track.kind !== 'text' || track.muted) {
      continue;
    }
    for (const clipId of track.clipIds) {
      const clip = clipMap[clipId];
      if (!clip) continue;
      if (playhead >= clip.startOnTimeline - EPSILON && playhead < clipEnd(clip) - EPSILON) {
        active.push(clip);
      }
    }
  }
  return active;
}

/** Return 0..1 text opacity at playhead using fadeInSec and fadeOutSec in clip-local time. */
export function textOpacity(clip: Clip, playhead: number): number {
  const duration = clipTimelineDuration(clip);
  if (duration <= 0 || !Number.isFinite(playhead)) {
    return 0;
  }
  const localTime = playhead - clip.startOnTimeline;
  if (localTime < -EPSILON || localTime > duration + EPSILON) {
    return 0;
  }
  const defaults = withTextDefaults(clip);
  return fadeGain(localTime, duration, defaults.fadeInSec, defaults.fadeOutSec);
}

/** Compute canvas/export center coordinates (px) and font pixel height for a text clip. */
export function textBox(clip: Clip, frameWidth: number, frameHeight: number): TextBox {
  const defaults = withTextDefaults(clip);
  return {
    x: (defaults.xPct / 100) * frameWidth,
    y: (defaults.yPct / 100) * frameHeight,
    fontPx: (defaults.fontSizePct * frameHeight) / 100,
  };
}
