import { describe, expect, it, vi } from 'vitest';
import { handleBeforeUnload, hasUnsavedSessionContent } from './sessionWarning.ts';

function fakeEvent() {
  return {
    preventDefault: vi.fn(),
    returnValue: undefined as string | undefined,
  } as unknown as BeforeUnloadEvent & {
    preventDefault: ReturnType<typeof vi.fn>;
    returnValue: string | undefined;
  };
}

describe('session beforeunload warning', () => {
  it('does not warn for an empty project', () => {
    const event = fakeEvent();
    handleBeforeUnload(event, { clips: {}, mediaOrder: [] });
    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(hasUnsavedSessionContent({ clips: {}, mediaOrder: [] })).toBe(false);
  });

  it('warns when media or clips exist', () => {
    const mediaOnly = fakeEvent();
    handleBeforeUnload(mediaOnly, { clips: {}, mediaOrder: ['m1'] });
    expect(mediaOnly.preventDefault).toHaveBeenCalledOnce();
    expect(mediaOnly.returnValue).toBe('');

    const clipsOnly = fakeEvent();
    handleBeforeUnload(clipsOnly, { clips: { c1: {} }, mediaOrder: [] });
    expect(clipsOnly.preventDefault).toHaveBeenCalledOnce();
  });

  it('stops warning after the session is cleared', () => {
    // clearAll resets clips to {} and mediaOrder to [] in the store.
    const event = fakeEvent();
    handleBeforeUnload(event, { clips: {}, mediaOrder: [] });
    expect(event.preventDefault).not.toHaveBeenCalled();
  });
});
