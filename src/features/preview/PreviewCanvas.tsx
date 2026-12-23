import { useEffect, useRef, useState } from 'react';
import { withClipDefaults, withTextDefaults } from '../../engine/clipDefaults.ts';
import { frameEffectsFor, type FrameEffects } from '../../engine/effects.ts';
import { fontById } from '../../engine/fonts.ts';
import { motionAt } from '../../engine/keyframes.ts';
import { resolvePreviewLayers, type PreviewLayer } from '../../engine/previewMapping.ts';
import { renderAdjustmentLayer, renderFrame, type FrameTransform } from '../../engine/renderFrame.ts';
import { drawTextLayer } from '../../engine/textLayer.ts';
import { activeTextClips, textBox, textOpacity } from '../../engine/textOverlay.ts';
import type { Clip, ClipId, Track } from '../../engine/types.ts';
import { isFontLoaded, loadFont } from '../../lib/fontLoader.ts';
import { useEditorStore } from '../../store/editorStore.ts';
import { useTimelineClock } from './useTimelineClock.ts';

const CANVAS_WIDTH = 640;
const CANVAS_HEIGHT = 360;
const SYNC_THRESHOLD_SEC = 0.08;

function seekElement(el: HTMLMediaElement, time: number): void {
  if (Math.abs(el.currentTime - time) > SYNC_THRESHOLD_SEC) {
    try { el.currentTime = time; } catch { /* metadata pending */ }
  }
}

function drawTextOverlays(
  ctx: CanvasRenderingContext2D,
  clips: Record<ClipId, Clip>,
  tracks: Track[],
  playhead: number,
  width: number,
  height: number,
): void {
  for (const clip of activeTextClips(clips, tracks, playhead)) {
    const alpha = textOpacity(clip, playhead);
    if (alpha <= 0) continue;
    const defaults = withTextDefaults(clip);
    const entry = fontById(defaults.fontId);
    const family = isFontLoaded(entry.id) ? entry.family : 'sans-serif';
    const box = textBox(clip, width, height);
    ctx.save();
    ctx.globalAlpha = alpha;
    drawTextLayer(ctx, { text: defaults.text, family, fontPx: box.fontPx, color: defaults.color, x: box.x, y: box.y });
    ctx.restore();
  }
}

function effectiveClip(layer: PreviewLayer): Clip {
  return { ...layer.clip, startOnTimeline: layer.timelineStart };
}

function layerEffects(layer: PreviewLayer, playhead: number): FrameEffects {
  const state = useEditorStore.getState();
  const clip = effectiveClip(layer);
  const effects = frameEffectsFor(clip, playhead, CANVAS_WIDTH, CANVAS_HEIGHT, {
    lut: clip.colorGrade?.lutId ? state.luts[clip.colorGrade.lutId] : undefined,
    bypassColor: state.colorBypass,
  });
  const parent = layer.parentClip;
  if (parent) {
    if (!effects.chromaKey?.enabled && parent.chromaKey?.enabled) effects.chromaKey = parent.chromaKey;
    if (!effects.mask?.enabled && parent.mask?.enabled) effects.mask = parent.mask;
    if ((!effects.blendMode || effects.blendMode === 'normal') && parent.blendMode) {
      effects.blendMode = parent.blendMode;
    }
  }
  return effects;
}

function layerTransform(layer: PreviewLayer, playhead: number): FrameTransform {
  const clip = effectiveClip(layer);
  const defaults = withClipDefaults(clip);
  const motion = motionAt(clip, Math.max(0, playhead - layer.timelineStart));
  const parent = layer.parentClip;
  const parentMotion = parent
    ? motionAt(parent, Math.max(0, playhead - parent.startOnTimeline))
    : null;
  return {
    rotation: defaults.rotation,
    flipH: defaults.flipH,
    flipV: defaults.flipV,
    offsetXPct: motion.positionX + (parentMotion?.positionX ?? 0),
    offsetYPct: motion.positionY + (parentMotion?.positionY ?? 0),
    scale: motion.scale * (parentMotion?.scale ?? 1),
    rotationDeg: motion.rotation + (parentMotion?.rotation ?? 0),
    opacity: motion.opacity * (parentMotion?.opacity ?? 1),
    crop: clip.crop,
  };
}

