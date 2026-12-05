import { buildTicks, secondsToPixels } from '../../engine/timeline.ts';
import { useEditorStore } from '../../store/editorStore.ts';

export function TimelineRuler() {
  const timelineDuration = useEditorStore((s) => s.timelineDuration);
  const zoom = useEditorStore((s) => s.zoom);

  const ticks = buildTicks(timelineDuration, zoom);
  const contentWidthPx = Math.max(0, secondsToPixels(timelineDuration, zoom));

  return (
    <div
      className="cf-ruler"
      style={{ width: `${contentWidthPx}px`, minWidth: '100%' }}
      aria-label="Timeline ruler"
    >
      {ticks.map((tick) => {
        const leftPx = secondsToPixels(tick.sec, zoom);
        return (
          <div
            key={tick.sec}
            className={`cf-tick${tick.major ? ' cf-tick-major' : ' cf-tick-minor'}`}
            style={{ left: `${leftPx}px` }}
          >
            <div className="cf-tick-line" />
            {tick.major && tick.label !== undefined && (
              <span className="cf-tick-label">{tick.label}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}
