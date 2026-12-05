import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Clip, MediaAsset, Track } from '../../engine/types.ts';
import { defaultExportFilename, downloadBlob, startExport } from './exportController.ts';

class MockWorker {
  static instances: MockWorker[] = [];
  onmessage: ((event: MessageEvent<unknown>) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  postMessage = vi.fn();
  terminate = vi.fn();

  constructor() {
    MockWorker.instances.push(this);
  }

  emit(data: unknown) {
    this.onmessage?.({ data } as MessageEvent<unknown>);
  }
}

const sampleTracks: Track[] = [
  { id: 'video-1', kind: 'video', name: 'Video 1', clipIds: ['c1'], muted: false, locked: false },
];

const sampleClips: Record<string, Clip> = {
  c1: { id: 'c1', mediaId: 'm1', trackId: 'video-1', startOnTimeline: 0, inPoint: 0, outPoint: 5 },
};

const sampleMedia: Record<string, MediaAsset> = {
  m1: {
    id: 'm1',
    name: 'clip.mp4',
    kind: 'video',
    mimeType: 'video/mp4',
    sizeBytes: 1000,
    url: 'blob:clip',
    durationSec: 5,
  },
};

describe('exportController', () => {
  beforeEach(() => {
    MockWorker.instances = [];
    vi.stubGlobal('Worker', MockWorker);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('forwards progress and resolves with a video/mp4 Blob on done', async () => {
    const progressValues: number[] = [];
    const task = startExport(
      { tracks: sampleTracks, clips: sampleClips, media: sampleMedia },
      '720p',
      (p) => progressValues.push(p),
    );

    expect(MockWorker.instances).toHaveLength(1);
    const worker = MockWorker.instances[0];
    expect(worker.postMessage).toHaveBeenCalledWith(expect.objectContaining({ type: 'start' }));

    worker.emit({ type: 'progress', percent: 25 });
    worker.emit({ type: 'progress', percent: 90 });
    worker.emit({
      type: 'done',
      data: new Uint8Array([1, 2, 3, 4]),
      warnings: ['Could not probe audio stream for in.0; treating as video-only.'],
    });

    const blob = await task;
    expect(progressValues).toEqual([25, 90]);
    expect(task.getWarnings()).toEqual([
      'Could not probe audio stream for in.0; treating as video-only.',
    ]);
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe('video/mp4');
    expect(blob.size).toBe(4);
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });

  it('rejects with the worker error message on error and maps OOM errors cleanly', async () => {
    const task = startExport(
      { tracks: sampleTracks, clips: sampleClips, media: sampleMedia },
      '1080p',
    );
    const worker = MockWorker.instances[0];
    worker.emit({ type: 'error', message: 'Encoding failed' });

    await expect(task).rejects.toThrow('Encoding failed');
    expect(worker.terminate).toHaveBeenCalledTimes(1);

    const oomTask = startExport(
      { tracks: sampleTracks, clips: sampleClips, media: sampleMedia },
      '1080p',
    );
    const oomWorker = MockWorker.instances[1];
    oomWorker.emit({ type: 'error', message: 'Cannot enlarge memory arrays' });

    await expect(oomTask).rejects.toThrow(
      'Export ran out of memory. Try a shorter timeline or 720p.',
    );
    expect(oomWorker.terminate).toHaveBeenCalledTimes(1);

    const crashTask = startExport(
      { tracks: sampleTracks, clips: sampleClips, media: sampleMedia },
      '720p',
    );
    const crashWorker = MockWorker.instances[2];
    crashWorker.onerror?.(new Event('error'));

    await expect(crashTask).rejects.toThrow('Export worker encountered an unexpected error.');
    expect(crashWorker.terminate).toHaveBeenCalledTimes(1);
  });

  it('sends cancel message, terminates worker, and rejects with "Export cancelled."', async () => {
    const task = startExport(
      { tracks: sampleTracks, clips: sampleClips, media: sampleMedia },
      '720p',
    );
    const worker = MockWorker.instances[0];

    task.cancel();

    expect(worker.postMessage).toHaveBeenLastCalledWith({ type: 'cancel' });
    expect(worker.terminate).toHaveBeenCalledTimes(1);
    await expect(task).rejects.toThrow('Export cancelled.');
  });

  it('creates an object URL, triggers anchor download, and revokes it', () => {
    vi.useFakeTimers();
    const createSpy = vi.fn(() => 'blob:download/1');
    const revokeSpy = vi.fn();
    vi.stubGlobal(
      'URL',
      Object.assign(URL, {
        createObjectURL: createSpy,
        revokeObjectURL: revokeSpy,
      }),
    );

    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const blob = new Blob([new Uint8Array([1])], { type: 'video/mp4' });

    downloadBlob(blob, 'out.mp4');

    expect(createSpy).toHaveBeenCalledWith(blob);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeSpy).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1000);
    expect(revokeSpy).toHaveBeenCalledWith('blob:download/1');
  });

  it('formats default local export filename', () => {
    const date = new Date(2026, 11, 5, 9, 7);
    expect(defaultExportFilename('720p', date)).toBe('clipforge-720p-20261205-0907.mp4');
  });
});