export function PreviewCanvas() {
  const selectedMediaId = useEditorStore((s) => s.selectedMediaId);
  const media = useEditorStore((s) => s.media);
  const tracks = useEditorStore((s) => s.tracks);
  const clips = useEditorStore((s) => s.clips);
  const playhead = useEditorStore((s) => s.playhead);
  const isPlaying = useEditorStore((s) => s.isPlaying);
  const setPlayhead = useEditorStore((s) => s.setPlayhead);
  const setIsPlaying = useEditorStore((s) => s.setIsPlaying);

  const hasClips = Object.keys(clips).length > 0;
  const layers = hasClips ? resolvePreviewLayers({ tracks, clips, media }, playhead) : [];
  const singleAsset = !hasClips && selectedMediaId ? media[selectedMediaId] : undefined;
  const singleId = singleAsset?.id;
  const singleKind = singleAsset?.kind;
  const singleName = singleAsset?.name;

  // Timeline clock drives multi-layer compositing; each video element is
  // synced to its own source time. Single-media preview keeps element time.
  useTimelineClock(!hasClips && singleKind === 'video');

  const [fontTick, setFontTick] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const elementRefs = useRef(new Map<string, HTMLVideoElement | HTMLImageElement>());
  const singleVideoRef = useRef<HTMLVideoElement>(null);
  const singleImageRef = useRef<HTMLImageElement>(null);
  const singleAudioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    let cancelled = false;
    for (const clip of activeTextClips(clips, tracks, playhead)) {
      const entry = fontById(withTextDefaults(clip).fontId);
      if (isFontLoaded(entry.id)) continue;
      void loadFont(entry).then(() => { if (!cancelled) setFontTick((n) => n + 1); }).catch(() => {});
    }
    return () => { cancelled = true; };
  }, [clips, tracks, playhead]);

  // Sync layer video elements.
  useEffect(() => {
    for (const layer of layers) {
      if (layer.kind !== 'video') continue;
      const el = elementRefs.current.get(layer.key);
      if (!(el instanceof HTMLVideoElement)) continue;
      el.muted = true; // AudioTrackPlayer owns timeline audio.
      el.playbackRate = layer.speed;
      if (Math.abs(el.currentTime - layer.sourceTime) > SYNC_THRESHOLD_SEC) {
        try { el.currentTime = layer.sourceTime; } catch { /* metadata pending */ }
      }
      if (isPlaying) void el.play().catch(() => {});
      else el.pause();
    }
    // layers identity changes each render; key/source fields are the sync inputs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layers.map((l) => `${l.key}:${l.sourceTime.toFixed(2)}:${l.speed}`).join('|'), isPlaying]);

  // Compositing render loop.
  useEffect(() => {
    let rafId = 0;
    let active = true;
    const draw = () => {
      if (!active) return;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (ctx) {
        const state = useEditorStore.getState();
        ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

        if (Object.keys(state.clips).length > 0) {
          const liveLayers = resolvePreviewLayers(state, state.playhead);
          if (liveLayers.length === 0 && activeTextClips(state.clips, state.tracks, state.playhead).length === 0) {
            ctx.fillStyle = '#ffffff';
            ctx.font = '16px system-ui, -apple-system, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('No clip at playhead', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2);
          }
          for (const layer of liveLayers) {
            const effects = layerEffects(layer, state.playhead);
            if (layer.kind === 'adjustment') {
              renderAdjustmentLayer(ctx, CANVAS_WIDTH, CANVAS_HEIGHT, effects);
              continue;
            }
            const el = elementRefs.current.get(layer.key);
            if (!el) continue;
            if (el instanceof HTMLVideoElement && el.readyState < 2) continue;
            if (el instanceof HTMLImageElement && (!el.complete || el.naturalWidth === 0)) continue;
            renderFrame(
              ctx, el, CANVAS_WIDTH, CANVAS_HEIGHT,
              layerTransform(layer, state.playhead), effects, { clear: false },
            );
          }
          drawTextOverlays(ctx, state.clips, state.tracks, state.playhead, CANVAS_WIDTH, CANVAS_HEIGHT);
        } else if (singleKind === 'video' && singleVideoRef.current && singleVideoRef.current.readyState >= 2) {
          renderFrame(ctx, singleVideoRef.current, CANVAS_WIDTH, CANVAS_HEIGHT);
        } else if (singleKind === 'image' && singleImageRef.current?.complete && singleImageRef.current) {
          renderFrame(ctx, singleImageRef.current, CANVAS_WIDTH, CANVAS_HEIGHT);
        } else if (singleKind === 'audio') {
          ctx.fillStyle = '#ffffff';
          ctx.font = '16px system-ui, -apple-system, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`Audio: ${singleName ?? ''}`, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2);
        }
      }
      rafId = requestAnimationFrame(draw);
    };
    rafId = requestAnimationFrame(draw);
    return () => { active = false; cancelAnimationFrame(rafId); };
  }, [singleId, singleKind, singleName, fontTick]);

  // Single-media playback sync.
  useEffect(() => {
    const el: HTMLMediaElement | null = singleKind === 'video' ? singleVideoRef.current
      : singleKind === 'audio' ? singleAudioRef.current : null;
    if (!el) return;
    seekElement(el, playhead);
    if (isPlaying) void el.play().catch(() => {});
    else el.pause();
  }, [singleId, singleKind, playhead, isPlaying]);

  useEffect(() => {
    if (hasClips || !singleId || singleKind === 'image') return;
    const el: HTMLMediaElement | null = singleKind === 'video' ? singleVideoRef.current : singleAudioRef.current;
    if (!el) return;
    const onTime = () => {
      if (Math.abs(el.currentTime - useEditorStore.getState().playhead) > SYNC_THRESHOLD_SEC) {
        setPlayhead(el.currentTime);
      }
    };
    const onEnded = () => setIsPlaying(false);
    el.addEventListener('timeupdate', onTime);
    el.addEventListener('ended', onEnded);
    return () => {
      el.removeEventListener('timeupdate', onTime);
      el.removeEventListener('ended', onEnded);
    };
  }, [hasClips, singleId, singleKind, setPlayhead, setIsPlaying]);

  if (!hasClips && !singleAsset) return <p className="cf-muted">Select media to preview</p>;

  return (
    <div className="cf-preview-stage">
      <canvas
        ref={canvasRef}
        id="cf-program-canvas"
        data-testid="program-canvas"
        className="cf-preview-canvas"
        width={CANVAS_WIDTH}
        height={CANVAS_HEIGHT}
      />
      {layers.map((layer) => {
        if (!layer.mediaId) return null;
        const asset = media[layer.mediaId];
        if (!asset) return null;
        const setRef = (el: HTMLVideoElement | HTMLImageElement | null) => {
          if (el) elementRefs.current.set(layer.key, el);
          else elementRefs.current.delete(layer.key);
        };
        return layer.kind === 'video' ? (
          <video key={layer.key} ref={setRef} src={asset.url} preload="auto" muted playsInline hidden />
        ) : (
          <img key={layer.key} ref={setRef} src={asset.url} alt={asset.name} hidden />
        );
      })}
      {singleAsset?.kind === 'video' && (
        <video ref={singleVideoRef} key={singleAsset.id} src={singleAsset.url} preload="auto" playsInline hidden />
      )}
      {singleAsset?.kind === 'image' && (
        <img ref={singleImageRef} key={singleAsset.id} src={singleAsset.url} alt={singleAsset.name} hidden />
      )}
      {singleAsset?.kind === 'audio' && (
        <audio ref={singleAudioRef} key={singleAsset.id} className="cf-audio-player" src={singleAsset.url} controls />
      )}
    </div>
  );
}
