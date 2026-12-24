import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';
import { buildProxyArgs } from '../engine/proxy.ts';
import { loadCoreUrls } from './loadCore.ts';

interface ProxyRequest {
  type: 'generate';
  sourceUrl: string;
  width?: number;
  height?: number;
}

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<ProxyRequest>) => void) | null;
  postMessage: (message: unknown, transfer?: Transferable[]) => void;
  close: () => void;
};

scope.onmessage = (event) => {
  void (async () => {
    const ffmpeg = new FFmpeg();
    try {
      const { coreURL, wasmURL } = await loadCoreUrls(toBlobURL);
      await ffmpeg.load({ coreURL, wasmURL });
      ffmpeg.on('progress', ({ progress }) => {
        scope.postMessage({ type: 'progress', percent: Math.round(Math.min(1, Math.max(0, progress)) * 100) });
      });
      const bytes = await fetchFile(event.data.sourceUrl);
      await ffmpeg.writeFile('proxy-input', bytes);
      const code = await ffmpeg.exec(buildProxyArgs('proxy-input', 'proxy.mp4', event.data.width, event.data.height));
      if (code !== 0) throw new Error(`Proxy encoding failed with exit code ${code}.`);
      const output = await ffmpeg.readFile('proxy.mp4');
      if (!(output instanceof Uint8Array)) throw new Error('Unexpected proxy output format.');
      const copy = new Uint8Array(output);
      scope.postMessage({ type: 'done', data: copy }, [copy.buffer]);
    } catch (err) {
      scope.postMessage({ type: 'error', message: err instanceof Error ? err.message : 'Proxy generation failed.' });
    } finally {
      try { ffmpeg.terminate(); } catch { /* already closed */ }
      scope.close();
    }
  })();
};
