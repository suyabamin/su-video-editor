import { useEffect, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { withTextDefaults } from '../../engine/clipDefaults.ts';
import { clipEnd, clipTimelineDuration } from '../../engine/clipOps.ts';
import { pixelsToSeconds, secondsToPixels } from '../../engine/timeline.ts';
import type { Clip, ClipId, Track } from '../../engine/types.ts';
import { useEditorStore } from '../../store/editorStore.ts';
import { TrackControls } from '../properties/TrackControls.tsx';

const DRAG_THRESHOLD_PX = 4;

interface DragState {
  clipId: ClipId;
  mode: 'move' | 'trim-left' | 'trim-right';
  startX: number;
  deltaPx: number;
  initialStart: number;
  initialEnd: number;
}

interface TrackRowProps {
  track: Track;
}

export function TrackRow({ track }: TrackRowProps) {
  const clips = useEditorStore((s) => s.clips);
  const media = useEditorStore((s) => s.media);
  const selectedClipId = useEditorStore((s) => s.selectedClipId);
  const timelineDuration = useEditorStore((s) => s.timelineDuration);
  const zoom = useEditorStore((s) => s.zoom);
  const selectClip = useEditorStore((s) => s.selectClip);
  const trimClip = useEditorStore((s) => s.trimClip);
  const moveClipTo = useEditorStore((s) => s.moveClipTo);

  const [drag, setDrag] = useState<DragState | null>(null);

  useEffect(() => {
    if (!drag) return;

    const handlePointerMove = (event: PointerEvent) => {
      const deltaPx = event.clientX - drag.startX;
      setDrag((prev) => (prev ? { ...prev, deltaPx } : null));
    };

    const handlePointerUp = (event: PointerEvent) => {
      const finalDeltaPx = event.clientX - drag.startX;
      const deltaSec = pixelsToSeconds(finalDeltaPx, zoom);

      if (drag.mode === 'trim-left') {
        trimClip(drag.clipId, 'left', drag.initialStart + deltaSec);
      } else if (drag.mode === 'trim-right') {
        trimClip(drag.clipId, 'right', drag.initialEnd + deltaSec);
      } else if (Math.abs(finalDeltaPx) >= DRAG_THRESHOLD_PX) {
        moveClipTo(drag.clipId, drag.initialStart + deltaSec);
      }

      setDrag(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [drag, moveClipTo, trimClip, zoom]);

  const laneWidthPx = Math.max(0, secondsToPixels(timelineDuration, zoom));

  const startBodyDrag = (event: ReactPointerEvent<HTMLDivElement>, clip: Clip) => {
    event.stopPropagation();
    selectClip(clip.id);
    setDrag({
      clipId: clip.id,
      mode: 'move',
      startX: event.clientX,
      deltaPx: 0,
      initialStart: clip.startOnTimeline,
      initialEnd: clipEnd(clip),
    });
  };

  const startTrimDrag = (
    event: ReactPointerEvent<HTMLDivElement>,
    clip: Clip,
    mode: 'trim-left' | 'trim-right',
  ) => {
    event.stopPropagation();
    setDrag({
      clipId: clip.id,
      mode,
      startX: event.clientX,
      deltaPx: 0,
      initialStart: clip.startOnTimeline,
      initialEnd: clipEnd(clip),
    });
  };

  return (
    <div className="cf-track-row" data-track-id={track.id}>
      <div className="cf-track-label">
        <span className="cf-track-name">{track.name}</span>
        <TrackControls track={track} />
      </div>
      <div className="cf-track-lane" style={{ width: `${laneWidthPx}px`, minWidth: '100%' }}>
        {track.clipIds.map((clipId) => {
          const clip = clips[clipId];
          if (!clip) return null;
          const isTextClip = track.kind === 'text' || clip.mediaId === '';
          const asset = clip.mediaId ? media[clip.mediaId] : undefined;
          const label = isTextClip ? withTextDefaults(clip).text : (asset?.name ?? clip.mediaId);
          const kindClass = isTextClip
            ? 'cf-clip-text'
            : asset?.kind === 'audio'
              ? 'cf-clip-audio'
              : asset?.kind === 'image'
                ? 'cf-clip-image'
                : 'cf-clip-video';
          const isSelected = selectedClipId === clip.id;

          let leftPx = secondsToPixels(clip.startOnTimeline, zoom);
          let widthPx = Math.max(4, secondsToPixels(clipTimelineDuration(clip), zoom));

          if (drag && drag.clipId === clip.id) {
            if (drag.mode === 'move' && Math.abs(drag.deltaPx) >= DRAG_THRESHOLD_PX) {
              leftPx = Math.max(0, leftPx + drag.deltaPx);
            } else if (drag.mode === 'trim-left') {
              const maxShift = Math.max(0, widthPx - 4);
              const applied = Math.min(maxShift, drag.deltaPx);
              leftPx = Math.max(0, leftPx + applied);
              widthPx = Math.max(4, widthPx - applied);
            } else if (drag.mode === 'trim-right') {
              widthPx = Math.max(4, widthPx + drag.deltaPx);
            }
          }

          return (
            <div
              key={clip.id}
              role="button"
              tabIndex={0}
              aria-label={`Clip ${label}`}
              className={`cf-clip-block ${kindClass}${isSelected ? ' cf-clip-selected' : ''}`}
              style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
              onClick={(e) => {
                e.stopPropagation();
                selectClip(clip.id);
              }}
              onPointerDown={(e) => startBodyDrag(e, clip)}
            >
              {isSelected && (
                <div
                  className="cf-trim-handle cf-trim-handle-left"
                  aria-label="Trim left"
                  onPointerDown={(e) => startTrimDrag(e, clip, 'trim-left')}
                />
              )}
              <span className="cf-clip-name">{label}</span>
              {isSelected && (
                <div
                  className="cf-trim-handle cf-trim-handle-right"
                  aria-label="Trim right"
                  onPointerDown={(e) => startTrimDrag(e, clip, 'trim-right')}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
