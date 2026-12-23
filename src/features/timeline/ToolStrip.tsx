import type { TimelineTool } from '../../engine/types.ts';
import { useEditorStore } from '../../store/editorStore.ts';

interface ToolDef {
  id: TimelineTool;
  label: string;
  shortcut: string;
  icon: string;
}

const TOOLS: readonly ToolDef[] = [
  { id: 'select', label: 'Selection Tool', shortcut: 'V', icon: '↖' },
  { id: 'razor', label: 'Razor Tool', shortcut: 'C', icon: '✂' },
  { id: 'hand', label: 'Hand Tool', shortcut: 'H', icon: '✋' },
  { id: 'zoom', label: 'Zoom Tool', shortcut: 'Z', icon: '⊕' },
  { id: 'text', label: 'Type Tool', shortcut: 'T', icon: 'T' },
];

export function ToolStrip() {
  const activeTool = useEditorStore((s) => s.activeTool);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);
  const addTextClip = useEditorStore((s) => s.addTextClip);

  return (
    <div className="cf-toolstrip" role="toolbar" aria-label="Timeline tools">
      {TOOLS.map((tool) => {
        const isActive = activeTool === tool.id;
        return (
          <button
            key={tool.id}
            type="button"
            className={`cf-tool-btn${isActive ? ' cf-tool-btn-active' : ''}`}
            aria-label={tool.label}
            aria-pressed={isActive}
            title={`${tool.label} (${tool.shortcut})`}
            onClick={() => {
              setActiveTool(tool.id);
              if (tool.id === 'text') {
                addTextClip();
              }
            }}
          >
            <span aria-hidden="true" style={{ fontSize: '12px', fontWeight: tool.id === 'text' ? 700 : 400 }}>
              {tool.icon}
            </span>
          </button>
        );
      })}
    </div>
  );
}
