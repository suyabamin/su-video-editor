import { useEffect, useRef } from 'react';
import { resolveAudioSource } from '../../engine/audioMapping.ts';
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

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!audioSource || !assetUrl) {
      if (typeof audio.pause === 'function') {
        audio.pause();
      }
      return;
    }

    if (activeMediaIdRef.current !== audioSource.mediaId) {
      activeMediaIdRef.current = audioSource.mediaId;
      setAudioSrc(audio, assetUrl);
    }

    syncAudioTime(audio, audioSource.sourceTime);

    if (isPlaying) {
      if (typeof audio.play === 'function') {
        void Promise.resolve(audio.play()).catch(() => {});
      }
    } else if (typeof audio.pause === 'function') {
      audio.pause();
    }
  }, [audioSource, assetUrl, isPlaying]);

  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      activeMediaIdRef.current = null;
      clearAudioElement(audio);
    };
  }, []);

  return <audio ref={audioRef} preload="auto" hidden />;
}
