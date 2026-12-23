import {
  useEffect,
  useState,
  type DragEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { withTextDefaults } from '../../engine/clipDefaults.ts';
import { clipEnd, clipTimelineDuration } from '../../engine/clipOps.ts';
import { peaksForRange } from '../../engine/waveform.ts';
import { pixelsToSeconds, secondsToPixels } from '../../engine/timeline.ts';
import type { Clip, ClipId, Track } from '../../engine/types.ts';
import { useEditorStore } from '../../store/editorStore.ts';
import { TrackControls } from '../properties/TrackControls.tsx';

const DRAG_THRESHOLD_PX = 4;
const SNAP_THRESHOLD_PX = 8;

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

function shortTrackBadge(track: Track): string {
  const num = track.name.match(/\d+$/)?.[0] ?? '1';
  if (track.kind === 'video') return `V${num}`;
  if (track.kind === 'audio') return `A${num}`;
  if (track.kind === 'adjustment') return 'ADJ';
  return `T${num}`;
}

function hasVisualEffects(clip: Clip): boolean {
  return (
    (clip.brightness !== undefined && clip.brightness !== 0) ||
    (clip.contrast !== undefined && clip.contrast !== 1) ||
    (clip.saturation !== undefined && clip.saturation !== 1) ||
    (clip.exposure !== undefined && clip.exposure !== 0) ||
    (clip.temperature !== undefined && clip.temperature !== 0) ||
    (clip.blurPx !== undefined && clip.blurPx > 0) ||
    (clip.glow !== undefined && clip.glow > 0) ||
    (clip.transitionIn !== undefined && clip.transitionIn !== 'none')
  );
}

export function TrackRow({ track }: TrackRowProps) {
  const clips = useEditorStore((s) => s.clips);
  const media = useEditorStore((s) => s.media);
  const selectedClipId = useEditorStore((s) => s.selectedClipId);
  const timelineDuration = useEditorStore((s) => s.timelineDuration);
  const zoom = useEditorStore((s) => s.zoom);
  const activeTool = useEditorStore((s) => s.activeTool);
  const snapEnabled = useEditorStore((s) => s.snapEnabled);
  const selectClip = useEditorStore((s) => s.selectClip);
  const trimClip = useEditorStore((s) => s.trimClip);
  const trimMode = useEditorStore((s) => s.trimMode);
  const applyTrimTool = useEditorStore((s) => s.applyTrimTool);
  const moveClipTo = useEditorStore((s) => s.moveClipTo);
  const splitClipAt = useEditorStore((s) => s.splitClipAt);
  const addClipToTrack = useEditorStore((s) => s.addClipToTrack);
  const setZoom = useEditorStore((s) => s.setZoom);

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

      if (drag.mode === 'trim-left' || drag.mode === 'trim-right') {
        const edge = drag.mode === 'trim-left' ? 'left' : 'right';
        const value = edge === 'left' ? drag.initialStart + deltaSec : drag.initialEnd + deltaSec;
        if (trimMode === 'ripple' || trimMode === 'roll') applyTrimTool(drag.clipId, edge, value);
        else trimClip(drag.clipId, edge, value);
      } else if ((trimMode === 'slip' || trimMode === 'slide') && Math.abs(finalDeltaPx) >= DRAG_THRESHOLD_PX) {
        applyTrimTool(drag.clipId, 'body', deltaSec);
      } else if (Math.abs(finalDeltaPx) >= DRAG_THRESHOLD_PX) {
        let targetStart = Math.max(0, drag.initialStart + deltaSec);
        if (snapEnabled) {
          const state = useEditorStore.getState();
          const snapSec = pixelsToSeconds(SNAP_THRESHOLD_PX, zoom);
          const targets = [0, state.playhead];
          for (const other of Object.values(state.clips)) {
            if (other.id === drag.clipId) continue;
            targets.push(other.startOnTimeline, clipEnd(other));
          }
          for (const t of targets) {
            if (Math.abs(targetStart - t) <= snapSec) {
              targetStart = t;
              break;
            }
          }
        }
        moveClipTo(drag.clipId, targetStart);
      }

      setDrag(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [drag, moveClipTo, trimClip, zoom, snapEnabled, trimMode, applyTrimTool]);

  const laneWidthPx = Math.max(0, secondsToPixels(timelineDuration, zoom));

  const startBodyDrag = (event: ReactPointerEvent<HTMLDivElement>, clip: Clip) => {
    event.stopPropagation();
    selectClip(clip.id);
    if (activeTool !== 'select') {
      return;
    }
    setDrag({
      clipId: clip.id,
      mode: 'move',
      startX: event.clientX,
      deltaPx: 0,
      initialStart: clip.startOnTimeline,
      initialEnd: clipEnd(clip),
    });
  };

  const handleClipClick = (event: MouseEvent<HTMLDivElement>, clip: Clip) => {
    event.stopPropagation();
    selectClip(clip.id);
    if (activeTool === 'razor') {
      const laneRect = event.currentTarget.parentElement?.getBoundingClientRect();
      if (laneRect) {
        const clickTime = pixelsToSeconds(event.clientX - laneRect.left, zoom);
        splitClipAt(clip.id, clickTime);
      }
    } else if (activeTool === 'zoom') {
      setZoom(zoom + (event.altKey ? -20 : 20));
    }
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

  const handleLaneDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (event.dataTransfer.types.includes('application/x-clipforge-media')) {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
    }
  };

  const handleLaneDrop = (event: DragEvent<HTMLDivElement>) => {
    const mediaId = event.dataTransfer.getData('application/x-clipforge-media');
    if (!mediaId) return;
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    const dropSec = Math.max(0, pixelsToSeconds(event.clientX - rect.left, zoom));
    addClipToTrack(mediaId, track.id, dropSec);
  };

  const badgeClass =
    track.kind === 'audio'
      ? 'cf-track-badge cf-track-badge-audio'
      : track.kind === 'text'
        ? 'cf-track-badge cf-track-badge-text'
        : track.kind === 'adjustment'
          ? 'cf-track-badge cf-track-badge-adjustment'
        : 'cf-track-badge';

  return (
    <div
      className={`cf-track-row${track.hidden ? ' cf-track-row-hidden' : ''}`}
      data-track-id={track.id}
    >
      <div className="cf-track-label">
        <span className={badgeClass}>{shortTrackBadge(track)}</span>
        <span className="cf-track-name" title={track.name}>
          {track.name}
        </span>
        <TrackControls track={track} />
      </div>
      <div
        className="cf-track-lane"
        style={{ width: `${laneWidthPx}px`, minWidth: '100%' }}
        onDragOver={handleLaneDragOver}
        onDrop={handleLaneDrop}
      >
        {track.clipIds.map((clipId) => {
          const clip = clips[clipId];
          if (!clip) return null;
          const isTextClip = track.kind === 'text';
          const asset = clip.mediaId ? media[clip.mediaId] : undefined;
          const label = isTextClip ? withTextDefaults(clip).text : clip.adjustment ? 'Adjustment Layer' : clip.nested ? clip.nested.name : (asset?.name ?? clip.mediaId);
          const kindClass = isTextClip
            ? 'cf-clip-text'
            : asset?.kind === 'audio'
              ? 'cf-clip-audio'
              : clip.adjustment ? 'cf-clip-adjustment' : clip.nested ? 'cf-clip-nested' : asset?.kind === 'image'
                ? 'cf-clip-image'
                : 'cf-clip-video';
          const isSelected = selectedClipId === clip.id;
          const showFx = !isTextClip && asset?.kind !== 'audio' && hasVisualEffects(clip);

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
              onClick={(e) => handleClipClick(e, clip)}
              onPointerDown={(e) => startBodyDrag(e, clip)}
            >
              {isSelected && (
                <div
                  className="cf-trim-handle cf-trim-handle-left"
                  aria-label="Trim left"
                  onPointerDown={(e) => startTrimDrag(e, clip, 'trim-left')}
                />
              )}
              {showFx && (
                <span className="cf-fx-badge" title="Effects applied">
                  fx
                </span>
              )}
              {asset?.thumbnailUrls && asset.thumbnailUrls.length > 0 && (
                <span className="cf-clip-thumbs" aria-hidden="true">
                  {asset.thumbnailUrls.map((url, i) => (
                    <img key={i} src={url} alt="" className="cf-clip-thumb" />
                  ))}
                </span>
              )}
              {asset?.peaks && asset.peaks.length > 0 && (
                <svg className="cf-clip-waveform" aria-hidden="true" preserveAspectRatio="none"
                  viewBox={`0 0 ${Math.max(1, peaksForRange(asset.peaks, asset.durationSec, clip.inPoint, clip.outPoint).length)} 100`}>
                  {peaksForRange(asset.peaks, asset.durationSec, clip.inPoint, clip.outPoint).map((peak, i) => (
                    <rect key={i} x={i} y={50 - peak * 48} width={0.8} height={Math.max(2, peak * 96)} />
                  ))}
                </svg>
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
