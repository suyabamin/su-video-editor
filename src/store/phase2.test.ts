import { beforeEach, describe, expect, it } from 'vitest';
import { useEditorStore } from './editorStore.ts';

describe('phase 2 store: markers, solo, trim tools', () => {
  beforeEach(() => { useEditorStore.getState().clearAll(); });

  it('adds, jumps and removes markers', () => {
    const s = useEditorStore.getState();
    s.setPlayhead(0);
    // timelineDuration 0 without clips; marker still recorded at playhead
    s.addMarkerAtPlayhead();
    expect(useEditorStore.getState().markers).toHaveLength(1);
    const id = useEditorStore.getState().markers[0].id;
    useEditorStore.getState().removeMarkerById(id);
    expect(useEditorStore.getState().markers).toHaveLength(0);
  });

  it('toggles track solo', () => {
    useEditorStore.getState().setTrackSolo('audio-1', true);
    expect(useEditorStore.getState().tracks.find((t) => t.id === 'audio-1')?.solo).toBe(true);
    useEditorStore.getState().setTrackSolo('audio-1', false);
    expect(useEditorStore.getState().tracks.find((t) => t.id === 'audio-1')?.solo).toBe(false);
  });

  it('sets trim mode', () => {
    useEditorStore.getState().setTrimMode('ripple');
    expect(useEditorStore.getState().trimMode).toBe('ripple');
  });
});
