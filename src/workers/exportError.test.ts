import { describe, expect, it } from 'vitest';
import { formatExportErrorMessage, OOM_EXPORT_ERROR_MESSAGE } from './exportError.ts';

describe('formatExportErrorMessage', () => {
  it('maps WASM and FFmpeg memory errors to a friendly OOM message', () => {
    expect(formatExportErrorMessage(new Error('Aborted(OOM)'))).toBe(OOM_EXPORT_ERROR_MESSAGE);
    expect(formatExportErrorMessage(new Error('Cannot enlarge memory arrays'))).toBe(
      OOM_EXPORT_ERROR_MESSAGE,
    );
    expect(
      formatExportErrorMessage(new Error('FFmpeg encoding failed with exit code 1.'), [
        'Error allocating frame: Out of memory',
      ]),
    ).toBe(OOM_EXPORT_ERROR_MESSAGE);
  });

  it('preserves non-memory error messages and falls back safely', () => {
    expect(formatExportErrorMessage(new Error('Invalid codec'))).toBe('Invalid codec');
    expect(formatExportErrorMessage(null)).toBe('Export failed.');
    expect(
      formatExportErrorMessage(new Error('FFmpeg encoding failed with exit code 1.'), [
        "No such filter: 'despill'",
      ]),
    ).toContain("No such filter: 'despill'");
  });
});
