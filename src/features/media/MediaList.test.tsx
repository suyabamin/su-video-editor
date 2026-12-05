import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useEditorStore } from '../../store/editorStore.ts';
import { MediaList } from './MediaList.tsx';

describe('MediaList', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'URL',
      Object.assign(URL, {
        createObjectURL: vi.fn(() => 'blob:mock/1'),
        revokeObjectURL: vi.fn(),
      }),
    );
    useEditorStore.getState().clearAll();
  });

  afterEach(() => {
    cleanup();
    useEditorStore.getState().clearAll();
    vi.restoreAllMocks();
  });

  it('renders "No media yet" when empty', () => {
    render(<MediaList />);
    expect(screen.getByText('No media yet')).toBeInTheDocument();
  });

  it('renders a media row and removes it when Remove is clicked', () => {
    useEditorStore.setState({
      media: {
        'asset-1': {
          id: 'asset-1',
          name: 'intro.mp4',
          kind: 'video',
          mimeType: 'video/mp4',
          sizeBytes: 2048,
          url: 'blob:mock/intro',
          durationSec: 65,
          width: 1280,
          height: 720,
        },
        'asset-2': {
          id: 'asset-2',
          name: 'poster.png',
          kind: 'image',
          mimeType: 'image/png',
          sizeBytes: 1024,
          url: 'blob:mock/poster',
          durationSec: 0,
        },
      },
      mediaOrder: ['asset-1', 'asset-2'],
    });

    render(<MediaList />);
    expect(screen.getByText('intro.mp4')).toBeInTheDocument();
    expect(screen.getByText('01:05')).toBeInTheDocument();
    expect(screen.getByText('poster.png')).toBeInTheDocument();
    expect(screen.queryByText('00:00')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Remove intro.mp4' }));
    expect(screen.queryByText('intro.mp4')).not.toBeInTheDocument();
    expect(useEditorStore.getState().mediaOrder).toEqual(['asset-2']);
  });
});
