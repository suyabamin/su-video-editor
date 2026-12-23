import { describe, expect, it } from 'vitest';
import {
  EXPORT_PRESETS,
  estimateExportBytes,
  exportSettingsWarnings,
  normalizeExportSettings,
  presetSettings,
} from './exportSettings.ts';
import { buildExportPlan } from './exportPlan.ts';
import { buildFFmpegCommand } from './ffmpegCommand.ts';
import type { Clip, MediaAsset, Track } from './types.ts';

const tracks: Track[] = [
  { id: 'video-1', kind: 'video', name: 'Video 1', clipIds: ['c1'], muted: false, locked: false },
];
const clips: Record<string, Clip> = {
  c1: { id: 'c1', mediaId: 'm1', trackId: 'video-1', startOnTimeline: 0, inPoint: 0, outPoint: 10 },
};
const media: Record<string, MediaAsset> = {
  m1: { id: 'm1', name: 'a.mp4', kind: 'video', mimeType: 'video/mp4', sizeBytes: 1, url: 'blob:a', durationSec: 10 },
};

function commandFor(presetId: string, patch = {}) {
  const plan = buildExportPlan({
    tracks,
    clips,
    media,
    settings: { ...presetSettings(presetId), ...patch },
  });
  if ('error' in plan) throw new Error(plan.error);
  return { plan, cmd: buildFFmpegCommand(plan) };
}

describe('export settings and presets', () => {
  it('has all roadmap presets including vertical, gif, webm and audio-only', () => {
    const ids = EXPORT_PRESETS.map((p) => p.id);
    expect(ids).toContain('youtube-1080p');
    expect(ids).toContain('youtube-4k');
    expect(ids).toContain('reels-vertical');
    expect(ids).toContain('whatsapp-small');
    expect(ids).toContain('gif');
    expect(ids).toContain('webm-vp9');
    expect(ids).toContain('mp3-audio');
    expect(presetSettings('reels-vertical')).toMatchObject({ width: 1080, height: 1920, aspectMode: 'fill' });
  });

  it('normalizes dimensions to even values and clamps bitrates/fps', () => {
    const s = normalizeExportSettings({ width: 1279, height: 719, fps: 17, videoBitrateKbps: 999999 });
    expect(s.width % 2).toBe(0);
    expect(s.height % 2).toBe(0);
    expect(s.fps).toBe(30);
    expect(s.videoBitrateKbps).toBe(60000);
  });

  it('estimates size from bitrate and duration', () => {
    const s = presetSettings('hd-720p');
    const bytes = estimateExportBytes(s, 60);
    // (5000+128) kbps * 60s / 8 ≈ 38.5 MB
    expect(bytes).toBeGreaterThan(36 * 1024 * 1024);
    expect(bytes).toBeLessThan(41 * 1024 * 1024);
    expect(estimateExportBytes(presetSettings('whatsapp-small'), 60)).toBeLessThan(bytes / 4);
  });

  it('warns for 4K memory and WebM slowness', () => {
    expect(exportSettingsWarnings(presetSettings('youtube-4k'), 10).join(' ')).toMatch(/memory/);
    expect(exportSettingsWarnings(presetSettings('webm-vp9'), 10).join(' ')).toMatch(/slow/);
  });

  it('builds vertical fill, fps and bitrate into the ffmpeg command', () => {
    const { cmd } = commandFor('reels-vertical', { fps: 24, videoBitrateKbps: 1234 });
    const joined = cmd.args.join(' ');
    expect(joined).toContain('scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920');
    expect(joined).toContain('fps=24');
    expect(joined).toContain('-b:v 1234k');
    expect(cmd.outputName).toBe('out.mp4');
  });

  it('builds GIF palette, WebM VP8 and audio-only commands', () => {
    const gif = commandFor('gif').cmd;
    expect(gif.outputName).toBe('out.gif');
    expect(gif.args.join(' ')).toContain('palettegen');
    expect(gif.args.join(' ')).not.toContain('[aout]');

    const webm = commandFor('webm-vp9').cmd;
    expect(webm.outputName).toBe('out.webm');
    expect(webm.args.join(' ')).toContain('libvpx');
    expect(webm.args.join(' ')).toContain('libvorbis');

    const mp3 = commandFor('mp3-audio').cmd;
    expect(mp3.outputName).toBe('out.mp3');
    expect(mp3.args.join(' ')).toContain('libmp3lame');
    expect(mp3.args.join(' ')).not.toContain('color=c=black');

    const wav = commandFor('wav-audio').cmd;
    expect(wav.args.join(' ')).toContain('pcm_s16le');
  });

  it('range export clips and shifts segments', () => {
    const plan = buildExportPlan({
      tracks,
      clips,
      media,
      settings: { ...presetSettings('hd-720p'), rangeStartSec: 2, rangeEndSec: 5 },
    });
    if ('error' in plan) throw new Error(plan.error);
    expect(plan.duration).toBe(3);
    expect(plan.videoSegments[0].timelineStart).toBe(0);
    expect(plan.videoSegments[0].timelineEnd).toBe(3);
    expect(plan.videoSegments[0].sourceIn).toBe(2);
    expect(plan.audioSegments[0].sourceIn).toBe(2);
  });
});
