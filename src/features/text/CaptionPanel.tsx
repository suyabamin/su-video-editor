import { useRef, useState } from 'react';
import { serializeSrt } from '../../engine/captions.ts';
import { downloadBlob } from '../export/exportController.ts';
import { useEditorStore } from '../../store/editorStore.ts';

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function speechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  const w = window as unknown as Record<string, unknown>;
  const ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return typeof ctor === 'function' ? ctor as new () => SpeechRecognitionLike : null;
}

export function CaptionPanel() {
  const captions = useEditorStore((s) => s.captions);
  const style = useEditorStore((s) => s.captionStyle);
  const selectedId = useEditorStore((s) => s.selectedCaptionId);
  const playhead = useEditorStore((s) => s.playhead);
  const captionsEnabled = useEditorStore((s) => s.captionsEnabled);
  const burnIn = useEditorStore((s) => s.burnInCaptions);
  const addCaption = useEditorStore((s) => s.addCaption);
  const updateCaption = useEditorStore((s) => s.updateCaption);
  const deleteCaption = useEditorStore((s) => s.deleteCaption);
  const selectCaption = useEditorStore((s) => s.selectCaption);
  const importSrt = useEditorStore((s) => s.importSrt);
  const setCaptionStyle = useEditorStore((s) => s.setCaptionStyle);
  const setCaptionsEnabled = useEditorStore((s) => s.setCaptionsEnabled);
  const setBurnInCaptions = useEditorStore((s) => s.setBurnInCaptions);
  const setPlayhead = useEditorStore((s) => s.setPlayhead);
  const fileRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const [listening, setListening] = useState(false);
  const [autoMessage, setAutoMessage] = useState('');
  const selected = captions.find((c) => c.id === selectedId) ?? captions[0];

  const onImport = async (file: File | undefined) => {
    if (!file) return;
    importSrt(await file.text());
  };

  const toggleAutoCaption = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const Ctor = speechRecognitionCtor();
    if (!Ctor) {
      setAutoMessage('Auto-caption is not available in this browser. Manual captions and SRT import still work.');
      return;
    }
    const ok = window.confirm(
      'Auto-caption uses your microphone and your browser speech service, which may process audio online outside ClipForge. It does not transcribe timeline audio directly. Continue?',
    );
    if (!ok) return;
    const recognition = new Ctor();
    recognition.lang = 'en-US';
    recognition.continuous = true;
    recognition.interimResults = false;
    const startedAt = useEditorStore.getState().playhead;
    const startedWall = Date.now();
    recognition.onresult = (event) => {
      for (let i = 0; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (!result.isFinal) continue;
        const text = result[0].transcript.trim();
        if (!text) continue;
        const start = startedAt + (Date.now() - startedWall) / 1000;
        addCaption(text, start, start + 2.5);
      }
    };
    recognition.onerror = () => { setListening(false); setAutoMessage('Auto-caption stopped (microphone or speech service error).'); };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
      setAutoMessage('Listening… speak into the microphone. Final phrases become captions at the playhead.');
    } catch {
      setAutoMessage('Auto-caption could not start in this browser.');
    }
  };

  return (
    <div className="cf-caption-panel">
      <h3>Captions</h3>
      <p className="cf-muted">Manual caption track with SRT import/export and burn-in export. Session-only.</p>
      <div className="cf-caption-actions">
        <button type="button" className="cf-btn" onClick={() => addCaption('New caption', playhead, playhead + 2.5)}>
          Add caption at playhead
        </button>
        <button type="button" className="cf-btn" onClick={() => fileRef.current?.click()}>Import SRT</button>
        <input
          ref={fileRef}
          type="file"
          accept=".srt,text/plain"
          aria-label="Import SRT file"
          hidden
          onChange={(e) => void onImport(e.target.files?.[0])}
        />
        <button
          type="button"
          className="cf-btn"
          disabled={captions.length === 0}
          onClick={() => downloadBlob(new Blob([serializeSrt(captions)], { type: 'text/plain' }), 'clipforge-captions.srt')}
        >
          Export SRT
        </button>
        <button type="button" className="cf-btn" onClick={toggleAutoCaption}>
          {listening ? 'Stop auto-caption' : 'Auto-caption (opt-in)'}
        </button>
      </div>
      {autoMessage && <p className="cf-muted" role="status">{autoMessage}</p>}
      <label className="cf-check-row">
        <input type="checkbox" checked={captionsEnabled} onChange={(e) => setCaptionsEnabled(e.target.checked)} />
        Show captions in preview
      </label>
      <label className="cf-check-row">
        <input type="checkbox" checked={burnIn} onChange={(e) => setBurnInCaptions(e.target.checked)} />
        Burn captions into export
      </label>

      {captions.length === 0 ? (
        <p className="cf-muted">No captions yet. Add one at the playhead or import an SRT file.</p>
      ) : (
        <ul className="cf-caption-list">
          {captions.map((caption) => (
            <li key={caption.id} className={caption.id === selected?.id ? 'cf-caption-selected' : ''}>
              <button
                type="button"
                className="cf-caption-item"
                onClick={() => { selectCaption(caption.id); setPlayhead(caption.start); }}
              >
                <span>{caption.start.toFixed(1)}–{caption.end.toFixed(1)}s</span>
                <strong>{caption.text}</strong>
              </button>
              <button type="button" className="cf-icon-btn" aria-label={`Delete caption ${caption.text}`} onClick={() => deleteCaption(caption.id)}>×</button>
            </li>
          ))}
        </ul>
      )}

      {selected && (
        <div className="cf-caption-editor">
          <label>
            Caption text
            <textarea
              aria-label="Caption text"
              value={selected.text}
              rows={2}
              onChange={(e) => updateCaption(selected.id, { text: e.target.value })}
            />
          </label>
          <div className="cf-caption-times">
            <label>Start (s)
              <input aria-label="Caption start" type="number" step="0.1" min="0" value={selected.start}
                onChange={(e) => updateCaption(selected.id, { start: Number(e.target.value) })} />
            </label>
            <label>End (s)
              <input aria-label="Caption end" type="number" step="0.1" min="0" value={selected.end}
                onChange={(e) => updateCaption(selected.id, { end: Number(e.target.value) })} />
            </label>
          </div>
        </div>
      )}

      <h4>Caption style</h4>
      <label className="cf-slider-row">Font size
        <input aria-label="Caption font size" type="range" min="2" max="10" step="0.1" value={style.fontSizePct}
          onChange={(e) => setCaptionStyle({ fontSizePct: Number(e.target.value) })} />
        <span>{style.fontSizePct.toFixed(1)}%</span>
      </label>
      <label className="cf-slider-row">Vertical position
        <input aria-label="Caption vertical position" type="range" min="50" max="97" step="1" value={style.yPct}
          onChange={(e) => setCaptionStyle({ yPct: Number(e.target.value) })} />
        <span>{Math.round(style.yPct)}%</span>
      </label>
      <label className="cf-slider-row">Background opacity
        <input aria-label="Caption background opacity" type="range" min="0" max="1" step="0.05" value={style.backgroundOpacity}
          onChange={(e) => setCaptionStyle({ backgroundOpacity: Number(e.target.value) })} />
        <span>{Math.round(style.backgroundOpacity * 100)}%</span>
      </label>
      <div className="cf-caption-colors">
        <label>Text color
          <input aria-label="Caption text color" type="color" value={style.color}
            onChange={(e) => setCaptionStyle({ color: e.target.value })} />
        </label>
        <label>Background
          <input aria-label="Caption background color" type="color" value={style.backgroundColor}
            onChange={(e) => setCaptionStyle({ backgroundColor: e.target.value })} />
        </label>
      </div>
    </div>
  );
}
