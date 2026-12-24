import type { ExportResolution, TextSegment } from '../engine/exportPlan.ts';
import type { FFmpegTextPng } from '../engine/ffmpegCommand.ts';
import { fontById } from '../engine/fonts.ts';
import { drawTextLayer, type TextLayerContext } from '../engine/textLayer.ts';

export interface TextPngCanvas {
  getContext: (contextId: '2d') => TextLayerContext | null;
  convertToBlob: (options?: { type?: string }) => Promise<Blob>;
}

export interface FontFaceLike {
  load: () => Promise<FontFaceLike>;
}

export interface FontSetLike {
  add: (face: FontFaceLike) => unknown;
}

export interface TextOverlayPngDeps {
  fetchFn?: typeof fetch;
  fontSet?: FontSetLike;
  createFontFace?: (family: string, buffer: ArrayBuffer) => FontFaceLike;
  createCanvas?: (width: number, height: number) => TextPngCanvas;
  isCancelled?: () => boolean;
}

/**
 * Load unique fonts used by textSegments into worker fonts and render each text
 * segment onto an OffscreenCanvas at export resolution, writing txt<N>.png files
 * into FFmpeg MEMFS. Returns the list of written filenames for cleanup.
 */
export async function writeTextOverlayPngs(
  textSegments: readonly TextSegment[],
  textPngs: readonly FFmpegTextPng[],
  resolution: ExportResolution,
  writeFile: (path: string, data: Uint8Array) => Promise<unknown>,
  deps: TextOverlayPngDeps = {},
): Promise<string[]> {
  if (textSegments.length === 0) {
    return [];
  }

  const fetchFn = deps.fetchFn ?? fetch;
  const fontSet = deps.fontSet;
  const createFontFace =
    deps.createFontFace ??
    ((family: string, buffer: ArrayBuffer) => {
      if (typeof FontFace === 'undefined') {
        throw new Error('FontFace is not available in this worker.');
      }
      return new FontFace(family, buffer) as unknown as FontFaceLike;
    });
  const createCanvas =
    deps.createCanvas ??
    ((width: number, height: number) => {
      if (typeof OffscreenCanvas === 'undefined') {
        throw new Error('OffscreenCanvas is not available in this worker.');
      }
      return new OffscreenCanvas(width, height) as unknown as TextPngCanvas;
    });

  if (!fontSet) {
    throw new Error('Worker font set is not available for export.');
  }

  // Font files under public/fonts/ are gitignored and may be absent on a
  // fresh clone/deploy. A missing bundled font must not fail the whole
  // export: fall back to the system sans-serif (same fallback the preview
  // canvas effectively uses) so text still renders, including Bangla.
  const familyByFontId = new Map<string, string>();
  for (const seg of textSegments) {
    if (deps.isCancelled?.()) {
      return [];
    }
    const entry = fontById(seg.fontId);
    if (familyByFontId.has(entry.id)) {
      continue;
    }
    try {
      const response = await fetchFn(entry.file);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const buffer = await response.arrayBuffer();
      const face = createFontFace(entry.family, buffer);
      const loadedFace = await face.load();
      fontSet.add(loadedFace);
      familyByFontId.set(entry.id, entry.family);
    } catch {
      familyByFontId.set(entry.id, 'sans-serif');
    }
  }

  const written: string[] = [];
  for (let i = 0; i < textSegments.length; i += 1) {
    if (deps.isCancelled?.()) {
      return written;
    }
    const seg = textSegments[i];
    const pngName = textPngs[i]?.name ?? `txt${i}.png`;
    const canvas = createCanvas(resolution.width, resolution.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('OffscreenCanvas 2D context is not available.');
    }

    drawTextLayer(ctx, {
      text: seg.text,
      family: familyByFontId.get(fontById(seg.fontId).id) ?? seg.fontFamily,
      fontPx: seg.fontPx,
      color: seg.color,
      x: seg.x,
      y: seg.y,
      backgroundColor: seg.backgroundColor,
      backgroundOpacity: seg.backgroundOpacity,
      maxWidth: seg.maxWidth,
      fontWeight: seg.fontWeight,
    });

    const blob = await canvas.convertToBlob({ type: 'image/png' });
    const bytes = new Uint8Array(await blob.arrayBuffer());
    await writeFile(pngName, bytes);
    written.push(pngName);
  }

  return written;
}
