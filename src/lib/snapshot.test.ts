import { describe, expect, it } from 'vitest';
import {
  MAX_HISTORY_DEPTH,
  canRedo,
  canUndo,
  createHistory,
  push,
  redo,
  undo,
} from './snapshot.ts';

describe('snapshot history helper', () => {
  it('supports push, undo, redo, and clears redo on a new push', () => {
    let history = createHistory<number>();
    expect(canUndo(history)).toBe(false);
    expect(canRedo(history)).toBe(false);

    history = push(history, 1);
    history = push(history, 2);
    expect(canUndo(history)).toBe(true);
    expect(canRedo(history)).toBe(false);

    const u1 = undo(history, 3);
    expect(u1).not.toBeNull();
    expect(u1!.value).toBe(2);
    history = u1!.history;
    expect(canRedo(history)).toBe(true);

    const r1 = redo(history, 2);
    expect(r1).not.toBeNull();
    expect(r1!.value).toBe(3);
    history = r1!.history;

    const u2 = undo(history, 3);
    history = u2!.history;
    expect(canRedo(history)).toBe(true);

    // New push clears redo future
    history = push(history, 99);
    expect(canRedo(history)).toBe(false);
  });

  it('caps stored past snapshots at 50 entries', () => {
    let history = createHistory<number>();
    for (let i = 0; i < MAX_HISTORY_DEPTH + 10; i += 1) {
      history = push(history, i);
    }
    expect(history.past).toHaveLength(MAX_HISTORY_DEPTH);
    expect(history.past[0]).toBe(10);
    expect(history.past[MAX_HISTORY_DEPTH - 1]).toBe(59);
  });
});
