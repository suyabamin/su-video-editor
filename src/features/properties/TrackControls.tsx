import type { Track } from '../../engine/types.ts';
import { useEditorStore } from '../../store/editorStore.ts';

interface TrackControlsProps {
  track: Track;
}

export function TrackControls({ track }: TrackControlsProps) {
  const setTrackMuted = useEditorStore((s) => s.setTrackMuted);
  const setTrackLocked = useEditorStore((s) => s.setTrackLocked);
  const setTrackHidden = useEditorStore((s) => s.setTrackHidden);
  const setTrackSolo = useEditorStore((s) => s.setTrackSolo);

  return (
    <div className="cf-track-controls">
      {track.kind !== 'audio' && (
        <button
          type="button"
          className={`cf-track-btn${track.hidden ? ' cf-btn-active' : ''}`}
          aria-label={`Toggle visibility for ${track.name}`}
          aria-pressed={Boolean(track.hidden)}
          title={track.hidden ? 'Show track' : 'Hide track'}
          onClick={() => setTrackHidden(track.id, !track.hidden)}
        >
          V
        </button>
      )}
      {track.kind !== 'adjustment' && (<button
        type="button"
        className={`cf-track-btn${track.muted ? ' cf-btn-active' : ''}`}
        aria-label={`Mute ${track.name}`}
        aria-pressed={track.muted}
        title={track.muted ? 'Unmute track' : 'Mute track'}
        onClick={() => setTrackMuted(track.id, !track.muted)}
      >
        M
      </button>)}
      {track.kind !== 'text' && track.kind !== 'adjustment' && (
        <button
          type="button"
          className={`cf-track-btn${track.solo ? ' cf-btn-active' : ''}`}
          aria-label={`Solo ${track.name}`}
          aria-pressed={Boolean(track.solo)}
          title={track.solo ? 'Unsolo track' : 'Solo track (only solo tracks are heard)'}
          onClick={() => setTrackSolo(track.id, !track.solo)}
        >
          S
        </button>
      )}
      <button
        type="button"
        className={`cf-track-btn${track.locked ? ' cf-btn-active' : ''}`}
        aria-label={`Lock ${track.name}`}
        aria-pressed={track.locked}
        title={track.locked ? 'Unlock track' : 'Lock track'}
        onClick={() => setTrackLocked(track.id, !track.locked)}
      >
        L
      </button>
    </div>
  );
}
