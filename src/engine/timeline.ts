import { formatDuration } from '../lib/format.ts';

export interface TimelineTick {
  sec: number;
  major: boolean;
  label?: string;
}

const TICK_STEPS = [0.1, 0.25, 0.5, 1, 2, 5, 10, 30, 60] as const;
const MIN_TICK_SPACING_PX = 60;

/** Convert a timeline position in seconds to pixels at the given zoom. */
export function secondsToPixels(sec: number, zoom: number): number {
  return sec * zoom;
}

/** Convert a pixel offset to seconds at the given zoom. */
export function pixelsToSeconds(px: number, zoom: number): number {
  if (zoom <= 0 || !Number.isFinite(zoom)) {
    return 0;
  }
  return px / zoom;
}

/** Choose the smallest readable tick interval (seconds) at least 60px apart. */
export function chooseTickStep(zoom: number): number {
  for (const step of TICK_STEPS) {
    if (step * zoom >= MIN_TICK_SPACING_PX) {
      return step;
    }
  }
  return TICK_STEPS[TICK_STEPS.length - 1];
}

/** Build timeline ruler ticks from 0 to durationSec inclusive. */
export function buildTicks(durationSec: number, zoom: number): TimelineTick[] {
  if (!Number.isFinite(durationSec) || durationSec <= 0 || !Number.isFinite(zoom) || zoom <= 0) {
    return [];
  }

  const step = chooseTickStep(zoom);
  const majorInterval = Math.max(step, 1);
  const ticks: TimelineTick[] = [];

  for (let i = 0; ; i += 1) {
    const sec = Number((i * step).toFixed(6));
    if (sec > durationSec + 1e-9) {
      break;
    }
    const ratio = sec / majorInterval;
    const major = Math.abs(ratio - Math.round(ratio)) < 1e-6;
    if (major) {
      ticks.push({ sec, major: true, label: formatDuration(sec) });
    } else {
      ticks.push({ sec, major: false });
    }
  }

  return ticks;
}
