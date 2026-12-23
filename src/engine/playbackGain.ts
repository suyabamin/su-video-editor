import { withClipDefaults } from './clipDefaults.ts';
import { fadeGain } from './clipOps.ts';
import { keyframeValueAt } from './keyframes.ts';
import type { Clip, Track } from './types.ts';

/** Compute effective playback gain (0..2) for a clip on its track at localTime. */
export function effectiveVolume(
  clip: Clip,
  track: Track,
  localTime: number,
  clipDurationSec: number,
): number {
  if (track.muted) {
    return 0;
  }
  const { volume, fadeInSec, fadeOutSec } = withClipDefaults(clip);
  const keyframed = keyframeValueAt(clip.keyframes?.volume, localTime, volume);
  return keyframed * fadeGain(localTime, clipDurationSec, fadeInSec, fadeOutSec);
}
