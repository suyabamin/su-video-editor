import type { MediaKind } from '../engine/types.ts';

export const LARGE_FILE_BYTES = 524288000;
export const MAX_FILE_BYTES = 2 * 1024 * 1024 * 1024;

export type ValidationResult =
  { ok: true; kind: MediaKind; warning?: string } | { ok: false; error: string };

const MIME_TO_KIND: Record<string, MediaKind> = {
  'video/mp4': 'video',
  'video/webm': 'video',
  'video/quicktime': 'video',
  'audio/mpeg': 'audio',
  'audio/wav': 'audio',
  'audio/mp4': 'audio',
  'image/jpeg': 'image',
  'image/png': 'image',
};

const EXT_TO_KIND: Record<string, MediaKind> = {
  '.mp4': 'video',
  '.webm': 'video',
  '.mov': 'video',
  '.mp3': 'audio',
  '.wav': 'audio',
  '.m4a': 'audio',
  '.jpg': 'image',
  '.jpeg': 'image',
  '.png': 'image',
};

function getExtension(name: string): string {
  const dotIndex = name.lastIndexOf('.');
  if (dotIndex < 0) return '';
  return name.slice(dotIndex).toLowerCase();
}

function detectMediaKind(file: File): MediaKind | null {
  const mime = file.type.toLowerCase().trim();
  if (mime && mime in MIME_TO_KIND) {
    return MIME_TO_KIND[mime];
  }
  const ext = getExtension(file.name);
  if (ext && ext in EXT_TO_KIND) {
    return EXT_TO_KIND[ext];
  }
  return null;
}

/** Validate a user-selected media file by MIME type, extension fallback, and size. */
export function validateMediaFile(file: File): ValidationResult {
  const kind = detectMediaKind(file);
  if (!kind) {
    return {
      ok: false,
      error: `Unsupported file: ${file.name}. Supported: MP4, WebM, MOV, MP3, WAV, M4A, JPG, PNG.`,
    };
  }

  if (file.size === 0) {
    return {
      ok: false,
      error: `${file.name} is empty.`,
    };
  }

  if (file.size > MAX_FILE_BYTES) {
    return {
      ok: false,
      error: `${file.name} is over 2 GB and cannot be opened in the browser.`,
    };
  }

  if (file.size > LARGE_FILE_BYTES) {
    return {
      ok: true,
      kind,
      warning: `${file.name} is larger than 500 MB. Editing may be slow or run out of memory.`,
    };
  }

  return { ok: true, kind };
}
