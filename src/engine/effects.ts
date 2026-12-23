import { withEffectDefaults } from './clipDefaults.ts';
import type { Clip, AudioSegment, AudioEffectConfig, TransitionKind } from './types.ts';

export interface ColorMatrix {
  brightness: number;
  contrast: number;
  saturation: number;
  gamma: number;
  redScale: number;
  blueScale: number;
}

export interface TransitionTransform {
  dx: number;
  dy: number;
  scale: number;
  alpha: number;
}

export interface FrameEffects {
  filter: string;
  glow: number;
  transition: TransitionTransform;
}

const NEUTRAL_TRANSFORM: TransitionTransform = {
  dx: 0,
  dy: 0,
  scale: 1,
  alpha: 1,
};

/** Apply range clamps to all effect and transition fields on a Clip. */
export function clampEffects(c: Clip): Clip {
  return withEffectDefaults(c);
}

/** Derive color parameters (including temperature R/B shift and exposure gamma) from a Clip. */
export function colorMatrixFor(c: Clip): ColorMatrix {
  const d = withEffectDefaults(c);
  return {
    brightness: d.brightness,
    contrast: d.contrast,
    saturation: d.saturation,
    gamma: 2 ** -d.exposure,
    redScale: 1 + 0.2 * d.temperature,
    blueScale: 1 - 0.2 * d.temperature,
  };
}

/** Build a CSS CanvasRenderingContext2D filter string from a Clip's color and blur settings. */
export function canvasFilterFor(c: Clip): string {
  const d = withEffectDefaults(c);
  const matrix = colorMatrixFor(d);
  const parts: string[] = [];

  const exposureGain = d.exposure === 0 ? 1 : 1 / matrix.gamma;
  const cssBrightness = Math.max(0, (1 + matrix.brightness) * exposureGain);
  if (Math.abs(cssBrightness - 1) > 1e-6) {
    parts.push(`brightness(${Number(cssBrightness.toFixed(3))})`);
  }
  if (Math.abs(matrix.contrast - 1) > 1e-6) {
    parts.push(`contrast(${Number(matrix.contrast.toFixed(3))})`);
  }
  if (Math.abs(matrix.saturation - 1) > 1e-6) {
    parts.push(`saturate(${Number(matrix.saturation.toFixed(3))})`);
  }
  if (d.blurPx > 0) {
    parts.push(`blur(${Number(d.blurPx.toFixed(2))}px)`);
  }

  return parts.length > 0 ? parts.join(' ') : 'none';
}

/** Compute normalized 0..1 transition progress for clip-local time. */
export function transitionProgress(localTime: number, transitionSec: number): number {
  if (!Number.isFinite(transitionSec) || transitionSec <= 0) {
    return 1;
  }
  if (!Number.isFinite(localTime) || localTime <= 0) {
    return 0;
  }
  return Math.min(1, Math.max(0, localTime / transitionSec));
}

/** Build FFmpeg audio effect filters for audio stabilizer, noise remover, compressor, and equalizer. */
export function buildAudioEffectFilters(_aseg: AudioSegment, effectConfigs: AudioEffectConfig[]): string[] {
  const ops: string[] = [];
  for (const config of effectConfigs) {
    if (!config.enabled) continue;
    switch (config.type) {
      case 'stabilizer':
        // Use loudnorm for volume leveling and dynaudnorm for dynamic consistency
        if (config.targetLoudness !== undefined) {
          ops.push(`loudnorm=I=${config.targetLoudness}:TP=-1.5:P=${config.maxPeak ?? -1}`);
        }
        // dynaudnorm for dynamic range compression
        ops.push('dynaudnorm');
        break;
      case 'noise-remover':
        // Use highpass to reduce low-frequency rumble and highpass for hiss
        // Also use atempo and volume adjustment
        if (config.noiseThreshold !== undefined) {
          ops.push(`highpass=f=${config.noiseThreshold}`);
        }
        if (config.reductionAmount !== undefined) {
          // Scale the reduction: normalize to atrim+volume chain
          ops.push(`volume=${config.reductionAmount / 100}`);
        }
        break;
      case 'compressor':
        // Use acompressor for peak control
        ops.push(`acompressor=threshold=${config.maxPeak ?? 0.5}:ratio=4:attack=0.1:release=0.3}`);
        break;
      case 'equalizer':
        // Simple parametric EQ - adjust bass and treble
        if (config.strength !== undefined) {
          const gain = config.strength;
          ops.push(`equalizer=f=100:gain=${gain * 6}:q=1`);
          ops.push(`equalizer=f=4000:gain=${gain * 3}:q=1.5`);
        }
        break;
    }
  }
  return ops;
}

/** Compute canvas translation, scale, and alpha for a transition kind at progress 0..1. */
export function transitionTransform(
  kind: TransitionKind,
  progress: number,
  frameW: number,
  frameH: number,
): TransitionTransform {
  void frameH;
  const p = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 1;
  switch (kind) {
    case 'fade':
      return { dx: 0, dy: 0, scale: 1, alpha: p };
    case 'slide':
      return { dx: (1 - p) * frameW, dy: 0, scale: 1, alpha: 1 };
    case 'zoom':
      return { dx: 0, dy: 0, scale: 0.8 + 0.2 * p, alpha: p };
    case 'none':
    default:
      return NEUTRAL_TRANSFORM;
  }
}

/** Return active transition transform for a clip at timeline playhead. */
export function computeTransitionState(
  clip: Clip,
  playhead: number,
  frameW: number,
  frameH: number,
): TransitionTransform {
  const d = withEffectDefaults(clip);
  if (d.transitionIn === 'none' || d.transitionInSec <= 0) {
    return NEUTRAL_TRANSFORM;
  }
  const localTime = playhead - clip.startOnTimeline;
  if (localTime >= d.transitionInSec) {
    return NEUTRAL_TRANSFORM;
  }
  const progress = transitionProgress(localTime, d.transitionInSec);
  return transitionTransform(d.transitionIn, progress, frameW, frameH);
}

/** Bundle CSS filter, glow opacity, and active transition transform for preview rendering. */
export function frameEffectsFor(
  clip: Clip,
  playhead: number,
  frameW: number,
  frameH: number,
): FrameEffects {
  const d = withEffectDefaults(clip);
  return {
    filter: canvasFilterFor(d),
    glow: d.glow,
    transition: computeTransitionState(d, playhead, frameW, frameH),
  };
}