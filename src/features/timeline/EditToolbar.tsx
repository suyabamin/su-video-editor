import { useEffect } from 'react';
import {
  isEditableTarget,
  isSpaceActivatableTarget,
} from '../../lib/keyboardShortcuts.ts';
import { canRedo as checkCanRedo, canUndo as checkCanUndo } from '../../lib/snapshot.ts';
import { useEditorStore } from '../../store/editorStore.ts';


export function EditToolbar() {
  const selectedClipId = useEditorStore((s) => s.selectedClipId);
  const history = useEditorStore((s) => s.history);
  const snapEnabled = useEditorStore((s) => s.snapEnabled);
  const addTextClip = useEditorStore((s) => s.addTextClip);
  const addAdjustmentClip = useEditorStore((s) => s.addAdjustmentClip);
  const createNestedSequence = useEditorStore((s) => s.createNestedSequence);
  const splitClipAtPlayhead = useEditorStore((s) => s.splitClipAtPlayhead);
  const duplicateSelectedClip = useEditorStore((s) => s.duplicateSelectedClip);
  const deleteSelectedClip = useEditorStore((s) => s.deleteSelectedClip);
  const rippleDeleteSelectedClip = useEditorStore((s) => s.rippleDeleteSelectedClip);
  const setSnapEnabled = useEditorStore((s) => s.setSnapEnabled);
  const undo = useEditorStore((s) => s.undo);
  const trimMode = useEditorStore((s) => s.trimMode);
  const setTrimMode = useEditorStore((s) => s.setTrimMode);
  const addMarkerAtPlayhead = useEditorStore((s) => s.addMarkerAtPlayhead);
  const jumpToMarker = useEditorStore((s) => s.jumpToMarker);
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
        // Let Space activate a focused button/link/widget natively.
        if (isSpaceActivatableTarget(event.target)) {
          return;
        }
        event.preventDefault();
        const state = useEditorStore.getState();
        state.setIsPlaying(!state.isPlaying);
        return;
      }

      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        if (event.shiftKey) {
          useEditorStore.getState().rippleDeleteSelectedClip();
        } else {
          useEditorStore.getState().deleteSelectedClip();
        }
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

      if (mod && key === 'd') {
        event.preventDefault();
        useEditorStore.getState().duplicateSelectedClip();
        return;
      }

      if (!mod && !event.altKey) {
        if (key === 's') {
          event.preventDefault();
          useEditorStore.getState().splitClipAtPlayhead();
          return;
        }
        if (key === 'm') {
          event.preventDefault();
          if (event.shiftKey) useEditorStore.getState().jumpToMarker('next');
          else useEditorStore.getState().addMarkerAtPlayhead();
          return;
        }
        if (key === 'q') {
          event.preventDefault();
          useEditorStore.getState().rippleTrimSelectedToPlayhead('left');
          return;
        }
        if (key === 'w') {
          event.preventDefault();
          useEditorStore.getState().rippleTrimSelectedToPlayhead('right');
          return;
        }
        if (key === 'v') {
          useEditorStore.getState().setActiveTool('select');
          return;
        }
        if (key === 'c') {
          useEditorStore.getState().setActiveTool('razor');
          return;
        }
        if (key === 'h') {
          useEditorStore.getState().setActiveTool('hand');
          return;
        }
        if (key === 'z') {
          useEditorStore.getState().setActiveTool('zoom');
          return;
        }
        if (key === 'arrowleft') {
          event.preventDefault();
          useEditorStore.getState().stepPlayheadFrame(-1);
          return;
        }
        if (key === 'arrowright') {
          event.preventDefault();
          useEditorStore.getState().stepPlayheadFrame(1);
          return;
        }
        if (key === 'home') {
          event.preventDefault();
          useEditorStore.getState().setPlayhead(0);
          return;
        }
        if (key === 'end') {
          event.preventDefault();
          const state = useEditorStore.getState();
          state.setPlayhead(state.timelineDuration);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  return (
    <div className="cf-edit-toolbar">
      <button
        type="button"
        className={`cf-btn${snapEnabled ? ' cf-btn-active' : ''}`}
        aria-label="Toggle snapping"
        aria-pressed={snapEnabled}
        onClick={() => setSnapEnabled(!snapEnabled)}
        title="Snap clips to edges and playhead"
      >
        Snap
      </button>
      <button type="button" className="cf-btn" aria-label="Add text" onClick={() => addTextClip()}>
        Add text
      </button>
      <button type="button" className="cf-btn" aria-label="Add adjustment layer" title="Add adjustment layer at playhead" onClick={() => addAdjustmentClip()}>
        Adjustment
      </button>
      <button type="button" className="cf-btn" aria-label="Create nested sequence" title="Snapshot current timeline as a nested sequence clip" onClick={createNestedSequence}>
        Nest
      </button>
      <button
        type="button"
        className="cf-btn"
        aria-label="Split at playhead"
        disabled={!hasSelectedClip}
        onClick={splitClipAtPlayhead}
        title="Split selected clip at playhead (S)"
      >
        Split
      </button>
      <button
        type="button"
        className="cf-btn"
        aria-label="Duplicate clip"
        disabled={!hasSelectedClip}
        onClick={duplicateSelectedClip}
        title="Duplicate selected clip (Ctrl+D)"
      >
        Duplicate
      </button>
      <button
        type="button"
        className="cf-btn"
        aria-label="Ripple delete"
        disabled={!hasSelectedClip}
        onClick={rippleDeleteSelectedClip}
        title="Delete clip and close gap (Shift+Delete)"
      >
        Ripple Del
      </button>
      <button
        type="button"
        className="cf-btn"
        aria-label="Delete clip"
        disabled={!hasSelectedClip}
        onClick={deleteSelectedClip}
        title="Delete selected clip (Delete)"
      >
        Delete
      </button>
      <span className="cf-trim-modes" role="group" aria-label="Trim mode">
        {(['normal', 'ripple', 'roll', 'slip', 'slide'] as const).map((mode) => (
          <button key={mode} type="button"
            className={`cf-btn${trimMode === mode ? ' cf-btn-active' : ''}`}
            aria-label={`Trim mode ${mode}`} aria-pressed={trimMode === mode}
            title={mode === 'normal' ? 'Normal trim/move' : `${mode[0].toUpperCase()}${mode.slice(1)} trim (drag clip ${mode === 'slip' || mode === 'slide' ? 'body' : 'edge'})`}
            onClick={() => setTrimMode(mode)}>
            {mode[0].toUpperCase() + mode.slice(1)}
          </button>
        ))}
      </span>
      <button type="button" className="cf-btn" aria-label="Add marker" title="Add marker at playhead (M)" onClick={addMarkerAtPlayhead}>
        Marker
      </button>
      <button type="button" className="cf-btn" aria-label="Previous marker" onClick={() => jumpToMarker('prev')}>|◀</button>
      <button type="button" className="cf-btn" aria-label="Next marker" title="Next marker (Shift+M)" onClick={() => jumpToMarker('next')}>▶|</button>
      <button type="button" className="cf-btn" disabled={!canUndo} onClick={undo}>
        Undo
      </button>
      <button type="button" className="cf-btn" disabled={!canRedo} onClick={redo}>
        Redo
      </button>
    </div>
  );
}
