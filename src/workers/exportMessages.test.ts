import { describe, expect, it } from 'vitest';
import { isExportWorkerInMessage, isExportWorkerOutMessage } from './exportMessages.ts';

describe('exportMessages type guards', () => {
  it('validates incoming worker messages', () => {
    expect(
      isExportWorkerInMessage({
        type: 'start',
        args: ['-i', 'in.0', 'out.mp4'],
        inputs: [{ name: 'in.0', mediaId: 'm1', sourceUrl: 'blob:1' }],
        outputName: 'out.mp4',
        resolution: { width: 1280, height: 720 },
      }),
    ).toBe(true);
    expect(isExportWorkerInMessage({ type: 'cancel' })).toBe(true);
    expect(isExportWorkerInMessage({ type: 'start', args: 'bad' })).toBe(false);
    expect(isExportWorkerInMessage({ type: 'unknown' })).toBe(false);
    expect(isExportWorkerInMessage(null)).toBe(false);
  });

  it('validates outgoing worker messages including optional warnings on done', () => {
    expect(isExportWorkerOutMessage({ type: 'progress', percent: 45 })).toBe(true);
    expect(isExportWorkerOutMessage({ type: 'done', data: new Uint8Array([1, 2]) })).toBe(true);
    expect(
      isExportWorkerOutMessage({
        type: 'done',
        data: new Uint8Array([1, 2]),
        warnings: ['Could not probe audio'],
      }),
    ).toBe(true);
    expect(
      isExportWorkerOutMessage({
        type: 'done',
        data: new Uint8Array([1, 2]),
        warnings: [123],
      }),
    ).toBe(false);
    expect(isExportWorkerOutMessage({ type: 'error', message: 'boom' })).toBe(true);
    expect(isExportWorkerOutMessage({ type: 'cancelled' })).toBe(true);
    expect(isExportWorkerOutMessage({ type: 'progress', percent: '45' })).toBe(false);
    expect(isExportWorkerOutMessage({ type: 'done', data: [1, 2] })).toBe(false);
    expect(isExportWorkerOutMessage({ type: 'other' })).toBe(false);
  });
});
