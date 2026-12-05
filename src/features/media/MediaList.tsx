import { formatBytes, formatDuration } from '../../lib/format.ts';
import { useEditorStore } from '../../store/editorStore.ts';

export function MediaList() {
  const mediaOrder = useEditorStore((s) => s.mediaOrder);
  const media = useEditorStore((s) => s.media);
  const removeMedia = useEditorStore((s) => s.removeMedia);

  if (mediaOrder.length === 0) {
    return <p className="cf-muted">No media yet</p>;
  }

  return (
    <ul className="cf-media-list">
      {mediaOrder.map((id) => {
        const asset = media[id];
        if (!asset) return null;
        return (
          <li key={asset.id} className="cf-media-item">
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
            <button
              type="button"
              className="cf-media-remove"
              aria-label={`Remove ${asset.name}`}
              onClick={() => removeMedia(asset.id)}
            >
              Remove
            </button>
          </li>
        );
      })}
    </ul>
  );
}
