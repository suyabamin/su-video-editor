import { useEffect } from 'react';
import { canRedo as checkCanRedo, canUndo as checkCanUndo } from '../../lib/snapshot.ts';
import { useEditorStore } from '../../store/editorStore.ts';

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export function EditToolbar() {
  const selectedClipId = useEditorStore((s) => s.selectedClipId);
  const history = useEditorStore((s) => s.history);
  const addTextClip = useEditorStore((s) => s.addTextClip);
  const splitClipAtPlayhead = useEditorStore((s) => s.splitClipAtPlayhead);
  const deleteSelectedClip = useEditorStore((s) => s.deleteSelectedClip);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);

  const canUndo = checkCanUndo(history);
  const canRedo = checkCanRedo(history);
  const hasSelectedClip = selectedClipId !== null;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isEditableTarget(event.target)) {
        return;
      }

      const key = event.key.toLowerCase();
      const mod = event.ctrlKey || event.metaKey;

      if (event.code === 'Space' || event.key === ' ') {
        event.preventDefault();
        const state = useEditorStore.getState();
        state.setIsPlaying(!state.isPlaying);
        return;
      }

      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        useEditorStore.getState().deleteSelectedClip();
        return;
      }

      if (mod && key === 'z') {
        event.preventDefault();
        if (event.shiftKey) {
          useEditorStore.getState().redo();
        } else {
          useEditorStore.getState().undo();
        }
        return;
      }

      if (mod && key === 'y') {
        event.preventDefault();
        useEditorStore.getState().redo();
        return;
      }

      if (!mod && !event.altKey && key === 's') {
        event.preventDefault();
        useEditorStore.getState().splitClipAtPlayhead();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  return (
    <div className="cf-edit-toolbar">
      <button type="button" className="cf-btn" aria-label="Add text" onClick={() => addTextClip()}>
        Add text
      </button>
      <button
        type="button"
        className="cf-btn"
        aria-label="Split at playhead"
        disabled={!hasSelectedClip}
        onClick={splitClipAtPlayhead}
      >
        Split
      </button>
      <button
        type="button"
        className="cf-btn"
        aria-label="Delete clip"
        disabled={!hasSelectedClip}
        onClick={deleteSelectedClip}
      >
        Delete
      </button>
      <button type="button" className="cf-btn" disabled={!canUndo} onClick={undo}>
        Undo
      </button>
      <button type="button" className="cf-btn" disabled={!canRedo} onClick={redo}>
        Redo
      </button>
    </div>
  );
}
