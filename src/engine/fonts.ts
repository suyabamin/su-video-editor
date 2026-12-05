export interface FontEntry {
  id: string;
  label: string;
  file: string;
  family: string;
  supportsBangla: boolean;
}

export const DEFAULT_FONT_ID = 'roboto-regular';

export const FONTS: readonly FontEntry[] = [
  {
    id: 'roboto-regular',
    label: 'Roboto',
    file: '/fonts/roboto-regular.ttf',
    family: 'CF-roboto-regular',
    supportsBangla: false,
  },
  {
    id: 'imperial-script-regular',
    label: 'Imperial Script',
    file: '/fonts/imperial-script-regular.ttf',
    family: 'CF-imperial-script-regular',
    supportsBangla: false,
  },
  {
    id: 'tiro-bangla-regular',
    label: 'Tiro Bangla',
    file: '/fonts/tiro-bangla-regular.ttf',
    family: 'CF-tiro-bangla-regular',
    supportsBangla: true,
  },
];

/** Look up a bundled font by id, falling back to the default Roboto font if unknown. */
export function fontById(id?: string): FontEntry {
  if (id) {
    const found = FONTS.find((entry) => entry.id === id);
    if (found) {
      return found;
    }
  }
  return FONTS[0];
}
