import { useState } from 'react';
import { BLEND_MODES, normalizeChromaKey, normalizeClipMask } from '../../engine/compositing.ts';
import type { BlendMode, Clip } from '../../engine/types.ts';
import { useEditorStore } from '../../store/editorStore.ts';

function Slider({
  label,
  value,
  min,
  max,
  unit = '%',
  onChange,
  onCommit,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  unit?: string;
  onChange: (value: number) => void;
  onCommit: (value: number) => void;
}) {
  const id = `cf-comp-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  return (
    <div className="cf-prop-group">
      <div className="cf-prop-row">
        <label htmlFor={id}>{label}</label>
        <span>{Math.round(value)}{unit}</span>
      </div>
      <input
        id={id}
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={1}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        onPointerUp={() => onCommit(value)}
        onKeyUp={() => onCommit(value)}
        onBlur={() => onCommit(value)}
      />
    </div>
  );
}

export function CompositingPanel({ clip }: { clip: Clip }) {
  const setClipCompositing = useEditorStore((s) => s.setClipCompositing);
  const resetClipCompositing = useEditorStore((s) => s.resetClipCompositing);
  const chroma = normalizeChromaKey(clip.chromaKey);
  const mask = normalizeClipMask(clip.mask);

  const [similarity, setSimilarity] = useState(Math.round(chroma.similarity * 100));
  const [smoothness, setSmoothness] = useState(Math.round(chroma.smoothness * 100));
  const [spill, setSpill] = useState(Math.round(chroma.spill * 100));
  const [maskX, setMaskX] = useState(Math.round(mask.xPct));
  const [maskY, setMaskY] = useState(Math.round(mask.yPct));
  const [maskW, setMaskW] = useState(Math.round(mask.widthPct));
  const [maskH, setMaskH] = useState(Math.round(mask.heightPct));
  const [feather, setFeather] = useState(Math.round(mask.featherPct));

  return (
    <div className="cf-accordion cf-compositing-panel">
      <div className="cf-accordion-header">
        <span><span className="cf-fx-badge" aria-hidden="true">fx</span> Compositing</span>
        <button type="button" className="cf-btn" onClick={() => resetClipCompositing(clip.id)}>
          Reset compositing
        </button>
      </div>
      <div className="cf-accordion-body">
        {clip.adjustment && (
          <p className="cf-muted">Adjustment layer: color and effects apply to clips below this layer.</p>
        )}
        {clip.nested && (
          <p className="cf-muted">
            Nested sequence snapshot ({clip.nested.duration.toFixed(1)}s). Compositing applies to the nested result.
          </p>
        )}

        <label className="cf-prop-row">
          <span>Blend mode</span>
          <select
            className="cf-track-select"
            aria-label="Blend mode"
            value={clip.blendMode ?? 'normal'}
            onChange={(event) => setClipCompositing(clip.id, { blendMode: event.target.value as BlendMode })}
          >
            {BLEND_MODES.map((mode) => (
              <option key={mode.id} value={mode.id}>{mode.label}</option>
            ))}
          </select>
        </label>

        <div className="cf-prop-row">
          <label>
            <input
              type="checkbox"
              aria-label="Enable chroma key"
              checked={chroma.enabled}
              onChange={(event) => setClipCompositing(clip.id, { chromaKey: { enabled: event.target.checked } })}
            />{' '}
            Chroma key
          </label>
          <input
            type="color"
            aria-label="Chroma key color"
            value={chroma.color}
            onChange={(event) => setClipCompositing(clip.id, { chromaKey: { color: event.target.value } })}
          />
        </div>
        <Slider label="Key similarity" value={similarity} min={0} max={100}
          onChange={setSimilarity}
          onCommit={(value) => setClipCompositing(clip.id, { chromaKey: { similarity: value / 100 } })} />
        <Slider label="Key smoothness" value={smoothness} min={0} max={100}
          onChange={setSmoothness}
          onCommit={(value) => setClipCompositing(clip.id, { chromaKey: { smoothness: value / 100 } })} />
        <Slider label="Spill suppression" value={spill} min={0} max={100}
          onChange={setSpill}
          onCommit={(value) => setClipCompositing(clip.id, { chromaKey: { spill: value / 100 } })} />

        <div className="cf-prop-row">
          <label>
            <input
              type="checkbox"
              aria-label="Enable mask"
              checked={mask.enabled}
              onChange={(event) => setClipCompositing(clip.id, { mask: { enabled: event.target.checked } })}
            />{' '}
            Mask
          </label>
          <select
            className="cf-track-select"
            aria-label="Mask shape"
            value={mask.shape}
            onChange={(event) => setClipCompositing(clip.id, {
              mask: { shape: event.target.value as 'rectangle' | 'ellipse' },
            })}
          >
            <option value="rectangle">Rectangle</option>
            <option value="ellipse">Ellipse</option>
          </select>
        </div>
        <Slider label="Mask X" value={maskX} min={0} max={100} onChange={setMaskX}
          onCommit={(value) => setClipCompositing(clip.id, { mask: { xPct: value } })} />
        <Slider label="Mask Y" value={maskY} min={0} max={100} onChange={setMaskY}
          onCommit={(value) => setClipCompositing(clip.id, { mask: { yPct: value } })} />
        <Slider label="Mask width" value={maskW} min={1} max={200} onChange={setMaskW}
          onCommit={(value) => setClipCompositing(clip.id, { mask: { widthPct: value } })} />
        <Slider label="Mask height" value={maskH} min={1} max={200} onChange={setMaskH}
          onCommit={(value) => setClipCompositing(clip.id, { mask: { heightPct: value } })} />
        <Slider label="Mask feather" value={feather} min={0} max={25} onChange={setFeather}
          onCommit={(value) => setClipCompositing(clip.id, { mask: { featherPct: value } })} />
        <label className="cf-prop-row">
          <span>Invert mask</span>
          <input
            type="checkbox"
            aria-label="Invert mask"
            checked={mask.invert}
            onChange={(event) => setClipCompositing(clip.id, { mask: { invert: event.target.checked } })}
          />
        </label>
      </div>
    </div>
  );
}
