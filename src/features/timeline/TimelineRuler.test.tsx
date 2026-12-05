import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BottomTimeline } from '../../app/layout/BottomTimeline.tsx';
import { useEditorStore } from '../../store/editorStore.ts';

describe('TimelineRuler and BottomTimeline', () => {
  beforeEach(() => {
    useEditorStore.getState().clearAll();
  });

  afterEach(() => {
    cleanup();
    useEditorStore.getState().clearAll();
  });

  it('shows "Select media to see the timeline" when no duration is set', () => {
    render(<BottomTimeline />);
    expect(screen.getByText('Select media to see the timeline')).toBeInTheDocument();
  });

  it('renders labeled ticks when a duration is set', () => {
    useEditorStore.setState({
      selectedMediaId: 'asset-1',
      timelineDuration: 10,
      zoom: 50,
      playhead: 0,
    });

    render(<BottomTimeline />);
    expect(screen.queryByText('Select media to see the timeline')).not.toBeInTheDocument();
    expect(screen.getByText('00:00')).toBeInTheDocument();
    expect(screen.getByText('00:02')).toBeInTheDocument();
    expect(screen.getByText('00:10')).toBeInTheDocument();
  });

  it('updates store zoom when Zoom slider changes', () => {
    render(<BottomTimeline />);
    const zoomInput = screen.getByRole('slider', { name: 'Zoom' });
    fireEvent.change(zoomInput, { target: { value: '120' } });

    expect(useEditorStore.getState().zoom).toBe(120);
  });
});
