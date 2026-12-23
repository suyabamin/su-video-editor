import type { MediaAsset } from './types.ts';

/** Evenly spaced capture times inside a clip/source duration. Pure. */
export function thumbnailTimes(durationSec: number, count = 6): number[] {
  if (!Number.isFinite(durationSec) || durationSec <= 0) return [0];
  const n = Math.max(1, Math.min(12, Math.floor(count) || 1));
  return Array.from({ length: n }, (_, i) => ((i + 0.5) / n) * durationSec);
}

function captureAt(video: HTMLVideoElement, time: number): Promise<string> {
  return new Promise((resolve) => {
    const done = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 160;
        canvas.height = Math.max(1, Math.round((160 * video.videoHeight) / Math.max(1, video.videoWidth)));
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve('');
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.7));
      } catch { resolve(''); }
    };
    const onSeeked = () => { video.removeEventListener('seeked', onSeeked); done(); };
    video.addEventListener('seeked', onSeeked);
    video.currentTime = Math.min(time, Math.max(0, video.duration - 0.05));
    window.setTimeout(() => { video.removeEventListener('seeked', onSeeked); done(); }, 1500);
  });
}

/** Generate in-memory thumbnail data URLs for a video asset. Session-only, never stored. */
export async function generateThumbnails(asset: MediaAsset, count = 6): Promise<string[]> {
  if (asset.kind === 'image') return [asset.url];
  if (asset.kind !== 'video' || typeof document === 'undefined') return [];
  const video = document.createElement('video');
  video.muted = true;
  video.preload = 'auto';
  video.src = asset.url;
  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error('thumbnail metadata failed'));
      window.setTimeout(() => reject(new Error('thumbnail timeout')), 5000);
    });
    const urls: string[] = [];
    for (const t of thumbnailTimes(asset.durationSec || video.duration, count)) {
      const url = await captureAt(video, t);
      if (url) urls.push(url);
    }
    return urls;
  } catch {
    return [];
  } finally {
    video.removeAttribute('src');
    video.load();
  }
}
