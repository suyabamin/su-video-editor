import type { AdjustmentSegment, AudioSegment, ExportPlan, VideoSegment } from './exportPlan.ts';
import { exportExtension, isAudioOnlyFormat, normalizeExportSettings } from './exportSettings.ts';
import { hexToRgb, normalizeBlendMode, normalizeChromaKey, normalizeClipMask } from './compositing.ts';
import { ffmpegKeyframeExpression, hasKeyframes } from './keyframes.ts';
import { evaluateCurve, normalizeColorGrade, HSL_HUES } from './colorGrade.ts';
import type { AudioEffectConfig, Clip, MasterAudioSettings, MediaId, VideoEffectConfig } from './types.ts';
import { dbToLinear, normalizeMasterAudio, normalizeTrackAudioMix, panGains } from './audioMix.ts';

export interface FFmpegInputFile {
  name: string;
  mediaId: MediaId;
  sourceUrl: string;
  kind?: 'video' | 'image' | 'audio';
}

export interface FFmpegTextPng {
  name: string;
  index: number;
}

export interface FFmpegCommandSpec {
  args: string[];
  inputs: FFmpegInputFile[];
  textPngs: FFmpegTextPng[];
  outputName: string;
}

interface VideoInputEntry {
  name: string;
  streamIdx: number;
  segment: VideoSegment;
}

function formatSeconds(sec: number): string {
  const safe = Number.isFinite(sec) && sec > 0 ? sec : 0;
  return Number(safe.toFixed(3)).toString();
}

function formatSigned(val: number): string {
  const safe = Number.isFinite(val) ? val : 0;
  const rounded = Number(safe.toFixed(3));
  return Object.is(rounded, -0) ? '0' : rounded.toString();
}

function buildVideoEffectFilters(seg: VideoSegment | AdjustmentSegment): string[] {
  const ops: string[] = [];
  const brightness = seg.brightness ?? 0;
  const g = seg.colorGrade ? normalizeColorGrade(seg.colorGrade) : null;
  const contrast = (seg.contrast ?? 1) * (1 + (g?.contrast ?? 0));
  const saturation = (seg.saturation ?? 1) * (1 + (g?.saturation ?? 0));
  const exposure = (seg.exposure ?? 0) + (g?.exposure ?? 0);
  // FFmpeg eq gamma > 1 brightens midtones (verified with system FFmpeg).
  const gamma = 2 ** exposure;
  const temperature = (seg.temperature ?? 0) + (g?.temperature ?? 0);
  const blurPx = seg.blurPx ?? 0;

  if (brightness !== 0 || contrast !== 1 || saturation !== 1 || exposure !== 0) {
    ops.push(
      `eq=brightness=${formatSigned(brightness)}:contrast=${formatSigned(contrast)}:saturation=${formatSigned(saturation)}:gamma=${formatSigned(gamma)}`,
    );
  }
  if (temperature !== 0 || (g && g.tint !== 0)) {
    const redScale = 1 + 0.2 * temperature;
    const blueScale = 1 - 0.2 * temperature;
    const greenScale = 1 + 0.16 * (g?.tint ?? 0);
    ops.push(
      `colorchannelmixer=rr=${formatSigned(redScale)}:gg=${formatSigned(greenScale)}:bb=${formatSigned(blueScale)}`,
    );
  }
  if (g) {
    if (g.vibrance !== 0) {
      ops.push(`vibrance=intensity=${formatSigned(g.vibrance)}`);
    }
    const hueLetters: Record<string, string> = {
      red: 'r', orange: 'r', yellow: 'y', green: 'g',
      cyan: 'c', blue: 'b', purple: 'b', magenta: 'm',
    };
    for (const { id } of HSL_HUES) {
      const adj = g.hsl[id];
      if (adj && (adj.saturation !== 0 || adj.luminance !== 0)) {
        ops.push(
          `huesaturation=colors=${hueLetters[id]}:saturation=${formatSigned(adj.saturation)}:intensity=${formatSigned(adj.luminance)}`,
        );
      }
    }
    // Master curve carries tonal ranges; channel curves stay separate.
    const tonalAt = (x: number) =>
      g.shadows * 0.22 * (1 - x) ** 2 +
      g.highlights * 0.22 * x ** 2 +
      g.whites * 0.18 * Math.max(0, (x - 0.65) / 0.35) ** 2 +
      g.blacks * 0.18 * Math.max(0, (0.35 - x) / 0.35) ** 2;
    const masterPoints = [0, 0.25, 0.5, 0.75, 1]
      .map((x) => `${formatSigned(x)}/${formatSigned(Math.min(1, Math.max(0, evaluateCurve(g.curves.master, x) + tonalAt(x))))}`)
      .join(' ');
    const channelPoints = (points: typeof g.curves.red) =>
      points.map((pt) => `${formatSigned(pt.x)}/${formatSigned(pt.y)}`).join(' ');
    const hasTonal = g.shadows !== 0 || g.highlights !== 0 || g.whites !== 0 || g.blacks !== 0;
    const curveParts: string[] = [];
    if (hasTonal || g.curves.master.some((pt) => Math.abs(pt.x - pt.y) > 1e-6)) {
      curveParts.push(`master='${masterPoints}'`);
    }
    if (g.curves.red.some((pt) => Math.abs(pt.x - pt.y) > 1e-6)) curveParts.push(`red='${channelPoints(g.curves.red)}'`);
    if (g.curves.green.some((pt) => Math.abs(pt.x - pt.y) > 1e-6)) curveParts.push(`green='${channelPoints(g.curves.green)}'`);
    if (g.curves.blue.some((pt) => Math.abs(pt.x - pt.y) > 1e-6)) curveParts.push(`blue='${channelPoints(g.curves.blue)}'`);
    if (curveParts.length > 0) {
      ops.push(`curves=${curveParts.join(':')}`);
    }
    if (seg.lutFile) {
      ops.push(`lut3d=file='${seg.lutFile}':interp=tetrahedral`);
    }
    if (g.sharpness > 0) {
      ops.push(`unsharp=5:5:${formatSigned(g.sharpness * 1.6)}:5:5:0`);
    }
  }
  if (blurPx > 0) {
    ops.push(`gblur=sigma=${formatSigned(blurPx / 2)}`);
  }
  return ops;
}

