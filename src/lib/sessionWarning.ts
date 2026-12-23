export interface SessionContentLike {
  clips: Record<string, unknown>;
  mediaOrder: readonly string[];
}

/** True when the temporary session holds work that leaving would discard. */
export function hasUnsavedSessionContent(state: SessionContentLike): boolean {
  return Object.keys(state.clips).length > 0 || state.mediaOrder.length > 0;
}

/**
 * beforeunload handler: warn only when unsaved session content exists.
 * preventDefault is the modern trigger; setting returnValue keeps the
 * prompt working in browsers that still require the legacy signal.
 */
export function handleBeforeUnload(
  event: BeforeUnloadEvent,
  state: SessionContentLike,
): void {
  if (!hasUnsavedSessionContent(state)) return;
  event.preventDefault();
  event.returnValue = '';
}
