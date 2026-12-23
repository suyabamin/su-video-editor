import { useEffect, useRef } from 'react';
import {
  dbToLinear,
  duckingGainForVoiceLevel,
  normalizeMasterAudio,
  trackMixFor,
} from '../../engine/audioMix.ts';
import {
  analyserLevel,
  clearAudioLevels,
  createImpulseResponse,
  publishMasterLevel,
  publishTrackLevel,
  smoothingCoefficient,
} from '../../engine/audioGraph.ts';
import { resolveAudioSources } from '../../engine/audioMapping.ts';
import { clipTimelineDuration } from '../../engine/clipOps.ts';
import { effectiveVolume } from '../../engine/playbackGain.ts';
import type { Track } from '../../engine/types.ts';
import { useEditorStore } from '../../store/editorStore.ts';

const AUDIO_SYNC_THRESHOLD_SEC = 0.12;
const METER_INTERVAL_MS = 90;

interface TrackNodes {
  input: GainNode;
  highpass: BiquadFilterNode;
  eq: BiquadFilterNode[];
  compressor: DynamicsCompressorNode;
  dry: GainNode;
  wet: GainNode;
  convolver: ConvolverNode;
  fader: GainNode;
  pan: StereoPannerNode;
  analyser: AnalyserNode;
  duck: GainNode;
  roomKey: string;
  duckGain: number;
}

interface Graph {
  ctx: AudioContext;
  masterInput: GainNode;
  masterGain: GainNode;
  limiter: DynamicsCompressorNode;
  masterAnalyser: AnalyserNode;
  tracks: Map<string, TrackNodes>;
  sources: WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>;
}

function setParam(param: AudioParam, value: number, ctx: BaseAudioContext): void {
  const safe = Number.isFinite(value) ? value : 0;
  if (typeof param.setTargetAtTime === 'function') {
    param.setTargetAtTime(safe, ctx.currentTime, 0.03);
  } else {
    param.value = safe;
  }
}

function ensureGraph(ref: { current: Graph | null }): Graph | null {
  if (ref.current) return ref.current;
  const Ctor =
    typeof window !== 'undefined'
      ? window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      : undefined;
  if (!Ctor) return null;
  try {
    const ctx = new Ctor();
    const masterInput = ctx.createGain();
    const masterGain = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor();
    const masterAnalyser = ctx.createAnalyser();
    masterAnalyser.fftSize = 2048;
    masterInput.connect(masterGain);
    masterGain.connect(limiter);
    limiter.connect(masterAnalyser);
    masterAnalyser.connect(ctx.destination);
    ref.current = {
      ctx,
      masterInput,
      masterGain,
      limiter,
      masterAnalyser,
      tracks: new Map(),
      sources: new WeakMap(),
    };
    return ref.current;
  } catch {
    return null;
  }
}

function ensureTrackNodes(graph: Graph, trackId: string): TrackNodes {
  const existing = graph.tracks.get(trackId);
  if (existing) return existing;
  const { ctx } = graph;
  const input = ctx.createGain();
  const highpass = ctx.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.value = 10;
  const eq = Array.from({ length: 5 }, () => {
    const node = ctx.createBiquadFilter();
    node.type = 'peaking';
    return node;
  });
  const compressor = ctx.createDynamicsCompressor();
  const dry = ctx.createGain();
  const wet = ctx.createGain();
  wet.gain.value = 0;
  const convolver = ctx.createConvolver();
  const fader = ctx.createGain();
  const pan = ctx.createStereoPanner();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  const duck = ctx.createGain();

  input.connect(highpass);
  let head: AudioNode = highpass;
  for (const band of eq) {
    head.connect(band);
    head = band;
  }
  head.connect(compressor);
  compressor.connect(dry);
  compressor.connect(convolver);
  convolver.connect(wet);
  dry.connect(fader);
  wet.connect(fader);
  fader.connect(pan);
  pan.connect(analyser);
  analyser.connect(duck);
  duck.connect(graph.masterInput);

  const nodes: TrackNodes = {
    input,
    highpass,
    eq,
    compressor,
    dry,
    wet,
    convolver,
    fader,
    pan,
    analyser,
    duck,
    roomKey: '',
    duckGain: 1,
  };
  graph.tracks.set(trackId, nodes);
  return nodes;
}

/**
 * Multi-track preview audio engine. One hidden media element per audible
 * track feeds a Web Audio chain (clip gain -> highpass -> 5-band EQ ->
 * compressor -> dry/convolver reverb -> fader -> pan -> analyser ->
 * ducking gain -> master gain/limiter). Parameters mirror the export
 * FFmpeg chain; the character is close, not sample-identical.
 */
