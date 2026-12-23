import { useEffect, useState } from 'react';
import { getMasterLevel } from '../../engine/audioGraph.ts';
import { linearToDb } from '../../engine/audioMix.ts';

/** Stereo master level meter fed by the preview Web Audio analyser. */
export function AudioMeter() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setTick((n) => n + 1), 120);
    return () => window.clearInterval(timer);
  }, []);

  const level = getMasterLevel();
  const db = linearToDb(level.rms);
  const pct = Math.round(Math.min(100, Math.max(0, ((db + 60) / 60) * 100)));
  const peakDb = linearToDb(level.peak);
  const peakPct = Math.round(Math.min(100, Math.max(0, ((peakDb + 60) / 60) * 100)));

  return (
    <div className="cf-audio-meter" aria-label="Audio level meter">
      <div className="cf-meter-label">0</div>
      <div className="cf-meter-bars">
        <div className="cf-meter-col">
          <div className="cf-meter-fill" style={{ height: `${pct}%` }} />
        </div>
        <div className="cf-meter-col">
          <div className="cf-meter-fill" style={{ height: `${peakPct}%` }} />
        </div>
      </div>
      <div className="cf-meter-label">dB</div>
    </div>
  );
}
