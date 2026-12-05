import type { ChangeEvent } from 'react';
import { formatDuration } from '../../lib/format.ts';
import { useEditorStore } from '../../store/editorStore.ts';

export function Transport() {
  const selectedMediaId = useEditorStore((s) => s.selectedMediaId);
  const clipsCount = useEditorStore((s) => Object.keys(s.clips).length);
  const playhead = useEditorStore((s) => s.playhead);
  const isPlaying = useEditorStore((s) => s.isPlaying);
  const timelineDuration = useEditorStore((s) => s.timelineDuration);
  const setIsPlaying = useEditorStore((s) => s.setIsPlaying);
  const setPlayhead = useEditorStore((s) => s.setPlayhead);

  const disabled = selectedMediaId === null && clipsCount === 0;
  const clampedPlayhead = Math.min(playhead, timelineDuration);

  const handleTogglePlay = () => {
    setIsPlaying(!isPlaying);
  };

  const handleSeek = (event: ChangeEvent<HTMLInputElement>) => {
    setPlayhead(Number(event.target.value));
  };

  return (
    <div className="cf-transport">
      <button
        type="button"
        className="cf-btn"
        aria-label={isPlaying ? 'Pause' : 'Play'}
        disabled={disabled}
        onClick={handleTogglePlay}
      >
        {isPlaying ? 'Pause' : 'Play'}
      </button>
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
      <span className="cf-time-display">
        {formatDuration(clampedPlayhead)} / {formatDuration(timelineDuration)}
      </span>
    </div>
  );
}
