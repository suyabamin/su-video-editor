import { beforeEach, describe, expect, it } from 'vitest';
import { useEditorStore } from './editorStore.ts';

function resetStore() {
  useEditorStore.setState(useEditorStore.getInitialState(), true);
}

describe('phase 3 keyframe store actions', () => {
  beforeEach(resetStore);

  it('adds keyframe at playhead, animates value, undo/redo restores', () => {
    const s = useEditorStore.getState();
    // Seed a clip directly (import path is covered elsewhere).
    const track = s.tracks.find((t) => t.kind === 'video')!;
    useEditorStore.setState({
      media: {
        m1: {
          id: 'm1', name: 'a.mp4', kind: 'video', mimeType: 'video/mp4',
          sizeBytes: 1, url: 'blob:x', durationSec: 4, width: 640, height: 360,
        },
      },
      clips: {
        c1: {
          id: 'c1', mediaId: 'm1', trackId: track.id,
          startOnTimeline: 0, inPoint: 0, outPoint: 4,
        },
      },
      tracks: s.tracks.map((t) => (t.id === track.id ? { ...t, clipIds: ['c1'] } : t)),
      selectedClipId: 'c1',
      playhead: 0,
    });

    useEditorStore.getState().toggleKeyframeAtPlayhead('c1', 'scale');
    expect(useEditorStore.getState().clips.c1.keyframes?.scale).toHaveLength(1);

    useEditorStore.setState({ playhead: 4 });
    useEditorStore.getState().toggleKeyframeAtPlayhead('c1', 'scale');
    useEditorStore.getState().setMotionValue('c1', 'scale', 2);
    const kfs = useEditorStore.getState().clips.c1.keyframes?.scale ?? [];
    expect(kfs).toHaveLength(2);
    expect(kfs[1].value).toBe(2);

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().clips.c1.keyframes?.scale?.[1].value).toBe(1);
    useEditorStore.getState().redo();
    expect(useEditorStore.getState().clips.c1.keyframes?.scale?.[1].value).toBe(2);

    useEditorStore.getState().applyPanZoom('c1', 'pan-left');
    expect(useEditorStore.getState().clips.c1.keyframes?.positionX).toHaveLength(2);

    useEditorStore.getState().setClipCrop('c1', { left: 10, right: 0, top: 5, bottom: 99 });
    expect(useEditorStore.getState().clips.c1.crop).toEqual({
      left: 10, right: 0, top: 5, bottom: 45,
    });
  });
});
