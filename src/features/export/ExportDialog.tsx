import { useEffect, useRef, useState } from 'react';
import { buildExportPlan } from '../../engine/exportPlan.ts';
import {
  DEFAULT_EXPORT_SETTINGS,
  EXPORT_PRESETS,
  estimateExportBytes,
  formatBytes,
  normalizeExportSettings,
  presetSettings,
  type AspectMode,
  type ExportFormat,
  type ExportSettings,
} from '../../engine/exportSettings.ts';
import { formatDuration } from '../../lib/format.ts';
import { useEditorStore } from '../../store/editorStore.ts';
import {
  defaultExportFilename,
  downloadBlob,
  startExport,
  type ExportTask,
} from './exportController.ts';

export const EXPORT_STALL_TIMEOUT_MS = 60_000;
export const EXPORT_STALL_WARNING = 'Export is taking a long time. You can cancel and try 720p.';

interface ExportDialogProps {
  onClose: () => void;
}

interface QueueResult {
  label: string;
  blob: Blob;
  settings: ExportSettings;
}

export function ExportDialog({ onClose }: ExportDialogProps) {
  const tracks = useEditorStore((s) => s.tracks);
  const clips = useEditorStore((s) => s.clips);
  const media = useEditorStore((s) => s.media);
  const luts = useEditorStore((s) => s.luts);
  const audioMaster = useEditorStore((s) => s.audioMaster);
  const captions = useEditorStore((s) => s.captions);
  const captionStyle = useEditorStore((s) => s.captionStyle);
  const burnInCaptions = useEditorStore((s) => s.burnInCaptions);
  const setBurnInCaptions = useEditorStore((s) => s.setBurnInCaptions);

  const [settings, setSettings] = useState<ExportSettings>(DEFAULT_EXPORT_SETTINGS);
  const [useRange, setUseRange] = useState(false);
  const [rangeStart, setRangeStart] = useState(0);
  const [rangeEnd, setRangeEnd] = useState(0);
  const [queue, setQueue] = useState<ExportSettings[]>([]);
  const [queueResults, setQueueResults] = useState<QueueResult[]>([]);
  const [queueLabel, setQueueLabel] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [exportedBlob, setExportedBlob] = useState<Blob | null>(null);
  const [exportWarnings, setExportWarnings] = useState<string[]>([]);
  const [progressTick, setProgressTick] = useState(0);
  const [isStalledWarning, setIsStalledWarning] = useState(false);
  const taskRef = useRef<ExportTask | null>(null);
  const cancelledRef = useRef(false);

  useEffect(() => {
    return () => {
      taskRef.current?.cancel();
      taskRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!isExporting) return;
    const timer = setTimeout(() => setIsStalledWarning(true), EXPORT_STALL_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [isExporting, progressTick]);

  const effectiveSettings = normalizeExportSettings({
    ...settings,
    rangeStartSec: useRange ? rangeStart : undefined,
    rangeEndSec: useRange && rangeEnd > rangeStart ? rangeEnd : undefined,
  });
  const plan = buildExportPlan({
    tracks,
    clips,
    media,
    luts,
    audioMaster,
    captions,
    captionStyle,
    burnInCaptions,
    settings: effectiveSettings,
  });
  const clipCount = Object.keys(clips).length;
  const durationSec = 'error' in plan ? 0 : plan.duration;
  const warnings = 'error' in plan ? [] : plan.warnings;
  const estimatedBytes = estimateExportBytes(effectiveSettings, durationSec);

  const update = (patch: Partial<ExportSettings>) => {
    setSettings((prev) => normalizeExportSettings({ ...prev, ...patch, presetId: 'custom' }));
    setExportedBlob(null);
    setExportWarnings([]);
  };

  const runOne = async (itemSettings: ExportSettings, label: string): Promise<Blob> => {
    setQueueLabel(label);
    setProgress(0);
    const task = startExport(
      { tracks, clips, media, luts, audioMaster, captions, captionStyle, burnInCaptions },
      itemSettings,
      (percent) => {
        setProgress(percent);
        setIsStalledWarning(false);
        setProgressTick((n) => n + 1);
      },
    );
    taskRef.current = task;
    const blob = await task;
    setExportWarnings(task.getWarnings());
    return blob;
  };

  const handleStart = () => {
    if (isExporting) return;
    cancelledRef.current = false;
    setIsExporting(true);
    setProgress(0);
    setError(null);
    setExportedBlob(null);
    setQueueResults([]);
    setExportWarnings([]);
    setIsStalledWarning(false);
    setProgressTick((n) => n + 1);

    void (async () => {
      try {
        if (queue.length > 0) {
          const results: QueueResult[] = [];
          for (const item of queue) {
            if (cancelledRef.current) throw new Error('Export cancelled.');
            const label =
              EXPORT_PRESETS.find((p) => p.id === item.presetId)?.label ??
              `${item.width}×${item.height} ${item.format.toUpperCase()}`;
            const blob = await runOne(item, label);
            results.push({ label, blob, settings: item });
            setQueueResults([...results]);
          }
          setProgress(100);
        } else {
          const blob = await runOne(effectiveSettings, 'Export');
          setProgress(100);
          setExportedBlob(blob);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Export failed.');
      } finally {
        taskRef.current = null;
        setQueueLabel(null);
        setIsExporting(false);
      }
    })();
  };

  const handleCancel = () => {
    cancelledRef.current = true;
    taskRef.current?.cancel();
  };

  const handleClose = () => {
    cancelledRef.current = true;
    taskRef.current?.cancel();
    onClose();
  };

  const numberField = (
    label: string,
    value: number,
    onChange: (v: number) => void,
    min: number,
    max: number,
    step = 1,
  ) => (
    <label className="cf-export-field">
      <span>{label}</span>
      <input
        aria-label={label}
        type="number"
        value={value}
        min={min}
        max={max}
        step={step}
        disabled={isExporting}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );

  return (
    <div className="cf-export-backdrop" role="dialog" aria-label="Export">
      <div className="cf-export-dialog">
        <div className="cf-export-header">
          <h3>Export</h3>
          <button type="button" className="cf-btn" onClick={handleClose}>
            Close
          </button>
        </div>

        <div className="cf-export-summary">
          <div>Duration: {formatDuration(durationSec)}</div>
          <div>Clips: {clipCount}</div>
          <div>Estimated size: ~{formatBytes(estimatedBytes)}</div>
          <div>Captions: {captions.length}</div>
        </div>
        <label className="cf-check-row">
          <input type="checkbox" checked={burnInCaptions} disabled={isExporting || captions.length === 0}
            onChange={(e) => setBurnInCaptions(e.target.checked)} />
          Burn captions into export (export always uses original media, not proxies)
        </label>

        <label className="cf-export-field">
          <span>Preset</span>
          <select
            aria-label="Preset"
            value={settings.presetId}
            disabled={isExporting}
            onChange={(e) => {
              setSettings(presetSettings(e.target.value));
              setExportedBlob(null);
            }}
          >
            {EXPORT_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
            <option value="custom">Custom</option>
          </select>
        </label>

        <div className="cf-export-grid">
          <label className="cf-export-field">
            <span>Format</span>
            <select
              aria-label="Format"
              value={settings.format}
              disabled={isExporting}
              onChange={(e) => update({ format: e.target.value as ExportFormat })}
            >
              <option value="mp4">MP4 (H.264)</option>
              <option value="webm">WebM (VP8)</option>
              <option value="gif">GIF</option>
              <option value="mp3">MP3 audio</option>
              <option value="wav">WAV audio</option>
            </select>
          </label>
          <label className="cf-export-field">
            <span>Frame rate</span>
            <select
              aria-label="Frame rate"
              value={settings.fps}
              disabled={isExporting}
              onChange={(e) => update({ fps: Number(e.target.value) })}
            >
              {(settings.format === 'gif' ? [8, 10, 12, 15, 24] : [24, 25, 30, 60]).map((fps) => (
                <option key={fps} value={fps}>
                  {fps} fps
                </option>
              ))}
            </select>
          </label>
          {numberField('Width', settings.width, (v) => update({ width: v }), 16, 3840, 2)}
          {numberField('Height', settings.height, (v) => update({ height: v }), 16, 2160, 2)}
          {numberField(
            'Video bitrate (kbps)',
            settings.videoBitrateKbps,
            (v) => update({ videoBitrateKbps: v }),
            0,
            60000,
            100,
          )}
          {numberField(
            'Audio bitrate (kbps)',
            settings.audioBitrateKbps,
            (v) => update({ audioBitrateKbps: v }),
            0,
            320,
            32,
          )}
          <label className="cf-export-field">
            <span>Aspect</span>
            <select
              aria-label="Aspect"
              value={settings.aspectMode}
              disabled={isExporting}
              onChange={(e) => update({ aspectMode: e.target.value as AspectMode })}
            >
              <option value="fit">Fit (letterbox)</option>
              <option value="fill">Fill (crop)</option>
              <option value="stretch">Stretch</option>
            </select>
          </label>
          <label className="cf-export-field cf-export-check">
            <span>Export range</span>
            <input
              aria-label="Export range"
              type="checkbox"
              checked={useRange}
              disabled={isExporting}
              onChange={(e) => setUseRange(e.target.checked)}
            />
          </label>
          {useRange &&
            numberField('Range start (s)', rangeStart, setRangeStart, 0, 36000, 0.1)}
          {useRange && numberField('Range end (s)', rangeEnd, setRangeEnd, 0, 36000, 0.1)}
        </div>

        <div className="cf-export-queue">
          <button
            type="button"
            className="cf-btn"
            disabled={isExporting}
            onClick={() => setQueue((prev) => [...prev, effectiveSettings])}
          >
            Add current to queue
          </button>
          {queue.length > 0 && (
            <>
              <span>
                Queue: {queue.map((q) => q.presetId).join(', ')} ({queue.length})
              </span>
              <button
                type="button"
                className="cf-btn"
                disabled={isExporting}
                onClick={() => setQueue([])}
              >
                Clear queue
              </button>
            </>
          )}
        </div>

        {warnings.length > 0 && (
          <div role="status" className="cf-msg cf-msg-warning">
            {warnings.map((w, idx) => (
              <div key={idx}>{w}</div>
            ))}
          </div>
        )}
        {'error' in plan && (
          <div role="alert" className="cf-msg cf-msg-error">
            {plan.error}
          </div>
        )}
        {error && (
          <div role="alert" className="cf-msg cf-msg-error">
            {error}
          </div>
        )}

        {(isExporting || exportedBlob !== null || queueResults.length > 0) && (
          <div className="cf-export-progress-wrap">
            <div
              className="cf-export-progress-bar"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
            >
              <div className="cf-export-progress-fill" style={{ width: `${progress}%` }} />
            </div>
            <span className="cf-export-progress-label">
              {queueLabel ? `${queueLabel}: ` : ''}
              {progress}%
            </span>
          </div>
        )}

        {isExporting && isStalledWarning && (
          <div role="status" className="cf-msg cf-msg-warning">
            {EXPORT_STALL_WARNING}
          </div>
        )}
        {!isExporting && (exportedBlob || queueResults.length > 0) && exportWarnings.length > 0 && (
          <div role="status" className="cf-msg cf-msg-warning">
            {exportWarnings.map((w, idx) => (
              <div key={idx}>{w}</div>
            ))}
          </div>
        )}

        <div className="cf-export-actions">
          <button
            type="button"
            className="cf-btn"
            disabled={isExporting || 'error' in plan}
            onClick={handleStart}
          >
            {queue.length > 0 ? `Start queue (${queue.length})` : 'Start export'}
          </button>
          {isExporting && (
            <button type="button" className="cf-btn" onClick={handleCancel}>
              Cancel
            </button>
          )}
          {!isExporting && exportedBlob && (
            <button
              type="button"
              className="cf-btn"
              onClick={() =>
                downloadBlob(exportedBlob, defaultExportFilename(effectiveSettings))
              }
            >
              Download
            </button>
          )}
          {!isExporting &&
            queueResults.map((result, idx) => (
              <button
                key={idx}
                type="button"
                className="cf-btn"
                onClick={() =>
                  downloadBlob(result.blob, defaultExportFilename(result.settings))
                }
              >
                Download {result.label}
              </button>
            ))}
        </div>
      </div>
    </div>
  );
}