function buildVideoTransformFilters(seg: VideoSegment): string[] {
  const ops: string[] = [];
  if (seg.rotation === 90) {
    ops.push('transpose=1');
  } else if (seg.rotation === 180) {
    ops.push('transpose=1', 'transpose=1');
  } else if (seg.rotation === 270) {
    ops.push('transpose=2');
  }
  if (seg.flipH) {
    ops.push('hflip');
  }
  if (seg.flipV) {
    ops.push('vflip');
  }
  return ops;
}

function getSafeSpeed(rawSpeed: number | undefined): number {
  if (rawSpeed === undefined || !Number.isFinite(rawSpeed) || rawSpeed <= 0) {
    return 1;
  }
  return Math.min(2, Math.max(0.5, rawSpeed));
}

function buildAudioEffectFilters(effectConfigs: AudioEffectConfig[]): string[] {
  const ops: string[] = [];
  for (const config of effectConfigs) {
    if (!config.enabled) continue;
    switch (config.type) {
      case 'stabilizer':
        // Use loudnorm for volume leveling and dynaudnorm for dynamic consistency
        if (config.targetLoudness !== undefined && Number.isFinite(config.targetLoudness)) {
          const target = Math.min(-5, Math.max(-70, config.targetLoudness));
          ops.push(`loudnorm=I=${formatSigned(target)}:TP=-1.5`);
        }
        // dynaudnorm for dynamic range compression
        ops.push('dynaudnorm');
        break;
      case 'noise-remover': {
        // Use highpass to reduce low-frequency rumble and highpass for hiss
        // Also use atempo and volume adjustment
        // Honest limitation: this is a highpass rumble filter only; there is
        // no noise-profile capture, so it cannot remove broadband noise.
        const cutoff =
          config.noiseThreshold !== undefined && Number.isFinite(config.noiseThreshold)
            ? Math.min(1000, Math.max(20, config.noiseThreshold))
            : 80;
        ops.push(`highpass=f=${formatSeconds(cutoff)}`);
        break;
      }
      case 'compressor': {
        // Use acompressor for peak control
        const threshold =
          config.maxPeak !== undefined && Number.isFinite(config.maxPeak)
            ? Math.min(1, Math.max(0.01, config.maxPeak))
            : 0.5;
        ops.push(
          `acompressor=threshold=${formatSeconds(threshold)}:ratio=4:attack=20:release=250`,
        );
        break;
      }
      case 'equalizer':
        // Simple parametric EQ - adjust bass and treble
        if (config.strength !== undefined) {
          const gain = config.strength;
          const safeGain = Math.min(1, Math.max(-1, gain));
          ops.push(
            `equalizer=frequency=100:width_type=q:width=1:gain=${formatSigned(safeGain * 6)}`,
          );
          ops.push(
            `equalizer=frequency=4000:width_type=q:width=1.5:gain=${formatSigned(safeGain * 3)}`,
          );
        }
        break;
    }
  }
  return ops;
}

function buildVideoEnhancementFilters(effectConfigs: VideoEffectConfig[]): string[] {
  const ops: string[] = [];
  for (const config of effectConfigs) {
    if (!config.enabled) continue;
    switch (config.type) {
      case 'stabilizer': {
        // Use vidstab filters if available, otherwise fallback
        // Honest limitation: true stabilization needs vidstabdetect/
        // vidstabtransform (two-pass, not in the bundled FFmpeg core).
        // This is only a center crop/zoom fallback that hides edge shake.
        const cropZoom =
          config.cropZoom !== undefined && Number.isFinite(config.cropZoom)
            ? Math.min(0.5, Math.max(0, config.cropZoom))
            : 0.1;
        if (cropZoom > 0) {
          const keep = formatSeconds(1 - cropZoom);
          ops.push(
            `crop=w='trunc(iw*${keep}/2)*2':h='trunc(ih*${keep}/2)*2':x='(iw-ow)/2':y='(ih-oh)/2'`,
          );
        }
        break;
      }
      case 'brightness':
        if (config.strength !== undefined) {
          ops.push(`eq=brightness=${formatSigned(Math.min(2, Math.max(-2, config.strength)))}:contrast=1:saturation=1`);
        }
        break;
      case 'contrast':
        if (config.strength !== undefined) {
          ops.push(`eq=contrast=${formatSigned(Math.min(2, Math.max(-2, config.strength)))}:brightness=0:saturation=1`);
        }
        break;
      case 'saturation':
        if (config.strength !== undefined) {
          ops.push(`eq=saturation=${formatSigned(Math.min(2, Math.max(-2, config.strength)))}:brightness=0:contrast=1`);
        }
        break;
    }
  }
  return ops;
}

