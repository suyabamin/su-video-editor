import type { MediaAsset } from './types.ts';

export const PROXY_MAX_WIDTH = 640;
export const PROXY_MAX_HEIGHT = 360;
export const PROXY_FPS = 15;

export function proxyDimensions(width = 1280, height = 720): { width: number; height: number } {
  const scale = Math.min(1, PROXY_MAX_WIDTH / Math.max(1, width), PROXY_MAX_HEIGHT / Math.max(1, height));
  const even = (v: number) => Math.max(2, Math.round(v / 2) * 2);
  return { width: even(width * scale), height: even(height * scale) };
}

export function shouldSuggestProxy(asset: MediaAsset): boolean {
  return asset.kind === 'video' && ((asset.width ?? 0) > 1280 || (asset.height ?? 0) > 720 || asset.sizeBytes > 100 * 1024 * 1024);
}

export function buildProxyArgs(inputName: string, outputName: string, width?: number, height?: number): string[] {
  const dims = proxyDimensions(width, height);
  return [
    '-i', inputName,
    '-vf', `scale=${dims.width}:${dims.height}:flags=bilinear,fps=${PROXY_FPS}`,
    '-an',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '30',
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
    '-y', outputName,
  ];
}

/** Preview source only; export planning always reads asset.url (original). */
export function previewMediaUrl(asset: MediaAsset, useProxies: boolean): string {
  return useProxies && asset.proxyStatus === 'ready' && asset.proxyUrl ? asset.proxyUrl : asset.url;
}

export function isUsingProxy(asset: MediaAsset, useProxies: boolean): boolean {
  return previewMediaUrl(asset, useProxies) !== asset.url;
}
