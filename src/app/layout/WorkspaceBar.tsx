import type { WorkspacePreset } from '../../lib/panelResize.ts';
import { useEditorStore } from '../../store/editorStore.ts';

const PRESETS: { id: WorkspacePreset; label: string; title: string }[] = [
  { id: 'editing', label: 'Editing', title: 'Editing workspace: project, dual monitors, timeline' },
  { id: 'color', label: 'Color', title: 'Color workspace: program monitor large, effect controls wide' },
  { id: 'audio', label: 'Audio', title: 'Audio workspace: taller timeline for audio tracks' },
];

/** Workspace preset switcher. Layout is in-memory only; reload resets it. */
export function WorkspaceBar() {
  const workspace = useEditorStore((s) => s.workspace);
  const setWorkspace = useEditorStore((s) => s.setWorkspace);

  return (
    <div className="cf-workspace-bar" role="tablist" aria-label="Workspace presets">
      {PRESETS.map((preset) => (
        <button
          key={preset.id}
          type="button"
          role="tab"
          aria-selected={workspace === preset.id}
          className={`cf-workspace-btn${workspace === preset.id ? ' cf-workspace-btn-active' : ''}`}
          title={preset.title}
          onClick={() => setWorkspace(preset.id)}
        >
          {preset.label}
        </button>
      ))}
    </div>
  );
}
