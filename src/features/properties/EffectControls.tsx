import { useState } from 'react';
import { clipTimelineDuration } from '../../engine/clipOps.ts';
import { keyframesFor, motionAt } from '../../engine/keyframes.ts';
import type { Clip, KeyframeEasing, KeyframeProperty } from '../../engine/types.ts';
import { useEditorStore } from '../../store/editorStore.ts';

interface RowDef {
  prop: KeyframeProperty;
  label: string;
  min: number;
  max: number;
  step: number;
  unit: string;
  display: (v: number) => string;
}

const VISUAL_ROWS: RowDef[] = [
  { prop: 'positionX', label: 'Position X', min: -100, max: 100, step: 1, unit: '%', display: (v) => `${Math.round(v)}%` },
  { prop: 'positionY', label: 'Position Y', min: -100, max: 100, step: 1, unit: '%', display: (v) => `${Math.round(v)}%` },
  { prop: 'scale', label: 'Scale', min: 10, max: 400, step: 1, unit: '%', display: (v) => `${Math.round(v * 100)}%` },
  { prop: 'rotation', label: 'Rotation', min: -360, max: 360, step: 1, unit: '°', display: (v) => `${Math.round(v)}°` },
  { prop: 'opacity', label: 'Opacity', min: 0, max: 100, step: 1, unit: '%', display: (v) => `${Math.round(v * 100)}%` },
];
const VOLUME_ROW: RowDef = {
  prop: 'volume', label: 'Volume', min: 0, max: 200, step: 1, unit: '%',
  display: (v) => `${Math.round(v * 100)}%`,
};

function sliderValue(row: RowDef, v: number): number {
  return row.prop === 'scale' || row.prop === 'opacity' || row.prop === 'volume'
    ? Math.round(v * 100)
    : Math.round(v);
}
function fromSlider(row: RowDef, n: number): number {
  return row.prop === 'scale' || row.prop === 'opacity' || row.prop === 'volume' ? n / 100 : n;
}

function KeyframeRow({ clip, row }: { clip: Clip; row: RowDef }) {
  const playhead = useEditorStore((s) => s.playhead);
  const setPlayhead = useEditorStore((s) => s.setPlayhead);
  const setMotionValue = useEditorStore((s) => s.setMotionValue);
  const toggleKeyframeAtPlayhead = useEditorStore((s) => s.toggleKeyframeAtPlayhead);
  const removeKeyframeAt = useEditorStore((s) => s.removeKeyframeAt);
  const jumpToKeyframe = useEditorStore((s) => s.jumpToKeyframe);
  const setKeyframeEasing = useEditorStore((s) => s.setKeyframeEasing);

  const dur = clipTimelineDuration(clip);
  const local = Math.min(dur, Math.max(0, playhead - clip.startOnTimeline));
  const value = motionAt(clip, local)[row.prop];
  const list = keyframesFor(clip, row.prop);
  const atPlayhead = list.find((kf) => Math.abs(kf.time - local) <= 0.01);
  const [draft, setDraft] = useState<number | null>(null);
  const shown = draft ?? sliderValue(row, value);

  return (
    <div className="cf-prop-group cf-kf-row">
      <div className="cf-prop-row">
        <label htmlFor={`cf-kf-${row.prop}`}>{row.label}</label>
        <span>{row.display(fromSlider(row, shown))}</span>
        <span className="cf-kf-controls">
          <button
            type="button"
            className="cf-btn cf-kf-nav"
            aria-label={`Previous ${row.label} keyframe`}
            onClick={() => jumpToKeyframe(clip.id, row.prop, 'prev')}
          >
            ◀
          </button>
          <button
            type="button"
            className={`cf-btn cf-kf-diamond${atPlayhead ? ' cf-btn-active' : ''}`}
            aria-label={`Toggle ${row.label} keyframe at playhead`}
            aria-pressed={Boolean(atPlayhead)}
            title="Add/remove keyframe at playhead"
            onClick={() => toggleKeyframeAtPlayhead(clip.id, row.prop)}
          >
            ◆
          </button>
          <button
            type="button"
            className="cf-btn cf-kf-nav"
            aria-label={`Next ${row.label} keyframe`}
            onClick={() => jumpToKeyframe(clip.id, row.prop, 'next')}
          >
            ▶
          </button>
        </span>
      </div>
      <input
        id={`cf-kf-${row.prop}`}
        type="range"
        aria-label={row.label}
        min={row.min}
        max={row.max}
        step={row.step}
        value={shown}
        onChange={(e) => setDraft(Number(e.target.value))}
        onPointerUp={() => {
          if (draft !== null) setMotionValue(clip.id, row.prop, fromSlider(row, draft));
          setDraft(null);
        }}
        onKeyUp={() => {
          if (draft !== null) setMotionValue(clip.id, row.prop, fromSlider(row, draft));
          setDraft(null);
        }}
      />
      {list.length > 0 && (
        <div className="cf-kf-list" aria-label={`${row.label} keyframes`}>
          {list.map((kf) => (
            <span key={kf.time} className="cf-kf-chip">
              <button
                type="button"
                className="cf-kf-chip-main"
                aria-label={`Go to ${row.label} keyframe at ${kf.time.toFixed(2)} seconds`}
                onClick={() => setPlayhead(clip.startOnTimeline + kf.time)}
              >
                ◆ {kf.time.toFixed(2)}s
              </button>
              <button
                type="button"
                className="cf-kf-chip-x"
                aria-label={`Delete ${row.label} keyframe at ${kf.time.toFixed(2)} seconds`}
                onClick={() => removeKeyframeAt(clip.id, row.prop, kf.time)}
              >
                ×
              </button>
            </span>
          ))}
          {atPlayhead && (
            <select
              className="cf-track-select"
              aria-label={`${row.label} keyframe easing`}
              value={atPlayhead.easing ?? 'linear'}
              onChange={(e) =>
                setKeyframeEasing(clip.id, row.prop, atPlayhead.time, e.target.value as KeyframeEasing)
              }
            >
              <option value="linear">Linear</option>
              <option value="ease-in">Ease in</option>
              <option value="ease-out">Ease out</option>
              <option value="ease-in-out">Ease in-out</option>
            </select>
          )}
        </div>
      )}
    </div>
  );
}

