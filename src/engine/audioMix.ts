import type {
  EqBand,
  MasterAudioSettings,
  Track,
  TrackAudioMix,
} from './types.ts';

export const DEFAULT_EQ_BANDS: EqBand[] = [
  { id: 'low', type: 'lowshelf', frequency: 100, gainDb: 0, q: 0.7, enabled: true },
  { id: 'low-mid', type: 'peaking', frequency: 300, gainDb: 0, q: 1, enabled: true },
  { id: 'mid', type: 'peaking', frequency: 1000, gainDb: 0, q: 1, enabled: true },
  { id: 'high-mid', type: 'peaking', frequency: 3500, gainDb: 0, q: 1, enabled: true },
  { id: 'high', type: 'highshelf', frequency: 8000, gainDb: 0, q: 0.7, enabled: true },
];

export function defaultTrackAudioMix(role: TrackAudioMix['role'] = 'none'): TrackAudioMix {
  return {
    volumeDb: 0,
    pan: 0,
    role,
    eq: DEFAULT_EQ_BANDS.map((band) => ({ ...band })),
    reverb: { enabled: false, mix: 0.18, roomSize: 0.45 },
    compressor: {
      enabled: false,
      thresholdDb: -18,
      ratio: 3,
      attackMs: 10,
      releaseMs: 180,
    },
  };
}

export function defaultMasterAudio(): MasterAudioSettings {
  return {
    volumeDb: 0,
    normalize: { enabled: false, targetLufs: -16 },
    limiter: { enabled: true, ceilingDb: -1 },
    ducking: {
      enabled: false,
      amountDb: 12,
      thresholdDb: -32,
      attackMs: 40,
      releaseMs: 350,
    },
  };
}

