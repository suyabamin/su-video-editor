import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  withClipDefaults,
  withEffectDefaults,
  withSpeedDefault,
  withTextDefaults,
  type ClipWithDefaults,
  type ClipWithEffectDefaults,
  type TextClipWithDefaults,
} from '../../engine/clipDefaults.ts';
import { SPEED_PRESETS } from '../../engine/clipOps.ts';
import { FONTS, fontById } from '../../engine/fonts.ts';
import type { TransitionKind } from '../../engine/types.ts';
import { isFontLoaded, loadFont } from '../../lib/fontLoader.ts';
import { useEditorStore, type ClipEffectsPatch } from '../../store/editorStore.ts';
import { EffectControls } from './EffectControls.tsx';
import { CompositingPanel } from '../effects/CompositingPanel.tsx';
import type { Clip } from '../../engine/types.ts';

interface EffectSliderProps {
  id: string;
  label: string;
  unit: string;
  min: number;
  max: number;
  value: number;
  onChange: (value: number) => void;
  onCommit: (value: number) => void;
}

function EffectSlider({ id, label, unit, min, max, value, onChange, onCommit }: EffectSliderProps) {
  return (
    <div className="cf-prop-group">
      <div className="cf-prop-row">
        <label htmlFor={id}>{label}</label>
        <span>
          {value}
          {unit}
        </span>
      </div>
      <input
        id={id}
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={1}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerUp={() => onCommit(value)}
        onKeyUp={() => onCommit(value)}
      />
    </div>
  );
}

interface EffectsSectionProps {
  clip: ClipWithEffectDefaults;
}

function EffectsSection({ clip }: EffectsSectionProps) {
  const setClipEffects = useEditorStore((s) => s.setClipEffects);
  const setClipTransition = useEditorStore((s) => s.setClipTransition);
  const resetClipEffects = useEditorStore((s) => s.resetClipEffects);

  const [brightnessPct, setBrightnessPct] = useState(() => Math.round(clip.brightness * 100));
  const [contrastPct, setContrastPct] = useState(() => Math.round(clip.contrast * 100));
  const [saturationPct, setSaturationPct] = useState(() => Math.round(clip.saturation * 100));
  const [exposurePct, setExposurePct] = useState(() => Math.round(clip.exposure * 100));
  const [temperaturePct, setTemperaturePct] = useState(() => Math.round(clip.temperature * 100));
  const [blurPx, setBlurPx] = useState(() => Math.round(clip.blurPx));
  const [glowPct, setGlowPct] = useState(() => Math.round(clip.glow * 100));
  const [transSecStr, setTransSecStr] = useState(() =>
    String(Number(clip.transitionInSec.toFixed(2))),
  );

  const commitEffect = (patch: ClipEffectsPatch) => {
    setClipEffects(clip.id, patch);
  };

  const commitTransSec = () => {
    const parsed = Number(transSecStr);
    setClipTransition(clip.id, clip.transitionIn, Number.isFinite(parsed) ? parsed : 0);
  };

  const handleTransKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      commitTransSec();
    }
  };

  const handleTransitionKindChange = (kind: TransitionKind) => {
    const nextSec = kind === 'none' ? 0 : clip.transitionInSec > 0 ? clip.transitionInSec : 0.5;
    setClipTransition(clip.id, kind, nextSec);
  };

  return (
    <div className="cf-accordion">
      <div className="cf-accordion-header">
        <span>
          <span className="cf-fx-badge" aria-hidden="true">
            fx
          </span>{' '}
          Color &amp; Effects
        </span>
        <button
          type="button"
          className="cf-btn"
          aria-label="Reset effects"
          onClick={() => resetClipEffects(clip.id)}
        >
          Reset effects
        </button>
      </div>
      <div className="cf-accordion-body">
      <EffectSlider
        id="cf-prop-brightness"
        label="Brightness"
        unit="%"
        min={-100}
        max={100}
        value={brightnessPct}
        onChange={setBrightnessPct}
        onCommit={(v) => commitEffect({ brightness: v / 100 })}
      />
      <EffectSlider
        id="cf-prop-contrast"
        label="Contrast"
        unit="%"
        min={0}
        max={200}
        value={contrastPct}
        onChange={setContrastPct}
        onCommit={(v) => commitEffect({ contrast: v / 100 })}
      />
      <EffectSlider
        id="cf-prop-saturation"
        label="Saturation"
        unit="%"
        min={0}
        max={200}
        value={saturationPct}
        onChange={setSaturationPct}
        onCommit={(v) => commitEffect({ saturation: v / 100 })}
      />
      <EffectSlider
        id="cf-prop-exposure"
        label="Exposure"
        unit="%"
        min={-100}
        max={100}
        value={exposurePct}
        onChange={setExposurePct}
        onCommit={(v) => commitEffect({ exposure: v / 100 })}
      />
      <EffectSlider
        id="cf-prop-temperature"
        label="Temperature"
        unit="%"
        min={-100}
        max={100}
        value={temperaturePct}
        onChange={setTemperaturePct}
        onCommit={(v) => commitEffect({ temperature: v / 100 })}
      />
      <EffectSlider
        id="cf-prop-blur"
        label="Blur"
        unit="px"
        min={0}
        max={20}
        value={blurPx}
        onChange={setBlurPx}
        onCommit={(v) => commitEffect({ blurPx: v })}
      />
      <EffectSlider
        id="cf-prop-glow"
        label="Glow"
        unit="%"
        min={0}
        max={100}
        value={glowPct}
        onChange={setGlowPct}
        onCommit={(v) => commitEffect({ glow: v / 100 })}
      />
      <label className="cf-prop-row">
        <span>Transition</span>
        <select
          className="cf-track-select"
          aria-label="Transition"
          value={clip.transitionIn}
          onChange={(e) => handleTransitionKindChange(e.target.value as TransitionKind)}
        >
          <option value="none">None</option>
          <option value="fade">Fade</option>
          <option value="slide">Slide</option>
          <option value="zoom">Zoom</option>
        </select>
      </label>
      <label className="cf-prop-row">
        <span>Transition (s)</span>
        <input
          type="number"
          aria-label="Transition seconds"
          min={0}
          max={2}
          step={0.1}
          value={transSecStr}
          onChange={(e) => setTransSecStr(e.target.value)}
          onBlur={commitTransSec}
          onKeyDown={handleTransKeyDown}
        />
      </label>
      </div>
    </div>
  );
}

