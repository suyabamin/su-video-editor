import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { CaptionPanel } from '../features/text/CaptionPanel.tsx';
import { Transport } from '../features/preview/Transport.tsx';
import { useEditorStore } from './editorStore.ts';

describe('phase 8 store and UI', () => {
  beforeEach(() => {
    useEditorStore.getState().clearAll();
  });

  it('adds, edits, imports, undo-restores captions', () => {
    const store = useEditorStore.getState();
    store.addCaption('First caption', 0.5, 2);
    expect(useEditorStore.getState().captions).toHaveLength(1);
    const id = useEditorStore.getState().captions[0].id;
    useEditorStore.getState().updateCaption(id, { text: 'Edited caption' });
    expect(useEditorStore.getState().captions[0].text).toBe('Edited caption');
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().captions[0].text).toBe('First caption');
    expect(useEditorStore.getState().importSrt('1\n00:00:01,000 --> 00:00:03,000\nImported line\n')).toBe(1);
    expect(useEditorStore.getState().captions[0].text).toBe('Imported line');
  });

  it('renders caption panel and preview performance controls', () => {
    useEditorStore.getState().addCaption('Visible caption', 0, 2);
    render(<><CaptionPanel /><Transport /></>);
    expect(screen.getByRole('button', { name: 'Add caption at playhead' })).toBeTruthy();
    expect(screen.getByLabelText('Caption text')).toHaveProperty('value', 'Visible caption');
    const scale = screen.getByLabelText('Preview resolution');
    fireEvent.change(scale, { target: { value: '0.25' } });
    expect(useEditorStore.getState().previewScale).toBe(0.25);
    expect(screen.getByLabelText('Preview performance')).toBeTruthy();
  });
});
