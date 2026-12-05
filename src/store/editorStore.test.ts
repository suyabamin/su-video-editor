import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { activeBlobUrlCount, revokeAllBlobUrls } from '../lib/blobUrls.ts';
import { mediaMetadataLoader, useEditorStore } from './editorStore.ts';

describe('useEditorStore media import', () => {
  let blobIndex = 0;

  beforeEach(() => {
    blobIndex = 0;
    useEditorStore.getState().clearAll();
    vi.stubGlobal(
      'URL',
      Object.assign(URL, {
        createObjectURL: vi.fn((file: File) => `blob:store/${++blobIndex}-${file.name}`),
        revokeObjectURL: vi.fn(),
      }),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    useEditorStore.getState().clearAll();
    revokeAllBlobUrls();
  });

  it('adds an error and no asset for an unsupported file', async () => {
    const badFile = new File(['hello'], 'readme.txt', { type: 'text/plain' });

    await useEditorStore.getState().importFiles([badFile]);

    const state = useEditorStore.getState();
    expect(state.mediaOrder).toHaveLength(0);
    expect(Object.keys(state.media)).toHaveLength(0);
    expect(state.importErrors).toEqual([
      'Unsupported file: readme.txt. Supported: MP4, WebM, MOV, MP3, WAV, M4A, JPG, PNG.',
    ]);
    expect(activeBlobUrlCount()).toBe(0);
  });

  it('imports a valid image using mocked metadata and tracks it in mediaOrder', async () => {
    vi.spyOn(mediaMetadataLoader, 'load').mockResolvedValue({
      durationSec: 0,
      width: 1920,
      height: 1080,
    });
    const imageFile = new File(['img-bytes'], 'photo.png', { type: 'image/png' });

    await useEditorStore.getState().importFiles([imageFile]);

    const state = useEditorStore.getState();
    expect(state.importErrors).toEqual([]);
    expect(state.mediaOrder).toHaveLength(1);
    const id = state.mediaOrder[0];
    expect(state.media[id]).toMatchObject({
      id,
      name: 'photo.png',
      kind: 'image',
      mimeType: 'image/png',
      sizeBytes: imageFile.size,
      durationSec: 0,
      width: 1920,
      height: 1080,
    });
    expect(activeBlobUrlCount()).toBe(1);
  });

  it('still adds the asset with a warning when metadata fails to load', async () => {
    vi.spyOn(mediaMetadataLoader, 'load').mockRejectedValue(new Error('decode error'));
    const videoFile = new File(['vid'], 'clip.mp4', { type: 'video/mp4' });

    await useEditorStore.getState().importFiles([videoFile]);

    const state = useEditorStore.getState();
    expect(state.mediaOrder).toHaveLength(1);
    expect(state.media[state.mediaOrder[0]].durationSec).toBe(0);
    expect(state.importWarnings).toContain('Could not read metadata for clip.mp4.');
  });

  it('revokes Blob URL on removeMedia and empties state on clearAll', async () => {
    vi.spyOn(mediaMetadataLoader, 'load').mockResolvedValue({ durationSec: 12 });
    const f1 = new File(['1'], 'one.mp3', { type: 'audio/mpeg' });
    const f2 = new File(['2'], 'two.mp4', { type: 'video/mp4' });

    await useEditorStore.getState().importFiles([f1, f2]);
    expect(useEditorStore.getState().mediaOrder).toHaveLength(2);
    expect(activeBlobUrlCount()).toBe(2);

    const firstId = useEditorStore.getState().mediaOrder[0];
    useEditorStore.getState().removeMedia(firstId);
    expect(useEditorStore.getState().mediaOrder).toHaveLength(1);
    expect(useEditorStore.getState().media[firstId]).toBeUndefined();
    expect(activeBlobUrlCount()).toBe(1);

    useEditorStore.getState().clearAll();
    expect(useEditorStore.getState().mediaOrder).toEqual([]);
    expect(useEditorStore.getState().media).toEqual({});
    expect(activeBlobUrlCount()).toBe(0);
  });

  it('selectMedia sets duration and gives images 10 seconds', async () => {
    vi.spyOn(mediaMetadataLoader, 'load')
      .mockResolvedValueOnce({ durationSec: 24.5, width: 1280, height: 720 })
      .mockResolvedValueOnce({ durationSec: 0, width: 800, height: 600 });

    const videoFile = new File(['v'], 'clip.mp4', { type: 'video/mp4' });
    const imageFile = new File(['i'], 'still.jpg', { type: 'image/jpeg' });
    await useEditorStore.getState().importFiles([videoFile, imageFile]);

    const [videoId, imageId] = useEditorStore.getState().mediaOrder;
    useEditorStore.getState().selectMedia(videoId);
    expect(useEditorStore.getState().selectedMediaId).toBe(videoId);
    expect(useEditorStore.getState().timelineDuration).toBe(24.5);
    expect(useEditorStore.getState().playhead).toBe(0);
    expect(useEditorStore.getState().isPlaying).toBe(false);

    useEditorStore.getState().setPlayhead(5);
    useEditorStore.getState().setIsPlaying(true);
    useEditorStore.getState().selectMedia(imageId);
    expect(useEditorStore.getState().selectedMediaId).toBe(imageId);
    expect(useEditorStore.getState().timelineDuration).toBe(10);
    expect(useEditorStore.getState().playhead).toBe(0);
    expect(useEditorStore.getState().isPlaying).toBe(false);

    useEditorStore.getState().selectMedia(null);
    expect(useEditorStore.getState().selectedMediaId).toBeNull();
    expect(useEditorStore.getState().timelineDuration).toBe(0);
  });

  it('setPlayhead clamps below 0 and above timelineDuration', async () => {
    vi.spyOn(mediaMetadataLoader, 'load').mockResolvedValue({ durationSec: 15 });
    await useEditorStore
      .getState()
      .importFiles([new File(['a'], 'song.mp3', { type: 'audio/mpeg' })]);
    const id = useEditorStore.getState().mediaOrder[0];
    useEditorStore.getState().selectMedia(id);

    useEditorStore.getState().setPlayhead(-4);
    expect(useEditorStore.getState().playhead).toBe(0);

    useEditorStore.getState().setPlayhead(42);
    expect(useEditorStore.getState().playhead).toBe(15);

    useEditorStore.getState().setPlayhead(7.5);
    expect(useEditorStore.getState().playhead).toBe(7.5);
  });

  it('setZoom clamps between 10 and 200', () => {
    expect(useEditorStore.getState().zoom).toBe(50);

    useEditorStore.getState().setZoom(2);
    expect(useEditorStore.getState().zoom).toBe(10);

    useEditorStore.getState().setZoom(500);
    expect(useEditorStore.getState().zoom).toBe(200);

    useEditorStore.getState().setZoom(120);
    expect(useEditorStore.getState().zoom).toBe(120);
  });

  it('removing selected media resets selection, playhead, isPlaying, and duration', async () => {
    vi.spyOn(mediaMetadataLoader, 'load').mockResolvedValue({ durationSec: 30 });
    await useEditorStore
      .getState()
      .importFiles([new File(['v'], 'video.mp4', { type: 'video/mp4' })]);
    const id = useEditorStore.getState().mediaOrder[0];

    useEditorStore.getState().selectMedia(id);
    useEditorStore.getState().setPlayhead(10);
    useEditorStore.getState().setIsPlaying(true);

    useEditorStore.getState().removeMedia(id);
    const state = useEditorStore.getState();
    expect(state.selectedMediaId).toBeNull();
    expect(state.playhead).toBe(0);
    expect(state.isPlaying).toBe(false);
    expect(state.timelineDuration).toBe(0);
  });
});
