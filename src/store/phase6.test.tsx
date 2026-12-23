import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildExportPlan } from '../engine/exportPlan.ts';
import { CompositingPanel } from '../features/effects/CompositingPanel.tsx';
import { useEditorStore } from './editorStore.ts';

function seed() {
  useEditorStore.setState(useEditorStore.getInitialState(), true);
  const state = useEditorStore.getState();
  useEditorStore.setState({
    media: {
      bg: { id: 'bg', name: 'bg.mp4', kind: 'video', mimeType: 'video/mp4', sizeBytes: 1, url: 'blob:bg', durationSec: 6 },
      fg: { id: 'fg', name: 'fg.mp4', kind: 'video', mimeType: 'video/mp4', sizeBytes: 1, url: 'blob:fg', durationSec: 6 },
    },
    mediaOrder: ['bg', 'fg'],
    clips: {
      bg1: { id: 'bg1', mediaId: 'bg', trackId: 'video-1', startOnTimeline: 0, inPoint: 0, outPoint: 6 },
      fg1: { id: 'fg1', mediaId: 'fg', trackId: 'video-2', startOnTimeline: 0, inPoint: 0, outPoint: 6 },
    },
    tracks: state.tracks.map((track) => ({
      ...track,
      clipIds: track.id === 'video-1' ? ['bg1'] : track.id === 'video-2' ? ['fg1'] : [],
    })),
    selectedClipId: 'fg1',
    timelineDuration: 6,
  });
}

describe('phase 6 compositing store and UI', () => {
  beforeEach(seed);
  afterEach(() => {
    cleanup();
    useEditorStore.getState().clearAll();
  });

  it('stores chroma/mask/blend, undo restores, export plan carries them', () => {
    const store = useEditorStore.getState();
    store.setClipCompositing('fg1', {
      chromaKey: { enabled: true, color: '#00ff00', similarity: 0.3 },
      mask: { enabled: true, shape: 'ellipse', featherPct: 8 },
      blendMode: 'multiply',
    });
    let state = useEditorStore.getState();
    expect(state.clips.fg1.chromaKey?.enabled).toBe(true);
    expect(state.clips.fg1.mask?.shape).toBe('ellipse');
    expect(state.clips.fg1.blendMode).toBe('multiply');

    const plan = buildExportPlan({ tracks: state.tracks, clips: state.clips, media: state.media, resolution: '720p' });
    if ('error' in plan) throw new Error(plan.error);
    expect(plan.videoSegments[1].blendMode).toBe('multiply');

    useEditorStore.getState().undo();
    state = useEditorStore.getState();
    expect(state.clips.fg1.blendMode).toBeUndefined();
  });

  it('adds adjustment layer and grades it through color store action', () => {
    useEditorStore.getState().setPlayhead(1);
    useEditorStore.getState().addAdjustmentClip();
    let state = useEditorStore.getState();
    const adjustment = Object.values(state.clips).find((clip) => clip.adjustment);
    expect(adjustment).toBeDefined();
    expect(state.tracks.find((track) => track.kind === 'adjustment')?.clipIds).toContain(adjustment?.id);

    useEditorStore.getState().setColorGrade(adjustment!.id, { saturation: -1, exposure: 0.2 });
    state = useEditorStore.getState();
    expect(state.clips[adjustment!.id].colorGrade?.saturation).toBe(-1);

    const plan = buildExportPlan({ tracks: state.tracks, clips: state.clips, media: state.media, resolution: '720p' });
    if ('error' in plan) throw new Error(plan.error);
    expect(plan.adjustmentSegments).toHaveLength(1);
    expect(plan.adjustmentSegments?.[0].timelineStart).toBe(1);
  });

  it('creates nested sequence snapshot without removing originals', () => {
    useEditorStore.getState().setPlayhead(6);
    useEditorStore.getState().createNestedSequence();
    const state = useEditorStore.getState();
    const nested = Object.values(state.clips).find((clip) => clip.nested);
    expect(nested).toBeDefined();
    expect(nested?.nested?.duration).toBe(6);
    expect(state.clips.bg1).toBeDefined();
    expect(state.clips.fg1).toBeDefined();
    expect(Object.keys(nested?.nested?.clips ?? {})).toEqual(expect.arrayContaining(['bg1', 'fg1']));
  });

  it('renders compositing controls and commits blend/chroma/mask', () => {
    const clip = useEditorStore.getState().clips.fg1;
    render(<CompositingPanel clip={clip} />);
    expect(screen.getByLabelText('Blend mode')).toBeInTheDocument();
    expect(screen.getByLabelText('Enable chroma key')).toBeInTheDocument();
    expect(screen.getByLabelText('Chroma key color')).toBeInTheDocument();
    expect(screen.getByLabelText('Enable mask')).toBeInTheDocument();
    expect(screen.getByLabelText('Mask feather')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Blend mode'), { target: { value: 'screen' } });
    fireEvent.click(screen.getByLabelText('Enable chroma key'));
    fireEvent.click(screen.getByLabelText('Enable mask'));
    const updated = useEditorStore.getState().clips.fg1;
    expect(updated.blendMode).toBe('screen');
    expect(updated.chromaKey?.enabled).toBe(true);
    expect(updated.mask?.enabled).toBe(true);
  });
});
