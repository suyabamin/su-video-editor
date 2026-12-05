import { describe, expect, it } from 'vitest';
import { LARGE_FILE_BYTES, MAX_FILE_BYTES, validateMediaFile } from './fileValidation.ts';

function makeFile(name: string, type: string, sizeBytes = 1024): File {
  const file = new File(['x'], name, { type });
  Object.defineProperty(file, 'size', { value: sizeBytes });
  return file;
}

describe('validateMediaFile', () => {
  it('accepts all supported video, audio, and image MIME types', () => {
    expect(validateMediaFile(makeFile('clip.mp4', 'video/mp4'))).toEqual({
      ok: true,
      kind: 'video',
    });
    expect(validateMediaFile(makeFile('clip.webm', 'video/webm'))).toEqual({
      ok: true,
      kind: 'video',
    });
    expect(validateMediaFile(makeFile('clip.mov', 'video/quicktime'))).toEqual({
      ok: true,
      kind: 'video',
    });
    expect(validateMediaFile(makeFile('song.mp3', 'audio/mpeg'))).toEqual({
      ok: true,
      kind: 'audio',
    });
    expect(validateMediaFile(makeFile('sfx.wav', 'audio/wav'))).toEqual({
      ok: true,
      kind: 'audio',
    });
    expect(validateMediaFile(makeFile('voice.m4a', 'audio/mp4'))).toEqual({
      ok: true,
      kind: 'audio',
    });
    expect(validateMediaFile(makeFile('photo.jpg', 'image/jpeg'))).toEqual({
      ok: true,
      kind: 'image',
    });
    expect(validateMediaFile(makeFile('photo.jpeg', 'image/jpeg'))).toEqual({
      ok: true,
      kind: 'image',
    });
    expect(validateMediaFile(makeFile('overlay.png', 'image/png'))).toEqual({
      ok: true,
      kind: 'image',
    });
  });

  it('falls back to file extension when MIME type is empty or generic', () => {
    expect(validateMediaFile(makeFile('movie.MP4', ''))).toEqual({
      ok: true,
      kind: 'video',
    });
    expect(validateMediaFile(makeFile('track.m4a', 'application/octet-stream'))).toEqual({
      ok: true,
      kind: 'audio',
    });
  });

  it('rejects unsupported files with a clear message', () => {
    expect(validateMediaFile(makeFile('notes.txt', 'text/plain'))).toEqual({
      ok: false,
      error: 'Unsupported file: notes.txt. Supported: MP4, WebM, MOV, MP3, WAV, M4A, JPG, PNG.',
    });
  });

  it('rejects zero-byte files', () => {
    expect(validateMediaFile(makeFile('empty.mp4', 'video/mp4', 0))).toEqual({
      ok: false,
      error: 'empty.mp4 is empty.',
    });
  });

  it('allows files over 500 MB with a warning', () => {
    const result = validateMediaFile(makeFile('huge.mp4', 'video/mp4', LARGE_FILE_BYTES + 1));
    expect(result).toEqual({
      ok: true,
      kind: 'video',
      warning: 'huge.mp4 is larger than 500 MB. Editing may be slow or run out of memory.',
    });
  });

  it('rejects files over 2 GB with a clear message', () => {
    expect(validateMediaFile(makeFile('giant.mp4', 'video/mp4', MAX_FILE_BYTES + 1))).toEqual({
      ok: false,
      error: 'giant.mp4 is over 2 GB and cannot be opened in the browser.',
    });
    expect(validateMediaFile(makeFile('limit.mp4', 'video/mp4', MAX_FILE_BYTES))).toEqual({
      ok: true,
      kind: 'video',
      warning: 'limit.mp4 is larger than 500 MB. Editing may be slow or run out of memory.',
    });
  });
});
