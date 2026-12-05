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

  if (mediaOrder.length === 0) {
    return <p className="cf-muted">No media yet</p>;
  }

  const handleAddToTimeline = (assetId: string, kind: 'video' | 'audio' | 'image') => {
    const targetKind = kind === 'audio' ? 'audio' : 'video';
    const targetTrack = tracks.find((t) => t.kind === targetKind);
    if (targetTrack) {
      addClipToTrack(assetId, targetTrack.id);
    }
  };

  return (
    <ul className="cf-media-list">
      {mediaOrder.map((id) => {
        const asset = media[id];
        if (!asset) return null;
        const isSelected = selectedMediaId === asset.id;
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
              <button
                type="button"
                className="cf-media-action"
                aria-label={`Add ${asset.name} to timeline`}
                onClick={() => handleAddToTimeline(asset.id, asset.kind)}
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