function buildAudioTransformFilters(aseg: AudioSegment, segDur: number): string[] {
  const ops: string[] = [];
  const speed = getSafeSpeed(aseg.speed);
  if (speed !== 1) {
    ops.push(`atempo=${formatSeconds(speed)}`);
  }
  const volume =
    aseg.volume !== undefined && Number.isFinite(aseg.volume)
      ? Math.max(0, Math.min(2, aseg.volume))
      : 1;
  if (aseg.volumeKeyframes && aseg.volumeKeyframes.length > 0) {
    // Audio chain time is clip-local here (adelay is applied afterwards).
    const expr = ffmpegKeyframeExpression('volume', aseg.volumeKeyframes, 0, volume);
    ops.push(`volume=volume='${expr}':eval=frame`);
  } else {
    ops.push(`volume=${formatSeconds(volume)}`);
  }
  const clipDur =
    aseg.clipDuration !== undefined && aseg.clipDuration > 0 ? aseg.clipDuration : segDur;
  const fadeIn = Math.max(0, Math.min(aseg.fadeInSec ?? 0, clipDur));
  const fadeOut = Math.max(0, Math.min(aseg.fadeOutSec ?? 0, clipDur));
  if (fadeIn > 0) {
    ops.push(`afade=t=in:st=0:d=${formatSeconds(fadeIn)}`);
  }
  if (fadeOut > 0) {
    const fadeOutStart = Math.max(0, clipDur - fadeOut);
    ops.push(`afade=t=out:st=${formatSeconds(fadeOutStart)}:d=${formatSeconds(fadeOut)}`);
  }
  return ops;
}


function buildTrackAudioFilters(aseg: AudioSegment, segDur: number): string[] {
  const mix = normalizeTrackAudioMix(aseg.trackMix);
  const ops: string[] = ['aresample=48000', 'aformat=sample_fmts=fltp:channel_layouts=stereo'];
  for (const band of mix.eq) {
    if (!band.enabled || Math.abs(band.gainDb) < 0.01) continue;
    const filterName = band.type === 'peaking' ? 'equalizer' : band.type;
    ops.push(
      `${filterName}=frequency=${formatSeconds(band.frequency)}:width_type=q:width=${formatSeconds(band.q)}:gain=${formatSigned(band.gainDb)}`,
    );
  }
  if (mix.compressor.enabled) {
    ops.push(
      `acompressor=threshold=${formatSeconds(Math.max(0.000976563, dbToLinear(mix.compressor.thresholdDb)))}:ratio=${formatSeconds(mix.compressor.ratio)}:attack=${formatSeconds(mix.compressor.attackMs)}:release=${formatSeconds(mix.compressor.releaseMs)}:makeup=1:knee=2.828:detection=peak`,
    );
  }
  if (mix.reverb.enabled && mix.reverb.mix > 0) {
    // aecho is an honest, lightweight room approximation (not a sampled
    // convolution hall). Pre-padding lets the tail ring past the clip end;
    // the caller trims the padded segment back to clip + tail.
    const room = mix.reverb.roomSize;
    const delays = [35, 73, 121, 197].map((base) => Math.round(base * (0.45 + room * 1.35))).join('|');
    const wet = mix.reverb.mix;
    const decays = [0.42, 0.31, 0.22, 0.14]
      .map((base) => formatSeconds(Math.min(0.85, base * (0.35 + wet * 1.5))))
      .join('|');
    ops.push(`apad=whole_dur=${formatSeconds(segDur + 2)}`);
    ops.push(
      `aecho=in_gain=${formatSeconds(1 - wet * 0.45)}:out_gain=${formatSeconds(0.35 + wet * 0.75)}:delays=${delays}:decays=${decays}`,
    );
    ops.push(`atrim=0:${formatSeconds(segDur + 2)}`, 'asetpts=PTS-STARTPTS');
  }
  const gains = panGains(mix.pan);
  if (Math.abs(mix.pan) > 0.001) {
    ops.push(`pan=stereo|c0=${formatSeconds(gains.left)}*c0|c1=${formatSeconds(gains.right)}*c1`);
  }
  if (Math.abs(mix.volumeDb) > 0.001) {
    ops.push(`volume=${formatSigned(mix.volumeDb)}dB`);
  }
  return ops;
}

function buildMasterAudioFilters(masterInput: MasterAudioSettings | undefined): string[] {
  const master = normalizeMasterAudio(masterInput);
  const ops: string[] = [];
  if (Math.abs(master.volumeDb) > 0.001) ops.push(`volume=${formatSigned(master.volumeDb)}dB`);
  if (master.normalize.enabled) {
    ops.push(
      `loudnorm=I=${formatSigned(master.normalize.targetLufs)}:TP=${formatSigned(master.limiter.ceilingDb)}:LRA=11`,
      'aresample=48000',
      'aformat=sample_fmts=fltp:channel_layouts=stereo',
    );
  }
  if (master.limiter.enabled) {
    ops.push(
      `alimiter=limit=${formatSeconds(Math.max(0.0625, dbToLinear(master.limiter.ceilingDb)))}:attack=5:release=50:level=false`,
    );
  }
  return ops;
}

function findMatchingVideoEntry(
  entries: VideoInputEntry[],
  mediaId: MediaId,
  timelineStart: number,
  timelineEnd: number,
  sourceIn: number,
): VideoInputEntry | undefined {
  return (
    entries.find(
      (e) =>
        e.segment.mediaId === mediaId &&
        e.segment.timelineStart === timelineStart &&
        e.segment.timelineEnd === timelineEnd &&
        e.segment.sourceIn === sourceIn,
    ) ?? entries.find((e) => e.segment.mediaId === mediaId)
  );
}


