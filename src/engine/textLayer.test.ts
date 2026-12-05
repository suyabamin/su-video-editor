import { describe, expect, it, vi } from 'vitest';
import { drawTextLayer, type TextLayerContext } from './textLayer.ts';

function createFakeContext() {
  const fillText = vi.fn<(text: string, x: number, y: number) => void>();
  const ctx: TextLayerContext = {
    font: '',
    fillStyle: '#000000',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    fillText,
  };
  return { ctx, fillText };
}

describe('drawTextLayer', () => {
  it('sets font string format, fillStyle, alignment, and draws at center position', () => {
    const { ctx, fillText } = createFakeContext();

    drawTextLayer(ctx, {
      text: 'বাংলা',
      family: 'CF-tiro-bangla-regular',
      fontPx: 43.2,
      color: '#ff2200',
      x: 640,
      y: 360,
    });

    expect(ctx.font).toBe('43.2px "CF-tiro-bangla-regular"');
    expect(ctx.fillStyle).toBe('#ff2200');
    expect(ctx.textAlign).toBe('center');
    expect(ctx.textBaseline).toBe('middle');
    expect(fillText).toHaveBeenCalledTimes(1);
    expect(fillText).toHaveBeenCalledWith('বাংলা', 640, 360);
  });

  it('falls back to "Text" when text is empty or whitespace and keeps unquoted sans-serif', () => {
    const { ctx, fillText } = createFakeContext();

    drawTextLayer(ctx, {
      text: '   ',
      family: 'sans-serif',
      fontPx: 24,
      color: '#ffffff',
      x: 100,
      y: 200,
    });

    expect(ctx.font).toBe('24px sans-serif');
    expect(fillText).toHaveBeenCalledWith('Text', 100, 200);
  });
});
