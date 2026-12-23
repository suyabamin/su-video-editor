import type { ChangeEvent } from 'react';
import { formatDuration, formatTimecode } from '../../lib/format.ts';
import { useEditorStore } from '../../store/editorStore.ts';

export function Transport() {
  const selectedMediaId = useEditorStore((s) => s.selectedMediaId);
  const clipsCount = useEditorStore((s) => Object.keys(s.clips).length);
  const playhead = useEditorStore((s) => s.playhead);
  const isPlaying = useEditorStore((s) => s.isPlaying);
  const timelineDuration = useEditorStore((s) => s.timelineDuration);
  const setIsPlaying = useEditorStore((s) => s.setIsPlaying);
  const setPlayhead = useEditorStore((s) => s.setPlayhead);
  const stepPlayheadFrame = useEditorStore((s) => s.stepPlayheadFrame);

  const disabled = selectedMediaId === null && clipsCount === 0;
  const clampedPlayhead = Math.min(playhead, timelineDuration);

  const handleTogglePlay = () => {
    setIsPlaying(!isPlaying);
  };

  const handleSeek = (event: ChangeEvent<HTMLInputElement>) => {
    setPlayhead(Number(event.target.value));
  };

  return (
    <div className="cf-monitor-footer">
      <div className="cf-monitor-readout">
        <span className="cf-timecode" aria-label="Program timecode">
          {formatTimecode(clampedPlayhead)}
        </span>
        <span className="cf-time-display">
          {formatDuration(clampedPlayhead)} / {formatDuration(timelineDuration)}
        </span>
      </div>
      <div className="cf-transport">
        <input
          type="range"
          className="cf-seek"
          aria-label="Seek"
          min={0}
          max={timelineDuration}
          step={0.01}
          value={clampedPlayhead}
          disabled={disabled}
          onChange={handleSeek}
        />
      </div>
      <div className="cf-transport-btns">
        <button
          type="button"
          className="cf-icon-btn"
          aria-label="Step back"
          title="Step Back 1 Frame (Left Arrow)"
          disabled={disabled}
          onClick={() => stepPlayheadFrame(-1)}
        >
          ◂|
        </button>
        <button
          type="button"
          className="cf-btn"
          aria-label={isPlaying ? 'Pause' : 'Play'}
          disabled={disabled}
          onClick={handleTogglePlay}
        >
          {isPlaying ? 'Pause' : 'Play'}
        </button>
        <button
          type="button"
          className="cf-icon-btn"
          aria-label="Step forward"
          title="Step Forward 1 Frame (Right Arrow)"
          disabled={disabled}
          onClick={() => stepPlayheadFrame(1)}
        >
          |▸
        </button>
      </div>
    </div>
  );
}