function chromaKeyOps(seg: VideoSegment | AdjustmentSegment): string[] {
  const key = normalizeChromaKey(seg.chromaKey);
  if (!key.enabled) return [];
  const rgb = hexToRgb(key.color);
  const ops = [
    'format=rgba',
    `chromakey=color=0x${key.color.slice(1)}:similarity=${formatSeconds(0.01 + key.similarity * 0.35)}:blend=${formatSeconds(key.smoothness * 0.5)}`,
  ];
  // FFmpeg despill supports green/blue screens; red keys rely on chromakey
  // alpha only (documented limitation).
  if (key.spill > 0 && (rgb.g >= rgb.r || rgb.b >= rgb.r)) {
    const type = rgb.b > rgb.g ? 'blue' : 'green';
    ops.push(`despill=type=${type}:mix=${formatSeconds(key.spill)}:expand=${formatSeconds(key.smoothness * 0.35)}`);
  }
  return ops;
}

function maskAlphaExpression(seg: VideoSegment | AdjustmentSegment, width: number): string | null {
  const mask = normalizeClipMask(seg.mask);
  if (!mask.enabled) return null;
  const cx = formatSigned(mask.xPct / 100);
  const cy = formatSigned(mask.yPct / 100);
  const hw = `max(1,W*${formatSigned(mask.widthPct / 200)})`;
  const hh = `max(1,H*${formatSigned(mask.heightPct / 200)})`;
  const dx = `abs(X+0.5-W*${cx})`;
  const dy = `abs(Y+0.5-H*${cy})`;
  const distance = mask.shape === 'rectangle'
    ? `(hypot(max(${dx}-(${hw}),0),max(${dy}-(${hh}),0))+min(max(${dx}-(${hw}),${dy}-(${hh})),0))`
    : `((sqrt(pow(${dx}/(${hw}),2)+pow(${dy}/(${hh}),2))-1)*min(${hw},${hh}))`;
  const featherPx = Math.max(0, (mask.featherPct / 100) * width);
  const alpha = featherPx <= 0.01
    ? `if(lte(${distance},0),1,0)`
    : `clip(0.5-(${distance})/${formatSeconds(featherPx)},0,1)`;
  return mask.invert ? `(1-(${alpha}))` : alpha;
}

function joinFilterChain(chain: string, ops: string): string {
  return chain.endsWith(']') ? `${chain}${ops}` : `${chain},${ops}`;
}

/** Append chroma-key + mask alpha processing to a labelled chain. */
function appendAlphaCompositing(
  filters: string[],
  stageChain: string,
  seg: VideoSegment | AdjustmentSegment,
  width: number,
  labelPrefix: string,
): string {
  const chroma = chromaKeyOps(seg);
  const maskExpr = maskAlphaExpression(seg, width);
  if (chroma.length === 0 && !maskExpr) return stageChain;
  let chain = stageChain;
  if (chroma.length > 0) {
    filters.push(`${joinFilterChain(chain, chroma.join(','))}[${labelPrefix}key]`);
    chain = `[${labelPrefix}key]`;
  }
  if (maskExpr) {
    filters.push(
      `${joinFilterChain(chain, 'format=rgba,split')}[${labelPrefix}rgb][${labelPrefix}alpha];` +
      `[${labelPrefix}alpha]alphaextract,geq=lum='255*(${maskExpr})'[${labelPrefix}mask];` +
      `[${labelPrefix}rgb][${labelPrefix}mask]alphamerge[${labelPrefix}masked]`,
    );
    chain = `[${labelPrefix}masked]`;
  }
  return chain;
}

const FFMPEG_BLEND_MODE: Record<string, string> = {
  multiply: 'multiply',
  screen: 'screen',
  overlay: 'overlay',
  darken: 'darken',
  lighten: 'lighten',
  'color-dodge': 'dodge',
  'color-burn': 'burn',
  'hard-light': 'hardlight',
  'soft-light': 'softlight',
  difference: 'difference',
  exclusion: 'exclusion',
};

/**
 * Composite a full-frame layer over the current base. Blend modes first
 * blend RGB, then restore the layer alpha so chroma/mask transparency and
 * letterbox areas do not paint black over the base.
 */
function compositeLayer(
  filters: string[],
  baseLabel: string,
  layerLabel: string,
  blendModeInput: string | undefined,
  overlayPos: string,
  startStr: string,
  endStr: string,
  outLabel: string,
): void {
  const mode = normalizeBlendMode(blendModeInput);
  const ffmpegMode = FFMPEG_BLEND_MODE[mode];
  if (!ffmpegMode) {
    filters.push(
      `[${baseLabel}][${layerLabel}]overlay=${overlayPos}:enable='between(t,${startStr},${endStr})'[${outLabel}]`,
    );
    return;
  }
  const p = outLabel.replace(/[^a-zA-Z0-9]/g, '');
  filters.push(
    `[${baseLabel}]split[${p}basekeep][${p}baseblend];` +
    `[${layerLabel}]format=rgba,split[${p}layerrgb][${p}layeralpha];` +
    `[${p}layerrgb]format=gbrp[${p}top];` +
    `[${p}baseblend]format=gbrp[${p}bottom];` +
    `[${p}top][${p}bottom]blend=all_mode=${ffmpegMode},format=rgba[${p}blended];` +
    `[${p}layeralpha]alphaextract[${p}alpha];` +
    `[${p}blended][${p}alpha]alphamerge[${p}layer];` +
    `[${p}basekeep][${p}layer]overlay=${overlayPos}:enable='between(t,${startStr},${endStr})'[${outLabel}]`,
  );
}

