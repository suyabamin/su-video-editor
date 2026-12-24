import { useMemo, useState, type DragEvent } from 'react';
import type { MediaKind } from '../../engine/types.ts';
import { shouldSuggestProxy } from '../../engine/proxy.ts';
import { formatBytes, formatDuration } from '../../lib/format.ts';
import { useEditorStore } from '../../store/editorStore.ts';

type FilterKind = 'all' | MediaKind;
type ViewMode = 'list' | 'grid';

export function MediaList() {
  const mediaOrder = useEditorStore((s) => s.mediaOrder);
  const media = useEditorStore((s) => s.media);
  const tracks = useEditorStore((s) => s.tracks);
  const selectedMediaId = useEditorStore((s) => s.selectedMediaId);
  const selectMedia = useEditorStore((s) => s.selectMedia);
  const addClipToTrack = useEditorStore((s) => s.addClipToTrack);
  const removeMedia = useEditorStore((s) => s.removeMedia);
  const generateProxy = useEditorStore((s) => s.generateProxy);
  const removeProxy = useEditorStore((s) => s.removeProxy);
  const useProxies = useEditorStore((s) => s.useProxies);

  const [selectedTracks, setSelectedTracks] = useState<Record<string, string>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [filterKind, setFilterKind] = useState<FilterKind>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');

  const filteredIds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mediaOrder.filter((id) => {
      const asset = media[id];
      if (!asset) return false;
      if (filterKind !== 'all' && asset.kind !== filterKind) return false;
      if (!q) return true;
      return (
        asset.name.toLowerCase().includes(q) ||
        asset.kind.toLowerCase().includes(q) ||
        asset.mimeType.toLowerCase().includes(q)
      );
    });
  }, [mediaOrder, media, searchQuery, filterKind]);

  if (mediaOrder.length === 0) {
    return <p className="cf-muted">No media yet</p>;
  }

  const handleDragStart = (event: DragEvent<HTMLLIElement>, mediaId: string) => {
    event.dataTransfer.setData('application/x-clipforge-media', mediaId);
    event.dataTransfer.setData('text/plain', mediaId);
    event.dataTransfer.effectAllowed = 'copy';
  };

  return (
    <>
      <div className="cf-search-row">
        <input
          type="search"
          className="cf-search-input"
          aria-label="Search media"
          placeholder="Search project media…"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
        <button
          type="button"
          className={`cf-icon-btn${viewMode === 'list' ? ' cf-icon-btn-active' : ''}`}
          aria-label="List view"
          title="List view"
          onClick={() => setViewMode('list')}
        >
          ≡
        </button>
        <button
          type="button"
          className={`cf-icon-btn${viewMode === 'grid' ? ' cf-icon-btn-active' : ''}`}
          aria-label="Grid view"
          title="Grid view"
          onClick={() => setViewMode('grid')}
        >
          ⊞
        </button>
      </div>

      <div className="cf-filter-row">
        <div className="cf-chip-group" role="group" aria-label="Media bins">
          {(['all', 'video', 'audio', 'image'] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              className={`cf-chip${filterKind === kind ? ' cf-chip-active' : ''}`}
              onClick={() => setFilterKind(kind)}
            >
              {kind === 'all' ? 'All' : kind.charAt(0).toUpperCase() + kind.slice(1)}
            </button>
          ))}
        </div>
        <span className="cf-muted" style={{ fontSize: '10px' }}>
          {filteredIds.length} item{filteredIds.length === 1 ? '' : 's'}
        </span>
      </div>

      {filteredIds.length === 0 ? (
        <p className="cf-muted">No matching assets</p>
      ) : (
        <ul className={`cf-media-list${viewMode === 'grid' ? ' cf-media-grid' : ''}`}>
          {filteredIds.map((id) => {
            const asset = media[id];
            if (!asset) return null;
            const isSelected = selectedMediaId === asset.id;
            const targetTrackKind = asset.kind === 'audio' ? 'audio' : 'video';
            const compatibleTracks = tracks.filter((t) => t.kind === targetTrackKind);
            const chosenTrackId = selectedTracks[asset.id] ?? compatibleTracks[0]?.id ?? '';

            return (
              <li
                key={asset.id}
                draggable
                onDragStart={(e) => handleDragStart(e, asset.id)}
                className={`cf-media-item${isSelected ? ' cf-media-item-selected' : ''}`}
                onClick={() => selectMedia(asset.id)}
              >
                {viewMode === 'grid' && (
                  <div className="cf-media-thumb">
                    {asset.kind === 'image' ? (
                      <img src={asset.url} alt={asset.name} />
                    ) : asset.kind === 'video' ? (
                      <video src={asset.url} muted preload="metadata" />
                    ) : (
                      <span>Audio</span>
                    )}
                  </div>
                )}
                <div className="cf-media-info">
                  <div className="cf-media-name" title={asset.name}>
                    {asset.name}
                  </div>
                  <div className="cf-media-meta">
                    <span>{asset.kind}</span>
                    <span>{formatBytes(asset.sizeBytes)}</span>
                    {asset.width && asset.height ? (
                      <span>
                        {asset.width}×{asset.height}
                      </span>
                    ) : null}
                    {asset.kind !== 'image' && <span>{formatDuration(asset.durationSec)}</span>}
                    {asset.proxyStatus === 'ready' && <span>proxy {formatBytes(asset.proxySizeBytes ?? 0)}</span>}
                    {asset.proxyStatus === 'error' && <span>proxy failed</span>}
                  </div>
                </div>
                <div className="cf-media-actions" onClick={(e) => e.stopPropagation()}>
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
                  {asset.kind === 'video' && (
                    asset.proxyStatus === 'ready' ? (
                      <button type="button" className="cf-media-action" aria-label={`Remove proxy for ${asset.name}`}
                        onClick={() => removeProxy(asset.id)}>
                        Proxy {asset.proxyWidth}×{asset.proxyHeight} {useProxies ? 'on' : 'off'} · remove
                      </button>
                    ) : (
                      <button type="button" className="cf-media-action" aria-label={`Generate proxy for ${asset.name}`}
                        disabled={asset.proxyStatus === 'generating'}
                        onClick={() => void generateProxy(asset.id)}>
                        {asset.proxyStatus === 'generating' ? 'Making proxy…' : shouldSuggestProxy(asset) ? 'Make proxy (recommended)' : 'Make proxy'}
                      </button>
                    )
                  )}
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
      )}
    </>
  );
}
