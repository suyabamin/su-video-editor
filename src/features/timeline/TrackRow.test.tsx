import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useEditorStore } from '../../store/editorStore.ts';
import { TrackRow } from './TrackRow.tsx';

describe('TrackRow', () => {
  beforeEach(() => {
    useEditorStore.getState().clearAll();
    useEditorStore.setState({
      media: {
        m1: {
          id: 'm1',
          name: 'scene.mp4',
          kind: 'video',
          mimeType: 'video/mp4',
          sizeBytes: 2048,
          url: 'blob:mock/scene',
          durationSec: 10,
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
          startOnTimeline: 2,
          inPoint: 0,
          outPoint: 6,
        },
      },
      timelineDuration: 10,
      zoom: 50,
    });
  });

  afterEach(() => {
    cleanup();
    useEditorStore.getState().clearAll();
    vi.restoreAllMocks();
  });

  it('selects a clip when clicked', () => {
    const track = useEditorStore.getState().tracks[0];
    render(<TrackRow track={track} />);

    fireEvent.click(screen.getByRole('button', { name: 'Clip scene.mp4' }));
    expect(useEditorStore.getState().selectedClipId).toBe('c1');
  });

  it('does not move the clip on pointer drag under 4 pixels', () => {
    const track = useEditorStore.getState().tracks[0];
    render(<TrackRow track={track} />);

    const clipEl = screen.getByRole('button', { name: 'Clip scene.mp4' });
    fireEvent.pointerDown(clipEl, { clientX: 100 });
    fireEvent.pointerMove(window, { clientX: 103 });
    fireEvent.pointerUp(window, { clientX: 103 });

    expect(useEditorStore.getState().clips.c1.startOnTimeline).toBe(2);
  });

  it('moves the clip on pointer drag of 4 pixels or more', () => {
    const track = useEditorStore.getState().tracks[0];
    render(<TrackRow track={track} />);

    const clipEl = screen.getByRole('button', { name: 'Clip scene.mp4' });
    fireEvent.pointerDown(clipEl, { clientX: 100 });
    fireEvent.pointerMove(window, { clientX: 150 });
    fireEvent.pointerUp(window, { clientX: 150 });

    // 50 px at zoom 50 = +1 second -> start becomes 3
    expect(useEditorStore.getState().clips.c1.startOnTimeline).toBe(3);
  });

  it('shows trim handles when selected and trims right edge on pointer drag', () => {
    useEditorStore.setState({ selectedClipId: 'c1' });
    const track = useEditorStore.getState().tracks[0];
    render(<TrackRow track={track} />);

    const rightHandle = screen.getByLabelText('Trim right');
    fireEvent.pointerDown(rightHandle, { clientX: 300 });
    fireEvent.pointerMove(window, { clientX: 250 });
    fireEvent.pointerUp(window, { clientX: 250 });

    // -50 px at zoom 50 = -1 second -> outPoint becomes 5
    expect(useEditorStore.getState().clips.c1.outPoint).toBe(5);
  });
});
