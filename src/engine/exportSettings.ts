export type ExportFormat = 'mp4' | 'webm' | 'gif' | 'mp3' | 'wav';
export type AspectMode = 'fit' | 'fill' | 'stretch';

export interface ExportSettings {
  presetId: string;
  format: ExportFormat;
  width: number;
  height: number;
  fps: number;
  videoBitrateKbps: number;
  audioBitrateKbps: number;
  aspectMode: AspectMode;
  rangeStartSec?: number;
  rangeEndSec?: number;
}

export interface ExportPreset {
  id: string;
  label: string;
  settings: Omit<ExportSettings, 'presetId'>;
}

const base = {
  format: 'mp4' as ExportFormat,
  fps: 30,
  audioBitrateKbps: 128,
  aspectMode: 'fit' as AspectMode,
};

export const EXPORT_PRESETS: ExportPreset[] = [
  { id: 'youtube-1080p', label: 'YouTube 1080p', settings: { ...base, width: 1920, height: 1080, videoBitrateKbps: 8000 } },
  { id: 'youtube-4k', label: 'YouTube 4K', settings: { ...base, width: 3840, height: 2160, videoBitrateKbps: 35000 } },
  { id: 'hd-720p', label: 'HD 720p', settings: { ...base, width: 1280, height: 720, videoBitrateKbps: 5000 } },
  { id: 'reels-vertical', label: 'Reels / TikTok vertical 1080×1920', settings: { ...base, width: 1080, height: 1920, videoBitrateKbps: 8000, aspectMode: 'fill' } },
  { id: 'facebook-1080p', label: 'Facebook 1080p', settings: { ...base, width: 1920, height: 1080, videoBitrateKbps: 6000 } },
  { id: 'whatsapp-small', label: 'WhatsApp small file', settings: { ...base, width: 854, height: 480, fps: 24, videoBitrateKbps: 800, audioBitrateKbps: 64 } },
  { id: 'webm-vp9', label: 'WebM (VP8)', settings: { ...base, format: 'webm', width: 1280, height: 720, videoBitrateKbps: 2500, audioBitrateKbps: 96 } },
  { id: 'gif', label: 'Animated GIF', settings: { ...base, format: 'gif', width: 640, height: 360, fps: 12, videoBitrateKbps: 0, audioBitrateKbps: 0 } },
  { id: 'mp3-audio', label: 'Audio only MP3', settings: { ...base, format: 'mp3', width: 1280, height: 720, videoBitrateKbps: 0, audioBitrateKbps: 192 } },
  { id: 'wav-audio', label: 'Audio only WAV', settings: { ...base, format: 'wav', width: 1280, height: 720, videoBitrateKbps: 0, audioBitrateKbps: 0 } },
];

export const DEFAULT_EXPORT_SETTINGS: ExportSettings = {
  presetId: 'hd-720p',
  ...EXPORT_PRESETS.find((p) => p.id === 'hd-720p')!.settings,
};

export function presetSettings(id: string): ExportSettings {
  const preset = EXPORT_PRESETS.find((p) => p.id === id) ?? EXPORT_PRESETS[2];
  return { presetId: preset.id, ...preset.settings };
}

const evenClamp = (v: number, min: number, max: number) => {
  const clamped = Math.max(min, Math.min(max, Math.round(Number.isFinite(v) ? v : min)));
  return clamped % 2 === 0 ? clamped : clamped + 1;
};

export function normalizeExportSettings(input: Partial<ExportSettings> | undefined): ExportSettings {
  const merged = { ...DEFAULT_EXPORT_SETTINGS, ...(input ?? {}) };
  const format: ExportFormat = ['mp4', 'webm', 'gif', 'mp3', 'wav'].includes(merged.format)
    ? merged.format
    : 'mp4';
  const fpsOptions = format === 'gif' ? [8, 10, 12, 15, 24] : [24, 25, 30, 60];
  const fps = fpsOptions.includes(merged.fps) ? merged.fps : format === 'gif' ? 12 : 30;
  const rangeStartSec =
    merged.rangeStartSec !== undefined && Number.isFinite(merged.rangeStartSec)
      ? Math.max(0, merged.rangeStartSec)
      : undefined;
  let rangeEndSec =
    merged.rangeEndSec !== undefined && Number.isFinite(merged.rangeEndSec)
      ? Math.max(0, merged.rangeEndSec)
      : undefined;
  if (rangeStartSec !== undefined && rangeEndSec !== undefined && rangeEndSec <= rangeStartSec) {
    rangeEndSec = undefined;
  }
  return {
    presetId: typeof merged.presetId === 'string' ? merged.presetId : 'custom',
    format,
    width: evenClamp(merged.width, 16, 3840),
    height: evenClamp(merged.height, 16, 2160),
    fps,
    videoBitrateKbps:
      format === 'gif' || format === 'mp3' || format === 'wav'
        ? 0
        : Math.max(100, Math.min(60000, Math.round(merged.videoBitrateKbps || 5000))),
    audioBitrateKbps:
      format === 'gif' || format === 'wav'
        ? 0
        : Math.max(32, Math.min(320, Math.round(merged.audioBitrateKbps || 128))),
    aspectMode: ['fit', 'fill', 'stretch'].includes(merged.aspectMode) ? merged.aspectMode : 'fit',
    rangeStartSec,
    rangeEndSec,
  };
}

export function isAudioOnlyFormat(format: ExportFormat): boolean {
  return format === 'mp3' || format === 'wav';
}

export function exportMimeType(format: ExportFormat): string {
  return {
    mp4: 'video/mp4',
    webm: 'video/webm',
    gif: 'image/gif',
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
  }[format];
}

export function exportExtension(format: ExportFormat): string {
  return format;
}

/** Rough estimate; actual size depends on content and encoder rate control. */
export function estimateExportBytes(settingsIn: ExportSettings, durationSec: number): number {
  const s = normalizeExportSettings(settingsIn);
  const duration = Math.max(0, durationSec);
  if (s.format === 'wav') return Math.round(48000 * 2 * 2 * duration);
  if (s.format === 'gif') {
    // Palette GIFs vary widely; ~0.55 bytes/pixel/frame for detailed/noisy content is a planning figure.
    return Math.round(s.width * s.height * s.fps * duration * 0.55);
  }
  const kbps = (isAudioOnlyFormat(s.format) ? 0 : s.videoBitrateKbps) + s.audioBitrateKbps;
  return Math.round(((kbps * 1000) / 8) * duration * 1.02);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function exportSettingsWarnings(settingsIn: ExportSettings, durationSec: number): string[] {
  const s = normalizeExportSettings(settingsIn);
  const warnings: string[] = [];
  if (s.width >= 3840 || s.height >= 2160) {
    warnings.push(
      '4K export uses a lot of browser memory and may fail on long timelines. Try a short range first; if it runs out of memory, export 1080p.',
    );
  }
  if (s.format === 'webm') {
    warnings.push('WebM encoding in the browser is slower than MP4, especially above 720p.');
  }
  if (s.format === 'gif' && durationSec > 30) {
    warnings.push('GIFs longer than 30 seconds become very large; consider MP4 or a shorter range.');
  }
  if (s.fps === 60 && s.width >= 1920) {
    warnings.push('60 fps at 1080p or above will take roughly twice as long to export.');
  }
  return warnings;
}
