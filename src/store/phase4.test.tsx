import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { defaultColorGrade } from '../engine/colorGrade.ts';
import { buildExportPlan } from '../engine/exportPlan.ts';
import { buildFFmpegCommand } from '../engine/ffmpegCommand.ts';
import { parseCubeLut } from '../engine/lut.ts';
import { ColorPanel } from '../features/effects/ColorPanel.tsx';
import { useEditorStore } from './editorStore.ts';

const SWAP = `LUT_3D_SIZE 2
0 0 0
0 0 1
0 1 0
0 1 1
1 0 0
1 0 1
1 1 0
1 1 1
`;

function seed() {
  useEditorStore.setState(useEditorStore.getInitialState(), true);
  const s = useEditorStore.getState();
  const track = s.tracks.find((t) => t.kind === 'video')!;
  useEditorStore.setState({
    media: {
      m1: {
        id: 'm1', name: 'a.mp4', kind: 'video', mimeType: 'video/mp4',
        sizeBytes: 1, url: 'blob:x', durationSec: 4, width: 640, height: 360,
      },
    },
    mediaOrder: ['m1'],
    clips: {
      c1: { id: 'c1', mediaId: 'm1', trackId: track.id, startOnTimeline: 0, inPoint: 0, outPoint: 4 },
    },
    tracks: s.tracks.map((t) => (t.id === track.id ? { ...t, clipIds: ['c1'] } : t)),
    selectedClipId: 'c1',
  });
}

describe('phase 4 color store, export and UI', () => {
  beforeEach(seed);
  afterEach(() => {
    cleanup();
    useEditorStore.getState().clearAll();
  });

  it('sets grade, preset, LUT, bypass, undo and clear-session removes LUTs', () => {
    const lut = parseCubeLut(SWAP, 'swap.cube', 'lut-swap');
    useEditorStore.getState().importLutForClip('c1', lut);
    expect(useEditorStore.getState().luts['lut-swap']).toBeDefined();
    expect(useEditorStore.getState().clips.c1.colorGrade?.lutId).toBe('lut-swap');

    useEditorStore.getState().applyColorPresetToClip('c1', 'warm-documentary');
    expect(useEditorStore.getState().clips.c1.colorGrade?.temperature).toBeGreaterThan(0);
    expect(useEditorStore.getState().clips.c1.colorGrade?.lutId).toBe('lut-swap');

    useEditorStore.getState().setColorBypass(true);
    expect(useEditorStore.getState().colorBypass).toBe(true);

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().clips.c1.colorGrade?.presetId).toBeUndefined();

    useEditorStore.getState().clearAll();
    expect(useEditorStore.getState().luts).toEqual({});
    expect(useEditorStore.getState().colorBypass).toBe(false);
  });

  it('export plan bakes the whole grade into one LUT file; ffmpeg uses lut3d/unsharp only', () => {
    const lut = parseCubeLut(SWAP, 'swap.cube', 'lut-swap');
    useEditorStore.getState().importLutForClip('c1', lut);
    useEditorStore.getState().setColorGrade('c1', {
      ...defaultColorGrade(),
      exposure: 0.4,
      shadows: 0.5,
      vibrance: 0.3,
      sharpness: 0.5,
      lutId: 'lut-swap',
      lutIntensity: 0.5,
      hsl: { red: { saturation: 0.4, luminance: 0.1 } },
    });
    const state = useEditorStore.getState();
    const plan = buildExportPlan({
      tracks: state.tracks, clips: state.clips, media: state.media,
      luts: state.luts, resolution: '720p',
    });
    if ('error' in plan) throw new Error(plan.error);
    expect(plan.lutFiles).toHaveLength(1);
    expect(plan.lutFiles?.[0].name).toBe('lut0.cube');
    expect(plan.videoSegments[0].lutFile).toBe('lut0.cube');

    const cmd = buildFFmpegCommand(plan, new Set());
    const filter = cmd.args[cmd.args.indexOf('-filter_complex') + 1];
    expect(filter).toContain("lut3d=file='lut0.cube':interp=tetrahedral");
    // Grade math is baked into the cube; no separate approximation filters.
    expect(filter).not.toContain('curves=master=');
    expect(filter).not.toContain('vibrance=');
    expect(filter).not.toContain('huesaturation=');
    expect(plan.lutFiles?.[0].content).toContain('LUT_3D_SIZE 33');
    expect(filter).toContain('unsharp=5:5:0.45');
  });

  it('renders color panel sliders, presets, scopes, curves and LUT import', () => {
    render(<ColorPanel />);
    expect(screen.getByLabelText('Temperature')).toBeInTheDocument();
    expect(screen.getByLabelText('Histogram scope')).toBeInTheDocument();
    expect(screen.getByLabelText('Waveform scope')).toBeInTheDocument();
    expect(screen.getByLabelText('Curves editor')).toBeInTheDocument();
    expect(screen.getByLabelText('Import cube LUT')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Vivid Travel' }));
    expect(useEditorStore.getState().clips.c1.colorGrade?.presetId).toBe('vivid-travel');

    const exposure = screen.getByLabelText('Exposure');
    fireEvent.change(exposure, { target: { value: '40' } });
    fireEvent.pointerUp(exposure);
    expect(useEditorStore.getState().clips.c1.colorGrade?.exposure).toBeCloseTo(0.4, 6);

    fireEvent.click(screen.getByRole('button', { name: 'After' }));
    expect(useEditorStore.getState().colorBypass).toBe(true);
    expect(screen.getByRole('button', { name: 'Before' })).toHaveAttribute('aria-pressed', 'true');
  });
});
