import { describe, expect, it, vi } from 'vitest';
import type { TextSegment } from '../engine/exportPlan.ts';
import { writeTextOverlayPngs } from './textOverlayPngs.ts';

describe('writeTextOverlayPngs', () => {
  it('loads each unique font once, renders segments on OffscreenCanvas, and writes txt<N>.png', async () => {
    const segments: TextSegment[] = [
      {
        text: 'বাংলা',
        fontId: 'tiro-bangla-regular',
        fontFamily: 'CF-tiro-bangla-regular',
        timelineStart: 0,
        timelineEnd: 3,
        fontPx: 72,
        color: '#ffffff',
        x: 640,
        y: 360,
        fadeIn: 0.3,
        fadeOut: 0.3,
      },
      {
        text: 'Second line',
        fontId: 'tiro-bangla-regular',
        fontFamily: 'CF-tiro-bangla-regular',
        timelineStart: 3,
        timelineEnd: 6,
        fontPx: 43.2,
        color: '#ff0000',
        x: 640,
        y: 612,
        fadeIn: 0,
        fadeOut: 0,
      },
    ];

    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      arrayBuffer: vi.fn().mockResolvedValue(new Uint8Array([9, 8, 7]).buffer),
    }) as unknown as typeof fetch;
    const loadMock = vi.fn();
    const createFontFace = vi.fn((family: string) => {
      const face = {
        family,
        load: loadMock.mockResolvedValue({ family }),
      };
      return face;
    });
    const fontSet = { add: vi.fn() };

    const fillTextCalls: Array<{ text: string; font: string; color: string }> = [];
    const pngBytes = new Uint8Array([137, 80, 78, 71]);
    const createCanvas = vi.fn((width: number, height: number) => {
      expect(width).toBe(1280);
      expect(height).toBe(720);
      const fakeCtx = {
        font: '',
        fillStyle: '',
        textAlign: 'start' as CanvasTextAlign,
        textBaseline: 'alphabetic' as CanvasTextBaseline,
        fillText: (text: string) => {
          fillTextCalls.push({ text, font: fakeCtx.font, color: String(fakeCtx.fillStyle) });
        },
      };
      return {
        getContext: () => fakeCtx,
        convertToBlob: async () => new Blob([pngBytes], { type: 'image/png' }),
      };
    });

    const writeFile = vi.fn().mockResolvedValue(true);
    const written = await writeTextOverlayPngs(
      segments,
      [
        { name: 'txt0.png', index: 0 },
        { name: 'txt1.png', index: 1 },
      ],
      { width: 1280, height: 720 },
      writeFile,
      { fetchFn, fontSet, createFontFace, createCanvas },
    );

    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn).toHaveBeenCalledWith('/fonts/tiro-bangla-regular.ttf');
    expect(fontSet.add).toHaveBeenCalledTimes(1);
    expect(createCanvas).toHaveBeenCalledTimes(2);
    expect(fillTextCalls).toEqual([
      { text: 'বাংলা', font: '72px "CF-tiro-bangla-regular"', color: '#ffffff' },
      { text: 'Second line', font: '43.2px "CF-tiro-bangla-regular"', color: '#ff0000' },
    ]);
    expect(writeFile).toHaveBeenNthCalledWith(1, 'txt0.png', pngBytes);
    expect(writeFile).toHaveBeenNthCalledWith(2, 'txt1.png', pngBytes);
    expect(written).toEqual(['txt0.png', 'txt1.png']);
  });

  it('falls back to system sans-serif when the bundled font file is missing', async () => {
    const segments: TextSegment[] = [
      {
        text: 'বাংলা',
        fontId: 'imperial-script-regular',
        fontFamily: 'CF-imperial-script-regular',
        timelineStart: 0,
        timelineEnd: 3,
        fontPx: 43.2,
        color: '#ffffff',
        x: 640,
        y: 612,
        fadeIn: 0,
        fadeOut: 0,
      },
    ];

    const fetchFn = vi
      .fn()
      .mockResolvedValue({ ok: false, status: 404 }) as unknown as typeof fetch;
    const fillTextCalls: Array<{ text: string; font: string }> = [];
    const createCanvas = vi.fn(() => {
      const fakeCtx = {
        font: '',
        fillStyle: '',
        textAlign: 'start' as CanvasTextAlign,
        textBaseline: 'alphabetic' as CanvasTextBaseline,
        fillText: (text: string) => {
          fillTextCalls.push({ text, font: fakeCtx.font });
        },
      };
      return {
        getContext: () => fakeCtx,
        convertToBlob: async () => new Blob([new Uint8Array([1])], { type: 'image/png' }),
      };
    });
    const writeFile = vi.fn().mockResolvedValue(true);

    const written = await writeTextOverlayPngs(
      segments,
      [{ name: 'txt0.png', index: 0 }],
      { width: 1280, height: 720 },
      writeFile,
      { fetchFn, fontSet: { add: vi.fn() }, createCanvas },
    );

    expect(written).toEqual(['txt0.png']);
    expect(fillTextCalls).toEqual([{ text: 'বাংলা', font: '43.2px sans-serif' }]);
    expect(writeFile).toHaveBeenCalledTimes(1);
  });
});
