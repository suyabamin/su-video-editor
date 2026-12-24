export interface TextLayerContext {
  font: string;
  fillStyle: string | CanvasGradient | CanvasPattern;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
  globalAlpha?: number;
  fillText: (text: string, x: number, y: number) => void;
  measureText?: (text: string) => { width: number };
  fillRect?: (x: number, y: number, width: number, height: number) => void;
  save?: () => void;
  restore?: () => void;
}

export interface TextLayerOptions {
  text: string;
  family: string;
  fontPx: number;
  color: string;
  x: number;
  y: number;
  backgroundColor?: string;
  backgroundOpacity?: number;
  maxWidth?: number;
  fontWeight?: number;
}

function wrapLines(ctx: TextLayerContext, text: string, maxWidth?: number): string[] {
  const explicit = text.split('\n');
  if (!maxWidth || !ctx.measureText) return explicit;
  const lines: string[] = [];
  for (const part of explicit) {
    const words = part.split(/\s+/).filter(Boolean);
    if (words.length === 0) { lines.push(''); continue; }
    let line = words[0];
    for (const word of words.slice(1)) {
      const candidate = `${line} ${word}`;
      if (ctx.measureText(candidate).width <= maxWidth) line = candidate;
      else { lines.push(line); line = word; }
    }
    lines.push(line);
  }
  return lines;
}

/** Draw text (optionally multi-line with a caption background) on any 2D canvas. */
export function drawTextLayer(ctx: TextLayerContext, opts: TextLayerOptions): void {
  const displayText = opts.text.trim().length === 0 ? 'Text' : opts.text;
  const weight = opts.fontWeight ? `${opts.fontWeight} ` : '';
  ctx.font = opts.family === 'sans-serif'
    ? `${weight}${opts.fontPx}px sans-serif`
    : `${weight}${opts.fontPx}px "${opts.family}"`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lines = wrapLines(ctx, displayText, opts.maxWidth);
  const lineHeight = opts.fontPx * 1.25;
  const blockHeight = lineHeight * lines.length;
  const startY = opts.y - blockHeight / 2 + lineHeight / 2;

  if (opts.backgroundColor && (opts.backgroundOpacity ?? 0) > 0 && ctx.fillRect) {
    const widest = ctx.measureText
      ? Math.max(...lines.map((line) => ctx.measureText!(line).width))
      : Math.min(opts.maxWidth ?? 0, displayText.length * opts.fontPx * 0.55);
    const padX = opts.fontPx * 0.45;
    const padY = opts.fontPx * 0.28;
    ctx.save?.();
    if (typeof ctx.globalAlpha === 'number') ctx.globalAlpha *= opts.backgroundOpacity ?? 1;
    ctx.fillStyle = opts.backgroundColor;
    ctx.fillRect(opts.x - widest / 2 - padX, opts.y - blockHeight / 2 - padY, widest + padX * 2, blockHeight + padY * 2);
    ctx.restore?.();
  }

  ctx.fillStyle = opts.color;
  lines.forEach((line, i) => ctx.fillText(line, opts.x, startY + i * lineHeight));
}
