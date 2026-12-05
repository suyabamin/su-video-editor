import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useEditorStore } from '../../store/editorStore.ts';
import { EditToolbar } from './EditToolbar.tsx';

const initialUndo = useEditorStore.getState().undo;
const initialSplit = useEditorStore.getState().splitClipAtPlayhead;
const initialDelete = useEditorStore.getState().deleteSelectedClip;

describe('EditToolbar', () => {
  beforeEach(() => {
    useEditorStore.setState({
      undo: initialUndo,
      splitClipAtPlayhead: initialSplit,
      deleteSelectedClip: initialDelete,
    });
    useEditorStore.getState().clearAll();
  });

  afterEach(() => {
    cleanup();
    useEditorStore.setState({
      undo: initialUndo,
      splitClipAtPlayhead: initialSplit,
      deleteSelectedClip: initialDelete,
    });
    useEditorStore.getState().clearAll();
    vi.restoreAllMocks();
  });

  it('disables Split and Delete with no selection and enables them when selected', () => {
    render(<EditToolbar />);
    expect(screen.getByRole('button', { name: 'Split at playhead' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Delete clip' })).toBeDisabled();

    act(() => {
      useEditorStore.setState({ selectedClipId: 'c1' });
    });
    expect(screen.getByRole('button', { name: 'Split at playhead' })).not.toBeDisabled();
    expect(screen.getByRole('button', { name: 'Delete clip' })).not.toBeDisabled();
  });

  it('calls undo on Ctrl+Z keyboard shortcut', () => {
    const undoSpy = vi.fn();
    useEditorStore.setState({ undo: undoSpy });

    render(<EditToolbar />);
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });

    expect(undoSpy).toHaveBeenCalledTimes(1);
  });

  it('calls split on S and delete on Delete shortcut', () => {
    const splitSpy = vi.fn();
    const deleteSpy = vi.fn();
    useEditorStore.setState({
      splitClipAtPlayhead: splitSpy,
      deleteSelectedClip: deleteSpy,
    });

    render(<EditToolbar />);
    fireEvent.keyDown(window, { key: 's' });
    expect(splitSpy).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: 'Delete' });
    expect(deleteSpy).toHaveBeenCalledTimes(1);
  });
});
