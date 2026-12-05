import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useEditorStore } from '../../store/editorStore.ts';
import { Transport } from './Transport.tsx';

describe('Transport', () => {
  beforeEach(() => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    useEditorStore.getState().clearAll();
  });

  afterEach(() => {
    cleanup();
    useEditorStore.getState().clearAll();
    vi.restoreAllMocks();
  });

  it('disables Play and Seek controls when no media is selected', () => {
    render(<Transport />);

    expect(screen.getByRole('button', { name: 'Play' })).toBeDisabled();
    expect(screen.getByRole('slider', { name: 'Seek' })).toBeDisabled();
    expect(screen.getByText('00:00 / 00:00')).toBeInTheDocument();
  });

  it('toggles Play to Pause and sets isPlaying true', () => {
    useEditorStore.setState({
      selectedMediaId: 'asset-1',
      timelineDuration: 30,
      playhead: 0,
      isPlaying: false,
    });

    render(<Transport />);
    const playButton = screen.getByRole('button', { name: 'Play' });
    expect(playButton).not.toBeDisabled();

    fireEvent.click(playButton);
    expect(useEditorStore.getState().isPlaying).toBe(true);
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(useEditorStore.getState().isPlaying).toBe(false);
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
  });

  it('updates store playhead when Seek input changes', () => {
    useEditorStore.setState({
      selectedMediaId: 'asset-1',
      timelineDuration: 45,
      playhead: 0,
      isPlaying: false,
    });

    render(<Transport />);
    const seek = screen.getByRole('slider', { name: 'Seek' });
    fireEvent.change(seek, { target: { value: '12.5' } });

    expect(useEditorStore.getState().playhead).toBe(12.5);
    expect(screen.getByText('00:12 / 00:45')).toBeInTheDocument();
  });
});
