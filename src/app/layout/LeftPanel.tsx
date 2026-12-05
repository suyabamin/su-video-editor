import { useState, type DragEvent } from 'react';
import { ImportButton } from '../../features/media/ImportButton.tsx';
import { ImportMessages } from '../../features/media/ImportMessages.tsx';
import { MediaList } from '../../features/media/MediaList.tsx';
import { useEditorStore } from '../../store/editorStore.ts';

export function LeftPanel() {
  const [isDragging, setIsDragging] = useState(false);
  const mediaCount = useEditorStore((s) => s.mediaOrder.length);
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
      <div className="cf-panel-header">
        <h2>Media</h2>
        <div className="cf-panel-controls">
          <ImportButton />
          {mediaCount > 0 && (
            <button type="button" className="cf-btn" onClick={clearAll}>
              Clear all
            </button>
          )}
        </div>
      </div>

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
    </aside>
  );
}
