import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resolveAudioSources } from '../engine/audioMapping.ts';
import { buildExportPlan } from '../engine/exportPlan.ts';
import { AudioMixer } from '../features/effects/AudioMixer.tsx';
import { useEditorStore } from './editorStore.ts';

function seed() {
  useEditorStore.setState(useEditorStore.getInitialState(), true);
  const state = useEditorStore.getState();
  useEditorStore.setState({
    media: {
      voice: {
        id: 'voice', name: 'voice.wav', kind: 'audio', mimeType: 'audio/wav',
        sizeBytes: 1, url: 'blob:voice', durationSec: 6,
      },
      music: {
        id: 'music', name: 'music.wav', kind: 'audio', mimeType: 'audio/wav',
        sizeBytes: 1, url: 'blob:music', durationSec: 6,
      },
      video: {
        id: 'video', name: 'clip.mp4', kind: 'video', mimeType: 'video/mp4',
        sizeBytes: 1, url: 'blob:video', durationSec: 6, width: 640, height: 360,
      },
    },
    mediaOrder: ['voice', 'music', 'video'],
    clips: {
      v1: { id: 'v1', mediaId: 'video', trackId: 'video-1', startOnTimeline: 0, inPoint: 0, outPoint: 6 },
      a1: { id: 'a1', mediaId: 'voice', trackId: 'audio-1', startOnTimeline: 2, inPoint: 0, outPoint: 2 },
      a2: { id: 'a2', mediaId: 'music', trackId: 'audio-2', startOnTimeline: 0, inPoint: 0, outPoint: 6 },
    },
    tracks: state.tracks.map((track) => ({
      ...track,
      clipIds: track.id === 'video-1' ? ['v1'] : track.id === 'audio-1' ? ['a1'] : track.id === 'audio-2' ? ['a2'] : [],
    })),
  });
}

describe('phase 5 audio mixer store, preview mapping and UI', () => {
  beforeEach(seed);
  afterEach(() => {
    cleanup();
    useEditorStore.getState().clearAll();
  });

  it('resolves voice, music and embedded video sources simultaneously', () => {
    const state = useEditorStore.getState();
    const sources = resolveAudioSources(state, 3);
    expect(sources.map((source) => source.trackId)).toEqual(['video-1', 'audio-1', 'audio-2']);
  });

  it('stores track/master mix, carries it to export plan, undo and clear reset', () => {
    const store = useEditorStore.getState();
    store.setTrackAudioMix('audio-2', { volumeDb: -9, pan: -0.5, role: 'music' });
    store.setMasterAudio({
      ducking: { enabled: true, amountDb: 14, thresholdDb: -30, attackMs: 30, releaseMs: 300 },
    });
    let state = useEditorStore.getState();
    expect(state.tracks.find((t) => t.id === 'audio-2')?.audioMix?.volumeDb).toBe(-9);
    expect(state.audioMaster.ducking.enabled).toBe(true);

    const plan = buildExportPlan({
      tracks: state.tracks,
      clips: state.clips,
      media: state.media,
      audioMaster: state.audioMaster,
      resolution: '720p',
    });
    if ('error' in plan) throw new Error(plan.error);
    expect(plan.audioMaster?.ducking.amountDb).toBe(14);
    expect(plan.audioSegments.find((segment) => segment.trackId === 'audio-2')?.trackMix?.pan).toBe(-0.5);
    expect(plan.audioSegments.find((segment) => segment.trackId === 'audio-1')?.trackMix?.role).toBe('voice');

    useEditorStore.getState().undo();
    state = useEditorStore.getState();
    expect(state.audioMaster.ducking.enabled).toBe(false);
    expect(state.tracks.find((t) => t.id === 'audio-2')?.audioMix?.volumeDb).toBe(-9);

    useEditorStore.getState().clearAll();
    state = useEditorStore.getState();
    expect(state.audioMaster.ducking.enabled).toBe(false);
    expect(state.tracks.every((track) => track.audioMix === undefined)).toBe(true);
  });

  it('renders mixer strips, EQ/reverb/compressor, ducking and commits sliders', () => {
    render(<AudioMixer />);
    expect(screen.getByLabelText('Master fader')).toBeInTheDocument();
    expect(screen.getByLabelText('Audio 1 fader')).toBeInTheDocument();
    expect(screen.getByLabelText('Audio 2 pan')).toBeInTheDocument();
    expect(screen.getByLabelText('Audio 2 EQ 100 Hz gain')).toBeInTheDocument();
    expect(screen.getByLabelText('Audio 2 reverb enabled')).toBeInTheDocument();
    expect(screen.getByLabelText('Audio 2 compressor enabled')).toBeInTheDocument();
    expect(screen.getByLabelText('Auto ducking enabled')).toBeInTheDocument();

    const fader = screen.getByLabelText('Audio 2 fader');
    fireEvent.change(fader, { target: { value: '-12' } });
    fireEvent.pointerUp(fader);
    expect(
      useEditorStore.getState().tracks.find((t) => t.id === 'audio-2')?.audioMix?.volumeDb,
    ).toBe(-12);

    fireEvent.click(screen.getByLabelText('Auto ducking enabled'));
    expect(useEditorStore.getState().audioMaster.ducking.enabled).toBe(true);
    fireEvent.click(screen.getByLabelText('Audio 2 reverb enabled'));
    expect(
      useEditorStore.getState().tracks.find((t) => t.id === 'audio-2')?.audioMix?.reverb.enabled,
    ).toBe(true);
  });
});
