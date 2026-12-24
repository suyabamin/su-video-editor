import type { ChangeEvent } from 'react';
import { estimateSessionBytes } from '../../engine/performance.ts';
import { formatBytes, formatDuration, formatTimecode } from '../../lib/format.ts';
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
  const previewScale = useEditorStore((s) => s.previewScale);
  const setPreviewScale = useEditorStore((s) => s.setPreviewScale);
  const useProxies = useEditorStore((s) => s.useProxies);
  const setUseProxies = useEditorStore((s) => s.setUseProxies);
  const frameStats = useEditorStore((s) => s.frameStats);
  const media = useEditorStore((s) => s.media);
  const sessionBytes = estimateSessionBytes(Object.values(media));
  const heapBytes = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize;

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
        <label className="cf-preview-scale">
          Preview
          <select aria-label="Preview resolution" value={previewScale}
            onChange={(e) => setPreviewScale(Number(e.target.value) as 1 | 0.5 | 0.25)}>
            <option value={1}>Full</option>
            <option value={0.5}>1/2</option>
            <option value={0.25}>1/4</option>
          </select>
        </label>
        <label className="cf-check-row cf-proxy-toggle">
          <input type="checkbox" checked={useProxies} onChange={(e) => setUseProxies(e.target.checked)} />
          Proxies
        </label>
        <span className="cf-frame-stats" aria-label="Preview performance">
          {frameStats.fps ? `${Math.round(frameStats.fps)} fps · ${frameStats.frameMs.toFixed(1)} ms` : '— fps'}
          {` · cache ${frameStats.cacheHits}`}
          {` · media ${formatBytes(sessionBytes)}`}
          {heapBytes ? ` · heap ${formatBytes(heapBytes)}` : ''}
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
