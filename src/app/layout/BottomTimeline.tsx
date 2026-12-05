import { useEffect, useRef } from 'react';
import { clipTimelineDuration } from '../../engine/clipOps.ts';
import { secondsToPixels } from '../../engine/timeline.ts';
import { EditToolbar } from '../../features/timeline/EditToolbar.tsx';
import { Playhead } from '../../features/timeline/Playhead.tsx';
import { TimelineRuler } from '../../features/timeline/TimelineRuler.tsx';
import { TrackList } from '../../features/timeline/TrackList.tsx';
import { ZoomControl } from '../../features/timeline/ZoomControl.tsx';
import { useEditorStore } from '../../store/editorStore.ts';

const TRACK_LABEL_WIDTH_PX = 120;

export function BottomTimeline() {
  const selectedMediaId = useEditorStore((s) => s.selectedMediaId);
  const timelineDuration = useEditorStore((s) => s.timelineDuration);
  const zoom = useEditorStore((s) => s.zoom);
  const tracks = useEditorStore((s) => s.tracks);
  const clips = useEditorStore((s) => s.clips);
  const lastAddedClipId = useEditorStore((s) => s.lastAddedClipId);
  const editMessages = useEditorStore((s) => s.editMessages);
  const clearEditMessages = useEditorStore((s) => s.clearEditMessages);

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

  return (
    <section className="cf-panel cf-timeline">
      <div className="cf-timeline-header">
        <h2>Timeline</h2>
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
        <p className="cf-muted">Select media to see the timeline</p>
      ) : (
        <div ref={scrollRef} className="cf-timeline-scroll">
          <div
            className="cf-timeline-surface"
            style={{ width: `${trackWidthPx + TRACK_LABEL_WIDTH_PX}px`, minWidth: '100%' }}
          >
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
    </section>
  );
}
