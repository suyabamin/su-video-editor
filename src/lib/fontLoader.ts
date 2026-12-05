import type { FontEntry } from '../engine/fonts.ts';

const loadedFontIds = new Set<string>();
const pendingFontLoads = new Map<string, Promise<void>>();

/** Return whether the given font id has been loaded into document.fonts. */
export function isFontLoaded(fontId: string): boolean {
  return loadedFontIds.has(fontId);
}

/** Reset internal loaded font cache (intended for unit tests). */
export function clearFontCache(): void {
  loadedFontIds.clear();
  pendingFontLoads.clear();
}

/** Load a registered font into document.fonts once via same-origin fetch + FontFace. */
export function loadFont(entry: FontEntry): Promise<void> {
  if (loadedFontIds.has(entry.id)) {
    return Promise.resolve();
  }
  const existing = pendingFontLoads.get(entry.id);
  if (existing) {
    return existing;
  }

  const task = (async () => {
    try {
      const response = await fetch(entry.file);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const buffer = await response.arrayBuffer();
      const face = new FontFace(entry.family, buffer);
      const loadedFace = await face.load();
      document.fonts.add(loadedFace);
      loadedFontIds.add(entry.id);
    } catch {
      throw new Error(
        `Font failed to load: ${entry.label}. Check that ${entry.file} exists in public/fonts/.`,
      );
    } finally {
      pendingFontLoads.delete(entry.id);
    }
  })();

  pendingFontLoads.set(entry.id, task);
  return task;
}
