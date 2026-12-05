import { withClipDefaults } from './clipDefaults.ts';
import { fadeGain } from './clipOps.ts';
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
  return volume * fadeGain(localTime, clipDurationSec, fadeInSec, fadeOutSec);
}
