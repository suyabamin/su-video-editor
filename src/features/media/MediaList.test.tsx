import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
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

  it('lists matching tracks per media kind and adds clip to chosen track', () => {
    useEditorStore.setState({
      media: {
        'asset-img': {
          id: 'asset-img',
          name: 'poster.png',
          kind: 'image',
          mimeType: 'image/png',
          sizeBytes: 1024,
          url: 'blob:mock/poster',
          durationSec: 0,
        },
        'asset-aud': {
          id: 'asset-aud',
          name: 'bgm.mp3',
          kind: 'audio',
          mimeType: 'audio/mpeg',
          sizeBytes: 4096,
          url: 'blob:mock/bgm',
          durationSec: 20,
        },
      },
      mediaOrder: ['asset-img', 'asset-aud'],
    });

    render(<MediaList />);

    const imgSelect = screen.getByLabelText('Track for poster.png');
    const imgOptions = within(imgSelect)
      .getAllByRole('option')
      .map((opt) => opt.textContent);
    expect(imgOptions).toEqual(['Video 1', 'Video 2']);
    expect(imgOptions).not.toContain('Audio 1');

    const audSelect = screen.getByLabelText('Track for bgm.mp3');
    const audOptions = within(audSelect)
      .getAllByRole('option')
      .map((opt) => opt.textContent);
    expect(audOptions).toEqual(['Audio 1', 'Audio 2']);

    fireEvent.change(imgSelect, { target: { value: 'video-2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add poster.png to timeline' }));

    const video2 = useEditorStore.getState().tracks.find((t) => t.id === 'video-2');
    expect(video2?.clipIds).toHaveLength(1);
  });
});
