import { useEffect, useRef, useState } from 'react';
import { buildExportPlan, type ResolutionPreset } from '../../engine/exportPlan.ts';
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

export function ExportDialog({ onClose }: ExportDialogProps) {
  const tracks = useEditorStore((s) => s.tracks);
  const clips = useEditorStore((s) => s.clips);
  const media = useEditorStore((s) => s.media);
  const luts = useEditorStore((s) => s.luts);
  const audioMaster = useEditorStore((s) => s.audioMaster);

  const [resolution, setResolution] = useState<ResolutionPreset>('720p');
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [exportedBlob, setExportedBlob] = useState<Blob | null>(null);
  const [exportWarnings, setExportWarnings] = useState<string[]>([]);
  const [progressTick, setProgressTick] = useState(0);
  const [isStalledWarning, setIsStalledWarning] = useState(false);

  const taskRef = useRef<ExportTask | null>(null);

  useEffect(() => {
    return () => {
      taskRef.current?.cancel();
      taskRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!isExporting) {
      return;
    }
    const timer = setTimeout(() => {
      setIsStalledWarning(true);
    }, EXPORT_STALL_TIMEOUT_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [isExporting, progressTick]);

  const plan = buildExportPlan({ tracks, clips, media, luts, audioMaster, resolution });
  const clipCount = Object.keys(clips).length;
  const durationSec = 'error' in plan ? 0 : plan.duration;
  const warnings = 'error' in plan ? [] : plan.warnings;

  const handleStart = () => {
    if (isExporting) return;

    setIsExporting(true);
    setProgress(0);
    setError(null);
    setExportedBlob(null);
    setExportWarnings([]);
    setIsStalledWarning(false);
    setProgressTick((n) => n + 1);

    const task = startExport({ tracks, clips, media, luts, audioMaster }, resolution, (percent) => {
      setProgress(percent);
      setIsStalledWarning(false);
      setProgressTick((n) => n + 1);
    });
    taskRef.current = task;

    void task
      .then((blob) => {
        setProgress(100);
        setExportedBlob(blob);
        setExportWarnings(task.getWarnings());
      })
      .catch((err: unknown) => {
        const message = err instanceof Error ? err.message : 'Export failed.';
        setError(message);
      })
      .finally(() => {
        if (taskRef.current === task) {
          taskRef.current = null;
        }
        setIsExporting(false);
      });
  };

  const handleCancel = () => {
    taskRef.current?.cancel();
  };

  const handleClose = () => {
    taskRef.current?.cancel();
    onClose();
  };

  const handleDownload = () => {
    if (!exportedBlob) return;
    downloadBlob(exportedBlob, defaultExportFilename(resolution));
  };

  return (
    <div className="cf-export-backdrop" role="dialog" aria-label="Export MP4">
      <div className="cf-export-dialog">
        <div className="cf-export-header">
          <h3>Export MP4</h3>
          <button type="button" className="cf-btn" onClick={handleClose}>
            Close
          </button>
        </div>

        <div className="cf-export-summary">
          <div>Duration: {formatDuration(durationSec)}</div>
          <div>Clips: {clipCount}</div>
        </div>

        <label className="cf-export-field">
          <span>Resolution</span>
          <select
            aria-label="Resolution"
            value={resolution}
            disabled={isExporting}
            onChange={(e) => {
              setResolution(e.target.value as ResolutionPreset);
              setExportedBlob(null);
              setExportWarnings([]);
            }}
          >
            <option value="720p">720p (1280x720)</option>
            <option value="1080p">1080p (1920x1080)</option>
          </select>
        </label>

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

        {(isExporting || exportedBlob !== null) && (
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
            <span className="cf-export-progress-label">{progress}%</span>
          </div>
        )}

        {isExporting && isStalledWarning && (
          <div role="status" className="cf-msg cf-msg-warning">
            {EXPORT_STALL_WARNING}
          </div>
        )}

        {!isExporting && exportedBlob && exportWarnings.length > 0 && (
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
            Start export
          </button>
          {isExporting && (
            <button type="button" className="cf-btn" onClick={handleCancel}>
              Cancel
            </button>
          )}
          {!isExporting && exportedBlob && (
            <button type="button" className="cf-btn" onClick={handleDownload}>
              Download
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
