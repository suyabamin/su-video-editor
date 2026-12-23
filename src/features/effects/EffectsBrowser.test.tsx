import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useEditorStore } from '../../store/editorStore.ts';
import { EffectsBrowser } from './EffectsBrowser.tsx';

describe('EffectsBrowser', () => {
  beforeEach(() => {
    useEditorStore.getState().clearAll();
  });

  afterEach(() => {
    cleanup();
    useEditorStore.getState().clearAll();
  });

  it('filters effects and applies a preset to the selected video clip', () => {
    useEditorStore.setState({
      media: {
        v1: {
          id: 'v1',
          name: 'scene.mp4',
          kind: 'video',
          mimeType: 'video/mp4',
          sizeBytes: 1024,
          url: 'blob:v1',
          durationSec: 10,
        },
      },
      mediaOrder: ['v1'],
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
          mediaId: 'v1',
          trackId: 'video-1',
          startOnTimeline: 0,
          inPoint: 0,
          outPoint: 10,
        },
      },
      selectedClipId: 'c1',
    });

    render(<EffectsBrowser />);
    fireEvent.change(screen.getByLabelText('Search effects'), { target: { value: 'Black' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply Black & White (Desaturate)' }));

    expect(useEditorStore.getState().clips.c1.saturation).toBe(0);
  });
});
