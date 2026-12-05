import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile } from '@ffmpeg/util';
import { isExportWorkerInMessage, type ExportWorkerOutMessage } from './exportMessages.ts';

interface WorkerPostScope {
  postMessage: (message: ExportWorkerOutMessage, transfer?: Transferable[]) => void;
  close: () => void;
  onmessage: ((event: MessageEvent<unknown>) => void) | null;
}

const workerScope = self as unknown as WorkerPostScope;

let activeFFmpeg: FFmpeg | null = null;
let isCancelled = false;

async function handleStart(
  args: string[],
  inputs: { name: string; sourceUrl: string }[],
  outputName: string,
): Promise<void> {
  const ffmpeg = new FFmpeg();
  activeFFmpeg = ffmpeg;
  isCancelled = false;

  const createdFiles: string[] = [];

  ffmpeg.on('progress', ({ progress }) => {
    if (isCancelled) return;
    const percent = Math.min(100, Math.max(0, Math.round(progress * 100)));
    workerScope.postMessage({ type: 'progress', percent });
  });

  try {
    await ffmpeg.load({
      coreURL: '/ffmpeg/ffmpeg-core.js',
      wasmURL: '/ffmpeg/ffmpeg-core.wasm',
    });

    if (isCancelled) return;

    for (const input of inputs) {
      const bytes = await fetchFile(input.sourceUrl);
      if (isCancelled) return;
      await ffmpeg.writeFile(input.name, bytes);
      createdFiles.push(input.name);
    }

    const exitCode = await ffmpeg.exec(args);
    if (isCancelled) return;

    if (exitCode !== 0) {
      throw new Error(`FFmpeg encoding failed with exit code ${exitCode}.`);
    }

    const rawOutput = await ffmpeg.readFile(outputName);
    createdFiles.push(outputName);

    if (!(rawOutput instanceof Uint8Array)) {
      throw new Error('Unexpected export output format.');
    }

    const outputBytes = new Uint8Array(rawOutput);
    workerScope.postMessage({ type: 'done', data: outputBytes }, [outputBytes.buffer]);
  } catch (err) {
    if (!isCancelled) {
      const message = err instanceof Error ? err.message : 'Export failed.';
      workerScope.postMessage({ type: 'error', message });
    }
  } finally {
    for (const fileName of createdFiles) {
      try {
        await ffmpeg.deleteFile(fileName);
      } catch {
        // Ignore cleanup errors if worker was terminated.
      }
    }
    try {
      ffmpeg.terminate();
    } catch {
      // Ignore termination errors on already-closed worker.
    }
    if (activeFFmpeg === ffmpeg) {
      activeFFmpeg = null;
    }
  }
}

workerScope.onmessage = (event: MessageEvent<unknown>) => {
  if (!isExportWorkerInMessage(event.data)) {
    return;
  }
  const message = event.data;

  if (message.type === 'cancel') {
    isCancelled = true;
    try {
      activeFFmpeg?.terminate();
    } catch {
      // Ignore errors while terminating FFmpeg.
    }
    activeFFmpeg = null;
    workerScope.postMessage({ type: 'cancelled' });
    workerScope.close();
    return;
  }

  void handleStart(message.args, message.inputs, message.outputName);
};