/** Build pure FFmpeg arguments and input file mappings from an ExportPlan. */
export function buildFFmpegCommand(
  plan: ExportPlan,
  hasAudioInputNames?: Set<string>,
): FFmpegCommandSpec {
  const duration = Math.max(0.1, plan.duration);
  const durationStr = formatSeconds(duration);
  const { width, height } = plan.resolution;
  const settings = normalizeExportSettings({
    ...(plan.settings ?? {}),
    width,
    height,
  });
  const fps = settings.fps;
  const audioOnly = isAudioOnlyFormat(settings.format);

  const args: string[] = [];
  const inputs: FFmpegInputFile[] = [];
  const textPngs: FFmpegTextPng[] = [];
  const filters: string[] = [];

  // Input 0: black base canvas at target resolution and frame rate.
  if (!audioOnly) {
    args.push(
      '-f',
      'lavfi',
      '-i',
      `color=c=black:s=${width}x${height}:r=${fps}:d=${durationStr}`,
    );
  }

  // Inputs 1..V: video and image segments (Video 1 then Video 2).
  let nextFileIdx = 0;
  let nextStreamIdx = audioOnly ? 0 : 1;
  let currentVideoLabel = '0:v';
  const videoEntries: VideoInputEntry[] = [];
  const compositeItems: Array<{
    order: number;
    kind: 'video' | 'adjustment';
    label?: string;
    overlayPos?: string;
    startStr: string;
    endStr: string;
    blendMode?: string;
    adjustment?: AdjustmentSegment;
    index: number;
  }> = [];

  for (let i = 0; i < (audioOnly ? 0 : plan.videoSegments.length); i += 1) {
    const seg = plan.videoSegments[i];
    const fileName = `in.${nextFileIdx}`;
    const streamIdx = nextStreamIdx;
    nextFileIdx += 1;
    nextStreamIdx += 1;

    inputs.push({
      name: fileName,
      mediaId: seg.mediaId,
      sourceUrl: seg.sourceUrl,
      kind: seg.kind,
    });
    videoEntries.push({ name: fileName, streamIdx, segment: seg });

    const segDur = Math.max(0.01, seg.timelineEnd - seg.timelineStart);
    const segDurStr = formatSeconds(segDur);
    const startStr = formatSeconds(seg.timelineStart);
    const endStr = formatSeconds(seg.timelineEnd);
    const speed = seg.kind === 'video' ? getSafeSpeed(seg.speed) : 1;
    const sourceDurStr = formatSeconds(segDur * speed);
    const setptsExpr =
      speed !== 1
        ? `setpts=(PTS-STARTPTS)/${formatSeconds(speed)}+${startStr}/TB`
        : `setpts=PTS-STARTPTS+${startStr}/TB`;

    const transformOps = buildVideoTransformFilters(seg);
    const effectOps = [
      ...buildVideoEffectFilters(seg),
      ...buildVideoEnhancementFilters(seg.videoEffects ?? []),
    ];
    const scalePad =
      settings.aspectMode === 'fill'
        ? `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},setsar=1`
        : settings.aspectMode === 'stretch'
          ? `scale=${width}:${height},setsar=1`
          : `scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:black,setsar=1`;
    // Phase 3 crop + keyframed motion (preview parity via same keyframe math).
    const crop = seg.crop;
    const cropOp =
      crop && (crop.left > 0 || crop.right > 0 || crop.top > 0 || crop.bottom > 0)
        ? `crop=w='trunc(iw*${formatSeconds(1 - (crop.left + crop.right) / 100)}/2)*2':h='trunc(ih*${formatSeconds(1 - (crop.top + crop.bottom) / 100)}/2)*2':x='iw*${formatSeconds(crop.left / 100)}':y='ih*${formatSeconds(crop.top / 100)}'`
        : '';
    const fakeClip = { keyframes: seg.keyframes } as Clip;
    const tr = seg.transform ?? {};
    const hasMotion =
      hasKeyframes(fakeClip, 'positionX') ||
      hasKeyframes(fakeClip, 'positionY') ||
      hasKeyframes(fakeClip, 'scale') ||
      hasKeyframes(fakeClip, 'rotation') ||
      hasKeyframes(fakeClip, 'opacity') ||
      (tr.xPct ?? 0) !== 0 ||
      (tr.yPct ?? 0) !== 0 ||
      (tr.scale ?? 1) !== 1 ||
      (tr.rotationDeg ?? 0) !== 0 ||
      (tr.opacity ?? 1) !== 1;
    const kfExpr = (
      prop: 'positionX' | 'positionY' | 'scale' | 'rotation' | 'opacity',
      fallback: number,
    ) => ffmpegKeyframeExpression(prop, seg.keyframes?.[prop], seg.timelineStart, fallback);
    const scaleExpr = kfExpr('scale', tr.scale ?? 1);
    const rotationExpr = kfExpr('rotation', tr.rotationDeg ?? 0);
    const opacityExpr = kfExpr('opacity', tr.opacity ?? 1);
    const posXExpr = kfExpr('positionX', tr.xPct ?? 0);
    const posYExpr = kfExpr('positionY', tr.yPct ?? 0);
    const motionOps: string[] = [];
    if (hasMotion) {
      motionOps.push('format=rgba');
      motionOps.push(
        `scale=w='max(2,trunc(iw*(${scaleExpr})/2)*2)':h='max(2,trunc(ih*(${scaleExpr})/2)*2)':eval=frame`,
      );
      motionOps.push(
        `rotate=a='(${rotationExpr})*0.0174533':ow='ceil(abs(iw*cos((${rotationExpr})*0.0174533))+abs(ih*sin((${rotationExpr})*0.0174533)))':oh='ceil(abs(iw*sin((${rotationExpr})*0.0174533))+abs(ih*cos((${rotationExpr})*0.0174533)))':fillcolor=black@0`,
      );
    }
    const glow = Math.max(0, Math.min(1, seg.glow ?? 0));
    const rawTransitionSec = Math.max(0, Math.min(seg.transitionInSec ?? 0, segDur));
    // Floor at 10ms: formatSeconds rounds to 3 decimals, so a sub-ms
    // transition would format as 0 and divide by zero in slide/zoom exprs.
    const transitionSec =
      rawTransitionSec > 0 ? Math.min(segDur, Math.max(0.01, rawTransitionSec)) : 0;
    const transitionDurStr = formatSeconds(transitionSec);
    const alphaTail =
      transitionSec > 0 && (seg.transitionIn === 'fade' || seg.transitionIn === 'zoom')
        ? `format=rgba,fade=t=in:st=${startStr}:d=${transitionDurStr}:alpha=1`
        : '';
    const zoomScale =
      transitionSec > 0 && seg.transitionIn === 'zoom'
        ? `if(lt(t,${formatSeconds(seg.timelineStart + transitionSec)}),0.8+0.2*(t-${startStr})/${transitionDurStr},1)`
        : '';
    const zoomTail = zoomScale
      ? `scale=w='trunc(iw*(${zoomScale})/2)*2':h='trunc(ih*(${zoomScale})/2)*2':eval=frame`
      : '';
    const fadeTail = [alphaTail, zoomTail].filter(Boolean).join(',');

    const videoTail = [
      setptsExpr,
      `fps=${fps}`,
      ...transformOps,
      ...(cropOp ? [cropOp] : []),
      ...effectOps,
      scalePad,
      ...motionOps,
    ].join(',');

    const sourceChain =
      seg.kind === 'image'
        ? `[${streamIdx}:v]${videoTail}`
        : `[${streamIdx}:v]trim=start=${formatSeconds(seg.sourceIn)}:duration=${sourceDurStr},${videoTail}`;

    if (seg.kind === 'image') {
      args.push('-loop', '1', '-t', segDurStr, '-i', fileName);
    } else {
      args.push('-i', fileName);
    }

    // Opacity keyframes: scale the alpha plane per-frame via eq on the
    // extracted alpha (alpha starts at 255 here, so eq contrast=opacity
    // with brightness=0.5*(opacity-1) multiplies alpha by opacity).
    let stageChain = sourceChain;
    if (hasMotion) {
      filters.push(`${stageChain}[vpre${i}]`);
      stageChain =
        `[vpre${i}]split[ob${i}][oa${i}];` +
        `[oa${i}]alphaextract,eq=contrast='${opacityExpr}':brightness='0.5*((${opacityExpr})-1)':eval=frame[al${i}];` +
        `[ob${i}][al${i}]alphamerge`;
    }
    if (glow > 0) {
      filters.push(`${stageChain}[gbase${i}]`);
      stageChain = `[gbase${i}]split[gb${i}][gs${i}];[gs${i}]gblur=sigma=12[gg${i}];[gb${i}][gg${i}]blend=all_mode=screen:all_opacity=${formatSigned(glow)}`;
    }
    stageChain = appendAlphaCompositing(filters, stageChain, seg, width, `vc${i}`);
    filters.push(`${joinFilterChain(stageChain, fadeTail || 'null')}[v${i}]`);

    // Slide reveals the incoming clip over the previous frame/black; it is
    // not a two-sided cross-slide (documented limitation).
    const overlayPos =
      transitionSec > 0 && seg.transitionIn === 'slide'
        ? `x='max(0,main_w*(1-(t-${startStr})/${transitionDurStr}))':y=0`
        : hasMotion
          ? `x='(main_w-overlay_w)/2+(${posXExpr})*main_w/100':y='(main_h-overlay_h)/2+(${posYExpr})*main_h/100'`
          : transitionSec > 0 && seg.transitionIn === 'zoom'
            ? `x='(main_w-overlay_w)/2':y='(main_h-overlay_h)/2'`
            : '0:0';
    compositeItems.push({
      order: seg.order ?? i,
      kind: 'video',
      label: `v${i}`,
      overlayPos,
      startStr,
      endStr,
      blendMode: seg.blendMode,
      index: i,
    });
  }

  for (let aIdx = 0; aIdx < (audioOnly ? 0 : (plan.adjustmentSegments ?? []).length); aIdx += 1) {
    const adjustment = (plan.adjustmentSegments ?? [])[aIdx];
    compositeItems.push({
      order: adjustment.order,
      kind: 'adjustment',
      startStr: formatSeconds(adjustment.timelineStart),
      endStr: formatSeconds(adjustment.timelineEnd),
      blendMode: adjustment.blendMode,
      adjustment,
      index: aIdx,
    });
  }

  compositeItems.sort((a, b) => a.order - b.order);
  let compositeStep = 0;
  for (const item of compositeItems) {
    const outLabel = `comp${compositeStep}`;
    if (item.kind === 'video' && item.label && item.overlayPos) {
      compositeLayer(
        filters, currentVideoLabel, item.label, item.blendMode,
        item.overlayPos, item.startStr, item.endStr, outLabel,
      );
    } else if (item.kind === 'adjustment' && item.adjustment) {
      const adjustment = item.adjustment;
      const gradeOps = buildVideoEffectFilters(adjustment);
      const glow = Math.max(0, Math.min(1, adjustment.glow ?? 0));
      filters.push(`[${currentVideoLabel}]split[adjbase${item.index}][adjgrade${item.index}]`);
      let gradeChain = `[adjgrade${item.index}]format=rgba${gradeOps.length ? `,${gradeOps.join(',')}` : ''}`;
      if (glow > 0) {
        filters.push(`${gradeChain}[adjpre${item.index}]`);
        gradeChain = `[adjpre${item.index}]split[adjgb${item.index}][adjgs${item.index}];[adjgs${item.index}]gblur=sigma=12[adjgg${item.index}];[adjgb${item.index}][adjgg${item.index}]blend=all_mode=screen:all_opacity=${formatSigned(glow)}`;
      }
      gradeChain = appendAlphaCompositing(filters, gradeChain, adjustment, width, `adjc${item.index}`);
      const opacity = adjustment.opacity;
      if (opacity !== undefined && opacity < 1) {
        filters.push(`${joinFilterChain(gradeChain, 'null')}[adjoppre${item.index}]`);
        gradeChain = `[adjoppre${item.index}]format=rgba,colorchannelmixer=aa=${formatSeconds(Math.max(0, opacity))}`;
      }
      filters.push(`${joinFilterChain(gradeChain, 'null')}[adjlayer${item.index}]`);
      compositeLayer(
        filters, `adjbase${item.index}`, `adjlayer${item.index}`, item.blendMode,
        '0:0', item.startStr, item.endStr, outLabel,
      );
    } else {
      continue;
    }
    currentVideoLabel = outLabel;
    compositeStep += 1;
  }

  if (!audioOnly && compositeItems.length === 0) {
    filters.push('[0:v]null[vout]');
    currentVideoLabel = 'vout';
  }

  // Text overlays: loop transparent PNG inputs (txt<N>.png) after video overlays.
  const textSegments = audioOnly ? [] : (plan.textSegments ?? []);
  for (let tIdx = 0; tIdx < textSegments.length; tIdx += 1) {
    const tseg = textSegments[tIdx];
    const pngName = `txt${tIdx}.png`;
    textPngs.push({ name: pngName, index: tIdx });

    const streamIdx = nextStreamIdx;
    nextStreamIdx += 1;

    const startStr = formatSeconds(tseg.timelineStart);
    const endStr = formatSeconds(tseg.timelineEnd);
    const loopEndStr = formatSeconds(Math.max(0.01, tseg.timelineEnd));
    const segDur = Math.max(0.01, tseg.timelineEnd - tseg.timelineStart);
    const fadeIn = Math.max(0, Math.min(tseg.fadeIn, segDur));
    const fadeOut = Math.max(0, Math.min(tseg.fadeOut, Math.max(0, segDur - fadeIn)));

    args.push('-loop', '1', '-t', loopEndStr, '-i', pngName);

    const pngChain: string[] = [`[${streamIdx}:v]setpts=PTS+${startStr}/TB`, 'format=rgba'];
    if (fadeIn > 0) {
      pngChain.push(`fade=t=in:st=${startStr}:d=${formatSeconds(fadeIn)}:alpha=1`);
    }
    if (fadeOut > 0) {
      const fadeOutStart = Math.max(tseg.timelineStart, tseg.timelineEnd - fadeOut);
      pngChain.push(
        `fade=t=out:st=${formatSeconds(fadeOutStart)}:d=${formatSeconds(fadeOut)}:alpha=1`,
      );
    }
    filters.push(`${pngChain.join(',')}[txt${tIdx}]`);

    const outLabel = `tout${tIdx}`;
    filters.push(
      `[${currentVideoLabel}][txt${tIdx}]overlay=0:0:enable='between(t,${startStr},${endStr})'[${outLabel}]`,
    );
    currentVideoLabel = outLabel;
  }

  // Audio segments: reuse video input for embedded audio or register standalone audio input.
  const audioParts: Array<{ label: string; role: 'voice' | 'music' | 'none' }> = [];

  for (const aseg of settings.format === 'gif' ? [] : plan.audioSegments) {
    let inputName: string;
    let streamIdx: number;
    let isStandalone = false;

    if (aseg.fromVideoClipId !== undefined && !audioOnly) {
      const matched = findMatchingVideoEntry(
        videoEntries,
        aseg.mediaId,
        aseg.timelineStart,
        aseg.timelineEnd,
        aseg.sourceIn,
      );
      if (!matched) continue;
      inputName = matched.name;
      streamIdx = matched.streamIdx;
    } else {
      isStandalone = true;
      inputName = `in.${nextFileIdx}`;
      nextFileIdx += 1;
      inputs.push({
        name: inputName,
        mediaId: aseg.mediaId,
        sourceUrl: aseg.sourceUrl,
        kind: 'audio',
      });
      streamIdx = nextStreamIdx;
    }

    const isAudioCapable = hasAudioInputNames === undefined || hasAudioInputNames.has(inputName);
    if (!isAudioCapable) {
      continue;
    }

    if (isStandalone) {
      nextStreamIdx += 1;
      args.push('-i', inputName);
    }

    const segDur = Math.max(0.01, aseg.timelineEnd - aseg.timelineStart);
    const audioSpeed = getSafeSpeed(aseg.speed);
    const sourceDur = segDur * audioSpeed;
    const delayMs = Math.max(0, Math.round(aseg.timelineStart * 1000));
    const audioOps = buildAudioTransformFilters(aseg, segDur).join(',');
    const effectOps = buildAudioEffectFilters(aseg.audioEffects ?? []).join(',');
    const trackOps = buildTrackAudioFilters(aseg, segDur).join(',');
    const label = `a${audioParts.length}`;
    filters.push(
      `[${streamIdx}:a]atrim=start=${formatSeconds(aseg.sourceIn)}:duration=${formatSeconds(sourceDur)},asetpts=PTS-STARTPTS,${audioOps}${effectOps ? ',' + effectOps : ''},${trackOps},adelay=${delayMs}|${delayMs},apad=whole_dur=${durationStr},atrim=0:${durationStr},asetpts=PTS-STARTPTS[${label}]`,
    );
    audioParts.push({ label, role: normalizeTrackAudioMix(aseg.trackMix).role });
  }

  const master = normalizeMasterAudio(plan.audioMaster);
  const masterOps = buildMasterAudioFilters(master).join(',');
  if (audioParts.length > 0) {
    const voiceParts = audioParts.filter((part) => part.role === 'voice');
    const musicParts = audioParts.filter((part) => part.role === 'music');
    const otherParts = audioParts.filter((part) => part.role === 'none');
    const finalLabels: string[] = [];

    if (master.ducking.enabled && voiceParts.length > 0 && musicParts.length > 0) {
      filters.push(
        `${voiceParts.map((part) => `[${part.label}]`).join('')}amix=inputs=${voiceParts.length}:duration=longest:normalize=0,apad=whole_dur=${durationStr},atrim=0:${durationStr}[voicebus]`,
      );
      const splitLabels = ['[voiceout]', ...musicParts.map((_, i) => `[voiceside${i}]`)];
      filters.push(`[voicebus]asplit=${splitLabels.length}${splitLabels.join('')}`);
      finalLabels.push('[voiceout]');
      const ratio = Math.min(20, Math.max(1, 1 + master.ducking.amountDb * 0.75));
      const threshold = Math.max(0.000976563, dbToLinear(master.ducking.thresholdDb));
      musicParts.forEach((part, i) => {
        const duckedLabel = `ducked${i}`;
        filters.push(
          `[${part.label}][voiceside${i}]sidechaincompress=threshold=${formatSeconds(threshold)}:ratio=${formatSeconds(ratio)}:attack=${formatSeconds(master.ducking.attackMs)}:release=${formatSeconds(master.ducking.releaseMs)}:makeup=1:knee=1:detection=peak[${duckedLabel}]`,
        );
        finalLabels.push(`[${duckedLabel}]`);
      });
    } else {
      finalLabels.push(...voiceParts.map((part) => `[${part.label}]`));
      finalLabels.push(...musicParts.map((part) => `[${part.label}]`));
    }
    finalLabels.push(...otherParts.map((part) => `[${part.label}]`));
    filters.push(
      `${finalLabels.join('')}amix=inputs=${finalLabels.length}:duration=longest:normalize=0${masterOps ? ',' + masterOps : ''},apad,atrim=0:${durationStr}[aout]`,
    );
  } else if (settings.format !== 'gif') {
    const silentStreamIdx = nextStreamIdx;
    args.push('-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000');
    filters.push(`[${silentStreamIdx}:a]atrim=0:${durationStr},asetpts=PTS-STARTPTS[aout]`);
  }

  const outputName = `out.${exportExtension(settings.format)}`;

  if (settings.format === 'gif') {
    filters.push(
      `[${currentVideoLabel}]fps=${fps},split[gifbase][gifpal];[gifpal]palettegen=stats_mode=diff[palette];[gifbase][palette]paletteuse=dither=bayer:bayer_scale=5[gifout]`,
    );
    currentVideoLabel = 'gifout';
  }

  args.push('-filter_complex', filters.join(';'));
  if (!audioOnly) {
    args.push('-map', `[${currentVideoLabel}]`);
  }
  if (settings.format !== 'gif') {
    args.push('-map', '[aout]');
  }
  args.push('-t', durationStr);

  if (settings.format === 'mp4') {
    args.push(
      '-c:v', 'libx264', '-preset', 'veryfast',
      '-b:v', `${settings.videoBitrateKbps}k`,
      '-maxrate', `${Math.round(settings.videoBitrateKbps * 1.5)}k`,
      '-bufsize', `${settings.videoBitrateKbps * 2}k`,
      '-pix_fmt', 'yuv420p', '-r', String(fps),
      '-c:a', 'aac', '-b:a', `${settings.audioBitrateKbps}k`,
      '-movflags', '+faststart',
    );
  } else if (settings.format === 'webm') {
    args.push(
      '-c:v', 'libvpx', '-b:v', `${settings.videoBitrateKbps}k`,
      '-deadline', 'realtime', '-cpu-used', '8',
      '-pix_fmt', 'yuv420p', '-r', String(fps),
      '-c:a', 'libvorbis', '-b:a', `${settings.audioBitrateKbps}k`,
    );
  } else if (settings.format === 'gif') {
    args.push('-loop', '0');
  } else if (settings.format === 'mp3') {
    args.push('-vn', '-c:a', 'libmp3lame', '-b:a', `${settings.audioBitrateKbps}k`);
  } else {
    args.push('-vn', '-c:a', 'pcm_s16le');
  }
  args.push(outputName);

  return {
    args,
    inputs,
    textPngs,
    outputName,
  };
}
