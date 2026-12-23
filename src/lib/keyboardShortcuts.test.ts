import { describe, expect, it } from 'vitest';
import {
  isEditableTarget,
  isSpaceActivatableTarget,
  shortcutForEvent,
} from './keyboardShortcuts.ts';

describe('shortcutForEvent', () => {
  it('maps Space to togglePlay', () => {
    expect(shortcutForEvent({ key: ' ' })).toBe('togglePlay');
  });

  it('maps Ctrl+Z / Cmd+Z to undo and Shift variant to redo', () => {
    expect(shortcutForEvent({ key: 'z', ctrlKey: true })).toBe('undo');
    expect(shortcutForEvent({ key: 'z', metaKey: true })).toBe('undo');
    expect(shortcutForEvent({ key: 'Z', ctrlKey: true, shiftKey: true })).toBe('redo');
    expect(shortcutForEvent({ key: 'Z', metaKey: true, shiftKey: true })).toBe('redo');
  });

  it('maps Delete, S, Home, End', () => {
    expect(shortcutForEvent({ key: 'Delete' })).toBe('deleteSelected');
    expect(shortcutForEvent({ key: 's' })).toBe('splitAtPlayhead');
    expect(shortcutForEvent({ key: 'S', shiftKey: true })).toBe('splitAtPlayhead');
    expect(shortcutForEvent({ key: 'Home' })).toBe('seekStart');
    expect(shortcutForEvent({ key: 'End' })).toBe('seekEnd');
  });

  it('ignores modified and unrelated keys', () => {
    expect(shortcutForEvent({ key: 's', ctrlKey: true })).toBeNull();
    expect(shortcutForEvent({ key: ' ', altKey: true })).toBeNull();
    expect(shortcutForEvent({ key: 'a' })).toBeNull();
    // Backspace deletes the selected clip (preserved from the former
    // EditToolbar handler, now centralized in App).
    expect(shortcutForEvent({ key: 'Backspace' })).toBe('deleteSelected');
  });

  it('does not hijack text inputs', () => {
    const input = document.createElement('input');
    const textarea = document.createElement('textarea');
    const select = document.createElement('select');
    expect(shortcutForEvent({ key: ' ', target: input })).toBeNull();
    expect(shortcutForEvent({ key: 'z', ctrlKey: true, target: textarea })).toBeNull();
    expect(shortcutForEvent({ key: 'Delete', target: select })).toBeNull();
    expect(isEditableTarget(input)).toBe(true);
    expect(isEditableTarget(document.createElement('div'))).toBe(false);
    expect(isEditableTarget(null)).toBe(false);
  });

  it('does not hijack Space on focused buttons, links, or ARIA widgets', () => {
    const button = document.createElement('button');
    const link = document.createElement('a');
    const summary = document.createElement('summary');
    const roleButton = document.createElement('div');
    roleButton.setAttribute('role', 'button');
    const checkbox = document.createElement('div');
    checkbox.setAttribute('role', 'checkbox');
    for (const el of [button, link, summary, roleButton, checkbox]) {
      expect(isSpaceActivatableTarget(el)).toBe(true);
      expect(shortcutForEvent({ key: ' ', target: el })).toBeNull();
    }
    // Space still toggles playback from non-interactive surfaces.
    expect(shortcutForEvent({ key: ' ', target: document.body })).toBe('togglePlay');
    expect(isSpaceActivatableTarget(document.createElement('div'))).toBe(false);
    expect(isSpaceActivatableTarget(null)).toBe(false);
    // Editor keys still work when a button has focus.
    expect(shortcutForEvent({ key: 's', target: button })).toBe('splitAtPlayhead');
    expect(shortcutForEvent({ key: 'z', ctrlKey: true, target: button })).toBe('undo');
  });

  it('protects contenteditable elements', () => {
    const editable = document.createElement('div');
    editable.setAttribute('contenteditable', 'true');
    expect(isEditableTarget(editable)).toBe(true);
    expect(shortcutForEvent({ key: ' ', target: editable })).toBeNull();
    expect(shortcutForEvent({ key: 'Delete', target: editable })).toBeNull();
  });

  it('maps Ctrl/Cmd+Y to redo and Backspace to delete', () => {
    expect(shortcutForEvent({ key: 'y', ctrlKey: true })).toBe('redo');
    expect(shortcutForEvent({ key: 'Y', metaKey: true })).toBe('redo');
    expect(shortcutForEvent({ key: 'Backspace', target: document.body })).toBe(
      'deleteSelected',
    );
    const input = document.createElement('input');
    expect(shortcutForEvent({ key: 'Backspace', target: input })).toBeNull();
  });
});
