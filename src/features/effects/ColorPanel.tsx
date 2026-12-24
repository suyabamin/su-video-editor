import { useEffect, useRef, useState } from 'react';
import {
  COLOR_PRESETS,
  HSL_HUES,
  INPUT_SPACES,
  computeHistogram,
  computeWaveform,
  evaluateCurve,
  normalizeColorGrade,
  whiteBalanceGainsFromSample,
} from '../../engine/colorGrade.ts';
import { parseCubeLut } from '../../engine/lut.ts';
import type { ColorCurves, ColorGrade, CurvePoint, HslHue, InputColorSpace } from '../../engine/types.ts';
import { useEditorStore } from '../../store/editorStore.ts';

type ScalarKey =
  | 'temperature' | 'tint' | 'exposure' | 'contrast' | 'highlights' | 'shadows'
  | 'whites' | 'blacks' | 'saturation' | 'vibrance' | 'sharpness' | 'lutIntensity';

const BASIC_SLIDERS: Array<{ key: ScalarKey; label: string; min: number; max: number }> = [
  { key: 'temperature', label: 'Temperature', min: -100, max: 100 },
  { key: 'tint', label: 'Tint', min: -100, max: 100 },
  { key: 'exposure', label: 'Exposure', min: -100, max: 100 },
  { key: 'contrast', label: 'Contrast', min: -100, max: 100 },
  { key: 'highlights', label: 'Highlights', min: -100, max: 100 },
  { key: 'shadows', label: 'Shadows', min: -100, max: 100 },
  { key: 'whites', label: 'Whites', min: -100, max: 100 },
  { key: 'blacks', label: 'Blacks', min: -100, max: 100 },
  { key: 'saturation', label: 'Saturation', min: -100, max: 100 },
  { key: 'vibrance', label: 'Vibrance', min: -100, max: 100 },
  { key: 'sharpness', label: 'Sharpness', min: 0, max: 100 },
];

function GradeSlider({
  label, value, min, max, onCommit,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onCommit: (value: number, recordHistory: boolean) => void;
}) {
  const [local, setLocal] = useState(Math.round(value * 100));
  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    // Sync when preset/reset changes the committed value externally.
    setPrevValue(value);
    setLocal(Math.round(value * 100));
  }
  const dragging = useRef(false);
  const liveCommit = (next: number) => {
    // First move of a drag records one undo step; later moves update live.
    onCommit(next / 100, !dragging.current);
    dragging.current = true;
  };
  return (
    <div className="cf-prop-group">
      <div className="cf-prop-row">
        <label htmlFor={`cf-color-${label.toLowerCase().replace(/\s+/g, '-')}`}>{label}</label>
        <span>{local}</span>
      </div>
      <input
        id={`cf-color-${label.toLowerCase().replace(/\s+/g, '-')}`}
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={1}
        value={local}
        onChange={(e) => { setLocal(Number(e.target.value)); liveCommit(Number(e.target.value)); }}
        onPointerUp={() => { dragging.current = false; }}
        onKeyUp={() => { dragging.current = false; }}
        onBlur={() => { dragging.current = false; }}
      />
    </div>
  );
}

function Scopes() {
  const histRef = useRef<HTMLCanvasElement>(null);
  const waveRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const draw = () => {
      const source = document.getElementById('cf-program-canvas') as HTMLCanvasElement | null;
      const histCanvas = histRef.current;
      const waveCanvas = waveRef.current;
      if (!source || !histCanvas || !waveCanvas) return;
      try {
        const sctx = source.getContext('2d');
        if (!sctx || source.width === 0) return;
        const image = sctx.getImageData(0, 0, source.width, source.height);
        const hist = computeHistogram(image.data, 4);
        const hctx = histCanvas.getContext('2d');
        if (hctx) {
          const { width, height } = histCanvas;
          hctx.clearRect(0, 0, width, height);
          hctx.fillStyle = '#101013';
          hctx.fillRect(0, 0, width, height);
          const series: Array<[number[], string]> = [
            [hist.red, 'rgba(255,80,80,0.75)'],
            [hist.green, 'rgba(80,255,120,0.65)'],
            [hist.blue, 'rgba(90,140,255,0.75)'],
            [hist.luma, 'rgba(240,240,240,0.55)'],
          ];
          for (const [values, color] of series) {
            hctx.fillStyle = color;
            values.forEach((v, i) => {
              const h = (v / hist.max) * (height - 4);
              hctx.fillRect((i / 64) * width, height - h, Math.max(1, width / 64 - 0.5), h);
            });
          }
        }
        const wave = computeWaveform(image.data, source.width, source.height, 96);
        const wctx = waveCanvas.getContext('2d');
        if (wctx) {
          const { width, height } = waveCanvas;
          wctx.clearRect(0, 0, width, height);
          wctx.fillStyle = '#101013';
          wctx.fillRect(0, 0, width, height);
          wctx.strokeStyle = 'rgba(120,255,170,0.8)';
          wctx.beginPath();
          wave.forEach((col, i) => {
            const x = (i / wave.length) * width;
            wctx.moveTo(x, height - col.min * height);
            wctx.lineTo(x, height - col.max * height);
          });
          wctx.stroke();
        }
      } catch {
        // Scopes are best-effort; preview remains authoritative.
      }
    };
    draw();
    const timer = window.setInterval(draw, 500);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="cf-color-scopes">
      <figure>
        <canvas ref={histRef} width={220} height={72} aria-label="Histogram scope" />
        <figcaption>Histogram</figcaption>
      </figure>
      <figure>
        <canvas ref={waveRef} width={220} height={72} aria-label="Waveform scope" />
        <figcaption>Waveform (luma)</figcaption>
      </figure>
    </div>
  );
}

