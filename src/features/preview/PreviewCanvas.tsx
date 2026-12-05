import { useEffect, useRef } from 'react';
import { renderFrame } from '../../engine/renderFrame.ts';
import { useEditorStore } from '../../store/editorStore.ts';

const CANVAS_WIDTH = 640;
const CANVAS_HEIGHT = 360;
const SYNC_THRESHOLD_SEC = 0.05;

function seekMediaElement(el: HTMLMediaElement | null, targetTime: number): void {
  if (!el) return;
  if (Math.abs(el.currentTime - targetTime) > SYNC_THRESHOLD_SEC) {
    el.currentTime = targetTime;
  }
}

function drawAudioPlaceholder(canvas: HTMLCanvasElement | null, name: string): void {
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
  ctx.fillText(`Audio: ${name}`, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2);
}

export function PreviewCanvas() {
  const selectedMediaId = useEditorStore((s) => s.selectedMediaId);
  const media = useEditorStore((s) => s.media);
  const playhead = useEditorStore((s) => s.playhead);
  const isPlaying = useEditorStore((s) => s.isPlaying);
  const setPlayhead = useEditorStore((s) => s.setPlayhead);
  const setIsPlaying = useEditorStore((s) => s.setIsPlaying);

  const asset = selectedMediaId ? media[selectedMediaId] : undefined;

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);

  // Draw audio canvas label when an audio asset is selected.
  useEffect(() => {
    if (asset?.kind === 'audio') {
      drawAudioPlaceholder(canvasRef.current, asset.name);
    }
  }, [asset?.id, asset?.kind, asset?.name]);

  // Draw image frame when an image asset is selected or loaded.
  useEffect(() => {
    if (asset?.kind !== 'image') return;
    const img = imageRef.current;
    const canvas = canvasRef.current;
    if (!img || !canvas) return;

    const draw = () => {
      const ctx = canvas.getContext('2d');
      if (!ctx || !img.complete || img.naturalWidth === 0) return;
      renderFrame(ctx, img, CANVAS_WIDTH, CANVAS_HEIGHT);
    };

    draw();
    img.addEventListener('load', draw);
    return () => {
      img.removeEventListener('load', draw);
    };
  }, [asset?.id, asset?.kind, asset?.url]);

  // Video render loop and playback/playhead synchronization.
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
      renderFrame(ctx, video, CANVAS_WIDTH, CANVAS_HEIGHT);
    };

    const tick = () => {
      if (!active) return;
      drawCurrentVideoFrame();
      if (!video.paused && !video.ended) {
        const currentStorePlayhead = useEditorStore.getState().playhead;
        if (Math.abs(video.currentTime - currentStorePlayhead) > SYNC_THRESHOLD_SEC) {
          setPlayhead(video.currentTime);
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    const handleLoadedOrSeeked = () => {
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
      if (typeof video.pause === 'function') {
        video.pause();
      }
    };
  }, [asset?.id, asset?.kind, asset?.url, setIsPlaying, setPlayhead]);

  // Sync play/pause state to active video or audio element.
  useEffect(() => {
    const el =
      asset?.kind === 'video'
        ? videoRef.current
        : asset?.kind === 'audio'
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
  }, [asset?.id, asset?.kind, isPlaying]);

  // Sync user playhead seeks to active video or audio element.
  useEffect(() => {
    if (asset?.kind === 'video') {
      seekMediaElement(videoRef.current, playhead);
    } else if (asset?.kind === 'audio') {
      seekMediaElement(audioRef.current, playhead);
    }
  }, [asset?.id, asset?.kind, playhead]);

  // Keep store playhead updated during audio playback.
  useEffect(() => {
    if (asset?.kind !== 'audio') return;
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
  }, [asset?.id, asset?.kind, setIsPlaying, setPlayhead]);

  if (!asset) {
    return <p className="cf-muted">Select media to preview</p>;
  }

  return (
    <div className="cf-preview-stage">
      <canvas
        ref={canvasRef}
        className="cf-preview-canvas"
        width={CANVAS_WIDTH}
        height={CANVAS_HEIGHT}
      />
      {asset.kind === 'video' && (
        <video
          ref={videoRef}
          key={asset.id}
          src={asset.url}
          preload="auto"
          muted={false}
          playsInline
          hidden
        />
      )}
      {asset.kind === 'image' && (
        <img ref={imageRef} key={asset.id} src={asset.url} alt={asset.name} hidden />
      )}
      {asset.kind === 'audio' && (
        <audio ref={audioRef} key={asset.id} className="cf-audio-player" src={asset.url} controls />
      )}
    </div>
  );
}
