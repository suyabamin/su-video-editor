import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clipTimelineDuration } from '../engine/clipOps.ts';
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

  it('adds an image to a video track as a 5s clip and rejects incompatible media', async () => {
    vi.spyOn(mediaMetadataLoader, 'load').mockResolvedValue({
      durationSec: 0,
      width: 640,
      height: 480,
    });
    await useEditorStore
      .getState()
      .importFiles([
        new File(['img'], 'pic.png', { type: 'image/png' }),
        new File(['aud'], 'song.mp3', { type: 'audio/mpeg' }),
      ]);
    const [imgId, audId] = useEditorStore.getState().mediaOrder;

    useEditorStore.getState().addClipToTrack(imgId, 'video-1');
    const clipsAfterAdd = Object.values(useEditorStore.getState().clips);
    expect(clipsAfterAdd).toHaveLength(1);
    expect(clipsAfterAdd[0].inPoint).toBe(0);
    expect(clipsAfterAdd[0].outPoint).toBe(5);
    expect(clipsAfterAdd[0].startOnTimeline).toBe(0);
    expect(useEditorStore.getState().timelineDuration).toBe(10);

    // Wrong kind onto track is rejected with editMessages
    useEditorStore.getState().addClipToTrack(audId, 'video-1');
    expect(Object.values(useEditorStore.getState().clips)).toHaveLength(1);
    expect(useEditorStore.getState().editMessages.length).toBeGreaterThan(0);

    useEditorStore.getState().addClipToTrack(imgId, 'text-1');
    expect(Object.values(useEditorStore.getState().clips)).toHaveLength(1);
  });

  it('shifts an overlapping added clip to the end of the existing clip', async () => {
    vi.spyOn(mediaMetadataLoader, 'load').mockResolvedValue({ durationSec: 8 });
    await useEditorStore
      .getState()
      .importFiles([new File(['v'], 'clip.mp4', { type: 'video/mp4' })]);
    const mediaId = useEditorStore.getState().mediaOrder[0];

    useEditorStore.getState().addClipToTrack(mediaId, 'video-1', 0);
    useEditorStore.getState().addClipToTrack(mediaId, 'video-1', 3);

    const track = useEditorStore.getState().tracks.find((t) => t.id === 'video-1')!;
    expect(track.clipIds).toHaveLength(2);
    const second = useEditorStore.getState().clips[track.clipIds[1]];
    expect(second.startOnTimeline).toBe(8);
  });

  it('splits selected clip at playhead and undoes back to one clip', async () => {
    vi.spyOn(mediaMetadataLoader, 'load').mockResolvedValue({ durationSec: 12 });
    await useEditorStore
      .getState()
      .importFiles([new File(['v'], 'clip.mp4', { type: 'video/mp4' })]);
    const mediaId = useEditorStore.getState().mediaOrder[0];

    useEditorStore.getState().addClipToTrack(mediaId, 'video-1', 0);
    const clipId = Object.keys(useEditorStore.getState().clips)[0];
    useEditorStore.getState().selectClip(clipId);
    useEditorStore.getState().setPlayhead(4);
    useEditorStore.getState().splitClipAtPlayhead();

    expect(Object.keys(useEditorStore.getState().clips)).toHaveLength(2);

    useEditorStore.getState().undo();
    expect(Object.keys(useEditorStore.getState().clips)).toHaveLength(1);
    expect(useEditorStore.getState().clips[clipId].outPoint).toBe(12);
  });

  it('trims left and right and supports undo', async () => {
    vi.spyOn(mediaMetadataLoader, 'load').mockResolvedValue({ durationSec: 12 });
    await useEditorStore
      .getState()
      .importFiles([new File(['v'], 'clip.mp4', { type: 'video/mp4' })]);
    const mediaId = useEditorStore.getState().mediaOrder[0];

    useEditorStore.getState().addClipToTrack(mediaId, 'video-1', 2);
    const clipId = Object.keys(useEditorStore.getState().clips)[0];

    useEditorStore.getState().trimClip(clipId, 'left', 4);
    expect(useEditorStore.getState().clips[clipId].startOnTimeline).toBe(4);
    expect(useEditorStore.getState().clips[clipId].inPoint).toBe(2);

    useEditorStore.getState().trimClip(clipId, 'right', 9);
    expect(useEditorStore.getState().clips[clipId].outPoint).toBe(7);

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().clips[clipId].outPoint).toBe(12);
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().clips[clipId].startOnTimeline).toBe(2);
    expect(useEditorStore.getState().clips[clipId].inPoint).toBe(0);
  });

  it('rejects moveClipTo onto an overlapping clip', async () => {
    vi.spyOn(mediaMetadataLoader, 'load').mockResolvedValue({ durationSec: 4 });
    await useEditorStore
      .getState()
      .importFiles([new File(['v'], 'clip.mp4', { type: 'video/mp4' })]);
    const mediaId = useEditorStore.getState().mediaOrder[0];

    useEditorStore.getState().addClipToTrack(mediaId, 'video-1', 0);
    useEditorStore.getState().addClipToTrack(mediaId, 'video-1', 6);
    const track = useEditorStore.getState().tracks.find((t) => t.id === 'video-1')!;
    const secondId = track.clipIds[1];

    useEditorStore.getState().moveClipTo(secondId, 2);
    expect(useEditorStore.getState().clips[secondId].startOnTimeline).toBe(6);
    expect(useEditorStore.getState().editMessages.length).toBeGreaterThan(0);
  });

  it('deletes selected clip, restores on undo, and clears redo after new action', async () => {
    vi.spyOn(mediaMetadataLoader, 'load').mockResolvedValue({ durationSec: 6 });
    await useEditorStore
      .getState()
      .importFiles([new File(['v'], 'clip.mp4', { type: 'video/mp4' })]);
    const mediaId = useEditorStore.getState().mediaOrder[0];

    useEditorStore.getState().addClipToTrack(mediaId, 'video-1', 0);
    const clipId = Object.keys(useEditorStore.getState().clips)[0];
    useEditorStore.getState().selectClip(clipId);
    useEditorStore.getState().deleteSelectedClip();

    expect(Object.keys(useEditorStore.getState().clips)).toHaveLength(0);

    useEditorStore.getState().undo();
    expect(Object.keys(useEditorStore.getState().clips)).toHaveLength(1);

    useEditorStore.getState().redo();
    expect(Object.keys(useEditorStore.getState().clips)).toHaveLength(0);
    expect(useEditorStore.getState().history.future).toHaveLength(0);

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().history.future).toHaveLength(1);
    useEditorStore.getState().addClipToTrack(mediaId, 'video-2', 0);
    expect(useEditorStore.getState().history.future).toHaveLength(0);
  });

  it('removes associated clips when media is removed', async () => {
    vi.spyOn(mediaMetadataLoader, 'load').mockResolvedValue({ durationSec: 6 });
    await useEditorStore
      .getState()
      .importFiles([new File(['v'], 'clip.mp4', { type: 'video/mp4' })]);
    const mediaId = useEditorStore.getState().mediaOrder[0];

    useEditorStore.getState().addClipToTrack(mediaId, 'video-1', 0);
    expect(Object.keys(useEditorStore.getState().clips)).toHaveLength(1);

    useEditorStore.getState().removeMedia(mediaId);
    expect(Object.keys(useEditorStore.getState().clips)).toHaveLength(0);
    expect(useEditorStore.getState().editMessages).toContain(
      'Removed clip.mp4 and its clips from the timeline.',
    );
  });

  it('sets lastAddedClipId and placement message when overlapping clip shifts', async () => {
    vi.spyOn(mediaMetadataLoader, 'load')
      .mockResolvedValueOnce({ durationSec: 8 })
      .mockResolvedValueOnce({ durationSec: 4 });
    await useEditorStore
      .getState()
      .importFiles([
        new File(['v1'], 'first.mp4', { type: 'video/mp4' }),
        new File(['v2'], 'second.mp4', { type: 'video/mp4' }),
      ]);
    const [m1, m2] = useEditorStore.getState().mediaOrder;

    useEditorStore.getState().addClipToTrack(m1, 'video-1', 0);
    const firstClipId = useEditorStore.getState().lastAddedClipId;
    expect(firstClipId).toBeTruthy();
    expect(useEditorStore.getState().editMessages).toEqual([]);

    useEditorStore.getState().addClipToTrack(m2, 'video-1', 2);
    const secondClipId = useEditorStore.getState().lastAddedClipId;
    expect(secondClipId).toBeTruthy();
    expect(secondClipId).not.toBe(firstClipId);
    expect(useEditorStore.getState().editMessages).toEqual([
      'second.mp4 was placed after first.mp4 on Video 1.',
    ]);

    useEditorStore.getState().selectClip(secondClipId);
    expect(useEditorStore.getState().lastAddedClipId).toBeNull();
  });

  it('clamps clip volume and supports undo', async () => {
    vi.spyOn(mediaMetadataLoader, 'load').mockResolvedValue({ durationSec: 8 });
    await useEditorStore
      .getState()
      .importFiles([new File(['a'], 'bgm.mp3', { type: 'audio/mpeg' })]);
    const mediaId = useEditorStore.getState().mediaOrder[0];

    useEditorStore.getState().addClipToTrack(mediaId, 'audio-1', 0);
    const clipId = Object.keys(useEditorStore.getState().clips)[0];

    useEditorStore.getState().setClipVolume(clipId, 5);
    expect(useEditorStore.getState().clips[clipId].volume).toBe(2);

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().clips[clipId].volume).toBeUndefined();
  });

  it('keeps clip fades within clip duration', async () => {
    vi.spyOn(mediaMetadataLoader, 'load').mockResolvedValue({ durationSec: 4 });
    await useEditorStore
      .getState()
      .importFiles([new File(['a'], 'bgm.mp3', { type: 'audio/mpeg' })]);
    const mediaId = useEditorStore.getState().mediaOrder[0];

    useEditorStore.getState().addClipToTrack(mediaId, 'audio-1', 0);
    const clipId = Object.keys(useEditorStore.getState().clips)[0];

    useEditorStore.getState().setClipFades(clipId, 3, 3);
    const clip = useEditorStore.getState().clips[clipId];
    expect(clip.fadeInSec).toBeCloseTo(2, 6);
    expect(clip.fadeOutSec).toBeCloseTo(2, 6);
  });

  it('cycles rotation on selected clip and restores previous rotation on undo', async () => {
    vi.spyOn(mediaMetadataLoader, 'load').mockResolvedValue({ durationSec: 6 });
    await useEditorStore
      .getState()
      .importFiles([new File(['v'], 'clip.mp4', { type: 'video/mp4' })]);
    const mediaId = useEditorStore.getState().mediaOrder[0];

    useEditorStore.getState().addClipToTrack(mediaId, 'video-1', 0);
    const clipId = Object.keys(useEditorStore.getState().clips)[0];
    useEditorStore.getState().selectClip(clipId);

    useEditorStore.getState().rotateSelectedClip('cw');
    expect(useEditorStore.getState().clips[clipId].rotation).toBe(90);

    useEditorStore.getState().rotateSelectedClip('cw');
    expect(useEditorStore.getState().clips[clipId].rotation).toBe(180);

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().clips[clipId].rotation).toBe(90);
  });

  it('toggles track mute with undo and rejects trim on locked track', async () => {
    vi.spyOn(mediaMetadataLoader, 'load').mockResolvedValue({ durationSec: 10 });
    await useEditorStore
      .getState()
      .importFiles([new File(['v'], 'clip.mp4', { type: 'video/mp4' })]);
    const mediaId = useEditorStore.getState().mediaOrder[0];

    useEditorStore.getState().addClipToTrack(mediaId, 'video-1', 0);
    const clipId = Object.keys(useEditorStore.getState().clips)[0];

    useEditorStore.getState().setTrackMuted('video-1', true);
    expect(useEditorStore.getState().tracks.find((t) => t.id === 'video-1')?.muted).toBe(true);
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().tracks.find((t) => t.id === 'video-1')?.muted).toBe(false);

    useEditorStore.getState().setTrackLocked('video-1', true);
    useEditorStore.getState().trimClip(clipId, 'right', 5);
    expect(useEditorStore.getState().clips[clipId].outPoint).toBe(10);
    expect(useEditorStore.getState().editMessages).toEqual(['Video 1 is locked.']);
  });

  it('adds a 3 s text clip on Text 1 and supports undo', async () => {
    vi.spyOn(mediaMetadataLoader, 'load').mockResolvedValue({ durationSec: 10 });
    await useEditorStore
      .getState()
      .importFiles([new File(['v'], 'clip.mp4', { type: 'video/mp4' })]);
    const videoId = useEditorStore.getState().mediaOrder[0];
    useEditorStore.getState().addClipToTrack(videoId, 'video-1', 0);

    useEditorStore.getState().setPlayhead(2);
    useEditorStore.getState().addTextClip();

    const textTrack = useEditorStore.getState().tracks.find((t) => t.id === 'text-1');
    expect(textTrack?.clipIds).toHaveLength(1);
    const clipId = textTrack!.clipIds[0];
    const textClip = useEditorStore.getState().clips[clipId];

    expect(textClip).toMatchObject({
      mediaId: '',
      trackId: 'text-1',
      startOnTimeline: 2,
      inPoint: 0,
      outPoint: 3,
      text: 'Your text',
      fontSizePct: 6,
      color: '#ffffff',
      xPct: 50,
      yPct: 85,
      fadeInSec: 0.3,
      fadeOutSec: 0.3,
    });
    expect(clipTimelineDuration(textClip)).toBe(3);

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().tracks.find((t) => t.id === 'text-1')?.clipIds).toHaveLength(
      0,
    );
    expect(useEditorStore.getState().clips[clipId]).toBeUndefined();
  });

  it('halves the timeline length of a 10 s clip at 2x speed and rejects speed on image/text clips', async () => {
    vi.spyOn(mediaMetadataLoader, 'load').mockResolvedValue({ durationSec: 10 });
    await useEditorStore
      .getState()
      .importFiles([
        new File(['v'], 'clip.mp4', { type: 'video/mp4' }),
        new File(['img'], 'pic.png', { type: 'image/png' }),
      ]);
    const [videoId, imageId] = useEditorStore.getState().mediaOrder;

    useEditorStore.getState().addClipToTrack(videoId, 'video-1', 0);
    useEditorStore.getState().addClipToTrack(imageId, 'video-2', 0);
    const allClips = Object.values(useEditorStore.getState().clips);
    const videoClip = allClips.find((c) => c.mediaId === videoId)!;
    const imageClip = allClips.find((c) => c.mediaId === imageId)!;

    expect(clipTimelineDuration(videoClip)).toBe(10);
    useEditorStore.getState().setClipSpeed(videoClip.id, 2);

    const updatedVideo = useEditorStore.getState().clips[videoClip.id];
    expect(updatedVideo.speed).toBe(2);
    expect(clipTimelineDuration(updatedVideo)).toBe(5);

    useEditorStore.getState().setClipSpeed(imageClip.id, 2);
    expect(useEditorStore.getState().clips[imageClip.id].speed).toBeUndefined();
    expect(useEditorStore.getState().editMessages[0]).toContain('video and audio');
  });

  it('clamps text fontSizePct and position, replaces empty text, and rejects invalid color', () => {
    useEditorStore.getState().addTextClip(0);
    const clipId = useEditorStore.getState().tracks.find((t) => t.id === 'text-1')!.clipIds[0];

    useEditorStore.getState().setTextProps(clipId, {
      text: '   ',
      fontSizePct: 99,
      xPct: -10,
      yPct: 150,
    });
    const updated = useEditorStore.getState().clips[clipId];
    expect(updated.text).toBe('Text');
    expect(updated.fontSizePct).toBe(20);
    expect(updated.xPct).toBe(0);
    expect(updated.yPct).toBe(100);

    useEditorStore.getState().setTextProps(clipId, { color: 'red' });
    expect(useEditorStore.getState().clips[clipId].color).toBe('#ffffff');
    expect(useEditorStore.getState().editMessages[0]).toContain('hex');
  });

  it('splits a 2x speed clip so both halves match the original timeline length', async () => {
    vi.spyOn(mediaMetadataLoader, 'load').mockResolvedValue({ durationSec: 10 });
    await useEditorStore
      .getState()
      .importFiles([new File(['v'], 'clip.mp4', { type: 'video/mp4' })]);
    const videoId = useEditorStore.getState().mediaOrder[0];

    useEditorStore.getState().addClipToTrack(videoId, 'video-1', 0);
    const clipId = Object.keys(useEditorStore.getState().clips)[0];
    useEditorStore.getState().setClipSpeed(clipId, 2);
    expect(clipTimelineDuration(useEditorStore.getState().clips[clipId])).toBe(5);

    useEditorStore.getState().selectClip(clipId);
    useEditorStore.getState().setPlayhead(2);
    useEditorStore.getState().splitClipAtPlayhead();

    const track = useEditorStore.getState().tracks.find((t) => t.id === 'video-1')!;
    expect(track.clipIds).toHaveLength(2);
    const left = useEditorStore.getState().clips[track.clipIds[0]];
    const right = useEditorStore.getState().clips[track.clipIds[1]];

    expect(clipTimelineDuration(left)).toBeCloseTo(2, 6);
    expect(clipTimelineDuration(right)).toBeCloseTo(3, 6);
    expect(clipTimelineDuration(left) + clipTimelineDuration(right)).toBeCloseTo(5, 6);
    expect(left.outPoint).toBeCloseTo(4, 6);
    expect(right.inPoint).toBeCloseTo(4, 6);
  });

  it('sets text fontId with undo and rejects unknown fontId', () => {
    useEditorStore.getState().addTextClip(0);
    const clipId = useEditorStore.getState().tracks.find((t) => t.id === 'text-1')!.clipIds[0];

    useEditorStore.getState().setTextFont(clipId, 'tiro-bangla-regular');
    expect(useEditorStore.getState().clips[clipId].fontId).toBe('tiro-bangla-regular');

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().clips[clipId].fontId).toBe('roboto-regular');

    useEditorStore.getState().setTextFont(clipId, 'non-existent-font');
    expect(useEditorStore.getState().editMessages).toEqual(['Unknown font.']);
    expect(useEditorStore.getState().clips[clipId].fontId).toBe('roboto-regular');
  });

  it('clamps, undoes, and resets clip effects', async () => {
    vi.spyOn(mediaMetadataLoader, 'load').mockResolvedValue({ durationSec: 8 });
    await useEditorStore
      .getState()
      .importFiles([new File(['v'], 'clip.mp4', { type: 'video/mp4' })]);
    const mediaId = useEditorStore.getState().mediaOrder[0];

    useEditorStore.getState().addClipToTrack(mediaId, 'video-1', 0);
    const clipId = Object.keys(useEditorStore.getState().clips)[0];

    useEditorStore.getState().setClipEffects(clipId, {
      brightness: 5,
      contrast: 3,
      saturation: -1,
      blurPx: 50,
      glow: 2,
    });
    expect(useEditorStore.getState().clips[clipId]).toMatchObject({
      brightness: 1,
      contrast: 2,
      saturation: 0,
      blurPx: 20,
      glow: 1,
    });

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().clips[clipId].brightness).toBeUndefined();

    useEditorStore.getState().redo();
    expect(useEditorStore.getState().clips[clipId].brightness).toBe(1);

    useEditorStore.getState().resetClipEffects(clipId);
    expect(useEditorStore.getState().clips[clipId]).toMatchObject({
      brightness: 0,
      contrast: 1,
      saturation: 1,
      exposure: 0,
      temperature: 0,
      blurPx: 0,
      glow: 0,
      transitionIn: 'none',
      transitionInSec: 0,
    });
  });

  it('clamps transition length to half clip duration and rejects transitions on text clips', async () => {
    vi.spyOn(mediaMetadataLoader, 'load').mockResolvedValue({ durationSec: 1.6 });
    await useEditorStore
      .getState()
      .importFiles([new File(['v'], 'short.mp4', { type: 'video/mp4' })]);
    const videoId = useEditorStore.getState().mediaOrder[0];

    useEditorStore.getState().addClipToTrack(videoId, 'video-1', 0);
    const videoClipId = Object.keys(useEditorStore.getState().clips)[0];

    useEditorStore.getState().setClipTransition(videoClipId, 'fade', 2);
    expect(useEditorStore.getState().clips[videoClipId].transitionIn).toBe('fade');
    expect(useEditorStore.getState().clips[videoClipId].transitionInSec).toBeCloseTo(0.8, 6);

    useEditorStore.getState().addTextClip(0);
    const textClipId = useEditorStore.getState().tracks.find((t) => t.id === 'text-1')!.clipIds[0];
    useEditorStore.getState().setClipTransition(textClipId, 'fade', 1);
    expect(useEditorStore.getState().editMessages).toEqual([
      'Transitions work on video and image clips.',
    ]);
    expect(useEditorStore.getState().clips[textClipId].transitionIn).toBeUndefined();
  });
});