function CurvesEditor({
  curves, onCommit,
}: {
  curves: ColorCurves;
  onCommit: (curves: ColorCurves) => void;
}) {
  const [channel, setChannel] = useState<keyof ColorCurves>('master');
  const [pointIndex, setPointIndex] = useState(2);
  const [local, setLocal] = useState<ColorCurves>(curves);
  const [prevCurves, setPrevCurves] = useState(curves);
  if (curves !== prevCurves) {
    setPrevCurves(curves);
    setLocal(curves);
  }
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragging = useRef<number | null>(null);


  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const { width, height } = canvas;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#101013';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#33333a';
    for (let i = 1; i < 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo((i / 4) * width, 0);
      ctx.lineTo((i / 4) * width, height);
      ctx.moveTo(0, (i / 4) * height);
      ctx.lineTo(width, (i / 4) * height);
      ctx.stroke();
    }
    const colors: Record<keyof ColorCurves, string> = {
      master: '#f2f2f2', red: '#ff6464', green: '#64dc8c', blue: '#6e9bff',
    };
    ctx.strokeStyle = colors[channel];
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= width; x += 2) {
      const y = height - evaluateCurve(local[channel], x / width) * height;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.fillStyle = colors[channel];
    local[channel].forEach((pt, i) => {
      ctx.beginPath();
      ctx.arc(pt.x * width, height - pt.y * height, i === pointIndex ? 5 : 4, 0, Math.PI * 2);
      ctx.fill();
    });
  }, [local, channel, pointIndex]);

  const updatePoint = (index: number, y: number, commit: boolean) => {
    const next: ColorCurves = {
      ...local,
      [channel]: local[channel].map((pt, i) => (i === index ? { ...pt, y } : pt)),
    };
    setLocal(next);
    if (commit) onCommit(next);
  };

  const pointerPoint = (event: React.PointerEvent<HTMLCanvasElement>): { index: number; y: number } => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = 1 - (event.clientY - rect.top) / rect.height;
    let nearest = 0;
    let best = Infinity;
    local[channel].forEach((pt: CurvePoint, i: number) => {
      const d = Math.abs(pt.x - x);
      if (d < best) {
        best = d;
        nearest = i;
      }
    });
    return { index: nearest, y: Math.min(1, Math.max(0, y)) };
  };

  return (
    <div className="cf-prop-group">
      <div className="cf-prop-row">
        <span>RGB Curves</span>
        <select
          className="cf-track-select"
          aria-label="Curve channel"
          value={channel}
          onChange={(e) => setChannel(e.target.value as keyof ColorCurves)}
        >
          <option value="master">Master</option>
          <option value="red">Red</option>
          <option value="green">Green</option>
          <option value="blue">Blue</option>
        </select>
      </div>
      <canvas
        ref={canvasRef}
        className="cf-curves-canvas"
        width={220}
        height={160}
        aria-label="Curves editor"
        onPointerDown={(e) => {
          const p = pointerPoint(e);
          dragging.current = p.index;
          setPointIndex(p.index);
          updatePoint(p.index, p.y, false);
        }}
        onPointerMove={(e) => {
          if (dragging.current === null) return;
          updatePoint(dragging.current, pointerPoint(e).y, false);
        }}
        onPointerUp={() => {
          if (dragging.current !== null) onCommit(local);
          dragging.current = null;
        }}
      />
      <label className="cf-prop-row">
        <span>Curve point</span>
        <select
          className="cf-track-select"
          aria-label="Curve point"
          value={pointIndex}
          onChange={(e) => setPointIndex(Number(e.target.value))}
        >
          {local[channel].map((pt, i) => (
            <option key={i} value={i}>
              {Math.round(pt.x * 100)}%
            </option>
          ))}
        </select>
      </label>
      <GradeSlider
        label="Curve point value"
        value={local[channel][pointIndex]?.y ?? 0.5}
        min={0}
        max={100}
        onCommit={(v) => updatePoint(pointIndex, v, true)}
      />
    </div>
  );
}

