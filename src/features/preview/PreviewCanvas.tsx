import { useEffect, useRef, useState } from 'react';
import { withClipDefaults, withSpeedDefault, withTextDefaults } from '../../engine/clipDefaults.ts';
import { clipEnd, clipTimelineDuration, timelineEnd } from '../../engine/clipOps.ts';
import { frameEffectsFor } from '../../engine/effects.ts';
import { fontById } from '../../engine/fonts.ts';
import { motionAt } from '../../engine/keyframes.ts';
import { effectiveVolume } from '../../engine/playbackGain.ts';
import { resolvePreviewSource } from '../../engine/previewMapping.ts';
import { renderFrame, type FrameTransform } from '../../engine/renderFrame.ts';
import { drawTextLayer } from '../../engine/textLayer.ts';
import { activeTextClips, textBox, textOpacity } from '../../engine/textOverlay.ts';
import type { Clip, ClipId, Track } from '../../engine/types.ts';
import { isFontLoaded, loadFont } from '../../lib/fontLoader.ts';
import { useEditorStore } from '../../store/editorStore.ts';
import { useTimelineClock } from './useTimelineClock.ts';

const CANVAS_WIDTH = 640;
const CANVAS_HEIGHT = 360;
const SYNC_THRESHOLD_SEC = 0.05;

function seekMediaElement(el: HTMLMediaElement | null, targetTime: number): void {
  if (!el) return;
  if (Math.abs(el.currentTime - targetTime) > SYNC_THRESHOLD_SEC) {
    el.currentTime = targetTime;
  }
}

function applyMediaGain(el: HTMLMediaElement | null, gain: number): void {
  if (!el) return;
  // HTMLMediaElement.volume supports [0, 1]; preview clamps gains > 100% to 1 (export allows up to 200%).
  const clamped = Number.isFinite(gain) ? Math.min(1, Math.max(0, gain)) : 1;
  el.volume = clamped;
  el.muted = clamped === 0;
}

function applyMediaPlaybackRate(el: HTMLMediaElement | null, rate: number): void {
  if (!el) return;
  el.playbackRate = Number.isFinite(rate) && rate > 0 ? rate : 1;
}

function drawTextOverlays(
  ctx: CanvasRenderingContext2D,
  clips: Record<ClipId, Clip>,
  tracks: Track[],
  playhead: number,
  width: number,
  height: number,
): void {
  const activeTexts = activeTextClips(clips, tracks, playhead);
  for (const clip of activeTexts) {
    const alpha = textOpacity(clip, playhead);
    if (alpha <= 0) continue;
    const defaults = withTextDefaults(clip);
    const entry = fontById(defaults.fontId);
    const family = isFontLoaded(entry.id) ? entry.family : 'sans-serif';
    const box = textBox(clip, width, height);
    ctx.save();
    ctx.globalAlpha = alpha;
    drawTextLayer(ctx, {
      text: defaults.text,
      family,
      fontPx: box.fontPx,
      color: defaults.color,
      x: box.x,
      y: box.y,
    });
    ctx.restore();
  }
}

function drawCenteredCanvasText(canvas: HTMLCanvasElement | null, text: string): void {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  ctx.fillStyle = '#ffffff';
  ctx.font = '16px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2);
}

