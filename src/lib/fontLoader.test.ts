import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FontEntry } from '../engine/fonts.ts';
import { clearFontCache, isFontLoaded, loadFont } from './fontLoader.ts';

const sampleFont: FontEntry = {
  id: 'tiro-bangla-regular',
  label: 'Tiro Bangla',
  file: '/fonts/tiro-bangla-regular.ttf',
  family: 'CF-tiro-bangla-regular',
  supportsBangla: true,
};

describe('loadFont', () => {
  beforeEach(() => {
    clearFontCache();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    clearFontCache();
  });

  it('fetches font, loads FontFace, adds to document.fonts, and loads each id once', async () => {
    const buffer = new Uint8Array([1, 2, 3, 4]).buffer;
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      arrayBuffer: vi.fn().mockResolvedValue(buffer),
    });
    const addMock = vi.fn();
    const loadFaceMock = vi.fn();

    class MockFontFace {
      family: string;
      source: ArrayBuffer | ArrayBufferView;
      constructor(family: string, source: ArrayBuffer | ArrayBufferView) {
        this.family = family;
        this.source = source;
      }
      load = loadFaceMock.mockResolvedValue(this);
    }

    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('FontFace', MockFontFace);
    Object.defineProperty(document, 'fonts', {
      configurable: true,
      value: { add: addMock },
    });

    expect(isFontLoaded(sampleFont.id)).toBe(false);
    await loadFont(sampleFont);
    await loadFont(sampleFont);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('/fonts/tiro-bangla-regular.ttf');
    expect(loadFaceMock).toHaveBeenCalledTimes(1);
    expect(addMock).toHaveBeenCalledTimes(1);
    expect(isFontLoaded(sampleFont.id)).toBe(true);
  });

  it('throws clear error message when font fetch fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
      }),
    );

    await expect(loadFont(sampleFont)).rejects.toThrow(
      'Font failed to load: Tiro Bangla. Check that /fonts/tiro-bangla-regular.ttf exists in public/fonts/.',
    );
    expect(isFontLoaded(sampleFont.id)).toBe(false);
  });
});
