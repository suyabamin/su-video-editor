import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import {
  panelSizeOf,
  resizePanel,
  type PanelKind,
} from '../../lib/panelResize.ts';
import { useEditorStore } from '../../store/editorStore.ts';

const LABELS: Record<PanelKind, string> = {
  left: 'Resize project panel',
  right: 'Resize inspector panel',
  timeline: 'Resize timeline panel',
};

/**
 * Drag handle on a panel edge. Pointer drag (mouse/touch) and keyboard
 * arrows both resize; size lives in memory only (session-only layout).
 */
export function ResizeHandle({ kind }: { kind: PanelKind }) {
  const panelSizes = useEditorStore((s) => s.panelSizes);
  const setPanelSize = useEditorStore((s) => s.setPanelSize);
  const dragRef = useRef<{ startPos: number; startSize: number } | null>(null);
  const vertical = kind !== 'timeline';
  const size = panelSizeOf(panelSizes, kind);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragRef.current = {
      startPos: vertical ? event.clientX : event.clientY,
      startSize: size,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const pos = vertical ? event.clientX : event.clientY;
    // Timeline handle sits on the top edge: dragging up grows the timeline.
    const delta = kind === 'timeline' ? drag.startPos - pos : pos - drag.startPos;
    setPanelSize(kind, resizePanel(kind, drag.startSize, delta));
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 24 : 8;
    let delta: number;
    if (vertical && event.key === 'ArrowRight') delta = step;
    else if (vertical && event.key === 'ArrowLeft') delta = -step;
    else if (!vertical && event.key === 'ArrowUp') delta = step;
    else if (!vertical && event.key === 'ArrowDown') delta = -step;
    else return;
    event.preventDefault();
    setPanelSize(kind, resizePanel(kind, size, delta));
  };

  return (
    <div
      className={`cf-resize-handle cf-resize-${kind}`}
      role="separator"
      tabIndex={0}
      aria-label={LABELS[kind]}
      aria-orientation={vertical ? 'vertical' : 'horizontal'}
      aria-valuenow={size}
      title={`${LABELS[kind]} (drag or arrow keys)`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onKeyDown={onKeyDown}
    />
  );
}
