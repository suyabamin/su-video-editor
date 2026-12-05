import type { ExportPlan, ExportResolution } from '../engine/exportPlan.ts';
import type { FFmpegInputFile, FFmpegTextFile } from '../engine/ffmpegCommand.ts';

export type ExportWorkerInMessage =
  | {
      type: 'start';
      args: string[];
      inputs: FFmpegInputFile[];
      textFiles?: FFmpegTextFile[];
      outputName: string;
      resolution: ExportResolution;
      plan?: ExportPlan;
    }
  | {
      type: 'cancel';
    };

export type ExportWorkerOutMessage =
  | { type: 'progress'; percent: number }
  | { type: 'done'; data: Uint8Array; warnings?: string[] }
  | { type: 'error'; message: string }
  | { type: 'cancelled' };

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

export function isExportWorkerInMessage(value: unknown): value is ExportWorkerInMessage {
  if (!isObjectRecord(value) || typeof value.type !== 'string') {
    return false;
  }
  switch (value.type) {
    case 'cancel':
      return true;
    case 'start':
      return (
        Array.isArray(value.args) &&
        Array.isArray(value.inputs) &&
        typeof value.outputName === 'string' &&
        isObjectRecord(value.resolution) &&
        typeof value.resolution.width === 'number' &&
        typeof value.resolution.height === 'number'
      );
    default:
      return false;
  }
}

export function isExportWorkerOutMessage(value: unknown): value is ExportWorkerOutMessage {
  if (!isObjectRecord(value) || typeof value.type !== 'string') {
    return false;
  }
  switch (value.type) {
    case 'progress':
      return typeof value.percent === 'number' && Number.isFinite(value.percent);
    case 'done':
      return (
        value.data instanceof Uint8Array &&
        (value.warnings === undefined || isStringArray(value.warnings))
      );
    case 'error':
      return typeof value.message === 'string';
    case 'cancelled':
      return true;
    default:
      return false;
  }
}
