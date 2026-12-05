import { useState } from 'react';
import { ExportDialog } from '../../features/export/ExportDialog.tsx';
import { useEditorStore } from '../../store/editorStore.ts';

export function TopBar() {
  const [isExportOpen, setIsExportOpen] = useState(false);
  const hasClips = useEditorStore((s) => Object.keys(s.clips).length > 0);

  return (
    <>
      <header className="cf-topbar">
        <div className="cf-brand">ClipForge</div>
        <div className="cf-actions">
          <button type="button" disabled>
            Undo
          </button>
          <button type="button" disabled>
            Redo
          </button>
          <button type="button" disabled={!hasClips} onClick={() => setIsExportOpen(true)}>
            Export
          </button>
        </div>
      </header>
      {isExportOpen && <ExportDialog onClose={() => setIsExportOpen(false)} />}
    </>
  );
}
