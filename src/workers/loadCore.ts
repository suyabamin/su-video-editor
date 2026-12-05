export const CORE_JS_PATH = '/ffmpeg/ffmpeg-core.js';
export const CORE_WASM_PATH = '/ffmpeg/ffmpeg-core.wasm';
export const MISSING_CORE_MESSAGE =
  'FFmpeg core files are missing. Run npm run copy-ffmpeg and restart the dev server.';

export type BlobUrlFetcher = (url: string, mimeType: string) => Promise<string>;

export interface LoadedCoreUrls {
  coreURL: string;
  wasmURL: string;
}

/** Convert local FFmpeg core JS and WASM files into blob URLs so Vite dev middleware is bypassed. */
export async function loadCoreUrls(fetchBlob: BlobUrlFetcher): Promise<LoadedCoreUrls> {
  try {
    const coreURL = await fetchBlob(CORE_JS_PATH, 'text/javascript');
    const wasmURL = await fetchBlob(CORE_WASM_PATH, 'application/wasm');
    return { coreURL, wasmURL };
  } catch {
    throw new Error(MISSING_CORE_MESSAGE);
  }
}