export function PreviewCanvas() {
  const selectedMediaId = useEditorStore((s) => s.selectedMediaId);
  const media = useEditorStore((s) => s.media);
  const tracks = useEditorStore((s) => s.tracks);
  const clips = useEditorStore((s) => s.clips);
  const playhead = useEditorStore((s) => s.playhead);
  const isPlaying = useEditorStore((s) => s.isPlaying);
  const luts = useEditorStore((s) => s.luts);
  const colorBypass = useEditorStore((s) => s.colorBypass);
  const setPlayhead = useEditorStore((s) => s.setPlayhead);
  const setIsPlaying = useEditorStore((s) => s.setIsPlaying);

  const hasClips = Object.keys(clips).length > 0;
  const previewSource = hasClips ? resolvePreviewSource({ tracks, clips, media }, playhead) : null;
  const activeClip = previewSource ? clips[previewSource.clipId] : undefined;
  const asset = hasClips
    ? previewSource
      ? media[previewSource.mediaId]
      : undefined
    : selectedMediaId
      ? media[selectedMediaId]
      : undefined;
  const visualKind = previewSource ? previewSource.kind : asset?.kind;
  const targetSourceTime = previewSource ? previewSource.sourceTime : playhead;

  // Clock ownership: video element drives playhead when a video clip or single video is active;
  // useTimelineClock drives playhead for audio-only timelines, image clips, or gaps.
  const isVideoDrivingClock = visualKind === 'video' && asset !== undefined;
  useTimelineClock(isVideoDrivingClock);

  const [fontTick, setFontTick] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);

  // Ensure fonts for active text clips are loaded before drawing; redraw when loading finishes.
  useEffect(() => {
    const activeTexts = activeTextClips(clips, tracks, playhead);
    let cancelled = false;
    for (const clip of activeTexts) {
      const entry = fontById(withTextDefaults(clip).fontId);
      if (isFontLoaded(entry.id)) continue;
      void loadFont(entry)
        .then(() => {
          if (!cancelled) {
            setFontTick((n) => n + 1);
          }
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [clips, tracks, playhead]);

  // Draw black placeholder (with any active text overlays) when no video/image is at playhead, or for audio.
  useEffect(() => {
    if (hasClips && !previewSource) {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      const activeTexts = activeTextClips(clips, tracks, playhead);
      if (ctx && activeTexts.length > 0) {
        ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
        drawTextOverlays(ctx, clips, tracks, playhead, CANVAS_WIDTH, CANVAS_HEIGHT);
        return;
      }
      drawCenteredCanvasText(canvas, 'No clip at playhead');
      return;
    }
    if (asset?.kind === 'audio') {
      drawCenteredCanvasText(canvasRef.current, `Audio: ${asset.name}`);
    }
  }, [
    hasClips,
    previewSource,
    clips,
    tracks,
    playhead,
    fontTick,
    asset?.id,
    asset?.kind,
    asset?.name,
  ]);

  // Draw image frame when an image asset or image clip is active, loaded, or transformed.
  useEffect(() => {
    if (visualKind !== 'image' || !asset) return;
    const img = imageRef.current;
    const canvas = canvasRef.current;
    if (!img || !canvas) return;

    const defaults = activeClip ? withClipDefaults(activeClip) : null;
    const motion = activeClip
      ? motionAt(activeClip, Math.max(0, playhead - activeClip.startOnTimeline))
      : null;
    const transform: FrameTransform | undefined = defaults
      ? {
          rotation: defaults.rotation,
          flipH: defaults.flipH,
          flipV: defaults.flipV,
          offsetXPct: motion?.positionX,
          offsetYPct: motion?.positionY,
          scale: motion?.scale,
          rotationDeg: motion?.rotation,
          opacity: motion?.opacity,
          crop: activeClip?.crop,
        }
      : undefined;

    const draw = () => {
      const ctx = canvas.getContext('2d');
      if (!ctx || !img.complete || img.naturalWidth === 0) return;
      const state = useEditorStore.getState();
      const liveClip = activeClip ? state.clips[activeClip.id] : undefined;
      const effects = liveClip
        ? frameEffectsFor(liveClip, state.playhead, CANVAS_WIDTH, CANVAS_HEIGHT, { lut: liveClip.colorGrade?.lutId ? state.luts[liveClip.colorGrade.lutId] : undefined, bypassColor: state.colorBypass })
        : undefined;
      renderFrame(ctx, img, CANVAS_WIDTH, CANVAS_HEIGHT, transform, effects);
      drawTextOverlays(ctx, state.clips, state.tracks, state.playhead, CANVAS_WIDTH, CANVAS_HEIGHT);
    };

    draw();
    img.addEventListener('load', draw);
    return () => {
      img.removeEventListener('load', draw);
    };
  }, [
    visualKind,
    asset,
    activeClip,
    activeClip?.rotation,
    activeClip?.flipH,
    activeClip?.flipV,
    previewSource?.clipId,
    clips,
    tracks,
    playhead,
    fontTick,
    hasClips,
    luts,
    colorBypass,
  ]);

  // Video render loop and playback/playhead/volume synchronization.
  useEffect(() => {
    if (asset?.kind !== 'video') return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    let rafId = 0;
    let active = true;

    const drawCurrentVideoFrame = () => {
      const ctx = canvas.getContext('2d');
      if (!ctx || video.readyState < 2) return;
      const state = useEditorStore.getState();
      const liveClip = activeClip ? state.clips[activeClip.id] : undefined;
      const defaults = liveClip ? withClipDefaults(liveClip) : null;
      const motion = liveClip
        ? motionAt(liveClip, Math.max(0, state.playhead - liveClip.startOnTimeline))
        : null;
      const transform: FrameTransform | undefined = defaults
        ? {
            rotation: defaults.rotation,
            flipH: defaults.flipH,
            flipV: defaults.flipV,
            offsetXPct: motion?.positionX,
            offsetYPct: motion?.positionY,
            scale: motion?.scale,
            rotationDeg: motion?.rotation,
            opacity: motion?.opacity,
            crop: liveClip?.crop,
          }
        : undefined;
      const effects = liveClip
        ? frameEffectsFor(liveClip, state.playhead, CANVAS_WIDTH, CANVAS_HEIGHT, { lut: liveClip.colorGrade?.lutId ? state.luts[liveClip.colorGrade.lutId] : undefined, bypassColor: state.colorBypass })
        : undefined;
      renderFrame(ctx, video, CANVAS_WIDTH, CANVAS_HEIGHT, transform, effects);
      drawTextOverlays(ctx, state.clips, state.tracks, state.playhead, CANVAS_WIDTH, CANVAS_HEIGHT);
    };

    const updateVideoGainAndRate = () => {
      const state = useEditorStore.getState();
      const liveClip = activeClip ? state.clips[activeClip.id] : undefined;
      if (!liveClip) {
        applyMediaGain(video, 1);
        applyMediaPlaybackRate(video, 1);
        return;
      }
      applyMediaPlaybackRate(video, withSpeedDefault(liveClip).speed);
      const liveTrack = state.tracks.find((t) => t.id === liveClip.trackId);
      if (!liveTrack) {
        applyMediaGain(video, 1);
        return;
      }
      const localTime = Math.max(0, state.playhead - liveClip.startOnTimeline);
      const gain = effectiveVolume(liveClip, liveTrack, localTime, clipTimelineDuration(liveClip));
      applyMediaGain(video, gain);
    };

    const tick = () => {
      if (!active) return;
      updateVideoGainAndRate();
      drawCurrentVideoFrame();
      if (!video.paused && !video.ended) {
        const state = useEditorStore.getState();
        const currentClip = activeClip ? state.clips[activeClip.id] : undefined;
        if (currentClip) {
          const speed = withSpeedDefault(currentClip).speed;
          const nextPlayhead =
            currentClip.startOnTimeline + (video.currentTime - currentClip.inPoint) / speed;
          const endOfClip = clipEnd(currentClip);
          const maxTimeline = timelineEnd(Object.values(state.clips));
          if (video.currentTime >= currentClip.outPoint || nextPlayhead >= endOfClip) {
            if (typeof video.pause === 'function') {
              video.pause();
            }
            if (endOfClip >= maxTimeline) {
              setPlayhead(endOfClip);
              setIsPlaying(false);
            } else {
              setPlayhead(endOfClip);
            }
          } else if (Math.abs(nextPlayhead - state.playhead) > SYNC_THRESHOLD_SEC) {
            setPlayhead(nextPlayhead);
          }
        } else if (Math.abs(video.currentTime - state.playhead) > SYNC_THRESHOLD_SEC) {
          setPlayhead(video.currentTime);
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    const handleLoadedOrSeeked = () => {
      updateVideoGainAndRate();
      drawCurrentVideoFrame();
    };
    const handleEnded = () => {
      setIsPlaying(false);
    };

    video.addEventListener('loadeddata', handleLoadedOrSeeked);
    video.addEventListener('seeked', handleLoadedOrSeeked);
    video.addEventListener('ended', handleEnded);
    rafId = requestAnimationFrame(tick);

    return () => {
      active = false;
      cancelAnimationFrame(rafId);
      video.removeEventListener('loadeddata', handleLoadedOrSeeked);
      video.removeEventListener('seeked', handleLoadedOrSeeked);
      video.removeEventListener('ended', handleEnded);
      applyMediaPlaybackRate(video, 1);
      if (typeof video.pause === 'function') {
        video.pause();
      }
    };
  }, [asset?.id, asset?.kind, asset?.url, activeClip, setIsPlaying, setPlayhead]);

  // Sync play/pause state to active video or single-media audio element.
  useEffect(() => {
    const el =
      asset?.kind === 'video'
        ? videoRef.current
        : !hasClips && asset?.kind === 'audio'
          ? audioRef.current
          : null;
    if (!el) return;

    if (isPlaying) {
      if (typeof el.play === 'function') {
        void Promise.resolve(el.play()).catch(() => {});
      }
    } else if (typeof el.pause === 'function') {
      el.pause();
    }
  }, [hasClips, asset?.id, asset?.kind, isPlaying]);

  // Sync user playhead seeks to active video or single-media audio element.
  useEffect(() => {
    if (asset?.kind === 'video') {
      seekMediaElement(videoRef.current, targetSourceTime);
    } else if (!hasClips && asset?.kind === 'audio') {
      seekMediaElement(audioRef.current, targetSourceTime);
    }
  }, [hasClips, asset?.id, asset?.kind, targetSourceTime]);

  // Keep store playhead updated during audio playback in single-media mode.
  useEffect(() => {
    if (hasClips || asset?.kind !== 'audio') return;
    const audio = audioRef.current;
    if (!audio) return;

    const handleTimeUpdate = () => {
      const currentStorePlayhead = useEditorStore.getState().playhead;
      if (Math.abs(audio.currentTime - currentStorePlayhead) > SYNC_THRESHOLD_SEC) {
        setPlayhead(audio.currentTime);
      }
    };
    const handleEnded = () => {
      setIsPlaying(false);
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('ended', handleEnded);
    return () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('ended', handleEnded);
      if (typeof audio.pause === 'function') {
        audio.pause();
      }
    };
  }, [hasClips, asset?.id, asset?.kind, setIsPlaying, setPlayhead]);

  if (!hasClips && !asset) {
    return <p className="cf-muted">Select media to preview</p>;
  }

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
      {asset?.kind === 'video' && (
        <video
          ref={videoRef}
          key={asset.id}
          src={asset.url}
          preload="auto"
          muted={hasClips}
          playsInline
          hidden
        />
      )}
      {asset?.kind === 'image' && (
        <img ref={imageRef} key={asset.id} src={asset.url} alt={asset.name} hidden />
      )}
      {!hasClips && asset?.kind === 'audio' && (
        <audio ref={audioRef} key={asset.id} className="cf-audio-player" src={asset.url} controls />
      )}
    </div>
  );
}
