export interface ClockStepResult {
  playhead: number;
  ended: boolean;
}

/** Advance playhead by deltaSec, clamping at duration and reporting completion. */
export function advancePlayhead(
  current: number,
  deltaSec: number,
  duration: number,
): ClockStepResult {
  if (!Number.isFinite(duration) || duration <= 0) {
    return { playhead: 0, ended: true };
  }
  const safeCurrent = Number.isFinite(current) ? Math.max(0, current) : 0;
  const safeDelta = Number.isFinite(deltaSec) ? Math.max(0, deltaSec) : 0;
  const next = safeCurrent + safeDelta;
  if (next >= duration) {
    return { playhead: duration, ended: true };
  }
  return { playhead: next, ended: false };
}
