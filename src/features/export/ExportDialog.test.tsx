import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TopBar } from '../../app/layout/TopBar.tsx';
import { useEditorStore } from '../../store/editorStore.ts';
import * as exportController from './exportController.ts';
import { ExportDialog } from './ExportDialog.tsx';

function seedTimelineClip() {
  useEditorStore.setState({
    media: {
      m1: {
        id: 'm1',
        name: 'clip.mp4',
        kind: 'video',
        mimeType: 'video/mp4',
        sizeBytes: 1000,
        url: 'blob:clip',
        durationSec: 5,
      },
    },
    mediaOrder: ['m1'],
    tracks: [
      {
        id: 'video-1',
        kind: 'video',
        name: 'Video 1',
        clipIds: ['c1'],
        muted: false,
        locked: false,
      },
    ],
    clips: {
      c1: {
        id: 'c1',
        mediaId: 'm1',
        trackId: 'video-1',
        startOnTimeline: 0,
        inPoint: 0,
        outPoint: 5,
      },
    },
    timelineDuration: 10,
  });
}

describe('ExportDialog and TopBar Export button', () => {
  beforeEach(() => {
    useEditorStore.getState().clearAll();
  });

  afterEach(() => {
    cleanup();
    useEditorStore.getState().clearAll();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('disables Export button in TopBar when there are no clips', () => {
    render(<TopBar />);
    expect(screen.getByRole('button', { name: 'Export' })).toBeDisabled();

    act(() => {
      seedTimelineClip();
    });
    expect(screen.getByRole('button', { name: 'Export' })).not.toBeDisabled();
  });

  it('updates progress bar and shows Download button on successful export', async () => {
    seedTimelineClip();

    let resolveBlob!: (b: Blob) => void;
    let progressCb: ((p: number) => void) | undefined;
    const cancelSpy = vi.fn();

    vi.spyOn(exportController, 'startExport').mockImplementation((_input, _res, onProgress) => {
      progressCb = onProgress;
      const promise = new Promise<Blob>((resolve) => {
        resolveBlob = resolve;
      });
      return Object.assign(promise, {
        cancel: cancelSpy,
        getWarnings: () => ['Could not probe audio stream for in.0; treating as video-only.'],
      });
    });
    const downloadSpy = vi.spyOn(exportController, 'downloadBlob').mockImplementation(() => {});

    render(<ExportDialog onClose={() => {}} />);

    fireEvent.click(screen.getByRole('button', { name: 'Start export' }));
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');

    act(() => {
      progressCb?.(55);
    });
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '55');

    const outputBlob = new Blob([new Uint8Array([1, 2])], { type: 'video/mp4' });
    await act(async () => {
      resolveBlob(outputBlob);
      await Promise.resolve();
    });

    const downloadBtn = screen.getByRole('button', { name: 'Download' });
    expect(downloadBtn).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Could not probe audio stream for in.0; treating as video-only.',
    );
    fireEvent.click(downloadBtn);
    expect(downloadSpy).toHaveBeenCalledWith(outputBlob, expect.stringMatching(/^clipforge-hd-720p-/));
  });

  it('shows error message with role="alert" when export fails', async () => {
    seedTimelineClip();

    let rejectExport!: (err: Error) => void;
    vi.spyOn(exportController, 'startExport').mockImplementation(() => {
      const promise = new Promise<Blob>((_resolve, reject) => {
        rejectExport = reject;
      });
      return Object.assign(promise, { cancel: vi.fn(), getWarnings: () => [] });
    });

    render(<ExportDialog onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start export' }));

    await act(async () => {
      rejectExport(new Error('WASM out of memory'));
      await Promise.resolve();
    });

    expect(screen.getByRole('alert')).toHaveTextContent('WASM out of memory');
  });

  it('shows a stall warning with role="status" after 60 seconds without progress and does not cancel', () => {
    vi.useFakeTimers();
    seedTimelineClip();

    let progressCb: ((p: number) => void) | undefined;
    const cancelSpy = vi.fn();
    vi.spyOn(exportController, 'startExport').mockImplementation((_input, _res, onProgress) => {
      progressCb = onProgress;
      const promise = new Promise<Blob>(() => {});
      return Object.assign(promise, { cancel: cancelSpy, getWarnings: () => [] });
    });

    render(<ExportDialog onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start export' }));

    act(() => {
      vi.advanceTimersByTime(30_000);
      progressCb?.(20);
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(59_000);
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(screen.getByRole('status')).toHaveTextContent(
      'Export is taking a long time. You can cancel and try 720p.',
    );
    expect(cancelSpy).not.toHaveBeenCalled();
  });
});