function clamp(value: number, min: number, max: number, fallback: number): number {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

export function normalizeTrackAudioMix(
  mix: TrackAudioMix | undefined,
  fallbackRole: TrackAudioMix['role'] = 'none',
): TrackAudioMix {
  const base = defaultTrackAudioMix(fallbackRole);
  if (!mix) return base;
  const byId = new Map((mix.eq ?? []).map((band) => [band.id, band]));
  return {
    volumeDb: clamp(mix.volumeDb, -60, 12, 0),
    pan: clamp(mix.pan, -1, 1, 0),
    role: mix.role === 'voice' || mix.role === 'music' ? mix.role : 'none',
    eq: base.eq.map((fallback) => {
      const band = byId.get(fallback.id);
      if (!band) return fallback;
      return {
        ...fallback,
        type:
          band.type === 'lowshelf' || band.type === 'highshelf' || band.type === 'peaking'
            ? band.type
            : fallback.type,
        frequency: clamp(band.frequency, 30, 16000, fallback.frequency),
        gainDb: clamp(band.gainDb, -15, 15, 0),
        q: clamp(band.q, 0.3, 10, fallback.q),
        enabled: band.enabled !== false,
      };
    }),
    reverb: {
      enabled: Boolean(mix.reverb?.enabled),
      mix: clamp(mix.reverb?.mix ?? base.reverb.mix, 0, 0.8, base.reverb.mix),
      roomSize: clamp(mix.reverb?.roomSize ?? base.reverb.roomSize, 0, 1, base.reverb.roomSize),
    },
    compressor: {
      enabled: Boolean(mix.compressor?.enabled),
      thresholdDb: clamp(
        mix.compressor?.thresholdDb ?? base.compressor.thresholdDb,
        -48,
        0,
        base.compressor.thresholdDb,
      ),
      ratio: clamp(mix.compressor?.ratio ?? base.compressor.ratio, 1, 20, base.compressor.ratio),
      attackMs: clamp(
        mix.compressor?.attackMs ?? base.compressor.attackMs,
        0.1,
        300,
        base.compressor.attackMs,
      ),
      releaseMs: clamp(
        mix.compressor?.releaseMs ?? base.compressor.releaseMs,
        10,
        1000,
        base.compressor.releaseMs,
      ),
    },
  };
}

export function normalizeMasterAudio(
  master: MasterAudioSettings | undefined,
): MasterAudioSettings {
  const base = defaultMasterAudio();
  if (!master) return base;
  return {
    volumeDb: clamp(master.volumeDb, -60, 12, 0),
    normalize: {
      enabled: Boolean(master.normalize?.enabled),
      targetLufs: clamp(master.normalize?.targetLufs ?? -16, -30, -8, -16),
    },
    limiter: {
      enabled: master.limiter?.enabled !== false,
      ceilingDb: clamp(master.limiter?.ceilingDb ?? -1, -12, -0.1, -1),
    },
    ducking: {
      enabled: Boolean(master.ducking?.enabled),
      amountDb: clamp(master.ducking?.amountDb ?? 12, 0, 24, 12),
      thresholdDb: clamp(master.ducking?.thresholdDb ?? -32, -60, -6, -32),
      attackMs: clamp(master.ducking?.attackMs ?? 40, 1, 500, 40),
      releaseMs: clamp(master.ducking?.releaseMs ?? 350, 20, 2000, 350),
    },
  };
}

export function cloneTrackAudioMix(mix: TrackAudioMix | undefined): TrackAudioMix | undefined {
  if (!mix) return undefined;
  const normalized = normalizeTrackAudioMix(mix);
  return {
    ...normalized,
    eq: normalized.eq.map((band) => ({ ...band })),
    reverb: { ...normalized.reverb },
    compressor: { ...normalized.compressor },
  };
}

export function cloneMasterAudio(master: MasterAudioSettings): MasterAudioSettings {
  const normalized = normalizeMasterAudio(master);
  return {
    ...normalized,
    normalize: { ...normalized.normalize },
    limiter: { ...normalized.limiter },
    ducking: { ...normalized.ducking },
  };
}

export function dbToLinear(db: number): number {
  if (!Number.isFinite(db) || db <= -60) return 0;
  return 10 ** (db / 20);
}

export function linearToDb(linear: number): number {
  if (!Number.isFinite(linear) || linear <= 0) return -60;
  return 20 * Math.log10(linear);
}

/** Equal-power stereo pan gains; centre is unity on both channels. */
export function panGains(pan: number): { left: number; right: number } {
  const safe = clamp(pan, -1, 1, 0);
  const angle = ((safe + 1) * Math.PI) / 4;
  return {
    left: Math.min(1, Math.cos(angle) * Math.SQRT2),
    right: Math.min(1, Math.sin(angle) * Math.SQRT2),
  };
}

export function trackMixFor(track: Track): TrackAudioMix {
  const fallbackRole =
    track.id === 'audio-1' ? 'voice' : track.id === 'audio-2' ? 'music' : 'none';
  return normalizeTrackAudioMix(track.audioMix, fallbackRole);
}

/**
 * Preview ducking gain from a voice RMS level. Export uses FFmpeg's
 * sidechain compressor with the same threshold/amount intent; the two are
 * intentionally close rather than sample-identical.
 */
export function duckingGainForVoiceLevel(
  voiceRms: number,
  master: MasterAudioSettings,
): number {
  const settings = normalizeMasterAudio(master).ducking;
  if (!settings.enabled || settings.amountDb <= 0) return 1;
  const voiceDb = linearToDb(Math.max(0, voiceRms));
  const over = voiceDb - settings.thresholdDb;
  if (over <= 0) return 1;
  // Reach the requested reduction once voice is about 12 dB over threshold.
  const depth = Math.min(1, over / 12);
  return dbToLinear(-settings.amountDb * depth);
}

export function isTrackAudible(track: Track, tracks: Track[]): boolean {
  if (track.kind === 'text' || track.muted) return false;
  const anySolo = tracks.some((candidate) => candidate.solo);
  return !anySolo || Boolean(track.solo);
}
