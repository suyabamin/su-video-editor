import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useEditorStore } from '../../store/editorStore.ts';
import { SourceMonitor } from './SourceMonitor.tsx';

describe('SourceMonitor', () => {
  beforeEach(() => {
    useEditorStore.getState().clearAll();
  });

  afterEach(() => {
    cleanup();
    useEditorStore.getState().clearAll();
  });

  it('shows empty state when no media is selected', () => {
    render(<SourceMonitor />);
    expect(screen.getByText('Select media in Project panel to preview')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Insert source range' })).toBeDisabled();
  });

  it('sets In/Out points and inserts the selected range into the timeline', () => {
    useEditorStore.setState({
      media: {
        v1: {
          id: 'v1',
          name: 'clip.mp4',
          kind: 'video',
          mimeType: 'video/mp4',
          sizeBytes: 2048,
          url: 'blob:mock/clip',
          durationSec: 20,
          width: 1280,
          height: 720,
        },
      },
      mediaOrder: ['v1'],
      selectedMediaId: 'v1',
      timelineDuration: 20,
    });

    render(<SourceMonitor />);
    const seek = screen.getByRole('slider', { name: 'Source seek' });
    fireEvent.change(seek, { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Set source In' }));

    fireEvent.change(seek, { target: { value: '8' } });
    fireEvent.click(screen.getByRole('button', { name: 'Set source Out' }));

    expect(useEditorStore.getState().sourceIn).toBe(2);
    expect(useEditorStore.getState().sourceOut).toBe(8);

    fireEvent.click(screen.getByRole('button', { name: 'Insert source range' }));
    const video1 = useEditorStore.getState().tracks.find((t) => t.id === 'video-1')!;
    expect(video1.clipIds).toHaveLength(1);
    const inserted = useEditorStore.getState().clips[video1.clipIds[0]];
    expect(inserted.inPoint).toBe(2);
    expect(inserted.outPoint).toBe(8);
  });
});
