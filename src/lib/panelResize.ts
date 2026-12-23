import type { LeftPanelTab, MonitorMode, RightPanelTab } from '../engine/types.ts';

/**
 * Workspace layout state is session-only: it lives in memory (Zustand) and is
 * never persisted to any browser storage. Reloading resets it to defaults.
 */
export type WorkspacePreset = 'editing' | 'color' | 'audio';
export type PanelKind = 'left' | 'right' | 'timeline';

export interface PanelSizes {
  leftWidth: number;
  rightWidth: number;
  timelineHeight: number;
}

export interface WorkspaceLayout extends PanelSizes {
  showLeftPanel: boolean;
  showRightPanel: boolean;
  monitorMode: MonitorMode;
  leftTab: LeftPanelTab;
  rightTab: RightPanelTab;
}

export const PANEL_LIMITS: Record<PanelKind, { min: number; max: number }> = {
  left: { min: 200, max: 480 },
  right: { min: 220, max: 520 },
  timeline: { min: 160, max: 520 },
};

export const DEFAULT_PANEL_SIZES: PanelSizes = {
  leftWidth: 290,
  rightWidth: 310,
  timelineHeight: 248,
};

export const WORKSPACE_PRESETS: Record<WorkspacePreset, WorkspaceLayout> = {
  editing: {
    ...DEFAULT_PANEL_SIZES,
    showLeftPanel: true,
    showRightPanel: true,
    monitorMode: 'dual',
    leftTab: 'project',
    rightTab: 'effects',
  },
  color: {
    leftWidth: 240,
    rightWidth: 380,
    timelineHeight: 210,
    showLeftPanel: false,
    showRightPanel: true,
    monitorMode: 'program',
    leftTab: 'project',
    rightTab: 'effects',
  },
  audio: {
    leftWidth: 260,
    rightWidth: 340,
    timelineHeight: 330,
    showLeftPanel: true,
    showRightPanel: true,
    monitorMode: 'dual',
    leftTab: 'effects',
    rightTab: 'properties',
  },
};

export function clampPanelSize(kind: PanelKind, size: number): number {
  const { min, max } = PANEL_LIMITS[kind];
  if (!Number.isFinite(size)) return min;
  return Math.round(Math.min(max, Math.max(min, size)));
}

/**
 * Dragging a panel edge: `delta` is pointer movement in px. The left panel
 * and timeline grow with positive delta; the right panel grows when dragged
 * leftwards (negative delta), so its sign is inverted.
 */
export function resizePanel(kind: PanelKind, startSize: number, delta: number): number {
  const signed = kind === 'right' ? -delta : delta;
  return clampPanelSize(kind, startSize + signed);
}

export function panelSizeOf(sizes: PanelSizes, kind: PanelKind): number {
  if (kind === 'left') return sizes.leftWidth;
  if (kind === 'right') return sizes.rightWidth;
  return sizes.timelineHeight;
}

export function withPanelSize(sizes: PanelSizes, kind: PanelKind, size: number): PanelSizes {
  const clamped = clampPanelSize(kind, size);
  if (kind === 'left') return { ...sizes, leftWidth: clamped };
  if (kind === 'right') return { ...sizes, rightWidth: clamped };
  return { ...sizes, timelineHeight: clamped };
}
