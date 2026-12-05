import { useState } from 'react';
import { formatBytes, formatDuration } from '../../lib/format.ts';
import { useEditorStore } from '../../store/editorStore.ts';

export function MediaList() {
  const mediaOrder = useEditorStore((s) => s.mediaOrder);
  const media = useEditorStore((s) => s.media);
  const tracks = useEditorStore((s) => s.tracks);
  const selectedMediaId = useEditorStore((s) => s.selectedMediaId);
  const selectMedia = useEditorStore((s) => s.selectMedia);
  const addClipToTrack = useEditorStore((s) => s.addClipToTrack);
  const removeMedia = useEditorStore((s) => s.removeMedia);

  const [selectedTracks, setSelectedTracks] = useState<Record<string, string>>({});

  if (mediaOrder.length === 0) {
    return <p className="cf-muted">No media yet</p>;
  }

  return (
    <ul className="cf-media-list">
      {mediaOrder.map((id) => {
        const asset = media[id];
        if (!asset) return null;
        const isSelected = selectedMediaId === asset.id;
        const targetTrackKind = asset.kind === 'audio' ? 'audio' : 'video';
        const compatibleTracks = tracks.filter((t) => t.kind === targetTrackKind);
        const chosenTrackId = selectedTracks[asset.id] ?? compatibleTracks[0]?.id ?? '';

        return (
          <li
            key={asset.id}
            className={`cf-media-item${isSelected ? ' cf-media-item-selected' : ''}`}
          >
            <div className="cf-media-info">
              <div className="cf-media-name" title={asset.name}>
                {asset.name}
              </div>
              <div className="cf-media-meta">
                <span>{asset.kind}</span>
                <span>{formatBytes(asset.sizeBytes)}</span>
                {asset.kind !== 'image' && <span>{formatDuration(asset.durationSec)}</span>}
              </div>
            </div>
            <div className="cf-media-actions">
              <select
                className="cf-track-select"
                aria-label={`Track for ${asset.name}`}
                value={chosenTrackId}
                onChange={(e) => {
                  const value = e.target.value;
                  setSelectedTracks((prev) => ({ ...prev, [asset.id]: value }));
                }}
              >
                {compatibleTracks.map((track) => (
                  <option key={track.id} value={track.id}>
                    {track.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="cf-media-action"
                aria-label={`Add ${asset.name} to timeline`}
                disabled={!chosenTrackId}
                onClick={() => addClipToTrack(asset.id, chosenTrackId)}
              >
                Add to timeline
              </button>
              <button
                type="button"
                className="cf-media-action"
                aria-label={`Preview ${asset.name}`}
                onClick={() => selectMedia(asset.id)}
              >
                Preview
              </button>
              <button
                type="button"
                className="cf-media-remove"
                aria-label={`Remove ${asset.name}`}
                onClick={() => removeMedia(asset.id)}
              >
                Remove
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
