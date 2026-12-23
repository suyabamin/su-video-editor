import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { ExportDialog } from '../../features/export/ExportDialog.tsx';
import { canRedo as checkCanRedo, canUndo as checkCanUndo } from '../../lib/snapshot.ts';
import { useEditorStore } from '../../store/editorStore.ts';
import { WorkspaceBar } from './WorkspaceBar.tsx';

type MenuKey = 'file' | 'edit' | 'clip' | 'sequence' | 'view' | 'window' | 'help';

export function TopBar() {
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [activeMenu, setActiveMenu] = useState<MenuKey | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  const hasClips = useEditorStore((s) => Object.keys(s.clips).length > 0);
  const hasSelectedClip = useEditorStore((s) => s.selectedClipId !== null);
  const history = useEditorStore((s) => s.history);
  const monitorMode = useEditorStore((s) => s.monitorMode);
  const snapEnabled = useEditorStore((s) => s.snapEnabled);
  const showLeftPanel = useEditorStore((s) => s.showLeftPanel);
  const showRightPanel = useEditorStore((s) => s.showRightPanel);
  const leftTab = useEditorStore((s) => s.leftTab);
  const rightTab = useEditorStore((s) => s.rightTab);

  const importFiles = useEditorStore((s) => s.importFiles);
  const clearAll = useEditorStore((s) => s.clearAll);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  const splitClipAtPlayhead = useEditorStore((s) => s.splitClipAtPlayhead);
  const duplicateSelectedClip = useEditorStore((s) => s.duplicateSelectedClip);
  const deleteSelectedClip = useEditorStore((s) => s.deleteSelectedClip);
  const rippleDeleteSelectedClip = useEditorStore((s) => s.rippleDeleteSelectedClip);
  const addTextClip = useEditorStore((s) => s.addTextClip);
  const setZoom = useEditorStore((s) => s.setZoom);
  const setSnapEnabled = useEditorStore((s) => s.setSnapEnabled);
  const setMonitorMode = useEditorStore((s) => s.setMonitorMode);
  const setShowLeftPanel = useEditorStore((s) => s.setShowLeftPanel);
  const setShowRightPanel = useEditorStore((s) => s.setShowRightPanel);
  const setLeftTab = useEditorStore((s) => s.setLeftTab);
  const setRightTab = useEditorStore((s) => s.setRightTab);
  const resetWorkspaceLayout = useEditorStore((s) => s.resetWorkspaceLayout);

  const canUndo = checkCanUndo(history);
  const canRedo = checkCanRedo(history);

  useEffect(() => {
    if (!activeMenu) return;
    const handleOutside = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setActiveMenu(null);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActiveMenu(null);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [activeMenu]);

  const runAndClose = (fn: () => void) => {
    fn();
    setActiveMenu(null);
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files ? Array.from(event.target.files) : [];
    if (files.length > 0) {
      void importFiles(files);
    }
    event.target.value = '';
  };

  const toggleMenu = (key: MenuKey) => {
    setActiveMenu((prev) => (prev === key ? null : key));
  };

  const activeMode = isExportOpen ? 'export' : leftTab === 'project' && !hasClips ? 'import' : 'edit';

  return (
    <>
      <header className="cf-topbar">
        <div ref={menuContainerRef} className="cf-menubar" role="menubar" aria-label="Application menu">
          <span className="cf-brand-badge" aria-hidden="true">
            CF
          </span>

          <div className="cf-menu-root">
            <button
              type="button"
              role="menuitem"
              className={`cf-menu-trigger${activeMenu === 'file' ? ' cf-menu-trigger-open' : ''}`}
              aria-expanded={activeMenu === 'file'}
              onClick={() => toggleMenu('file')}
            >
              File
            </button>
            {activeMenu === 'file' && (
              <div className="cf-menu-dropdown" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  className="cf-menu-option"
                  onClick={() =>
                    runAndClose(() => {
                      if (window.confirm('Clear this session? All imported media and edits will be discarded.')) {
                        clearAll();
                      }
                    })
                  }
                >
                  <span>New Session</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="cf-menu-option"
                  onClick={() => runAndClose(() => fileInputRef.current?.click())}
                >
                  <span>Import Media…</span>
                </button>
                <div className="cf-menu-sep" />
                <button
                  type="button"
                  role="menuitem"
                  className="cf-menu-option"
                  disabled={!hasClips}
                  onClick={() => runAndClose(() => setIsExportOpen(true))}
                >
                  <span>Export MP4…</span>
                </button>
              </div>
            )}
          </div>

          <div className="cf-menu-root">
            <button
              type="button"
              role="menuitem"
              className={`cf-menu-trigger${activeMenu === 'edit' ? ' cf-menu-trigger-open' : ''}`}
              aria-expanded={activeMenu === 'edit'}
              onClick={() => toggleMenu('edit')}
            >
              Edit
            </button>
            {activeMenu === 'edit' && (
              <div className="cf-menu-dropdown" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  className="cf-menu-option"
                  disabled={!canUndo}
                  onClick={() => runAndClose(undo)}
                >
                  <span>Undo</span>
                  <span className="cf-menu-shortcut">Ctrl+Z</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="cf-menu-option"
                  disabled={!canRedo}
                  onClick={() => runAndClose(redo)}
                >
                  <span>Redo</span>
                  <span className="cf-menu-shortcut">Ctrl+Y</span>
                </button>
                <div className="cf-menu-sep" />
                <button
                  type="button"
                  role="menuitem"
                  className="cf-menu-option"
                  disabled={!hasSelectedClip}
                  onClick={() => runAndClose(rippleDeleteSelectedClip)}
                >
                  <span>Ripple Delete</span>
                  <span className="cf-menu-shortcut">Shift+Del</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="cf-menu-option"
                  disabled={!hasSelectedClip}
                  onClick={() => runAndClose(deleteSelectedClip)}
                >
                  <span>Delete Clip</span>
                  <span className="cf-menu-shortcut">Del</span>
                </button>
              </div>
            )}
          </div>

          <div className="cf-menu-root">
            <button
              type="button"
              role="menuitem"
              className={`cf-menu-trigger${activeMenu === 'clip' ? ' cf-menu-trigger-open' : ''}`}
              aria-expanded={activeMenu === 'clip'}
              onClick={() => toggleMenu('clip')}
            >
              Clip
            </button>
            {activeMenu === 'clip' && (
              <div className="cf-menu-dropdown" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  className="cf-menu-option"
                  disabled={!hasSelectedClip}
                  onClick={() => runAndClose(splitClipAtPlayhead)}
                >
                  <span>Split at Playhead</span>
                  <span className="cf-menu-shortcut">S</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="cf-menu-option"
                  disabled={!hasSelectedClip}
                  onClick={() => runAndClose(duplicateSelectedClip)}
                >
                  <span>Duplicate Clip</span>
                  <span className="cf-menu-shortcut">Ctrl+D</span>
                </button>
                <div className="cf-menu-sep" />
                <button
                  type="button"
                  role="menuitem"
                  className="cf-menu-option"
                  onClick={() => runAndClose(() => addTextClip())}
                >
                  <span>Add Text Overlay</span>
                </button>
              </div>
            )}
          </div>

          <div className="cf-menu-root">
            <button
              type="button"
              role="menuitem"
              className={`cf-menu-trigger${activeMenu === 'sequence' ? ' cf-menu-trigger-open' : ''}`}
              aria-expanded={activeMenu === 'sequence'}
              onClick={() => toggleMenu('sequence')}
            >
              Sequence
            </button>
            {activeMenu === 'sequence' && (
              <div className="cf-menu-dropdown" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  className="cf-menu-option"
                  onClick={() => runAndClose(() => setSnapEnabled(!snapEnabled))}
                >
                  <span>{snapEnabled ? '✓ Snapping Enabled' : 'Enable Snapping'}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="cf-menu-option"
                  onClick={() =>
                    runAndClose(() => {
                      const st = useEditorStore.getState();
                      st.setSequenceMarkIn(st.playhead);
                    })
                  }
                >
                  <span>Mark In</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="cf-menu-option"
                  onClick={() =>
                    runAndClose(() => {
                      const st = useEditorStore.getState();
                      st.setSequenceMarkOut(st.playhead);
                    })
                  }
                >
                  <span>Mark Out</span>
                </button>
              </div>
            )}
          </div>

          <div className="cf-menu-root">
            <button
              type="button"
              role="menuitem"
              className={`cf-menu-trigger${activeMenu === 'view' ? ' cf-menu-trigger-open' : ''}`}
              aria-expanded={activeMenu === 'view'}
              onClick={() => toggleMenu('view')}
            >
              View
            </button>
            {activeMenu === 'view' && (
              <div className="cf-menu-dropdown" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  className="cf-menu-option"
                  onClick={() =>
                    runAndClose(() => setZoom(useEditorStore.getState().zoom + 20))
                  }
                >
                  <span>Zoom In Timeline</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="cf-menu-option"
                  onClick={() =>
                    runAndClose(() => setZoom(useEditorStore.getState().zoom - 20))
                  }
                >
                  <span>Zoom Out Timeline</span>
                </button>
                <div className="cf-menu-sep" />
                <button
                  type="button"
                  role="menuitem"
                  className="cf-menu-option"
                  onClick={() => runAndClose(() => setMonitorMode('dual'))}
                >
                  <span>{monitorMode === 'dual' ? '✓ Dual Monitors' : 'Dual Monitors'}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="cf-menu-option"
                  onClick={() => runAndClose(() => setMonitorMode('program'))}
                >
                  <span>{monitorMode === 'program' ? '✓ Program Only' : 'Program Only'}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="cf-menu-option"
                  onClick={() => runAndClose(() => setMonitorMode('source'))}
                >
                  <span>{monitorMode === 'source' ? '✓ Source Only' : 'Source Only'}</span>
                </button>
              </div>
            )}
          </div>

          <div className="cf-menu-root">
            <button
              type="button"
              role="menuitem"
              className={`cf-menu-trigger${activeMenu === 'window' ? ' cf-menu-trigger-open' : ''}`}
              aria-expanded={activeMenu === 'window'}
              onClick={() => toggleMenu('window')}
            >
              Window
            </button>
            {activeMenu === 'window' && (
              <div className="cf-menu-dropdown" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  className="cf-menu-option"
                  onClick={() => runAndClose(() => setShowLeftPanel(!showLeftPanel))}
                >
                  <span>{showLeftPanel ? '✓ Project & Effects' : 'Project & Effects'}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="cf-menu-option"
                  onClick={() => runAndClose(() => setShowRightPanel(!showRightPanel))}
                >
                  <span>{showRightPanel ? '✓ Effect Controls' : 'Effect Controls'}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="cf-menu-option"
                  onClick={() => runAndClose(() => setLeftTab('effects'))}
                >
                  <span>Effects Browser</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="cf-menu-option"
                  onClick={() => runAndClose(() => setRightTab(rightTab === 'effects' ? 'properties' : 'effects'))}
                >
                  <span>Toggle Properties / Effect Controls</span>
                </button>
                <div className="cf-menu-sep" />
                <button
                  type="button"
                  role="menuitem"
                  className="cf-menu-option"
                  onClick={() => runAndClose(resetWorkspaceLayout)}
                >
                  <span>Reset Workspace</span>
                </button>
              </div>
            )}
          </div>

          <div className="cf-menu-root">
            <button
              type="button"
              role="menuitem"
              className={`cf-menu-trigger${activeMenu === 'help' ? ' cf-menu-trigger-open' : ''}`}
              aria-expanded={activeMenu === 'help'}
              onClick={() => toggleMenu('help')}
            >
              Help
            </button>
            {activeMenu === 'help' && (
              <div className="cf-menu-dropdown" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  className="cf-menu-option"
                  onClick={() =>
                    runAndClose(() => {
                      useEditorStore.setState({
                        editMessages: [
                          'Shortcuts: Space Play/Pause · S Split · Del Delete · Shift+Del Ripple Delete · Ctrl+D Duplicate · Ctrl+Z/Y Undo/Redo · Left/Right Frame Step',
                        ],
                      });
                    })
                  }
                >
                  <span>Show Keyboard Shortcuts</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="cf-menu-option"
                  onClick={() =>
                    runAndClose(() => {
                      useEditorStore.setState({
                        editMessages: [
                          'ClipForge — Local session-only browser video editor. All media stays in memory.',
                        ],
                      });
                    })
                  }
                >
                  <span>About ClipForge</span>
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="cf-modebar">
          <div className="cf-mode-tabs" role="tablist" aria-label="Workspace modes">
            <button
              type="button"
              role="tab"
              aria-selected={activeMode === 'import'}
              className={`cf-mode-tab${activeMode === 'import' ? ' cf-mode-tab-active' : ''}`}
              onClick={() => {
                setLeftTab('project');
                fileInputRef.current?.click();
              }}
            >
              Import
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeMode === 'edit'}
              className={`cf-mode-tab${activeMode === 'edit' ? ' cf-mode-tab-active' : ''}`}
              onClick={() => {
                setIsExportOpen(false);
                resetWorkspaceLayout();
              }}
            >
              Edit
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeMode === 'export'}
              className={`cf-mode-tab${activeMode === 'export' ? ' cf-mode-tab-active' : ''}`}
              disabled={!hasClips}
              onClick={() => setIsExportOpen(true)}
            >
              Export
            </button>
          </div>

          <WorkspaceBar />
          <div className="cf-project-title">ClipForge — Session Only (Local)</div>

          <div className="cf-actions">
            <button
              type="button"
              disabled={!canUndo}
              onClick={undo}
              title="Undo (Ctrl+Z)"
            >
              Undo
            </button>
            <button
              type="button"
              disabled={!canRedo}
              onClick={redo}
              title="Redo (Ctrl+Y)"
            >
              Redo
            </button>
            <button
              type="button"
              className={monitorMode === 'dual' ? 'cf-btn-active' : undefined}
              onClick={() => setMonitorMode(monitorMode === 'dual' ? 'program' : 'dual')}
              title="Toggle Source / Program dual monitor view"
            >
              {monitorMode === 'dual' ? 'Dual' : 'Single'}
            </button>
            <button
              type="button"
              className="cf-btn-accent"
              disabled={!hasClips}
              onClick={() => setIsExportOpen(true)}
            >
              Export
            </button>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="video/*,audio/*,image/*"
          hidden
          onChange={handleFileChange}
        />
      </header>
      {isExportOpen && <ExportDialog onClose={() => setIsExportOpen(false)} />}
    </>
  );
}
