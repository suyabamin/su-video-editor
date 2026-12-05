export const MAX_HISTORY_DEPTH = 50;

export interface HistoryState<T> {
  past: T[];
  future: T[];
}

export function createHistory<T>(): HistoryState<T> {
  return { past: [], future: [] };
}

export function canUndo<T>(history: HistoryState<T>): boolean {
  return history.past.length > 0;
}

export function canRedo<T>(history: HistoryState<T>): boolean {
  return history.future.length > 0;
}

export function push<T>(history: HistoryState<T>, snapshot: T): HistoryState<T> {
  const nextPast = [...history.past, snapshot];
  const past =
    nextPast.length > MAX_HISTORY_DEPTH
      ? nextPast.slice(nextPast.length - MAX_HISTORY_DEPTH)
      : nextPast;
  return {
    past,
    future: [],
  };
}

export function undo<T>(
  history: HistoryState<T>,
  current: T,
): { history: HistoryState<T>; value: T } | null {
  if (history.past.length === 0) {
    return null;
  }
  const value = history.past[history.past.length - 1];
  const past = history.past.slice(0, -1);
  const future = [current, ...history.future].slice(0, MAX_HISTORY_DEPTH);
  return {
    history: { past, future },
    value,
  };
}

export function redo<T>(
  history: HistoryState<T>,
  current: T,
): { history: HistoryState<T>; value: T } | null {
  if (history.future.length === 0) {
    return null;
  }
  const value = history.future[0];
  const future = history.future.slice(1);
  const nextPast = [...history.past, current];
  const past =
    nextPast.length > MAX_HISTORY_DEPTH
      ? nextPast.slice(nextPast.length - MAX_HISTORY_DEPTH)
      : nextPast;
  return {
    history: { past, future },
    value,
  };
}
