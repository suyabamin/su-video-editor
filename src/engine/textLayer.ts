export interface TextLayerContext {
  font: string;
  fillStyle: string | CanvasGradient | CanvasPattern;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
  fillText: (text: string, x: number, y: number) => void;
}

export interface TextLayerOptions {
  text: string;
  family: string;
  fontPx: number;
  color: string;
  x: number;
  y: number;
}

/** Draw a single text overlay onto any 2D canvas context without altering globalAlpha. */
export function drawTextLayer(ctx: TextLayerContext, opts: TextLayerOptions): void {
  const displayText = opts.text.trim().length === 0 ? 'Text' : opts.text;
  ctx.font =
    opts.family === 'sans-serif'
      ? `${opts.fontPx}px sans-serif`
      : `${opts.fontPx}px "${opts.family}"`;
  ctx.fillStyle = opts.color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(displayText, opts.x, opts.y);
}
