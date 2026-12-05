import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CORE_JS_PATH, CORE_WASM_PATH, MISSING_CORE_MESSAGE, loadCoreUrls } from './loadCore.ts';

describe('loadCoreUrls', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it('fetches core JS and WASM with expected paths and MIME types', async () => {
    const fetchBlob = vi.fn(async (url: string, mimeType: string) => {
      if (url === CORE_JS_PATH && mimeType === 'text/javascript') {
        return 'blob:core-js';
      }
      if (url === CORE_WASM_PATH && mimeType === 'application/wasm') {
        return 'blob:core-wasm';
      }
      throw new Error(`Unexpected call: ${url} (${mimeType})`);
    });

    const urls = await loadCoreUrls(fetchBlob);

    expect(fetchBlob).toHaveBeenNthCalledWith(1, '/ffmpeg/ffmpeg-core.js', 'text/javascript');
    expect(fetchBlob).toHaveBeenNthCalledWith(2, '/ffmpeg/ffmpeg-core.wasm', 'application/wasm');
    expect(urls).toEqual({
      coreURL: 'blob:core-js',
      wasmURL: 'blob:core-wasm',
    });
  });

  it('throws the missing-core message when toBlobURL rejects', async () => {
    const fetchBlob = vi.fn().mockRejectedValueOnce(new Error('404 Not Found'));

    await expect(loadCoreUrls(fetchBlob)).rejects.toThrow(MISSING_CORE_MESSAGE);
    expect(fetchBlob).toHaveBeenCalledTimes(1);
    expect(fetchBlob).toHaveBeenCalledWith('/ffmpeg/ffmpeg-core.js', 'text/javascript');
  });

  it('posts an error message from exportWorker when toBlobURL rejects', async () => {
    const posted: unknown[] = [];
    const postMessageSpy = vi.spyOn(self, 'postMessage').mockImplementation((msg: unknown) => {
      posted.push(msg);
    });
    const terminateMock = vi.fn();
    const loadMock = vi.fn();

    vi.doMock('@ffmpeg/ffmpeg', () => ({
      FFmpeg: class {
        on = vi.fn();
        off = vi.fn();
        load = loadMock;
        exec = vi.fn();
        writeFile = vi.fn();
        readFile = vi.fn();
        deleteFile = vi.fn();
        terminate = terminateMock;
      },
    }));
    vi.doMock('@ffmpeg/util', () => ({
      fetchFile: vi.fn(),
      toBlobURL: vi.fn().mockRejectedValue(new Error('Network failure')),
    }));

    await import('./exportWorker.ts');
    const handler = self.onmessage;
    expect(handler).toBeTypeOf('function');

    handler?.call(self, {
      data: {
        type: 'start',
        args: ['-version'],
        inputs: [],
        outputName: 'out.mp4',
        resolution: { width: 1280, height: 720 },
      },
    } as MessageEvent<unknown>);

    await vi.waitFor(() => {
      expect(posted).toContainEqual({
        type: 'error',
        message: MISSING_CORE_MESSAGE,
      });
    });

    expect(loadMock).not.toHaveBeenCalled();
    expect(terminateMock).toHaveBeenCalledTimes(1);
    postMessageSpy.mockRestore();
  });
});
