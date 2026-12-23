import { useEffect, useState } from 'react';
import { getMasterLevel, getTrackLevel } from '../../engine/audioGraph.ts';
import { linearToDb, trackMixFor } from '../../engine/audioMix.ts';
import type { AudioTrackRole, Track } from '../../engine/types.ts';
import { useEditorStore } from '../../store/editorStore.ts';

function MixSlider({
  label,
  value,
  min,
  max,
  step = 1,
  format,
  onCommit,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  format?: (value: number) => string;
  onCommit: (value: number) => void;
}) {
  const [local, setLocal] = useState(value);
  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    setLocal(value);
  }
  const commit = () => {
    if (local !== value) onCommit(local);
  };
  const id = `cf-mix-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  return (
    <div className="cf-prop-group">
      <div className="cf-prop-row">
        <label htmlFor={id}>{label}</label>
        <span>{format ? format(local) : local}</span>
      </div>
      <input
        id={id}
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={local}
        onChange={(event) => setLocal(Number(event.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
      />
    </div>
  );
}

function LevelMeter({ trackId, label }: { trackId?: string; label: string }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setTick((n) => n + 1), 120);
    return () => window.clearInterval(timer);
  }, []);
  const level = trackId ? getTrackLevel(trackId) : getMasterLevel();
  const db = linearToDb(level.rms);
  const pct = Math.min(100, Math.max(0, ((db + 60) / 60) * 100));
  return (
    <div className="cf-mix-meter" aria-label={`${label} level meter`}>
      <div className="cf-mix-meter-track">
        <div className="cf-mix-meter-fill" style={{ width: `${pct}%` }} />
      </div>
      <span>{level.rms > 0 ? `${db.toFixed(0)} dB` : '-∞ dB'}</span>
      {level.duckGain < 0.99 && <span>duck {linearToDb(level.duckGain).toFixed(0)} dB</span>}
    </div>
  );
}

function TrackStrip({ track }: { track: Track }) {
  const setTrackAudioMix = useEditorStore((s) => s.setTrackAudioMix);
  const resetTrackAudioMix = useEditorStore((s) => s.resetTrackAudioMix);
  const setTrackMuted = useEditorStore((s) => s.setTrackMuted);
  const setTrackSolo = useEditorStore((s) => s.setTrackSolo);
  const mix = trackMixFor(track);
  const prefix = track.name;

  return (
    <section className="cf-accordion cf-mix-strip" aria-label={`${track.name} mixer strip`}>
      <div className="cf-accordion-header cf-mix-strip-header">
        <span>{track.name}</span>
        <span className="cf-prop-buttons">
          <button
            type="button"
            className={`cf-btn${track.muted ? ' cf-btn-active' : ''}`}
            aria-label={`Mute ${track.name}`}
            aria-pressed={track.muted}
            onClick={() => setTrackMuted(track.id, !track.muted)}
          >
            M
          </button>
          <button
            type="button"
            className={`cf-btn${track.solo ? ' cf-btn-active' : ''}`}
            aria-label={`Solo ${track.name}`}
            aria-pressed={Boolean(track.solo)}
            onClick={() => setTrackSolo(track.id, !track.solo)}
          >
            S
          </button>
        </span>
      </div>
      <div className="cf-accordion-body">
        <LevelMeter trackId={track.id} label={track.name} />
        <div className="cf-prop-row">
          <label htmlFor={`cf-role-${track.id}`}>Ducking role</label>
          <select
            id={`cf-role-${track.id}`}
            aria-label={`${prefix} ducking role`}
            value={mix.role}
            onChange={(event) =>
              setTrackAudioMix(track.id, { role: event.target.value as AudioTrackRole })
            }
          >
            <option value="none">None</option>
            <option value="voice">Voice</option>
            <option value="music">Music</option>
          </select>
        </div>
        <MixSlider
          label={`${prefix} fader`}
          value={mix.volumeDb}
          min={-60}
          max={12}
          step={0.5}
          format={(v) => `${v.toFixed(1)} dB`}
          onCommit={(volumeDb) => setTrackAudioMix(track.id, { volumeDb })}
        />
        <MixSlider
          label={`${prefix} pan`}
          value={Math.round(mix.pan * 100)}
          min={-100}
          max={100}
          format={(v) => (v === 0 ? 'Centre' : v < 0 ? `L${-v}` : `R${v}`)}
          onCommit={(pan) => setTrackAudioMix(track.id, { pan: pan / 100 })}
        />

        <div className="cf-accordion-header"><span>Parametric EQ</span></div>
        {mix.eq.map((band) => (
          <div key={band.id} className="cf-mix-eq-band">
            <MixSlider
              label={`${prefix} EQ ${band.frequency} Hz gain`}
              value={band.gainDb}
              min={-15}
              max={15}
              step={0.5}
              format={(v) => `${v.toFixed(1)} dB`}
              onCommit={(gainDb) =>
                setTrackAudioMix(track.id, {
                  eq: mix.eq.map((candidate) =>
                    candidate.id === band.id ? { ...candidate, gainDb } : candidate,
                  ),
                })
              }
            />
            <div className="cf-mix-eq-params">
              <label>
                Freq
                <input
                  type="number"
                  aria-label={`${prefix} EQ ${band.id} frequency`}
                  min={30}
                  max={16000}
                  step={10}
                  value={band.frequency}
                  onChange={(event) =>
                    setTrackAudioMix(track.id, {
                      eq: mix.eq.map((candidate) =>
                        candidate.id === band.id
                          ? { ...candidate, frequency: Number(event.target.value) }
                          : candidate,
                      ),
                    })
                  }
                />
              </label>
              <label>
                Q
                <input
                  type="number"
                  aria-label={`${prefix} EQ ${band.id} Q`}
                  min={0.3}
                  max={10}
                  step={0.1}
                  value={band.q}
                  onChange={(event) =>
                    setTrackAudioMix(track.id, {
                      eq: mix.eq.map((candidate) =>
                        candidate.id === band.id
                          ? { ...candidate, q: Number(event.target.value) }
                          : candidate,
                      ),
                    })
                  }
                />
              </label>
              <label className="cf-mix-check">
                <input
                  type="checkbox"
                  aria-label={`${prefix} EQ ${band.id} enabled`}
                  checked={band.enabled}
                  onChange={(event) =>
                    setTrackAudioMix(track.id, {
                      eq: mix.eq.map((candidate) =>
                        candidate.id === band.id
                          ? { ...candidate, enabled: event.target.checked }
                          : candidate,
                      ),
                    })
                  }
                />
                On
              </label>
            </div>
          </div>
        ))}

        <div className="cf-accordion-header"><span>Reverb</span></div>
        <label className="cf-mix-check">
          <input
            type="checkbox"
            aria-label={`${prefix} reverb enabled`}
            checked={mix.reverb.enabled}
            onChange={(event) =>
              setTrackAudioMix(track.id, {
                reverb: { ...mix.reverb, enabled: event.target.checked },
              })
            }
          />
          Reverb enabled
        </label>
        <MixSlider
          label={`${prefix} reverb mix`}
          value={Math.round(mix.reverb.mix * 100)}
          min={0}
          max={80}
          format={(v) => `${v}%`}
          onCommit={(value) =>
            setTrackAudioMix(track.id, { reverb: { ...mix.reverb, mix: value / 100 } })
          }
        />
        <MixSlider
          label={`${prefix} reverb room size`}
          value={Math.round(mix.reverb.roomSize * 100)}
          min={0}
          max={100}
          format={(v) => `${v}%`}
          onCommit={(value) =>
            setTrackAudioMix(track.id, { reverb: { ...mix.reverb, roomSize: value / 100 } })
          }
        />

        <div className="cf-accordion-header"><span>Compressor</span></div>
        <label className="cf-mix-check">
          <input
            type="checkbox"
            aria-label={`${prefix} compressor enabled`}
            checked={mix.compressor.enabled}
            onChange={(event) =>
              setTrackAudioMix(track.id, {
                compressor: { ...mix.compressor, enabled: event.target.checked },
              })
            }
          />
          Compressor enabled
        </label>
        <MixSlider
          label={`${prefix} compressor threshold`}
          value={mix.compressor.thresholdDb}
          min={-48}
          max={0}
          format={(v) => `${v} dB`}
          onCommit={(thresholdDb) =>
            setTrackAudioMix(track.id, {
              compressor: { ...mix.compressor, thresholdDb },
            })
          }
        />
        <MixSlider
          label={`${prefix} compressor ratio`}
          value={mix.compressor.ratio}
          min={1}
          max={20}
          step={0.5}
          format={(v) => `${v}:1`}
          onCommit={(ratio) =>
            setTrackAudioMix(track.id, { compressor: { ...mix.compressor, ratio } })
          }
        />
        <button type="button" className="cf-btn" onClick={() => resetTrackAudioMix(track.id)}>
          Reset {track.name} mix
        </button>
      </div>
    </section>
  );
}

export function AudioMixer() {
  const tracks = useEditorStore((s) => s.tracks);
  const master = useEditorStore((s) => s.audioMaster);
  const setMasterAudio = useEditorStore((s) => s.setMasterAudio);
  const resetMasterAudio = useEditorStore((s) => s.resetMasterAudio);

  return (
    <div className="cf-properties cf-audio-mixer">
      <section className="cf-accordion" aria-label="Master audio">
        <div className="cf-accordion-header"><span>Master</span></div>
        <div className="cf-accordion-body">
          <LevelMeter label="Master" />
          <MixSlider
            label="Master fader"
            value={master.volumeDb}
            min={-60}
            max={12}
            step={0.5}
            format={(v) => `${v.toFixed(1)} dB`}
            onCommit={(volumeDb) => setMasterAudio({ volumeDb })}
          />
          <label className="cf-mix-check">
            <input
              type="checkbox"
              aria-label="Normalize loudness enabled"
              checked={master.normalize.enabled}
              onChange={(event) =>
                setMasterAudio({
                  normalize: { ...master.normalize, enabled: event.target.checked },
                })
              }
            />
            Normalize loudness (export loudnorm)
          </label>
          <MixSlider
            label="Normalize target"
            value={master.normalize.targetLufs}
            min={-30}
            max={-8}
            format={(v) => `${v} LUFS`}
            onCommit={(targetLufs) =>
              setMasterAudio({ normalize: { ...master.normalize, targetLufs } })
            }
          />
          <label className="cf-mix-check">
            <input
              type="checkbox"
              aria-label="Master limiter enabled"
              checked={master.limiter.enabled}
              onChange={(event) =>
                setMasterAudio({ limiter: { ...master.limiter, enabled: event.target.checked } })
              }
            />
            Master limiter
          </label>
          <MixSlider
            label="Limiter ceiling"
            value={master.limiter.ceilingDb}
            min={-12}
            max={-0.1}
            step={0.1}
            format={(v) => `${v.toFixed(1)} dB`}
            onCommit={(ceilingDb) =>
              setMasterAudio({ limiter: { ...master.limiter, ceilingDb } })
            }
          />

          <div className="cf-accordion-header"><span>Auto ducking</span></div>
          <p className="cf-muted cf-mix-note">
            Set one track role to Voice and another to Music. Music lowers while voice is present.
          </p>
          <label className="cf-mix-check">
            <input
              type="checkbox"
              aria-label="Auto ducking enabled"
              checked={master.ducking.enabled}
              onChange={(event) =>
                setMasterAudio({ ducking: { ...master.ducking, enabled: event.target.checked } })
              }
            />
            Auto ducking enabled
          </label>
          <MixSlider
            label="Ducking amount"
            value={master.ducking.amountDb}
            min={0}
            max={24}
            format={(v) => `${v} dB`}
            onCommit={(amountDb) =>
              setMasterAudio({ ducking: { ...master.ducking, amountDb } })
            }
          />
          <MixSlider
            label="Ducking threshold"
            value={master.ducking.thresholdDb}
            min={-60}
            max={-6}
            format={(v) => `${v} dB`}
            onCommit={(thresholdDb) =>
              setMasterAudio({ ducking: { ...master.ducking, thresholdDb } })
            }
          />
          <MixSlider
            label="Ducking attack"
            value={master.ducking.attackMs}
            min={1}
            max={500}
            format={(v) => `${v} ms`}
            onCommit={(attackMs) =>
              setMasterAudio({ ducking: { ...master.ducking, attackMs } })
            }
          />
          <MixSlider
            label="Ducking release"
            value={master.ducking.releaseMs}
            min={20}
            max={2000}
            step={10}
            format={(v) => `${v} ms`}
            onCommit={(releaseMs) =>
              setMasterAudio({ ducking: { ...master.ducking, releaseMs } })
            }
          />
          <button type="button" className="cf-btn" onClick={resetMasterAudio}>
            Reset master
          </button>
        </div>
      </section>

      {tracks
        .filter((track) => track.kind === 'video' || track.kind === 'audio')
        .map((track) => (
          <TrackStrip key={track.id} track={track} />
        ))}
      <p className="cf-muted cf-mix-note">
        Preview uses Web Audio (convolver reverb); export uses FFmpeg filters and sidechain
        ducking. Parameters match, character is close rather than identical.
      </p>
    </div>
  );
}
