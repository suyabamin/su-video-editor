import { useMemo, useState } from 'react';
import type {
  AudioEffectConfig,
  TransitionKind,
  VideoEffectConfig,
} from '../../engine/types.ts';
import { useEditorStore, type ClipEffectsPatch } from '../../store/editorStore.ts';

interface EffectPresetItem {
  id: string;
  label: string;
  category:
    | 'Color Correction'
    | 'Blur & Glow'
    | 'Video Transitions'
    | 'Audio Enhancement (export)'
    | 'Video Enhancement (export)';
  description: string;
  applyEffect?: ClipEffectsPatch;
  applyTransition?: { kind: TransitionKind; seconds: number };
  applyEnhancement?:
    | { kind: 'audio'; config: AudioEffectConfig }
    | { kind: 'video'; config: VideoEffectConfig };
}

const EFFECT_CATALOG: readonly EffectPresetItem[] = [
  {
    id: 'bright-boost',
    label: 'Brightness Boost',
    category: 'Color Correction',
    description: 'Sets brightness to +25%',
    applyEffect: { brightness: 0.25 },
  },
  {
    id: 'high-contrast',
    label: 'Contrast Punch',
    category: 'Color Correction',
    description: 'Sets contrast to 135%',
    applyEffect: { contrast: 1.35 },
  },
  {
    id: 'bw-grade',
    label: 'Black & White (Desaturate)',
    category: 'Color Correction',
    description: 'Sets saturation to 0%',
    applyEffect: { saturation: 0 },
  },
  {
    id: 'vivid-sat',
    label: 'Vivid Saturation',
    category: 'Color Correction',
    description: 'Sets saturation to 145%',
    applyEffect: { saturation: 1.45 },
  },
  {
    id: 'warm-tone',
    label: 'Warm Daylight',
    category: 'Color Correction',
    description: 'Sets temperature to +35%',
    applyEffect: { temperature: 0.35 },
  },
  {
    id: 'cool-tone',
    label: 'Cool Shadow',
    category: 'Color Correction',
    description: 'Sets temperature to -35%',
    applyEffect: { temperature: -0.35 },
  },
  {
    id: 'exposure-lift',
    label: 'Exposure Lift',
    category: 'Color Correction',
    description: 'Sets exposure to +25%',
    applyEffect: { exposure: 0.25 },
  },
  {
    id: 'soft-blur',
    label: 'Soft Blur (4px)',
    category: 'Blur & Glow',
    description: 'Applies 4px blur',
    applyEffect: { blurPx: 4 },
  },
  {
    id: 'heavy-blur',
    label: 'Gaussian Blur (10px)',
    category: 'Blur & Glow',
    description: 'Applies 10px blur',
    applyEffect: { blurPx: 10 },
  },
  {
    id: 'soft-glow',
    label: 'Ambient Glow (40%)',
    category: 'Blur & Glow',
    description: 'Applies 40% screen glow',
    applyEffect: { glow: 0.4 },
  },
  {
    id: 'trans-fade',
    label: 'Fade In (0.6s)',
    category: 'Video Transitions',
    description: 'Preview & export fade transition',
    applyTransition: { kind: 'fade', seconds: 0.6 },
  },
  {
    id: 'trans-slide',
    label: 'Slide In (0.6s)',
    category: 'Video Transitions',
    description: 'Slide transition (preview & export)',
    applyTransition: { kind: 'slide', seconds: 0.6 },
  },
  {
    id: 'trans-zoom',
    label: 'Zoom In (0.6s)',
    category: 'Video Transitions',
    description: 'Zoom transition (preview & export)',
    applyTransition: { kind: 'zoom', seconds: 0.6 },
  },
  {
    id: 'audio-stabilizer',
    label: 'Audio Stabilizer',
    category: 'Audio Enhancement (export)',
    description: 'Loudness normalization at export (loudnorm + dynaudnorm)',
    applyEnhancement: {
      kind: 'audio',
      config: { type: 'stabilizer', enabled: true, targetLoudness: -16 },
    },
  },
  {
    id: 'noise-remover',
    label: 'Rumble Reducer',
    category: 'Audio Enhancement (export)',
    description: 'Highpass filter at export; not broadband noise removal',
    applyEnhancement: {
      kind: 'audio',
      config: { type: 'noise-remover', enabled: true, noiseThreshold: 80 },
    },
  },
  {
    id: 'compressor',
    label: 'Compressor',
    category: 'Audio Enhancement (export)',
    description: 'Peak control at export',
    applyEnhancement: {
      kind: 'audio',
      config: { type: 'compressor', enabled: true, maxPeak: 0.5 },
    },
  },
  {
    id: 'equalizer',
    label: 'Equalizer Boost',
    category: 'Audio Enhancement (export)',
    description: 'Bass/treble lift at export',
    applyEnhancement: {
      kind: 'audio',
      config: { type: 'equalizer', enabled: true, strength: 0.5 },
    },
  },
  {
    id: 'video-stabilizer',
    label: 'Crop Stabilizer (fallback)',
    category: 'Video Enhancement (export)',
    description: 'Center crop/zoom at export; not true vidstab stabilization',
    applyEnhancement: {
      kind: 'video',
      config: { type: 'stabilizer', enabled: true, strength: 0.5, cropZoom: 0.1 },
    },
  },
];