interface ClipPropertiesFormProps {
  clip: ClipWithDefaults & ClipWithEffectDefaults & { speed: number };
  rawClip: Clip;
  isImage: boolean;
  isVisual: boolean;
}

function ClipPropertiesForm({ clip, rawClip, isImage, isVisual }: ClipPropertiesFormProps) {
  const setClipVolume = useEditorStore((s) => s.setClipVolume);
  const setClipFades = useEditorStore((s) => s.setClipFades);
  const setClipSpeed = useEditorStore((s) => s.setClipSpeed);
  const rotateSelectedClip = useEditorStore((s) => s.rotateSelectedClip);
  const flipSelectedClip = useEditorStore((s) => s.flipSelectedClip);

  const [volumePct, setVolumePct] = useState(() => Math.round(clip.volume * 100));
  const [fadeInStr, setFadeInStr] = useState(() => String(Number(clip.fadeInSec.toFixed(2))));
  const [fadeOutStr, setFadeOutStr] = useState(() => String(Number(clip.fadeOutSec.toFixed(2))));

  const commitVolume = () => {
    setClipVolume(clip.id, volumePct / 100);
  };

  const commitFades = () => {
    const parsedIn = Number(fadeInStr);
    const parsedOut = Number(fadeOutStr);
    setClipFades(
      clip.id,
      Number.isFinite(parsedIn) ? parsedIn : 0,
      Number.isFinite(parsedOut) ? parsedOut : 0,
    );
  };

  const handleFadeKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      commitFades();
    }
  };

  return (
    <div className="cf-properties">
      <div className="cf-accordion">
        <div className="cf-accordion-header">
          <span>
            <span className="cf-fx-badge" aria-hidden="true">
              fx
            </span>{' '}
            Motion &amp; Speed
          </span>
        </div>
        <div className="cf-accordion-body">
          <div className="cf-prop-group">
            <label className="cf-prop-row">
              <span>Speed</span>
              <select
                className="cf-track-select"
                aria-label="Speed"
                disabled={isImage}
                value={String(clip.speed)}
                onChange={(e) => setClipSpeed(clip.id, Number(e.target.value))}
              >
                {SPEED_PRESETS.map((preset) => (
                  <option key={preset} value={String(preset)}>
                    {preset}x
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="cf-prop-group">
            <div className="cf-prop-row">
              <span>Rotation</span>
              <span>{clip.rotation}°</span>
            </div>
            <div className="cf-prop-buttons">
              <button
                type="button"
                className="cf-btn"
                aria-label="Rotate counterclockwise"
                onClick={() => rotateSelectedClip('ccw')}
              >
                Rotate Left
              </button>
              <button
                type="button"
                className="cf-btn"
                aria-label="Rotate clockwise"
                onClick={() => rotateSelectedClip('cw')}
              >
                Rotate Right
              </button>
            </div>
          </div>

          <div className="cf-prop-group">
            <div className="cf-prop-row">
              <span>Flip</span>
            </div>
            <div className="cf-prop-buttons">
              <button
                type="button"
                className={`cf-btn${clip.flipH ? ' cf-btn-active' : ''}`}
                aria-pressed={clip.flipH}
                onClick={() => flipSelectedClip('h')}
              >
                Flip H
              </button>
              <button
                type="button"
                className={`cf-btn${clip.flipV ? ' cf-btn-active' : ''}`}
                aria-pressed={clip.flipV}
                onClick={() => flipSelectedClip('v')}
              >
                Flip V
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="cf-accordion">
        <div className="cf-accordion-header">
          <span>
            <span className="cf-fx-badge" aria-hidden="true">
              fx
            </span>{' '}
            Audio Volume &amp; Fades
          </span>
        </div>
        <div className="cf-accordion-body">
          <div className="cf-prop-group">
            <div className="cf-prop-row">
              <label htmlFor="cf-prop-volume">Volume</label>
              <span>{volumePct}%</span>
            </div>
            <input
              id="cf-prop-volume"
              type="range"
              aria-label="Volume"
              min={0}
              max={200}
              step={1}
              value={volumePct}
              disabled={isImage}
              onChange={(e) => setVolumePct(Number(e.target.value))}
              onPointerUp={commitVolume}
              onKeyUp={commitVolume}
            />
          </div>

          <div className="cf-prop-group">
            <label className="cf-prop-row">
              <span>Fade in (s)</span>
              <input
                type="number"
                aria-label="Fade in seconds"
                min={0}
                step={0.1}
                value={fadeInStr}
                disabled={isImage}
                onChange={(e) => setFadeInStr(e.target.value)}
                onBlur={commitFades}
                onKeyDown={handleFadeKeyDown}
              />
            </label>
            <label className="cf-prop-row">
              <span>Fade out (s)</span>
              <input
                type="number"
                aria-label="Fade out seconds"
                min={0}
                step={0.1}
                value={fadeOutStr}
                disabled={isImage}
                onChange={(e) => setFadeOutStr(e.target.value)}
                onBlur={commitFades}
                onKeyDown={handleFadeKeyDown}
              />
            </label>
          </div>
        </div>
      </div>

      <EffectControls
        key={clip.id}
        clip={clip}
        isVisual={isVisual}
        isImage={isImage}
      />
      {isVisual && <EffectsSection clip={clip} />}
      {isVisual && <CompositingPanel key={JSON.stringify([rawClip.chromaKey, rawClip.mask, rawClip.blendMode])} clip={rawClip} />}
    </div>
  );
}

interface TextPropertiesFormProps {
  clip: TextClipWithDefaults;
}

function TextPropertiesForm({ clip }: TextPropertiesFormProps) {
  const setTextProps = useEditorStore((s) => s.setTextProps);
  const setTextFont = useEditorStore((s) => s.setTextFont);

  const selectedFont = fontById(clip.fontId);
  const [, setFontLoadRevision] = useState(0);

  useEffect(() => {
    let cancelled = false;
    if (isFontLoaded(selectedFont.id)) return;
    void loadFont(selectedFont)
      .then(() => {
        if (!cancelled) {
          setFontLoadRevision((n) => n + 1);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [selectedFont]);

  const [textStr, setTextStr] = useState(clip.text);
  const [sizePct, setSizePct] = useState(clip.fontSizePct);
  const [xPct, setXPct] = useState(clip.xPct);
  const [yPct, setYPct] = useState(clip.yPct);
  const [fadeInStr, setFadeInStr] = useState(() => String(Number(clip.fadeInSec.toFixed(2))));
  const [fadeOutStr, setFadeOutStr] = useState(() => String(Number(clip.fadeOutSec.toFixed(2))));

  const commitText = () => {
    setTextProps(clip.id, { text: textStr });
  };

  // Clicking another clip unmounts this form before blur fires, which used
  // to silently discard typed text. Commit any pending edit on unmount.
  const pendingTextRef = useRef(textStr);
  useEffect(() => {
    const clipId = clip.id;
    const initialText = clip.text;
    return () => {
      if (pendingTextRef.current !== initialText) {
        setTextProps(clipId, { text: pendingTextRef.current });
      }
    };
    // Run once per mounted form (keyed by clip); refs carry the latest text.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const commitTextKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      commitText();
    }
  };

  const commitSize = () => {
    setTextProps(clip.id, { fontSizePct: sizePct });
  };

  const commitPosition = () => {
    setTextProps(clip.id, { xPct, yPct });
  };

  const commitFades = () => {
    const parsedIn = Number(fadeInStr);
    const parsedOut = Number(fadeOutStr);
    setTextProps(clip.id, {
      fadeInSec: Number.isFinite(parsedIn) ? parsedIn : 0,
      fadeOutSec: Number.isFinite(parsedOut) ? parsedOut : 0,
    });
  };

  const handleFadeKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      commitFades();
    }
  };

  return (
    <div className="cf-properties">
      <div className="cf-prop-group">
        <label className="cf-prop-row">
          <span>Speed</span>
          <select className="cf-track-select" aria-label="Speed" disabled value="1">
            {SPEED_PRESETS.map((preset) => (
              <option key={preset} value={String(preset)}>
                {preset}x
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="cf-prop-group">
        <label className="cf-prop-row">
          <span>Text</span>
          <input
            type="text"
            aria-label="Text content"
            value={textStr}
            onChange={(e) => {
              setTextStr(e.target.value);
              pendingTextRef.current = e.target.value;
            }}
            onBlur={commitText}
            onKeyDown={commitTextKeyDown}
          />
        </label>
        <label className="cf-prop-row">
          <span>Color</span>
          <input
            type="color"
            aria-label="Text color"
            value={clip.color}
            onChange={(e) => setTextProps(clip.id, { color: e.target.value })}
          />
        </label>
      </div>

      <div className="cf-prop-group">
        <label className="cf-prop-row">
          <span>Font</span>
          <select
            className="cf-track-select"
            aria-label="Font"
            value={selectedFont.id}
            onChange={(e) => setTextFont(clip.id, e.target.value)}
          >
            {FONTS.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.label}
              </option>
            ))}
          </select>
        </label>
        <div
          className="cf-font-sample"
          style={{
            fontFamily: isFontLoaded(selectedFont.id)
              ? `"${selectedFont.family}", sans-serif`
              : 'sans-serif',
          }}
        >
          Sample 123
        </div>
      </div>

      <div className="cf-prop-group">
        <div className="cf-prop-row">
          <label htmlFor="cf-prop-text-size">Size</label>
          <span>{sizePct}%</span>
        </div>
        <input
          id="cf-prop-text-size"
          type="range"
          aria-label="Text size"
          min={2}
          max={20}
          step={1}
          value={sizePct}
          onChange={(e) => setSizePct(Number(e.target.value))}
          onPointerUp={commitSize}
          onKeyUp={commitSize}
          onBlur={commitSize}
        />
      </div>

      <div className="cf-prop-group">
        <div className="cf-prop-row">
          <label htmlFor="cf-prop-text-x">X</label>
          <span>{xPct}%</span>
        </div>
        <input
          id="cf-prop-text-x"
          type="range"
          aria-label="Text X"
          min={0}
          max={100}
          step={1}
          value={xPct}
          onChange={(e) => setXPct(Number(e.target.value))}
          onPointerUp={commitPosition}
          onKeyUp={commitPosition}
          onBlur={commitPosition}
        />
        <div className="cf-prop-row">
          <label htmlFor="cf-prop-text-y">Y</label>
          <span>{yPct}%</span>
        </div>
        <input
          id="cf-prop-text-y"
          type="range"
          aria-label="Text Y"
          min={0}
          max={100}
          step={1}
          value={yPct}
          onChange={(e) => setYPct(Number(e.target.value))}
          onPointerUp={commitPosition}
          onKeyUp={commitPosition}
          onBlur={commitPosition}
        />
      </div>

      <div className="cf-prop-group">
        <label className="cf-prop-row">
          <span>Fade in (s)</span>
          <input
            type="number"
            aria-label="Fade in seconds"
            min={0}
            step={0.1}
            value={fadeInStr}
            onChange={(e) => setFadeInStr(e.target.value)}
            onBlur={commitFades}
            onKeyDown={handleFadeKeyDown}
          />
        </label>
        <label className="cf-prop-row">
          <span>Fade out (s)</span>
          <input
            type="number"
            aria-label="Fade out seconds"
            min={0}
            step={0.1}
            value={fadeOutStr}
            onChange={(e) => setFadeOutStr(e.target.value)}
            onBlur={commitFades}
            onKeyDown={handleFadeKeyDown}
          />
        </label>
      </div>
    </div>
  );
}

export function PropertiesPanel() {
  const selectedClipId = useEditorStore((s) => s.selectedClipId);
  const clips = useEditorStore((s) => s.clips);
  const tracks = useEditorStore((s) => s.tracks);
  const media = useEditorStore((s) => s.media);

  const selectedClip = selectedClipId ? clips[selectedClipId] : undefined;
  if (!selectedClip) {
    return <p className="cf-muted">Select a clip to edit its properties.</p>;
  }

  const track = tracks.find((t) => t.id === selectedClip.trackId);
  const isText = track?.kind === 'text';

  if (isText) {
    const textDefaults = withTextDefaults(selectedClip);
    const textFormKey = `${selectedClip.id}:${textDefaults.fontId}:${textDefaults.text}:${textDefaults.color}:${textDefaults.fontSizePct}:${textDefaults.xPct}:${textDefaults.yPct}:${textDefaults.fadeInSec}:${textDefaults.fadeOutSec}`;
    return <TextPropertiesForm key={textFormKey} clip={textDefaults} />;
  }

  const clipWithDefaults = {
    ...withClipDefaults(selectedClip),
    ...withEffectDefaults(selectedClip),
    speed: withSpeedDefault(selectedClip).speed,
  };
  const asset = media[selectedClip.mediaId];
  const isImage = asset?.kind === 'image';
  const isVisual = asset?.kind === 'video' || asset?.kind === 'image' || Boolean(selectedClip.adjustment || selectedClip.nested);
  const formKey = [
    selectedClip.id,
    clipWithDefaults.speed,
    clipWithDefaults.fadeInSec,
    clipWithDefaults.fadeOutSec,
    clipWithDefaults.brightness,
    clipWithDefaults.contrast,
    clipWithDefaults.saturation,
    clipWithDefaults.exposure,
    clipWithDefaults.temperature,
    clipWithDefaults.blurPx,
    clipWithDefaults.glow,
    clipWithDefaults.transitionIn,
    clipWithDefaults.transitionInSec,
  ].join(':');

  return (
    <ClipPropertiesForm
      key={formKey}
      clip={clipWithDefaults}
      rawClip={selectedClip}
      isImage={isImage}
      isVisual={isVisual}
    />
  );
}
