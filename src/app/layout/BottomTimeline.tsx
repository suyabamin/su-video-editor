import { secondsToPixels } from '../../engine/timeline.ts';
import { Playhead } from '../../features/timeline/Playhead.tsx';
import { TimelineRuler } from '../../features/timeline/TimelineRuler.tsx';
import { ZoomControl } from '../../features/timeline/ZoomControl.tsx';
import { useEditorStore } from '../../store/editorStore.ts';

export function BottomTimeline() {
  const selectedMediaId = useEditorStore((s) => s.selectedMediaId);
  const timelineDuration = useEditorStore((s) => s.timelineDuration);
  const zoom = useEditorStore((s) => s.zoom);

  const hasTimeline = selectedMediaId !== null && timelineDuration > 0;
  const trackWidthPx = Math.max(0, secondsToPixels(timelineDuration, zoom));

  return (
    <section className="cf-panel cf-timeline">
      <div className="cf-timeline-header">
        <h2>Timeline</h2>
        <ZoomControl />
      </div>
      {!hasTimeline ? (
        <p className="cf-muted">Select media to see the timeline</p>
      ) : (
        <div className="cf-timeline-scroll">
          <div
            className="cf-timeline-surface"
            style={{ width: `${trackWidthPx}px`, minWidth: '100%' }}
          >
            <TimelineRuler />
            <Playhead />
          </div>
        </div>
      )}
    </section>
  );
}
