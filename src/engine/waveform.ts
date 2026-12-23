/** Compute normalized peak buckets (0..1) from mono samples. Pure. */
export function computePeaks(samples: ArrayLike<number>, buckets: number): number[] {
  const n = samples.length;
  const count = Math.max(1, Math.floor(buckets) || 1);
  if (n === 0) return new Array(count).fill(0);
  const peaks: number[] = [];
  let max = 0;
  for (let b = 0; b < count; b++) {
    const start = Math.floor((b * n) / count);
    const end = Math.max(start + 1, Math.floor(((b + 1) * n) / count));
    let peak = 0;
    for (let i = start; i < end && i < n; i++) {
      const v = Math.abs(samples[i] ?? 0);
      if (v > peak) peak = v;
    }
    peaks.push(peak);
    if (peak > max) max = peak;
  }
  if (max > 0 && max !== 1) return peaks.map((p) => p / max);
  return peaks;
}

/** Slice full-file peaks to a clip's source range. */
export function peaksForRange(
  peaks: number[] | undefined,
  sourceDuration: number,
  inPoint: number,
  outPoint: number,
): number[] {
  if (!peaks || peaks.length === 0 || sourceDuration <= 0) return [];
  const start = Math.max(0, Math.floor((inPoint / sourceDuration) * peaks.length));
  const end = Math.min(peaks.length, Math.max(start + 1, Math.ceil((outPoint / sourceDuration) * peaks.length)));
  return peaks.slice(start, end);
}

/** Decode audio from a blob URL in-memory and compute peaks. Session-only. */
export async function generateWaveformPeaks(url: string, buckets = 400): Promise<number[]> {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return [];
  const response = await fetch(url);
  const buffer = await response.arrayBuffer();
  // Cap decode work for very large files (~200MB) to protect memory.
  if (buffer.byteLength > 200 * 1024 * 1024) return [];
  const ctx = new Ctx();
  try {
    const audio = await ctx.decodeAudioData(buffer);
    const channels = Math.min(2, audio.numberOfChannels);
    const length = audio.length;
    const mono = new Float32Array(length);
    for (let c = 0; c < channels; c++) {
      const data = audio.getChannelData(c);
      for (let i = 0; i < length; i++) mono[i] += data[i] / channels;
    }
    return computePeaks(mono, buckets);
  } finally {
    void ctx.close().catch(() => {});
  }
}
