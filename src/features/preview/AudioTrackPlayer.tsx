import { useEffect, useRef } from 'react';
import { resolveAudioSource } from '../../engine/audioMapping.ts';
import { clipTimelineDuration } from '../../engine/clipOps.ts';
import { effectiveVolume } from '../../engine/playbackGain.ts';
import { useEditorStore } from '../../store/editorStore.ts';

const AUDIO_SYNC_THRESHOLD_SEC = 0.1;

function setAudioSrc(el: HTMLAudioElement, url: string): void {
  el.src = url;
}

function syncAudioTime(el: HTMLAudioElement, sourceTime: number): void {
  if (Math.abs(el.currentTime - sourceTime) > AUDIO_SYNC_THRESHOLD_SEC) {
    el.currentTime = sourceTime;
  }
}

function applyAudioGain(el: HTMLAudioElement, gain: number): void {
  // HTMLMediaElement.volume is bounded to [0, 1]; gains above 100% are preview-clamped to 1 (export uses full gain).
  const clamped = Number.isFinite(gain) ? Math.min(1, Math.max(0, gain)) : 1;
  el.volume = clamped;
  el.muted = clamped === 0;
}

function applyAudioSpeed(el: HTMLAudioElement, rate: number): void {
  el.playbackRate = Number.isFinite(rate) && rate > 0 ? rate : 1;
}

function clearAudioElement(el: HTMLAudioElement | null): void {
  if (!el) return;
  if (typeof el.pause === 'function') {
    el.pause();
  }
  el.removeAttribute('src');
}

export function AudioTrackPlayer() {
  const tracks = useEditorStore((s) => s.tracks);
  const clips = useEditorStore((s) => s.clips);
  const media = useEditorStore((s) => s.media);
  const playhead = useEditorStore((s) => s.playhead);
  const isPlaying = useEditorStore((s) => s.isPlaying);

  const audioRef = useRef<HTMLAudioElement>(null);
  const activeMediaIdRef = useRef<string | null>(null);

  const audioSource = resolveAudioSource({ tracks, clips }, playhead);
  const assetUrl = audioSource ? media[audioSource.mediaId]?.url : undefined;
  const activeClip = audioSource ? clips[audioSource.clipId] : undefined;
  const activeTrack = activeClip ? tracks.find((t) => t.id === activeClip.trackId) : undefined;

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!audioSource || !assetUrl || !activeClip || !activeTrack) {
      applyAudioSpeed(audio, 1);
      if (typeof audio.pause === 'function') {
        audio.pause();
      }
      return;
    }

    if (activeMediaIdRef.current !== audioSource.mediaId) {
      activeMediaIdRef.current = audioSource.mediaId;
      setAudioSrc(audio, assetUrl);
    }

    const localTime = Math.max(0, playhead - activeClip.startOnTimeline);
    const gain = effectiveVolume(
      activeClip,
      activeTrack,
      localTime,
      clipTimelineDuration(activeClip),
    );
    applyAudioGain(audio, gain);
    applyAudioSpeed(audio, audioSource.speed);
    syncAudioTime(audio, audioSource.sourceTime);

    if (isPlaying) {
      if (typeof audio.play === 'function') {
        void Promise.resolve(audio.play()).catch(() => {});
      }
    } else if (typeof audio.pause === 'function') {
      audio.pause();
    }
  }, [audioSource, assetUrl, activeClip, activeTrack, playhead, isPlaying]);

  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      activeMediaIdRef.current = null;
      clearAudioElement(audio);
    };
  }, []);

  return <audio ref={audioRef} preload="auto" hidden />;
}