const CATEGORIES: readonly EffectPresetItem['category'][] = [
  'Color Correction',
  'Blur & Glow',
  'Video Transitions',
  'Audio Enhancement (export)',
  'Video Enhancement (export)',
];

export function EffectsBrowser() {
  const [query, setQuery] = useState('');
  const [openCats, setOpenCats] = useState<Record<string, boolean>>({
    'Color Correction': true,
    'Blur & Glow': true,
    'Video Transitions': true,
    'Audio Enhancement (export)': true,
    'Video Enhancement (export)': true,
  });

  const selectedClipId = useEditorStore((s) => s.selectedClipId);
  const clips = useEditorStore((s) => s.clips);
  const media = useEditorStore((s) => s.media);
  const setClipEffects = useEditorStore((s) => s.setClipEffects);
  const setClipTransition = useEditorStore((s) => s.setClipTransition);
  const resetClipEffects = useEditorStore((s) => s.resetClipEffects);
  const toggleClipEnhancement = useEditorStore((s) => s.toggleClipEnhancement);
  const setRightTab = useEditorStore((s) => s.setRightTab);

  const selectedClip = selectedClipId ? clips[selectedClipId] : undefined;
  const selectedAsset = selectedClip?.mediaId ? media[selectedClip.mediaId] : undefined;
  const canApplyVisual =
    selectedClip !== undefined &&
    selectedAsset !== undefined &&
    (selectedAsset.kind === 'video' || selectedAsset.kind === 'image');

  const filteredByCategory = useMemo(() => {
    const q = query.trim().toLowerCase();
    const groups: Record<string, EffectPresetItem[]> = {};
    for (const cat of CATEGORIES) {
      groups[cat] = EFFECT_CATALOG.filter(
        (item) =>
          item.category === cat &&
          (!q ||
            item.label.toLowerCase().includes(q) ||
            item.category.toLowerCase().includes(q) ||
            item.description.toLowerCase().includes(q)),
      );
    }
    return groups;
  }, [query]);

  const toggleCat = (cat: string) => {
    setOpenCats((prev) => ({ ...prev, [cat]: !prev[cat] }));
  };

  const applyItem = (item: EffectPresetItem) => {
    if (!selectedClip || !canApplyVisual) return;
    if (item.applyEffect) {
      setClipEffects(selectedClip.id, item.applyEffect);
    }
    if (item.applyTransition) {
      setClipTransition(selectedClip.id, item.applyTransition.kind, item.applyTransition.seconds);
    }
    if (item.applyEnhancement) {
      toggleClipEnhancement(selectedClip.id, item.applyEnhancement);
    }
    setRightTab('effects');
  };

  return (
    <div className="cf-fx-tree">
      <div className="cf-search-row">
        <input
          type="search"
          className="cf-search-input"
          aria-label="Search effects"
          placeholder="Search effects & transitions…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button
          type="button"
          className="cf-btn"
          disabled={!canApplyVisual}
          onClick={() => selectedClip && resetClipEffects(selectedClip.id)}
          title="Reset all effects on selected clip"
        >
          Reset
        </button>
      </div>

      {!canApplyVisual && (
        <p className="cf-muted">Select a video or image clip on the timeline to apply effects.</p>
      )}

      {CATEGORIES.map((cat) => {
        const items = filteredByCategory[cat] ?? [];
        if (items.length === 0) return null;
        const isOpen = openCats[cat] ?? true;
        return (
          <div key={cat} className="cf-fx-category">
            <button
              type="button"
              className="cf-fx-cat-header"
              aria-expanded={isOpen}
              onClick={() => toggleCat(cat)}
            >
              <span>{isOpen ? '▾' : '▸'}</span>
              <span>{cat}</span>
            </button>
            {isOpen && (
              <div className="cf-fx-cat-items">
                {items.map((item) => (
                  <div key={item.id} className="cf-fx-item" title={item.description}>
                    <span>
                      <span className="cf-fx-badge" aria-hidden="true">
                        fx
                      </span>{' '}
                      {item.label}
                    </span>
                    <button
                      type="button"
                      className="cf-media-action"
                      aria-label={`Apply ${item.label}`}
                      disabled={!canApplyVisual}
                      onClick={() => applyItem(item)}
                    >
                      Apply
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