export function EffectControls({ clip, isVisual, isImage }: { clip: Clip; isVisual: boolean; isImage: boolean }) {
  const setClipCrop = useEditorStore((s) => s.setClipCrop);
  const applyPanZoom = useEditorStore((s) => s.applyPanZoom);
  const crop = clip.crop ?? { left: 0, right: 0, top: 0, bottom: 0 };
  const [cropDraft, setCropDraft] = useState(crop);

  return (
    <div className="cf-accordion">
      <div className="cf-accordion-header">
        <span>
          <span className="cf-fx-badge" aria-hidden="true">fx</span> Effect Controls (Keyframes)
        </span>
      </div>
      <div className="cf-accordion-body">
        <p className="cf-muted cf-kf-hint">
          Move the playhead, tap ◆ to add a keyframe, then change the value at another time to animate.
        </p>
        {isVisual && VISUAL_ROWS.map((row) => <KeyframeRow key={row.prop} clip={clip} row={row} />)}
        {!isImage && <KeyframeRow clip={clip} row={VOLUME_ROW} />}
        {isVisual && (
          <>
            <div className="cf-prop-group">
              <div className="cf-prop-row"><span>Crop (%)</span></div>
              {(['left', 'right', 'top', 'bottom'] as const).map((side) => (
                <div className="cf-prop-row" key={side}>
                  <label htmlFor={`cf-crop-${side}`}>Crop {side}</label>
                  <input
                    id={`cf-crop-${side}`}
                    type="range"
                    aria-label={`Crop ${side}`}
                    min={0}
                    max={45}
                    step={1}
                    value={cropDraft[side]}
                    onChange={(e) => setCropDraft({ ...cropDraft, [side]: Number(e.target.value) })}
                    onPointerUp={() => setClipCrop(clip.id, cropDraft)}
                    onKeyUp={() => setClipCrop(clip.id, cropDraft)}
                  />
                  <span>{cropDraft[side]}%</span>
                </div>
              ))}
            </div>
            <div className="cf-prop-group">
              <div className="cf-prop-row"><span>Pan &amp; Zoom</span></div>
              <div className="cf-prop-buttons">
                <button type="button" className="cf-btn" onClick={() => applyPanZoom(clip.id, 'zoom-in')}>Zoom In</button>
                <button type="button" className="cf-btn" onClick={() => applyPanZoom(clip.id, 'zoom-out')}>Zoom Out</button>
                <button type="button" className="cf-btn" onClick={() => applyPanZoom(clip.id, 'pan-left')}>Pan Left</button>
                <button type="button" className="cf-btn" onClick={() => applyPanZoom(clip.id, 'pan-right')}>Pan Right</button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
