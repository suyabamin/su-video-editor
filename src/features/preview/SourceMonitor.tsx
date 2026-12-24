import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { formatTimecode } from '../../lib/format.ts';
import { previewMediaUrl } from '../../engine/proxy.ts';
import { useEditorStore } from '../../store/editorStore.ts';

/**
 * Dedicated Source Monitor for previewing imported assets before inserting
 * an In/Out range into the timeline. Maintains its own playback state so it
 * never disrupts Program Monitor / sequence playback.
 */
export function SourceMonitor() {
  const selectedMediaId = useEditorStore((s) => s.selectedMediaId);
  const media = useEditorStore((s) => s.media);
  const sourceIn = useEditorStore((s) => s.sourceIn);
  const sourceOut = useEditorStore((s) => s.sourceOut);
  const setSourceIn = useEditorStore((s) => s.setSourceIn);
  const setSourceOut = useEditorStore((s) => s.setSourceOut);
  const clearSourceRange = useEditorStore((s) => s.clearSourceRange);
  const insertSourceRange = useEditorStore((s) => s.insertSourceRange);
  const useProxies = useEditorStore((s) => s.useProxies);

  const asset = selectedMediaId ? media[selectedMediaId] : undefined;
  const mediaRef = useRef<HTMLVideoElement | HTMLAudioElement | null>(null);

  const [sourceTime, setSourceTime] = useState(0);
  const [sourcePlaying, setSourcePlaying] = useState(false);

  const [prevAssetId, setPrevAssetId] = useState<string | undefined>(asset?.id);
  if (asset?.id !== prevAssetId) {
    setPrevAssetId(asset?.id);
    setSourceTime(0);
    setSourcePlaying(false);
  }

  useEffect(() => {
    const el = mediaRef.current;
    if (el && typeof el.pause === 'function') {
      el.pause();
    }
  }, [asset?.id]);

  const duration = asset?.kind === 'image' ? 5 : Math.max(0, asset?.durationSec ?? 0);

  const togglePlay = () => {
    const el = mediaRef.current;
    if (!asset || asset.kind === 'image' || !el) return;
    if (sourcePlaying) {
      el.pause();
      setSourcePlaying(false);
    } else {
      void Promise.resolve(el.play()).catch(() => {});
      setSourcePlaying(true);
    }
  };

  const handleSeek = (event: ChangeEvent<HTMLInputElement>) => {
    const next = Number(event.target.value);
    setSourceTime(next);
    const el = mediaRef.current;
    if (el && Number.isFinite(next)) {
      el.currentTime = next;
    }
  };

  const stepFrame = (delta: number) => {
    const next = Math.max(0, Math.min(duration, sourceTime + delta / 30));
    setSourceTime(next);
    const el = mediaRef.current;
    if (el) {
      el.pause();
      el.currentTime = next;
    }
    setSourcePlaying(false);
  };

  return (
    <section className="cf-monitor" aria-label="Source Monitor">
      <div className="cf-panel-tabs">
        <div className="cf-tab-group">
          <span className="cf-tab cf-tab-active">
            Source: {asset ? asset.name : '(no clip)'}
          </span>
        </div>
        {(sourceIn !== null || sourceOut !== null) && (
          <button
            type="button"
            className="cf-icon-btn"
            aria-label="Clear source range"
            title="Clear In/Out points"
            onClick={clearSourceRange}
          >
            Clear
          </button>
        )}
      </div>

      <div className="cf-monitor-viewport">
        {!asset ? (
          <div className="cf-empty-monitor">Select media in Project panel to preview</div>
        ) : asset.kind === 'image' ? (
          <img className="cf-source-image" src={asset.url} alt={asset.name} />
        ) : asset.kind === 'video' ? (
          <video
            key={asset.id}
            ref={(node) => {
              mediaRef.current = node;
            }}
            className="cf-source-video"
            src={previewMediaUrl(asset, useProxies)}
            data-proxy={previewMediaUrl(asset, useProxies) !== asset.url ? 'true' : 'false'}
            preload="metadata"
            playsInline
            onTimeUpdate={(e) => setSourceTime(e.currentTarget.currentTime)}
            onEnded={() => setSourcePlaying(false)}
          />
        ) : (
          <div className="cf-preview-stage">
            <div className="cf-muted" style={{ marginBottom: '8px' }}>
              Audio: {asset.name}
            </div>
            <audio
              key={asset.id}
              ref={(node) => {
                mediaRef.current = node;
              }}
              className="cf-audio-player"
              src={asset.url}
              preload="metadata"
              onTimeUpdate={(e) => setSourceTime(e.currentTarget.currentTime)}
              onEnded={() => setSourcePlaying(false)}
            />
          </div>
        )}
      </div>

      <div className="cf-monitor-footer">
        <div className="cf-monitor-readout">
          <span className="cf-timecode" aria-label="Source timecode">
            {formatTimecode(sourceTime)}
          </span>
          <span className="cf-muted" style={{ fontSize: '10px' }}>
            {sourceIn !== null ? `In ${formatTimecode(sourceIn)}` : ''}
            {sourceIn !== null && sourceOut !== null ? ' · ' : ''}
            {sourceOut !== null ? `Out ${formatTimecode(sourceOut)}` : ''}
          </span>
          <span className="cf-time-display">{formatTimecode(duration)}</span>
        </div>

        <div className="cf-transport">
          <input
            type="range"
            className="cf-seek"
            aria-label="Source seek"
            min={0}
            max={Math.max(duration, 0.01)}
            step={0.01}
            value={Math.min(sourceTime, duration)}
            disabled={!asset || asset.kind === 'image'}
            onChange={handleSeek}
          />
        </div>

        <div className="cf-transport-btns">
          <button
            type="button"
            className="cf-icon-btn"
            aria-label="Set source In"
            title="Mark In"
            disabled={!asset || asset.kind === 'image'}
            onClick={() => setSourceIn(sourceTime)}
          >
            {'{'}
          </button>
          <button
            type="button"
            className="cf-icon-btn"
            aria-label="Set source Out"
            title="Mark Out"
            disabled={!asset || asset.kind === 'image'}
            onClick={() => setSourceOut(sourceTime)}
          >
            {'}'}
          </button>
          <button
            type="button"
            className="cf-icon-btn"
            aria-label="Source step back"
            title="Step Back 1 Frame"
            disabled={!asset || asset.kind === 'image'}
            onClick={() => stepFrame(-1)}
          >
            ◂|
          </button>
          <button
            type="button"
            className="cf-icon-btn"
            aria-label={sourcePlaying ? 'Source pause' : 'Source play'}
            disabled={!asset || asset.kind === 'image'}
            onClick={togglePlay}
          >
            {sourcePlaying ? '❚❚' : '▶'}
          </button>
          <button
            type="button"
            className="cf-icon-btn"
            aria-label="Source step forward"
            title="Step Forward 1 Frame"
            disabled={!asset || asset.kind === 'image'}
            onClick={() => stepFrame(1)}
          >
            |▸
          </button>
          <button
            type="button"
            className="cf-btn"
            aria-label="Insert source range"
            disabled={!asset}
            onClick={() => insertSourceRange()}
            title="Insert selected In/Out range into timeline"
          >
            Insert
          </button>
        </div>
      </div>
    </section>
  );
}
