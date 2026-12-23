import { beforeEach, describe, expect, it } from 'vitest';
import { useEditorStore } from './editorStore.ts';

describe('editorStore NLE actions', () => {
  beforeEach(() => {
    useEditorStore.getState().clearAll();
    useEditorStore.setState({
      media: {
        v1: {
          id: 'v1',
          name: 'clip.mp4',
          kind: 'video',
          mimeType: 'video/mp4',
          sizeBytes: 4096,
          url: 'blob:v1',
          durationSec: 15,
        },
      },
      mediaOrder: ['v1'],
      tracks: [
        {
          id: 'video-1',
          kind: 'video',
          name: 'Video 1',
          clipIds: ['c1', 'c2'],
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
          outPoint: 5,
        },
        c2: {
          id: 'c2',
          mediaId: 'v1',
          trackId: 'video-1',
          startOnTimeline: 5,
          inPoint: 0,
          outPoint: 5,
        },
      },
      selectedClipId: 'c1',
      timelineDuration: 15,
    });
  });

  it('duplicates selected clip after existing clips and is undoable', () => {
    useEditorStore.getState().duplicateSelectedClip();
    const track = useEditorStore.getState().tracks[0];
    expect(track.clipIds).toHaveLength(3);
    const createdId = useEditorStore.getState().selectedClipId!;
    expect(useEditorStore.getState().clips[createdId].startOnTimeline).toBe(10);

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().tracks[0].clipIds).toHaveLength(2);
  });

  it('ripple deletes selected clip and closes the gap', () => {
    useEditorStore.getState().rippleDeleteSelectedClip();
    expect(useEditorStore.getState().clips.c1).toBeUndefined();
    expect(useEditorStore.getState().clips.c2.startOnTimeline).toBe(0);

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().clips.c1).toBeDefined();
    expect(useEditorStore.getState().clips.c2.startOnTimeline).toBe(5);
  });

  it('splits a clip at an explicit time for the Razor tool', () => {
    useEditorStore.getState().splitClipAt('c1', 2);
    expect(useEditorStore.getState().tracks[0].clipIds).toHaveLength(3);
    expect(useEditorStore.getState().clips.c1.outPoint).toBe(2);
  });

  it('toggles track visibility and steps playhead by frames', () => {
    useEditorStore.getState().setTrackHidden('video-1', true);
    expect(useEditorStore.getState().tracks[0].hidden).toBe(true);

    useEditorStore.getState().setPlayhead(1);
    useEditorStore.getState().stepPlayheadFrame(3, 30);
    expect(useEditorStore.getState().playhead).toBeCloseTo(1.1, 5);
  });
});

describe('toggleClipEnhancement', () => {
  it('adds then toggles an audio enhancement config and is undoable', () => {
    useEditorStore.getState().toggleClipEnhancement('c1', {
      kind: 'audio',
      config: { type: 'stabilizer', enabled: true, targetLoudness: -16 },
    });
    expect(useEditorStore.getState().clips.c1.audioEffects).toEqual([
      { type: 'stabilizer', enabled: true, targetLoudness: -16 },
    ]);
    useEditorStore.getState().toggleClipEnhancement('c1', {
      kind: 'audio',
      config: { type: 'stabilizer', enabled: true, targetLoudness: -16 },
    });
    expect(useEditorStore.getState().clips.c1.audioEffects?.[0].enabled).toBe(false);
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().clips.c1.audioEffects?.[0].enabled).toBe(true);
  });
});
