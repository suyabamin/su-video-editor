import { secondsToPixels } from '../../engine/timeline.ts';
import { EditToolbar } from '../../features/timeline/EditToolbar.tsx';
import { Playhead } from '../../features/timeline/Playhead.tsx';
import { TimelineRuler } from '../../features/timeline/TimelineRuler.tsx';
import { TrackList } from '../../features/timeline/TrackList.tsx';
import { ZoomControl } from '../../features/timeline/ZoomControl.tsx';
import { useEditorStore } from '../../store/editorStore.ts';

export function BottomTimeline() {
  const selectedMediaId = useEditorStore((s) => s.selectedMediaId);
  const timelineDuration = useEditorStore((s) => s.timelineDuration);
  const zoom = useEditorStore((s) => s.zoom);
  const tracks = useEditorStore((s) => s.tracks);
  const editMessages = useEditorStore((s) => s.editMessages);
  const clearEditMessages = useEditorStore((s) => s.clearEditMessages);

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
        <div className="cf-timeline-scroll">
          <div
            className="cf-timeline-surface"
            style={{ width: `${trackWidthPx + 120}px`, minWidth: '100%' }}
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