export function ColorPanel() {
  const selectedClipId = useEditorStore((s) => s.selectedClipId);
  const clips = useEditorStore((s) => s.clips);
  const tracks = useEditorStore((s) => s.tracks);
  const media = useEditorStore((s) => s.media);
  const luts = useEditorStore((s) => s.luts);
  const colorBypass = useEditorStore((s) => s.colorBypass);
  const setColorGrade = useEditorStore((s) => s.setColorGrade);
  const applyPreset = useEditorStore((s) => s.applyColorPresetToClip);
  const resetColorGrade = useEditorStore((s) => s.resetColorGrade);
  const importLutForClip = useEditorStore((s) => s.importLutForClip);
  const setColorBypass = useEditorStore((s) => s.setColorBypass);
  const [hue, setHue] = useState<HslHue>('red');
  const [lutError, setLutError] = useState<string | null>(null);
  const [pickingWb, setPickingWb] = useState(false);
  const [wbMessage, setWbMessage] = useState<string | null>(null);

  const clip = selectedClipId ? clips[selectedClipId] : undefined;
  const track = clip ? tracks.find((t) => t.id === clip.trackId) : undefined;
  const asset = clip?.mediaId ? media[clip.mediaId] : undefined;
  if (!clip || ((track?.kind !== 'video' && track?.kind !== 'adjustment' && !clip.adjustment) || (!clip.adjustment && track?.kind !== 'adjustment' && (!asset || (asset.kind !== 'video' && asset.kind !== 'image'))))) {
    return <p className="cf-muted">Select a video or image clip to grade its color.</p>;
  }

  const grade: ColorGrade = normalizeColorGrade(clip.colorGrade);
  const lut = grade.lutId ? luts[grade.lutId] : undefined;
  const hsl = grade.hsl[hue] ?? { saturation: 0, luminance: 0 };

  const handleLutFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseCubeLut(text, file.name, `lut-${crypto.randomUUID()}`);
      importLutForClip(clip.id, parsed);
      setLutError(null);
    } catch (err) {
      setLutError(err instanceof Error ? err.message : 'Could not parse .cube LUT.');
    }
  };

  const startWhiteBalancePick = () => {
    const canvas = document.getElementById('cf-program-canvas') as HTMLCanvasElement | null;
    if (!canvas) {
      setWbMessage('Program monitor is not available for picking.');
      return;
    }
    setPickingWb(true);
    setWbMessage('Click a neutral grey/white area in the program monitor.');
    const clipId = clip.id;
    const existing = grade.wbGains ?? { r: 1, g: 1, b: 1 };
    const onClick = (event: MouseEvent) => {
      canvas.removeEventListener('click', onClick);
      setPickingWb(false);
      try {
        const rect = canvas.getBoundingClientRect();
        const cx = Math.floor(((event.clientX - rect.left) / rect.width) * canvas.width);
        const cy = Math.floor(((event.clientY - rect.top) / rect.height) * canvas.height);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const patch = ctx.getImageData(Math.max(0, cx - 2), Math.max(0, cy - 2), 5, 5).data;
        let r = 0; let g = 0; let b = 0; let n = 0;
        for (let i = 0; i < patch.length; i += 4) {
          r += patch[i]; g += patch[i + 1]; b += patch[i + 2]; n += 1;
        }
        const gains = whiteBalanceGainsFromSample(r / n / 255, g / n / 255, b / n / 255);
        if (!gains) {
          setWbMessage('That area is too dark to judge white balance. Pick a brighter neutral area.');
          return;
        }
        setColorGrade(clipId, {
          wbGains: { r: existing.r * gains.r, g: existing.g * gains.g, b: existing.b * gains.b },
          presetId: undefined,
        });
        setWbMessage('White balance set from the picked neutral area.');
      } catch {
        setWbMessage('Could not sample that area.');
      }
    };
    canvas.addEventListener('click', onClick);
  };

  return (
    <div className="cf-properties cf-color-panel">
      <div className="cf-accordion">
        <div className="cf-accordion-header">
          <span>Color Grade</span>
          <span className="cf-prop-buttons">
            <button
              type="button"
              className={`cf-btn${colorBypass ? ' cf-btn-active' : ''}`}
              aria-pressed={colorBypass}
              onClick={() => setColorBypass(!colorBypass)}
            >
              {colorBypass ? 'Before' : 'After'}
            </button>
            <button type="button" className="cf-btn" onClick={() => resetColorGrade(clip.id)}>
              Reset color
            </button>
          </span>
        </div>
        <div className="cf-accordion-body">
          <Scopes />
          <div className="cf-prop-group">
            <div className="cf-prop-row"><span>Look presets</span></div>
            <div className="cf-color-presets">
              {COLOR_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.description}
                  className={`cf-btn${grade.presetId === preset.id ? ' cf-btn-active' : ''}`}
                  aria-pressed={grade.presetId === preset.id}
                  onClick={() => applyPreset(clip.id, preset.id)}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
          <label className="cf-prop-row">
            <span>Input color space</span>
            <select
              className="cf-track-select"
              aria-label="Input color space"
              value={grade.inputSpace ?? 'rec709'}
              onChange={(e) => setColorGrade(clip.id, { inputSpace: e.target.value as InputColorSpace, presetId: undefined })}
            >
              {INPUT_SPACES.map((space) => (
                <option key={space.id} value={space.id}>{space.label}</option>
              ))}
            </select>
          </label>
          <div className="cf-prop-group">
            <div className="cf-prop-row">
              <span>White balance eyedropper</span>
              <span className="cf-prop-buttons">
                <button
                  type="button"
                  className={`cf-btn${pickingWb ? ' cf-btn-active' : ''}`}
                  aria-pressed={pickingWb}
                  onClick={startWhiteBalancePick}
                >
                  Pick neutral
                </button>
                {grade.wbGains && (
                  <button
                    type="button"
                    className="cf-btn"
                    onClick={() => setColorGrade(clip.id, { wbGains: undefined })}
                  >
                    Clear WB
                  </button>
                )}
              </span>
            </div>
            {wbMessage && <p className="cf-muted" role="status">{wbMessage}</p>}
          </div>
          {BASIC_SLIDERS.map(({ key, label, min, max }) => (
            <GradeSlider
              key={key}
              label={label}
              value={grade[key]}
              min={min}
              max={max}
              onCommit={(v, record) => setColorGrade(clip.id, { [key]: v, presetId: undefined }, { recordHistory: record })}
            />
          ))}
        </div>
      </div>

      <div className="cf-accordion">
        <div className="cf-accordion-header"><span>HSL Secondary</span></div>
        <div className="cf-accordion-body">
          <label className="cf-prop-row">
            <span>Hue range</span>
            <select
              className="cf-track-select"
              aria-label="HSL hue range"
              value={hue}
              onChange={(e) => setHue(e.target.value as HslHue)}
            >
              {HSL_HUES.map((h) => (
                <option key={h.id} value={h.id}>{h.label}</option>
              ))}
            </select>
          </label>
          <GradeSlider
            label="HSL saturation"
            value={hsl.saturation}
            min={-100}
            max={100}
            onCommit={(v, record) =>
              setColorGrade(clip.id, { hsl: { [hue]: { ...hsl, saturation: v } }, presetId: undefined }, { recordHistory: record })
            }
          />
          <GradeSlider
            label="HSL luminance"
            value={hsl.luminance}
            min={-100}
            max={100}
            onCommit={(v, record) =>
              setColorGrade(clip.id, { hsl: { [hue]: { ...hsl, luminance: v } }, presetId: undefined }, { recordHistory: record })
            }
          />
        </div>
      </div>

      <div className="cf-accordion">
        <div className="cf-accordion-header"><span>Curves</span></div>
        <div className="cf-accordion-body">
          <CurvesEditor
            curves={grade.curves}
            onCommit={(curves) => setColorGrade(clip.id, { curves, presetId: undefined })}
          />
        </div>
      </div>

      <div className="cf-accordion">
        <div className="cf-accordion-header"><span>3D LUT (.cube)</span></div>
        <div className="cf-accordion-body">
          <label className="cf-prop-row">
            <span>Import LUT</span>
            <input
              type="file"
              accept=".cube"
              aria-label="Import cube LUT"
              onChange={(e) => void handleLutFile(e.target.files?.[0])}
            />
          </label>
          {lut && <p className="cf-muted">Active: {lut.name} ({lut.size}³) — session only</p>}
          {lutError && <p role="alert" className="cf-msg cf-msg-error">{lutError}</p>}
          {lut && (
            <>
              <GradeSlider
                label="LUT intensity"
                value={grade.lutIntensity}
                min={0}
                max={100}
                onCommit={(v, record) => setColorGrade(clip.id, { lutIntensity: v }, { recordHistory: record })}
              />
              <button
                type="button"
                className="cf-btn"
                onClick={() => setColorGrade(clip.id, { lutId: undefined })}
              >
                Remove LUT
              </button>
            </>
          )}
          <p className="cf-muted">
            Stacking order: input transform, white balance, tonal, saturation, HSL, curves, then this LUT. Export bakes the same grade math into a LUT, so preview and export colours match.
          </p>
        </div>
      </div>
    </div>
  );
}
