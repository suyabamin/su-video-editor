import { create } from 'zustand';
import type { MediaAsset, MediaId, MediaKind } from '../engine/types.ts';
import { createBlobUrl, revokeAllBlobUrls, revokeBlobUrl } from '../lib/blobUrls.ts';
import { validateMediaFile } from '../lib/fileValidation.ts';

export interface MediaMetadata {
  durationSec: number;
  width?: number;
  height?: number;
}

function loadElementMetadata(file: File, kind: MediaKind): Promise<MediaMetadata> {
  return new Promise((resolve, reject) => {
    const tempUrl = URL.createObjectURL(file);

    if (kind === 'image') {
      const img = new Image();
      const cleanup = () => {
        img.onload = null;
        img.onerror = null;
        img.src = '';
        URL.revokeObjectURL(tempUrl);
      };
      img.onload = () => {
        const width = img.naturalWidth || undefined;
        const height = img.naturalHeight || undefined;
        cleanup();
        resolve({ durationSec: 0, width, height });
      };
      img.onerror = () => {
        cleanup();
        reject(new Error('Failed to load image metadata'));
      };
      img.src = tempUrl;
      return;
    }

    const mediaEl = document.createElement(kind === 'video' ? 'video' : 'audio');
    mediaEl.preload = 'metadata';

    const cleanup = () => {
      mediaEl.onloadedmetadata = null;
      mediaEl.onerror = null;
      mediaEl.removeAttribute('src');
      if (typeof mediaEl.load === 'function') {
        mediaEl.load();
      }
      URL.revokeObjectURL(tempUrl);
    };

    mediaEl.onloadedmetadata = () => {
      const rawDuration = mediaEl.duration;
      const durationSec = Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : 0;
      const metadata: MediaMetadata = { durationSec };
      if (kind === 'video' && mediaEl instanceof HTMLVideoElement) {
        if (mediaEl.videoWidth > 0) metadata.width = mediaEl.videoWidth;
        if (mediaEl.videoHeight > 0) metadata.height = mediaEl.videoHeight;
      }
      cleanup();
      resolve(metadata);
    };

    mediaEl.onerror = () => {
      cleanup();
      reject(new Error('Failed to load media metadata'));
    };

    mediaEl.src = tempUrl;
  });
}

export const mediaMetadataLoader = {
  load: loadElementMetadata,
};

export interface EditorState {
  media: Record<MediaId, MediaAsset>;
  mediaOrder: MediaId[];
  importErrors: string[];
  importWarnings: string[];
  selectedMediaId: MediaId | null;
  playhead: number;
  isPlaying: boolean;
  zoom: number;
  timelineDuration: number;
  importFiles: (files: File[]) => Promise<void>;
  removeMedia: (id: MediaId) => void;
  clearAll: () => void;
  clearImportMessages: () => void;
  selectMedia: (id: MediaId | null) => void;
  setPlayhead: (sec: number) => void;
  setIsPlaying: (v: boolean) => void;
  setZoom: (z: number) => void;
}

const DEFAULT_IMAGE_DURATION_SEC = 10;
const MIN_ZOOM = 10;
const MAX_ZOOM = 200;
const DEFAULT_ZOOM = 50;

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export const useEditorStore = create<EditorState>((set, get) => ({
  media: {},
  mediaOrder: [],
  importErrors: [],
  importWarnings: [],
  selectedMediaId: null,
  playhead: 0,
  isPlaying: false,
  zoom: DEFAULT_ZOOM,
  timelineDuration: 0,

  importFiles: async (files: File[]) => {
    const errors: string[] = [];
    const warnings: string[] = [];
    const addedAssets: MediaAsset[] = [];

    for (const file of files) {
      const validation = validateMediaFile(file);
      if (!validation.ok) {
        errors.push(validation.error);
        continue;
      }

      if (validation.warning) {
        warnings.push(validation.warning);
      }

      const url = createBlobUrl(file);
      let metadata: MediaMetadata = { durationSec: 0 };
      try {
        metadata = await mediaMetadataLoader.load(file, validation.kind);
      } catch {
        warnings.push(`Could not read metadata for ${file.name}.`);
      }

      addedAssets.push({
        id: crypto.randomUUID(),
        name: file.name,
        kind: validation.kind,
        mimeType: file.type,
        sizeBytes: file.size,
        url,
        durationSec: metadata.durationSec,
        width: metadata.width,
        height: metadata.height,
      });
    }

    set((state) => {
      if (addedAssets.length === 0) {
        return {
          importErrors: errors,
          importWarnings: warnings,
        };
      }

      const nextMedia = { ...state.media };
      const nextOrder = [...state.mediaOrder];
      for (const asset of addedAssets) {
        nextMedia[asset.id] = asset;
        nextOrder.push(asset.id);
      }

      return {
        media: nextMedia,
        mediaOrder: nextOrder,
        importErrors: errors,
        importWarnings: warnings,
      };
    });
  },

  removeMedia: (id: MediaId) => {
    const asset = get().media[id];
    if (!asset) {
      return;
    }
    revokeBlobUrl(asset.url);
    set((state) => {
      const nextMedia = { ...state.media };
      delete nextMedia[id];
      const wasSelected = state.selectedMediaId === id;
      return {
        media: nextMedia,
        mediaOrder: state.mediaOrder.filter((itemId) => itemId !== id),
        ...(wasSelected
          ? {
              selectedMediaId: null,
              playhead: 0,
              isPlaying: false,
              timelineDuration: 0,
            }
          : {}),
      };
    });
  },

  clearAll: () => {
    revokeAllBlobUrls();
    set({
      media: {},
      mediaOrder: [],
      importErrors: [],
      importWarnings: [],
      selectedMediaId: null,
      playhead: 0,
      isPlaying: false,
      zoom: DEFAULT_ZOOM,
      timelineDuration: 0,
    });
  },

  clearImportMessages: () => {
    set({
      importErrors: [],
      importWarnings: [],
    });
  },

  selectMedia: (id: MediaId | null) => {
    if (id === null) {
      set({
        selectedMediaId: null,
        playhead: 0,
        isPlaying: false,
        timelineDuration: 0,
      });
      return;
    }
    const asset = get().media[id];
    if (!asset) {
      set({
        selectedMediaId: null,
        playhead: 0,
        isPlaying: false,
        timelineDuration: 0,
      });
      return;
    }
    const duration =
      asset.kind === 'image' ? DEFAULT_IMAGE_DURATION_SEC : Math.max(0, asset.durationSec);
    set({
      selectedMediaId: id,
      playhead: 0,
      isPlaying: false,
      timelineDuration: duration,
    });
  },

  setPlayhead: (sec: number) => {
    set((state) => ({
      playhead: clamp(sec, 0, state.timelineDuration),
    }));
  },

  setIsPlaying: (v: boolean) => {
    set({ isPlaying: v });
  },

  setZoom: (z: number) => {
    set({ zoom: clamp(z, MIN_ZOOM, MAX_ZOOM) });
  },
}));