export function AudioTrackPlayer() {
  const tracks = useEditorStore((s) => s.tracks);
  const clips = useEditorStore((s) => s.clips);
  const media = useEditorStore((s) => s.media);
  const playhead = useEditorStore((s) => s.playhead);
  const isPlaying = useEditorStore((s) => s.isPlaying);
  const audioMaster = useEditorStore((s) => s.audioMaster);

  const elementRefs = useRef(new Map<string, HTMLAudioElement>());
  const graphRef = useRef<Graph | null>(null);
  const activeMediaByTrack = useRef(new Map<string, string>());

  const audioTracks = tracks.filter((track) => track.kind === 'video' || track.kind === 'audio');
  const sources = resolveAudioSources({ tracks, clips, media }, playhead);
  const sourceByTrack = new Map(sources.map((source) => [source.trackId, source]));

  useEffect(() => {
    const graph = ensureGraph(graphRef);
    const master = normalizeMasterAudio(audioMaster);

    if (graph) {
      if (isPlaying && graph.ctx.state === 'suspended') {
        void graph.ctx.resume().catch(() => {});
      }
      // Master chain. Preview normalize is an approximation: gentle gain
      // toward the target plus the limiter; export uses loudnorm.
      const normalizeGainDb = master.normalize.enabled
        ? Math.min(8, Math.max(-8, master.normalize.targetLufs + 16))
        : 0;
      setParam(graph.masterGain.gain, dbToLinear(master.volumeDb + normalizeGainDb), graph.ctx);
      graph.limiter.threshold.value = master.limiter.enabled ? master.limiter.ceilingDb : 0;
      graph.limiter.ratio.value = master.limiter.enabled ? 20 : 1;
      graph.limiter.attack.value = 0.005;
      graph.limiter.release.value = 0.05;
      graph.limiter.knee.value = 0;
    }

    for (const track of audioTracks) {
      const el = elementRefs.current.get(track.id);
      if (!el) continue;
      const source = sourceByTrack.get(track.id);
      const clip = source ? clips[source.clipId] : undefined;
      const asset = source ? media[source.mediaId] : undefined;
      const mix = trackMixFor(track);

      if (!source || !clip || !asset) {
        if (typeof el.pause === 'function') el.pause();
        publishTrackLevel(track.id, { rms: 0, peak: 0, duckGain: 1 });
        continue;
      }

      if (activeMediaByTrack.current.get(track.id) !== source.mediaId) {
        activeMediaByTrack.current.set(track.id, source.mediaId);
        el.src = asset.url;
      }
      if (Math.abs(el.currentTime - source.sourceTime) > AUDIO_SYNC_THRESHOLD_SEC) {
        try {
          el.currentTime = source.sourceTime;
        } catch {
          // Metadata may not be ready yet; next tick retries.
        }
      }
      el.playbackRate = Number.isFinite(source.speed) && source.speed > 0 ? source.speed : 1;

      const localTime = Math.max(0, playhead - clip.startOnTimeline);
      const clipGain = effectiveVolume(clip, track, localTime, clipTimelineDuration(clip));
      const enhancements = clip.audioEffects ?? [];
      const noise = enhancements.find((fx) => fx.type === 'noise-remover' && fx.enabled);
      const clipComp = enhancements.find((fx) => fx.type === 'compressor' && fx.enabled);
      const clipEq = enhancements.find((fx) => fx.type === 'equalizer' && fx.enabled);
      const stabilizer = enhancements.find((fx) => fx.type === 'stabilizer' && fx.enabled);

      if (graph) {
        const nodes = ensureTrackNodes(graph, track.id);
        if (!graph.sources.has(el)) {
          try {
            const mediaSource = graph.ctx.createMediaElementSource(el);
            mediaSource.connect(nodes.input);
            graph.sources.set(el, mediaSource);
          } catch {
            // Element already routed or Web Audio unavailable for it.
          }
        }
        el.volume = 1;
        el.muted = false;
        // Clip gain + stabilizer makeup approximation.
        const makeup = stabilizer ? 1.12 : 1;
        setParam(nodes.input.gain, clipGain * makeup, graph.ctx);
        nodes.highpass.frequency.value = noise
          ? Math.min(1000, Math.max(20, noise.noiseThreshold ?? 80))
          : 10;
        mix.eq.forEach((band, index) => {
          const node = nodes.eq[index];
          if (!node) return;
          node.type = band.type;
          node.frequency.value = band.frequency;
          node.Q.value = band.q;
          let gain = band.enabled ? band.gainDb : 0;
          if (clipEq?.strength !== undefined) {
            if (band.id === 'low') gain += clipEq.strength * 6;
            if (band.id === 'high') gain += clipEq.strength * 3;
          }
          setParam(node.gain, gain, graph.ctx);
        });
        const comp = mix.compressor.enabled
          ? mix.compressor
          : clipComp
            ? {
                thresholdDb: -12,
                ratio: 4,
                attackMs: 20,
                releaseMs: 250,
              }
            : null;
        nodes.compressor.threshold.value = comp ? comp.thresholdDb : 0;
        nodes.compressor.ratio.value = comp ? comp.ratio : 1;
        nodes.compressor.attack.value = comp ? comp.attackMs / 1000 : 0.01;
        nodes.compressor.release.value = comp ? comp.releaseMs / 1000 : 0.18;
        nodes.compressor.knee.value = 6;

        const roomKey = mix.reverb.enabled ? mix.reverb.roomSize.toFixed(2) : '';
        if (mix.reverb.enabled && nodes.roomKey !== roomKey) {
          nodes.convolver.buffer = createImpulseResponse(graph.ctx, mix.reverb.roomSize);
          nodes.roomKey = roomKey;
        }
        setParam(nodes.wet.gain, mix.reverb.enabled ? mix.reverb.mix : 0, graph.ctx);
        setParam(nodes.dry.gain, mix.reverb.enabled ? 1 - mix.reverb.mix * 0.35 : 1, graph.ctx);
        setParam(nodes.fader.gain, dbToLinear(mix.volumeDb), graph.ctx);
        setParam(nodes.pan.pan, mix.pan, graph.ctx);
      } else {
        // Fallback: element volume only (no EQ/reverb/pan without Web Audio).
        const fallback = Math.min(1, Math.max(0, clipGain * dbToLinear(mix.volumeDb + master.volumeDb)));
        el.volume = fallback;
        el.muted = fallback === 0;
      }

      if (isPlaying) {
        void Promise.resolve(el.play()).catch(() => {});
      } else if (typeof el.pause === 'function') {
        el.pause();
      }
    }
    // sourceByTrack/audioTracks are derived each render; deps below cover inputs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tracks, clips, media, playhead, isPlaying, audioMaster]);

  // Live meters + preview ducking from voice-track analyser levels.
  useEffect(() => {
    const timer = window.setInterval(() => {
      const graph = graphRef.current;
      const state = useEditorStore.getState();
      const master = normalizeMasterAudio(state.audioMaster);
      if (!graph) {
        publishMasterLevel({ rms: 0, peak: 0, duckGain: 1 });
        return;
      }
      let voiceRms = 0;
      const trackLevels = new Map<string, { rms: number; peak: number }>();
      for (const track of state.tracks) {
        if (track.kind === 'text') continue;
        const nodes = graph.tracks.get(track.id);
        const level = nodes && state.isPlaying ? analyserLevel(nodes.analyser) : { rms: 0, peak: 0 };
        trackLevels.set(track.id, level);
        if (trackMixFor(track).role === 'voice' && !track.muted) {
          voiceRms = Math.max(voiceRms, level.rms);
        }
      }
      const targetDuck = state.isPlaying ? duckingGainForVoiceLevel(voiceRms, master) : 1;
      for (const track of state.tracks) {
        if (track.kind === 'text') continue;
        const nodes = graph.tracks.get(track.id);
        const level = trackLevels.get(track.id) ?? { rms: 0, peak: 0 };
        let duckGain = 1;
        if (nodes) {
          const isMusic = trackMixFor(track).role === 'music';
          const goal = isMusic ? targetDuck : 1;
          const coeff = smoothingCoefficient(
            goal < nodes.duckGain ? master.ducking.attackMs : master.ducking.releaseMs,
            METER_INTERVAL_MS,
          );
          nodes.duckGain += (goal - nodes.duckGain) * coeff;
          duckGain = nodes.duckGain;
          setParam(nodes.duck.gain, duckGain, graph.ctx);
        }
        publishTrackLevel(track.id, { ...level, duckGain });
      }
      const masterLevel = state.isPlaying
        ? analyserLevel(graph.masterAnalyser)
        : { rms: 0, peak: 0 };
      publishMasterLevel({ ...masterLevel, duckGain: targetDuck });
    }, METER_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const elements = elementRefs.current;
    return () => {
      for (const el of elements.values()) {
        if (typeof el.pause === 'function') el.pause();
        el.removeAttribute('src');
      }
      clearAudioLevels();
      const graph = graphRef.current;
      if (graph && typeof graph.ctx.close === 'function') {
        void graph.ctx.close().catch(() => {});
      }
      graphRef.current = null;
    };
  }, []);

  return (
    <>
      {audioTracks.map((track: Track) => (
        <audio
          key={track.id}
          ref={(el) => {
            if (el) elementRefs.current.set(track.id, el);
            else elementRefs.current.delete(track.id);
          }}
          preload="auto"
          hidden
          data-audio-track={track.id}
        />
      ))}
    </>
  );
}
