import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useEditorStore } from '../../store/editorStore.ts';
import { EditToolbar } from '../timeline/EditToolbar.tsx';
import { PropertiesPanel } from './PropertiesPanel.tsx';
import { TrackControls } from './TrackControls.tsx';

describe('PropertiesPanel and TrackControls', () => {
  beforeEach(() => {
    useEditorStore.getState().clearAll();
  });

  afterEach(() => {
    cleanup();
    useEditorStore.getState().clearAll();
  });

  it('shows empty state text when no clip is selected', () => {
    render(<PropertiesPanel />);
    expect(screen.getByText('Select a clip to edit its properties.')).toBeInTheDocument();
  });

  it('disables volume and fade controls for image clips while keeping rotate and flip enabled', () => {
    useEditorStore.setState({
      media: {
        img1: {
          id: 'img1',
          name: 'still.png',
          kind: 'image',
          mimeType: 'image/png',
          sizeBytes: 512,
          url: 'blob:img1',
          durationSec: 0,
        },
      },
      mediaOrder: ['img1'],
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
          mediaId: 'img1',
          trackId: 'video-1',
          startOnTimeline: 0,
          inPoint: 0,
          outPoint: 5,
        },
      },
      selectedClipId: 'c1',
    });

    render(<PropertiesPanel />);
    expect(screen.getByLabelText('Speed')).toBeDisabled();
    expect(screen.getByLabelText('Volume')).toBeDisabled();
    expect(screen.getByLabelText('Fade in seconds')).toBeDisabled();
    expect(screen.getByLabelText('Fade out seconds')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Rotate clockwise' })).not.toBeDisabled();
    expect(screen.getByRole('button', { name: 'Flip H' })).not.toBeDisabled();
  });

  it('updates clip rotation in store when rotate button is clicked', () => {
    useEditorStore.setState({
      media: {
        v1: {
          id: 'v1',
          name: 'clip.mp4',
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

    render(<PropertiesPanel />);
    fireEvent.click(screen.getByRole('button', { name: 'Rotate clockwise' }));
    expect(useEditorStore.getState().clips.c1.rotation).toBe(90);

    fireEvent.click(screen.getByRole('button', { name: 'Flip H' }));
    expect(useEditorStore.getState().clips.c1.flipH).toBe(true);
  });

  it('toggles track mute button aria-pressed state', () => {
    const track = useEditorStore.getState().tracks[0];
    const { rerender } = render(<TrackControls track={track} />);

    const muteBtn = screen.getByRole('button', { name: `Mute ${track.name}` });
    expect(muteBtn).toHaveAttribute('aria-pressed', 'false');

    act(() => {
      fireEvent.click(muteBtn);
    });
    const updatedTrack = useEditorStore.getState().tracks[0];
    rerender(<TrackControls track={updatedTrack} />);

    expect(updatedTrack.muted).toBe(true);
    expect(screen.getByRole('button', { name: `Mute ${track.name}` })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('updates text content in the store on blur and adds a text clip via EditToolbar', () => {
    render(
      <>
        <EditToolbar />
        <PropertiesPanel />
      </>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Add text' }));

    const textTrack = useEditorStore.getState().tracks.find((t) => t.id === 'text-1')!;
    expect(textTrack.clipIds).toHaveLength(1);
    const clipId = textTrack.clipIds[0];

    const textInput = screen.getByLabelText('Text content');
    fireEvent.change(textInput, { target: { value: 'Hello World' } });
    // Committed on blur, not on every keystroke.
    expect(useEditorStore.getState().clips[clipId].text).toBe('Your text');

    fireEvent.blur(textInput);
    expect(useEditorStore.getState().clips[clipId].text).toBe('Hello World');
  });

  it('commits typed text on unmount when selection changes before blur', () => {
    const { unmount } = render(
      <>
        <EditToolbar />
        <PropertiesPanel />
      </>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Add text' }));
    const clipId = useEditorStore.getState().tracks.find((t) => t.id === 'text-1')!.clipIds[0];

    const textInput = screen.getByLabelText('Text content');
    fireEvent.change(textInput, { target: { value: 'বাংলা টেক্সট' } });
    // No blur/Enter: selecting another clip unmounts the form.
    unmount();

    expect(useEditorStore.getState().clips[clipId].text).toBe('বাংলা টেক্সট');
  });

  it('lists three fonts in Font select and updates clip fontId in store', () => {
    useEditorStore.getState().addTextClip(0);
    const clipId = useEditorStore.getState().tracks.find((t) => t.id === 'text-1')!.clipIds[0];

    render(<PropertiesPanel />);
    const fontSelect = screen.getByLabelText('Font') as HTMLSelectElement;
    const optionLabels = Array.from(fontSelect.options).map((o) => o.text);
    expect(optionLabels).toEqual(['Roboto', 'Imperial Script', 'Tiro Bangla']);
    expect(screen.getByText('Sample 123')).toBeInTheDocument();

    fireEvent.change(fontSelect, { target: { value: 'tiro-bangla-regular' } });
    expect(useEditorStore.getState().clips[clipId].fontId).toBe('tiro-bangla-regular');
  });

  it('hides Effects section for audio clips and updates/resets effects for video clips', () => {
    useEditorStore.setState({
      media: {
        v1: {
          id: 'v1',
          name: 'clip.mp4',
          kind: 'video',
          mimeType: 'video/mp4',
          sizeBytes: 1024,
          url: 'blob:v1',
          durationSec: 10,
        },
        a1: {
          id: 'a1',
          name: 'bgm.mp3',
          kind: 'audio',
          mimeType: 'audio/mpeg',
          sizeBytes: 512,
          url: 'blob:a1',
          durationSec: 10,
        },
      },
      mediaOrder: ['v1', 'a1'],
      tracks: [
        {
          id: 'video-1',
          kind: 'video',
          name: 'Video 1',
          clipIds: ['cv'],
          muted: false,
          locked: false,
        },
        {
          id: 'audio-1',
          kind: 'audio',
          name: 'Audio 1',
          clipIds: ['ca'],
          muted: false,
          locked: false,
        },
      ],
      clips: {
        cv: {
          id: 'cv',
          mediaId: 'v1',
          trackId: 'video-1',
          startOnTimeline: 0,
          inPoint: 0,
          outPoint: 10,
        },
        ca: {
          id: 'ca',
          mediaId: 'a1',
          trackId: 'audio-1',
          startOnTimeline: 0,
          inPoint: 0,
          outPoint: 10,
        },
      },
      selectedClipId: 'ca',
    });

    const { rerender } = render(<PropertiesPanel />);
    expect(screen.queryByLabelText('Brightness')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Reset effects')).not.toBeInTheDocument();

    act(() => {
      useEditorStore.getState().selectClip('cv');
    });
    rerender(<PropertiesPanel />);

    const brightness = screen.getByLabelText('Brightness');
    fireEvent.change(brightness, { target: { value: '40' } });
    fireEvent.pointerUp(brightness);
    expect(useEditorStore.getState().clips.cv.brightness).toBeCloseTo(0.4, 6);

    fireEvent.click(screen.getByRole('button', { name: 'Reset effects' }));
    expect(useEditorStore.getState().clips.cv.brightness).toBe(0);
  });
});
