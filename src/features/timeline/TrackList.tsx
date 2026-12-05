import { useEditorStore } from '../../store/editorStore.ts';
import { TrackRow } from './TrackRow.tsx';

export function TrackList() {
  const tracks = useEditorStore((s) => s.tracks);

  return (
    <div className="cf-track-list">
      {tracks.map((track) => (
        <TrackRow key={track.id} track={track} />
      ))}
    </div>
  );
}
