import { useEffect, useRef } from 'react';
import { clipTimelineDuration } from '../../engine/clipOps.ts';
import { secondsToPixels } from '../../engine/timeline.ts';
import { AudioMeter } from '../../features/timeline/AudioMeter.tsx';
import { EditToolbar } from '../../features/timeline/EditToolbar.tsx';
import { Playhead } from '../../features/timeline/Playhead.tsx';
import { TimelineRuler } from '../../features/timeline/TimelineRuler.tsx';
import { ToolStrip } from '../../features/timeline/ToolStrip.tsx';
import { TrackList } from '../../features/timeline/TrackList.tsx';
import { ZoomControl } from '../../features/timeline/ZoomControl.tsx';
import { formatTimecode } from '../../lib/format.ts';
import { useEditorStore } from '../../store/editorStore.ts';
import { ResizeHandle } from './ResizeHandle.tsx';

const TRACK_LABEL_WIDTH_PX = 148;

export function BottomTimeline() {
  const selectedMediaId = useEditorStore((s) => s.selectedMediaId);
  const timelineDuration = useEditorStore((s) => s.timelineDuration);
  const playhead = useEditorStore((s) => s.playhead);
  const zoom = useEditorStore((s) => s.zoom);
  const activeTool = useEditorStore((s) => s.activeTool);
  const tracks = useEditorStore((s) => s.tracks);
  const clips = useEditorStore((s) => s.clips);
  const lastAddedClipId = useEditorStore((s) => s.lastAddedClipId);
  const editMessages = useEditorStore((s) => s.editMessages);
  const clearEditMessages = useEditorStore((s) => s.clearEditMessages);
  const markers = useEditorStore((s) => s.markers);
  const setPlayhead = useEditorStore((s) => s.setPlayhead);
  const removeMarkerById = useEditorStore((s) => s.removeMarkerById);

  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!lastAddedClipId) return;
    const container = scrollRef.current;
    const clip = clips[lastAddedClipId];
    if (!container || !clip) return;

    const clipLeft = TRACK_LABEL_WIDTH_PX + secondsToPixels(clip.startOnTimeline, zoom);
    const clipRight = clipLeft + secondsToPixels(clipTimelineDuration(clip), zoom);
    const viewLeft = container.scrollLeft;
    const viewRight = viewLeft + container.clientWidth;

    if (clipRight > viewRight) {
      container.scrollLeft = Math.max(0, clipRight - container.clientWidth + 16);
    } else if (clipLeft < viewLeft) {
      container.scrollLeft = Math.max(0, clipLeft - TRACK_LABEL_WIDTH_PX);
    }
  }, [lastAddedClipId, clips, zoom]);

  const hasTrackClips = tracks.some((t) => t.clipIds.length > 0);
  const showEmptyNotice = !hasTrackClips && selectedMediaId === null;
  const trackWidthPx = Math.max(0, secondsToPixels(timelineDuration, zoom));
  const toolClass =
    activeTool === 'razor'
      ? ' cf-tool-razor'
      : activeTool === 'hand'
        ? ' cf-tool-hand'
        : activeTool === 'zoom'
          ? ' cf-tool-zoom'
          : '';

  return (
    <section className="cf-panel cf-timeline">
      <ResizeHandle kind="timeline" />
      <ToolStrip />

      <div className="cf-timeline-main">
        <div className="cf-timeline-header">
          <div className="cf-timeline-title-wrap">
            <span className="cf-seq-tab">Sequence 01</span>
            <span className="cf-timecode">{formatTimecode(playhead)}</span>
          </div>
          <EditToolbar />
          <ZoomControl />
        </div>

        {editMessages.length > 0 && (
          <div role="status" className="cf-msg cf-msg-warning cf-edit-messages">
            <span>{editMessages.join(' ')}</span>
            <button type="button" className="cf-btn" onClick={clearEditMessages}>
              Dismiss
            </button>
          </div>
        )}

        {showEmptyNotice ? (
          <div className="cf-panel-body">
            <p className="cf-muted">Select media to see the timeline</p>
          </div>
        ) : (
          <div ref={scrollRef} className={`cf-timeline-scroll${toolClass}`}>
            <div
              className="cf-timeline-surface"
              style={{ width: `${trackWidthPx + TRACK_LABEL_WIDTH_PX}px`, minWidth: '100%' }}
            >
              {markers.length > 0 && (
                <div className="cf-marker-row" aria-label="Markers">
                  <div className="cf-track-label cf-ruler-spacer" />
                  <div className="cf-marker-lane">
                    {markers.map((marker) => (
                      <span key={marker.id} className="cf-marker" style={{ left: `${secondsToPixels(marker.time, zoom)}px` }}>
                        <button type="button" className="cf-marker-btn" aria-label={`Go to ${marker.label}`}
                          title={`${marker.label} ${formatTimecode(marker.time)}`}
                          onClick={() => setPlayhead(marker.time)}>◆</button>
                        <button type="button" className="cf-marker-remove" aria-label={`Remove ${marker.label}`}
                          onClick={() => removeMarkerById(marker.id)}>×</button>
                      </span>
                    ))}
                  </div>
                </div>
              )}
              <div className="cf-ruler-row">
                <div className="cf-track-label cf-ruler-spacer" />
                <div className="cf-ruler-lane">
                  <TimelineRuler />
                  <Playhead />
                </div>
              </div>
              <TrackList />
            </div>
          </div>
        )}
      </div>

      <AudioMeter />
    </section>
  );
}
