import type { Track } from '../../engine/types.ts';
import { useEditorStore } from '../../store/editorStore.ts';

interface TrackControlsProps {
  track: Track;
}

export function TrackControls({ track }: TrackControlsProps) {
  const setTrackMuted = useEditorStore((s) => s.setTrackMuted);
  const setTrackLocked = useEditorStore((s) => s.setTrackLocked);

  return (
    <div className="cf-track-controls">
      <button
        type="button"
        className={`cf-track-btn${track.muted ? ' cf-btn-active' : ''}`}
        aria-label={`Mute ${track.name}`}
        aria-pressed={track.muted}
        onClick={() => setTrackMuted(track.id, !track.muted)}
      >
        M
      </button>
      <button
        type="button"
        className={`cf-track-btn${track.locked ? ' cf-btn-active' : ''}`}
        aria-label={`Lock ${track.name}`}
        aria-pressed={track.locked}
        onClick={() => setTrackLocked(track.id, !track.locked)}
      >
        L
      </button>
    </div>
  );
}
