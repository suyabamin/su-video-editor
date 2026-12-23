export type ShortcutAction =
  | 'togglePlay'
  | 'undo'
  | 'redo'
  | 'deleteSelected'
  | 'splitAtPlayhead'
  | 'seekStart'
  | 'seekEnd';

export interface ShortcutEventLike {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  target?: EventTarget | null;
}

/** True when the event target is a text entry surface shortcuts must not hijack. */
export function isEditableTarget(target: EventTarget | null | undefined): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as {
    tagName?: string;
    isContentEditable?: boolean;
    getAttribute?: (name: string) => string | null;
  };
  if (el.isContentEditable) return true;
  const editableAttr = el.getAttribute?.('contenteditable');
  if (editableAttr !== undefined && editableAttr !== null && editableAttr !== 'false') {
    return true;
  }
  const tag = el.tagName?.toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

const SPACE_ACTIVATABLE_ROLES = new Set([
  'button',
  'link',
  'checkbox',
  'radio',
  'switch',
  'tab',
  'menuitem',
  'menuitemcheckbox',
  'menuitemradio',
  'option',
]);

/**
 * True when Space natively activates the focused element (button, link,
 * summary, or an ARIA widget role). The global Space play/pause shortcut
 * must not hijack those: preventing the keydown default would stop the
 * button from activating on keyup.
 */
export function isSpaceActivatableTarget(
  target: EventTarget | null | undefined,
): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as {
    tagName?: string;
    getAttribute?: (name: string) => string | null;
  };
  const tag = el.tagName?.toUpperCase();
  if (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') return true;
  const role = el.getAttribute?.('role')?.toLowerCase();
  return role !== undefined && role !== null && SPACE_ACTIVATABLE_ROLES.has(role);
}

/**
 * Map a keyboard event to an editor action, or null when it is not a
 * shortcut. Pure so it can be unit tested without a DOM.
 * Space play/pause, Ctrl/Cmd+Z undo, Ctrl/Cmd+Shift+Z or Ctrl/Cmd+Y redo,
 * Delete/Backspace delete selected, S split at playhead, Home/End seek.
 * This is the single global shortcut handler (wired in App.tsx); other
 * components must not register their own keydown shortcut handlers.
 */
export function shortcutForEvent(event: ShortcutEventLike): ShortcutAction | null {
  if (isEditableTarget(event.target)) return null;
  const mod = Boolean(event.ctrlKey || event.metaKey);
  const key = event.key;

  if (mod && !event.altKey) {
    if (key.toLowerCase() === 'z') return event.shiftKey ? 'redo' : 'undo';
    if (key.toLowerCase() === 'y') return 'redo';
    return null;
  }
  if (event.altKey) return null;

  switch (key) {
    case ' ':
    case 'Spacebar':
      if (event.shiftKey || isSpaceActivatableTarget(event.target)) return null;
      return 'togglePlay';
    case 'Delete':
    case 'Backspace':
      return 'deleteSelected';
    case 'Home':
      return 'seekStart';
    case 'End':
      return 'seekEnd';
    case 's':
    case 'S':
      return 'splitAtPlayhead';
    default:
      return null;
  }
}
