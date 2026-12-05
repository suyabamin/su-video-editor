import { useEffect, useRef } from 'react';
import { pixelsToSeconds, secondsToPixels } from '../../engine/timeline.ts';
import { useEditorStore } from '../../store/editorStore.ts';

export function Playhead() {
  const playhead = useEditorStore((s) => s.playhead);
  const zoom = useEditorStore((s) => s.zoom);
  const setPlayhead = useEditorStore((s) => s.setPlayhead);
  const lineRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const line = lineRef.current;
    const track = line?.parentElement;
    if (!track) return;

    let dragging = false;

    const updateFromClientX = (clientX: number) => {
      const rect = track.getBoundingClientRect();
      const offsetX = clientX - rect.left;
      const currentZoom = useEditorStore.getState().zoom;
      setPlayhead(pixelsToSeconds(offsetX, currentZoom));
    };

    const handlePointerDown = (event: PointerEvent) => {
      dragging = true;
      updateFromClientX(event.clientX);
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!dragging) return;
      updateFromClientX(event.clientX);
    };

    const handlePointerUp = () => {
      dragging = false;
    };

    track.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);

    return () => {
      track.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [setPlayhead]);

  const leftPx = secondsToPixels(playhead, zoom);

  return (
    <div
      ref={lineRef}
      className="cf-playhead"
      style={{ left: `${leftPx}px` }}
      aria-label="Playhead"
    />
  );
}
