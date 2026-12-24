import { buildExportPlan, type ResolutionPreset } from '../../engine/exportPlan.ts';
import {
  exportExtension,
  exportMimeType,
  normalizeExportSettings,
  type ExportSettings,
} from '../../engine/exportSettings.ts';
import { buildFFmpegCommand } from '../../engine/ffmpegCommand.ts';
import type { CubeLut } from '../../engine/lut.ts';
import type { Caption, CaptionStyle, Clip, ClipId, MasterAudioSettings, MediaAsset, MediaId, Track } from '../../engine/types.ts';
import { formatExportErrorMessage } from '../../workers/exportError.ts';
import {
  isExportWorkerOutMessage,
  type ExportWorkerInMessage,
} from '../../workers/exportMessages.ts';

export interface ExportInput {
  tracks: Track[];
  clips: Record<ClipId, Clip>;
  media: Record<MediaId, MediaAsset>;
  luts?: Record<string, CubeLut>;
  audioMaster?: MasterAudioSettings;
  captions?: Caption[];
  captionStyle?: CaptionStyle;
  burnInCaptions?: boolean;
}

export type ExportTask = Promise<Blob> & {
  cancel: () => void;
  getWarnings: () => string[];
};

/** Format default local export filename: clipforge-<resolution>-<YYYYMMDD-HHMM>.mp4 */
export function defaultExportFilename(
  resolutionOrSettings: ResolutionPreset | Partial<ExportSettings>,
  now: Date = new Date(),
): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  const y = now.getFullYear();
  const m = pad(now.getMonth() + 1);
  const d = pad(now.getDate());
  const hh = pad(now.getHours());
  const mm = pad(now.getMinutes());
  if (typeof resolutionOrSettings === 'string') {
    return `clipforge-${resolutionOrSettings}-${y}${m}${d}-${hh}${mm}.mp4`;
  }
  const settings = normalizeExportSettings(resolutionOrSettings);
  const label =
    settings.presetId && settings.presetId !== 'custom'
      ? settings.presetId
      : `${settings.width}x${settings.height}`;
  return `clipforge-${label}-${y}${m}${d}-${hh}${mm}.${exportExtension(settings.format)}`;
}

/** Trigger a local file download via Blob URL and revoke it after 1 second. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

/** Run timeline MP4 export inside a module Web Worker and expose cancel() and getWarnings(). */
export function startExport(
  input: ExportInput,
  resolutionOrSettings: ResolutionPreset | Partial<ExportSettings>,
  onProgress?: (percent: number) => void,
): ExportTask {
  const plan = buildExportPlan({
    tracks: input.tracks,
    clips: input.clips,
    media: input.media,
    luts: input.luts,
    audioMaster: input.audioMaster,
    captions: input.captions,
    captionStyle: input.captionStyle,
    burnInCaptions: input.burnInCaptions,
    ...(typeof resolutionOrSettings === 'string'
      ? { resolution: resolutionOrSettings }
      : { settings: resolutionOrSettings }),
  });

  if ('error' in plan) {
    const rejected = Promise.reject(new Error(plan.error));
    return Object.assign(rejected, {
      cancel: () => {},
      getWarnings: () => [],
    });
  }

  const command = buildFFmpegCommand(plan);
  const worker = new Worker(new URL('../../workers/exportWorker.ts', import.meta.url), {
    type: 'module',
  });

  let settled = false;
  let rejectFn: ((reason: Error) => void) | null = null;
  let workerWarnings: string[] = [];

  const cleanupWorker = () => {
    worker.onmessage = null;
    worker.onerror = null;
    worker.terminate();
  };

  const promise = new Promise<Blob>((resolve, reject) => {
    rejectFn = reject;

    worker.onmessage = (event: MessageEvent<unknown>) => {
      if (settled || !isExportWorkerOutMessage(event.data)) {
        return;
      }
      const message = event.data;

      if (message.type === 'progress') {
        onProgress?.(message.percent);
        return;
      }

      settled = true;
      cleanupWorker();

      if (message.type === 'done') {
        workerWarnings = message.warnings ? [...message.warnings] : [];
        resolve(new Blob([new Uint8Array(message.data)], { type: exportMimeType(plan.settings?.format ?? 'mp4') }));
      } else if (message.type === 'cancelled') {
        reject(new Error('Export cancelled.'));
      } else {
        reject(new Error(formatExportErrorMessage(message.message)));
      }
    };

    worker.onerror = () => {
      if (settled) return;
      settled = true;
      cleanupWorker();
      reject(new Error('Export worker encountered an unexpected error.'));
    };

    const startMsg: ExportWorkerInMessage = {
      type: 'start',
      args: command.args,
      inputs: command.inputs,
      outputName: command.outputName,
      resolution: plan.resolution,
      plan,
    };
    worker.postMessage(startMsg);
  });

  const cancel = () => {
    if (settled) return;
    settled = true;
    try {
      const cancelMsg: ExportWorkerInMessage = { type: 'cancel' };
      worker.postMessage(cancelMsg);
    } catch {
      // Ignore postMessage failure if worker already closed.
    }
    cleanupWorker();
    rejectFn?.(new Error('Export cancelled.'));
  };

  const getWarnings = (): string[] => [...workerWarnings];

  return Object.assign(promise, { cancel, getWarnings });
}
