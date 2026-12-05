import { useEffect, useState, type KeyboardEvent } from 'react';
import {
  withClipDefaults,
  withSpeedDefault,
  withTextDefaults,
  type ClipWithDefaults,
  type TextClipWithDefaults,
} from '../../engine/clipDefaults.ts';
import { SPEED_PRESETS } from '../../engine/clipOps.ts';
import { FONTS, fontById } from '../../engine/fonts.ts';
import { isFontLoaded, loadFont } from '../../lib/fontLoader.ts';
import { useEditorStore } from '../../store/editorStore.ts';

interface ClipPropertiesFormProps {
  clip: ClipWithDefaults & { speed: number };
  isImage: boolean;
}

function ClipPropertiesForm({ clip, isImage }: ClipPropertiesFormProps) {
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
            onChange={(e) => setTextStr(e.target.value)}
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
  const isText = track?.kind === 'text' || selectedClip.mediaId === '';

  if (isText) {
    const textDefaults = withTextDefaults(selectedClip);
    const textFormKey = `${selectedClip.id}:${textDefaults.fontId}:${textDefaults.text}:${textDefaults.color}:${textDefaults.fontSizePct}:${textDefaults.xPct}:${textDefaults.yPct}:${textDefaults.fadeInSec}:${textDefaults.fadeOutSec}`;
    return <TextPropertiesForm key={textFormKey} clip={textDefaults} />;
  }

  const clipWithDefaults = {
    ...withClipDefaults(selectedClip),
    speed: withSpeedDefault(selectedClip).speed,
  };
  const asset = media[selectedClip.mediaId];
  const isImage = asset?.kind === 'image';
  const formKey = `${selectedClip.id}:${clipWithDefaults.speed}:${clipWithDefaults.volume}:${clipWithDefaults.fadeInSec}:${clipWithDefaults.fadeOutSec}`;

  return <ClipPropertiesForm key={formKey} clip={clipWithDefaults} isImage={isImage} />;
}
