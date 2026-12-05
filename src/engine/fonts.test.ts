import { describe, expect, it } from 'vitest';
import { DEFAULT_FONT_ID, FONTS, fontById } from './fonts.ts';

describe('fonts registry', () => {
  it('resolves every registered font id and flags Bangla support', () => {
    expect(FONTS).toHaveLength(3);
    expect(fontById('roboto-regular')).toMatchObject({
      label: 'Roboto',
      file: '/fonts/roboto-regular.ttf',
      family: 'CF-roboto-regular',
      supportsBangla: false,
    });
    expect(fontById('imperial-script-regular')).toMatchObject({
      label: 'Imperial Script',
      file: '/fonts/imperial-script-regular.ttf',
      family: 'CF-imperial-script-regular',
      supportsBangla: false,
    });
    expect(fontById('tiro-bangla-regular')).toMatchObject({
      label: 'Tiro Bangla',
      file: '/fonts/tiro-bangla-regular.ttf',
      family: 'CF-tiro-bangla-regular',
      supportsBangla: true,
    });
  });

  it('falls back to DEFAULT_FONT_ID for missing or unknown ids', () => {
    expect(fontById(undefined).id).toBe(DEFAULT_FONT_ID);
    expect(fontById('').id).toBe(DEFAULT_FONT_ID);
    expect(fontById('unknown-font').id).toBe(DEFAULT_FONT_ID);
  });

  it('has unique CSS font family names and ids', () => {
    const ids = FONTS.map((f) => f.id);
    const families = FONTS.map((f) => f.family);
    expect(new Set(ids).size).toBe(FONTS.length);
    expect(new Set(families).size).toBe(FONTS.length);
  });
});
