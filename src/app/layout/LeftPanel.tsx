import { useState, type DragEvent } from 'react';
import { EffectsBrowser } from '../../features/effects/EffectsBrowser.tsx';
import { ImportButton } from '../../features/media/ImportButton.tsx';
import { ImportMessages } from '../../features/media/ImportMessages.tsx';
import { MediaList } from '../../features/media/MediaList.tsx';
import { useEditorStore } from '../../store/editorStore.ts';
import { ResizeHandle } from './ResizeHandle.tsx';

export function LeftPanel() {
  const [isDragging, setIsDragging] = useState(false);
  const mediaCount = useEditorStore((s) => s.mediaOrder.length);
  const leftTab = useEditorStore((s) => s.leftTab);
  const setLeftTab = useEditorStore((s) => s.setLeftTab);
  const importFiles = useEditorStore((s) => s.importFiles);
  const clearAll = useEditorStore((s) => s.clearAll);

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!isDragging) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const files = Array.from(event.dataTransfer.files);
    if (files.length > 0) {
      void importFiles(files);
    }
  };

  return (
    <aside className="cf-panel cf-left">
      <ResizeHandle kind="left" />
      <div className="cf-panel-tabs">
        <div className="cf-tab-group" role="tablist" aria-label="Project and Effects">
          <button
            type="button"
            role="tab"
            aria-selected={leftTab === 'project'}
            className={`cf-tab${leftTab === 'project' ? ' cf-tab-active' : ''}`}
            onClick={() => setLeftTab('project')}
          >
            Project
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={leftTab === 'effects'}
            className={`cf-tab${leftTab === 'effects' ? ' cf-tab-active' : ''}`}
            onClick={() => setLeftTab('effects')}
          >
            Effects
          </button>
        </div>
        {leftTab === 'project' && (
          <div className="cf-panel-controls" style={{ gap: '4px', paddingRight: '4px' }}>
            <ImportButton />
            {mediaCount > 0 && (
              <button type="button" className="cf-btn" onClick={() => {
                if (window.confirm('Clear this session? All imported media and edits will be discarded.')) {
                  clearAll();
                }
              }}>
                Clear all
              </button>
            )}
          </div>
        )}
      </div>

      <div className="cf-panel-body">
        {leftTab === 'project' ? (
          <>
            <div
              className={`cf-dropzone${isDragging ? ' cf-dropzone-active' : ''}`}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              Drop video, audio, or image files here
            </div>
            <ImportMessages />
            <MediaList />
          </>
        ) : (
          <EffectsBrowser />
        )}
      </div>
    </aside>
  );
}
