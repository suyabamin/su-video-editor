import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  activeBlobUrlCount,
  createBlobUrl,
  revokeAllBlobUrls,
  revokeBlobUrl,
} from './blobUrls.ts';

describe('blobUrls lifecycle', () => {
  let counter = 0;
  const createSpy = vi.fn((file: File) => `blob:test/${++counter}-${file.name}`);
  const revokeSpy = vi.fn();

  beforeEach(() => {
    counter = 0;
    createSpy.mockClear();
    revokeSpy.mockClear();
    vi.stubGlobal(
      'URL',
      Object.assign(URL, {
        createObjectURL: createSpy,
        revokeObjectURL: revokeSpy,
      }),
    );
  });

  afterEach(() => {
    revokeAllBlobUrls();
  });

  it('tracks created URLs and removes them on revoke', () => {
    const file = new File(['abc'], 'a.mp4', { type: 'video/mp4' });
    const url = createBlobUrl(file);
    expect(url).toBe('blob:test/1-a.mp4');
    expect(activeBlobUrlCount()).toBe(1);

    revokeBlobUrl(url);
    expect(revokeSpy).toHaveBeenCalledWith(url);
    expect(activeBlobUrlCount()).toBe(0);
  });

  it('treats revoking an unknown URL as a no-op', () => {
    revokeBlobUrl('blob:unknown/123');
    expect(revokeSpy).not.toHaveBeenCalled();
    expect(activeBlobUrlCount()).toBe(0);
  });

  it('revokes all active URLs on revokeAllBlobUrls', () => {
    const u1 = createBlobUrl(new File(['1'], 'one.png', { type: 'image/png' }));
    const u2 = createBlobUrl(new File(['2'], 'two.mp3', { type: 'audio/mpeg' }));
    expect(activeBlobUrlCount()).toBe(2);

    revokeAllBlobUrls();
    expect(revokeSpy).toHaveBeenCalledTimes(2);
    expect(revokeSpy).toHaveBeenCalledWith(u1);
    expect(revokeSpy).toHaveBeenCalledWith(u2);
    expect(activeBlobUrlCount()).toBe(0);
  });
});
