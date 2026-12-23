import { describe, expect, it } from 'vitest';
import {
  dbToLinear,
  defaultMasterAudio,
  defaultTrackAudioMix,
  duckingGainForVoiceLevel,
  normalizeMasterAudio,
  normalizeTrackAudioMix,
  panGains,
  trackMixFor,
} from './audioMix.ts';
import { buildFFmpegCommand } from './ffmpegCommand.ts';
import type { ExportPlan } from './exportPlan.ts';

describe('audioMix model', () => {
  it('provides 5-band EQ defaults and role defaults by track', () => {
    expect(defaultTrackAudioMix().eq).toHaveLength(5);
    expect(trackMixFor({ id: 'audio-1', kind: 'audio', name: 'Audio 1', clipIds: [], muted: false, locked: false }).role).toBe('voice');
    expect(trackMixFor({ id: 'audio-2', kind: 'audio', name: 'Audio 2', clipIds: [], muted: false, locked: false }).role).toBe('music');
  });

  it('clamps mixer and master values', () => {
    const mix = normalizeTrackAudioMix({
      ...defaultTrackAudioMix(),
      volumeDb: 99,
      pan: -4,
      eq: [{ id: 'low', type: 'lowshelf', frequency: 1, gainDb: 99, q: 99, enabled: true }],
    });
    expect(mix.volumeDb).toBe(12);
    expect(mix.pan).toBe(-1);
    expect(mix.eq[0]).toMatchObject({ frequency: 30, gainDb: 15, q: 10 });
    const master = normalizeMasterAudio({
      ...defaultMasterAudio(),
      ducking: { enabled: true, amountDb: 99, thresholdDb: 0, attackMs: 0, releaseMs: 99999 },
    });
    expect(master.ducking).toMatchObject({ amountDb: 24, thresholdDb: -6, attackMs: 1, releaseMs: 2000 });
  });

  it('computes pan and ducking gains', () => {
    expect(panGains(0)).toEqual({ left: 1, right: 1 });
    expect(panGains(-1).right).toBeCloseTo(0);
    expect(panGains(1).left).toBeCloseTo(0);
    const master = defaultMasterAudio();
    master.ducking.enabled = true;
    expect(duckingGainForVoiceLevel(0, master)).toBe(1);
    expect(duckingGainForVoiceLevel(dbToLinear(-20), master)).toBeCloseTo(dbToLinear(-12), 5);
  });
});

describe('phase 5 ffmpeg audio graph', () => {
  it('builds EQ, reverb, compressor, pan, fader, sidechain ducking and master chain', () => {
    const voiceMix = defaultTrackAudioMix('voice');
    const musicMix = defaultTrackAudioMix('music');
    musicMix.volumeDb = -6;
    musicMix.pan = -0.5;
    musicMix.eq[0].gainDb = 4;
    musicMix.eq[2].gainDb = -3;
    musicMix.eq[4].gainDb = 2;
    musicMix.reverb = { enabled: true, mix: 0.3, roomSize: 0.6 };
    musicMix.compressor.enabled = true;
    const master = defaultMasterAudio();
    master.volumeDb = -2;
    master.normalize.enabled = true;
    master.ducking.enabled = true;
    const plan: ExportPlan = {
      duration: 6,
      resolution: { width: 1280, height: 720 },
      videoSegments: [],
      audioSegments: [
        {
          mediaId: 'voice', sourceUrl: 'blob:voice', timelineStart: 2, timelineEnd: 4,
          sourceIn: 0, trackId: 'audio-1', trackMix: voiceMix,
        },
        {
          mediaId: 'music', sourceUrl: 'blob:music', timelineStart: 0, timelineEnd: 6,
          sourceIn: 0, trackId: 'audio-2', trackMix: musicMix,
        },
      ],
      audioMaster: master,
      warnings: [],
    };
    const joined = buildFFmpegCommand(plan).args.join(' ');
    expect(joined).toContain('lowshelf=frequency=100');
    expect(joined).toContain('equalizer=frequency=1000');
    expect(joined).toContain('highshelf=frequency=8000');
    expect(joined).toContain('acompressor=threshold=');
    expect(joined).toContain('aecho=');
    expect(joined).toContain('pan=stereo|c0=');
    expect(joined).toContain('volume=-6dB');
    expect(joined).toContain('[voicebus]asplit=2[voiceout][voiceside0]');
    expect(joined).toContain('sidechaincompress=');
    expect(joined).toContain('loudnorm=I=-16:TP=-1:LRA=11');
    expect(joined).toContain('alimiter=limit=0.891');
    expect(joined).toContain('volume=-2dB');
  });
});
