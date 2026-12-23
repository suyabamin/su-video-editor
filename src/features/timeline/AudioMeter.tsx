import { clipTimelineDuration } from '../../engine/clipOps.ts';
import { effectiveVolume } from '../../engine/playbackGain.ts';
import { useEditorStore } from '../../store/editorStore.ts';

/**
 * Stereo level meter reflecting the active timeline audio gain during playback.
 */
export function AudioMeter() {
  const isPlaying = useEditorStore((s) => s.isPlaying);
  const playhead = useEditorStore((s) => s.playhead);
  const tracks = useEditorStore((s) => s.tracks);
  const clips = useEditorStore((s) => s.clips);
  const media = useEditorStore((s) => s.media);

  let level = 0;
  if (isPlaying) {
    for (const track of tracks) {
      if (track.kind === 'text' || track.muted) continue;
      for (const cid of track.clipIds) {
        const clip = clips[cid];
        if (!clip) continue;
        const dur = clipTimelineDuration(clip);
        if (playhead < clip.startOnTimeline || playhead > clip.startOnTimeline + dur) continue;
        const asset = media[clip.mediaId];
        if (!asset || asset.kind === 'image') continue;
        const gain = effectiveVolume(clip, track, playhead - clip.startOnTimeline, dur);
        level = Math.max(level, Math.min(1, gain * 0.72));
      }
    }
  }

  // Slight L/R variation when active for a realistic dual-channel visual.
  const wobble = level > 0 ? Math.abs(Math.sin(playhead * 19.3)) * 0.16 : 0;
  const leftPct = Math.round(Math.min(100, (level + wobble) * 100));
  const rightPct = Math.round(Math.min(100, Math.max(0, level - wobble * 0.4) * 100));

  return (
    <div className="cf-audio-meter" aria-label="Audio level meter">
      <div className="cf-meter-label">0</div>
      <div className="cf-meter-bars">
        <div className="cf-meter-col">
          <div className="cf-meter-fill" style={{ height: `${leftPct}%` }} />
        </div>
        <div className="cf-meter-col">
          <div className="cf-meter-fill" style={{ height: `${rightPct}%` }} />
        </div>
      </div>
      <div className="cf-meter-label">dB</div>
    </div>
  );
}
