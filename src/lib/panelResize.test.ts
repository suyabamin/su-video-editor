import { describe, expect, it } from 'vitest';
import {
  clampPanelSize,
  DEFAULT_PANEL_SIZES,
  PANEL_LIMITS,
  resizePanel,
  withPanelSize,
  WORKSPACE_PRESETS,
} from './panelResize.ts';

describe('panelResize', () => {
  it('clamps sizes to per-panel limits', () => {
    expect(clampPanelSize('left', 10)).toBe(PANEL_LIMITS.left.min);
    expect(clampPanelSize('left', 9999)).toBe(PANEL_LIMITS.left.max);
    expect(clampPanelSize('timeline', Number.NaN)).toBe(PANEL_LIMITS.timeline.min);
    expect(clampPanelSize('right', 310.6)).toBe(311);
  });

  it('grows left panel and timeline with positive drag delta', () => {
    expect(resizePanel('left', 290, 40)).toBe(330);
    expect(resizePanel('timeline', 248, -30)).toBe(218);
  });

  it('grows right panel when dragged leftwards', () => {
    expect(resizePanel('right', 310, -50)).toBe(360);
    expect(resizePanel('right', 310, 50)).toBe(260);
  });

  it('never resizes past limits', () => {
    expect(resizePanel('left', 290, 5000)).toBe(PANEL_LIMITS.left.max);
    expect(resizePanel('timeline', 248, -5000)).toBe(PANEL_LIMITS.timeline.min);
  });

  it('updates only the targeted panel size', () => {
    const next = withPanelSize(DEFAULT_PANEL_SIZES, 'right', 400);
    expect(next.rightWidth).toBe(400);
    expect(next.leftWidth).toBe(DEFAULT_PANEL_SIZES.leftWidth);
    expect(next.timelineHeight).toBe(DEFAULT_PANEL_SIZES.timelineHeight);
  });

  it('presets stay within panel limits and differ from each other', () => {
    for (const preset of Object.values(WORKSPACE_PRESETS)) {
      expect(preset.leftWidth).toBe(clampPanelSize('left', preset.leftWidth));
      expect(preset.rightWidth).toBe(clampPanelSize('right', preset.rightWidth));
      expect(preset.timelineHeight).toBe(clampPanelSize('timeline', preset.timelineHeight));
    }
    expect(WORKSPACE_PRESETS.color.monitorMode).toBe('program');
    expect(WORKSPACE_PRESETS.audio.timelineHeight).toBeGreaterThan(
      WORKSPACE_PRESETS.editing.timelineHeight,
    );
  });
});
