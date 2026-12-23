export interface AudioLevel {
  rms: number;
  peak: number;
  duckGain: number;
}

const levels = new Map<string, AudioLevel>();
let masterLevel: AudioLevel = { rms: 0, peak: 0, duckGain: 1 };

export function publishTrackLevel(trackId: string, level: AudioLevel): void {
  levels.set(trackId, level);
}

export function publishMasterLevel(level: AudioLevel): void {
  masterLevel = level;
}

export function getTrackLevel(trackId: string): AudioLevel {
  return levels.get(trackId) ?? { rms: 0, peak: 0, duckGain: 1 };
}

export function getMasterLevel(): AudioLevel {
  return masterLevel;
}

export function clearAudioLevels(): void {
  levels.clear();
  masterLevel = { rms: 0, peak: 0, duckGain: 1 };
}

/** RMS + peak from an AnalyserNode's time-domain data (0..1 nominal). */
export function analyserLevel(analyser: AnalyserNode): { rms: number; peak: number } {
  const data = new Float32Array(analyser.fftSize);
  analyser.getFloatTimeDomainData(data);
  let sum = 0;
  let peak = 0;
  for (const sample of data) {
    sum += sample * sample;
    peak = Math.max(peak, Math.abs(sample));
  }
  return { rms: Math.sqrt(sum / Math.max(1, data.length)), peak };
}

/**
 * Generated stereo impulse response for the preview convolver. This is a
 * synthetic room tail (decaying noise), not a sampled hall; export uses
 * FFmpeg aecho taps with the same mix/room intent.
 */
export function createImpulseResponse(
  ctx: BaseAudioContext,
  roomSize: number,
): AudioBuffer {
  const safeRoom = Math.min(1, Math.max(0, Number.isFinite(roomSize) ? roomSize : 0.45));
  const durationSec = 0.35 + safeRoom * 2.4;
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel += 1) {
    const data = buffer.getChannelData(channel);
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      const t = i / length;
      const noise = Math.random() * 2 - 1;
      // Slight low-pass smoothing makes the tail less metallic.
      last = last * 0.72 + noise * 0.28;
      data[i] = last * (1 - t) ** (1.6 + safeRoom * 1.4);
    }
  }
  return buffer;
}

/** One-pole smoothing coefficient for attack/release style gain moves. */
export function smoothingCoefficient(timeMs: number, intervalMs: number): number {
  const safeTime = Math.max(1, Number.isFinite(timeMs) ? timeMs : 100);
  return 1 - Math.exp(-Math.max(1, intervalMs) / safeTime);
}
