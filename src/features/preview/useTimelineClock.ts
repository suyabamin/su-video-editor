import { useEffect } from 'react';
import { useEditorStore } from '../../store/editorStore.ts';
import { advancePlayhead } from './clockMath.ts';

/**
 * Shared non-video playback clock:
 * - When a <video> element is actively driving playback, PreviewCanvas's video loop owns the playhead.
 * - Otherwise (audio-only timeline, image clip, or gap), this hook advances the store playhead
 *   via requestAnimationFrame until timelineDuration is reached.
 */
export function useTimelineClock(videoDrivingClock: boolean): void {
  const isPlaying = useEditorStore((s) => s.isPlaying);
  const timelineDuration = useEditorStore((s) => s.timelineDuration);
  const setPlayhead = useEditorStore((s) => s.setPlayhead);
  const setIsPlaying = useEditorStore((s) => s.setIsPlaying);

  useEffect(() => {
    if (!isPlaying || videoDrivingClock) return;

    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const deltaSec = (now - lastTime) / 1000;
      lastTime = now;

      const state = useEditorStore.getState();
      const result = advancePlayhead(state.playhead, deltaSec, timelineDuration);
      setPlayhead(result.playhead);

      if (result.ended) {
        setIsPlaying(false);
        return;
      }
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [isPlaying, videoDrivingClock, timelineDuration, setPlayhead, setIsPlaying]);
}
