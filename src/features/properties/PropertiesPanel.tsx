import { useState, type KeyboardEvent } from 'react';
import { withClipDefaults, type ClipWithDefaults } from '../../engine/clipDefaults.ts';
import { useEditorStore } from '../../store/editorStore.ts';

interface ClipPropertiesFormProps {
  clip: ClipWithDefaults;
  isImage: boolean;
}

function ClipPropertiesForm({ clip, isImage }: ClipPropertiesFormProps) {
  const setClipVolume = useEditorStore((s) => s.setClipVolume);
  const setClipFades = useEditorStore((s) => s.setClipFades);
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

export function PropertiesPanel() {
  const selectedClipId = useEditorStore((s) => s.selectedClipId);
  const clips = useEditorStore((s) => s.clips);
  const media = useEditorStore((s) => s.media);

  const selectedClip = selectedClipId ? clips[selectedClipId] : undefined;
  if (!selectedClip) {
    return <p className="cf-muted">Select a clip to edit its properties.</p>;
  }

  const clipWithDefaults = withClipDefaults(selectedClip);
  const asset = media[selectedClip.mediaId];
  const isImage = asset?.kind === 'image';
  const formKey = `${selectedClip.id}:${clipWithDefaults.volume}:${clipWithDefaults.fadeInSec}:${clipWithDefaults.fadeOutSec}`;

  return <ClipPropertiesForm key={formKey} clip={clipWithDefaults} isImage={isImage} />;
}
