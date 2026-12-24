import type { MediaAsset } from '../engine/types.ts';

/** Generate a low-res preview proxy in a dedicated FFmpeg.wasm worker. */
export function generateProxyBlob(
  asset: MediaAsset,
  onProgress?: (percent: number) => void,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../workers/proxyWorker.ts', import.meta.url), { type: 'module' });
    const cleanup = () => { worker.onmessage = null; worker.onerror = null; worker.terminate(); };
    worker.onmessage = (event: MessageEvent<{ type: string; percent?: number; data?: Uint8Array; message?: string }>) => {
      const msg = event.data;
      if (msg.type === 'progress') { onProgress?.(msg.percent ?? 0); return; }
      cleanup();
      if (msg.type === 'done' && msg.data) resolve(new Blob([new Uint8Array(msg.data)], { type: 'video/mp4' }));
      else reject(new Error(msg.message ?? 'Proxy generation failed.'));
    };
    worker.onerror = () => { cleanup(); reject(new Error('Proxy worker encountered an unexpected error.')); };
    worker.postMessage({ type: 'generate', sourceUrl: asset.url, width: asset.width, height: asset.height });
  });
}
