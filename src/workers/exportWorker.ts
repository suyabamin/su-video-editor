import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';
import type { ExportPlan } from '../engine/exportPlan.ts';
import { buildFFmpegCommand, type FFmpegInputFile } from '../engine/ffmpegCommand.ts';
import { parseHasAudio } from '../engine/ffmpegLog.ts';
import { isExportWorkerInMessage, type ExportWorkerOutMessage } from './exportMessages.ts';
import { loadCoreUrls } from './loadCore.ts';

interface WorkerPostScope {
  postMessage: (message: ExportWorkerOutMessage, transfer?: Transferable[]) => void;
  close: () => void;
  onmessage: ((event: MessageEvent<unknown>) => void) | null;
}

const workerScope = self as unknown as WorkerPostScope;

let activeFFmpeg: FFmpeg | null = null;
let isCancelled = false;

async function probeInputHasAudio(
  ffmpeg: FFmpeg,
  inputName: string,
): Promise<{ hasAudio: boolean; warning?: string }> {
  const logLines: string[] = [];
  const handleLog = ({ message }: { type: string; message: string }) => {
    logLines.push(message);
  };

  ffmpeg.on('log', handleLog);
  try {
    // Running -i without an output inspects streams and returns non-zero by design.
    await ffmpeg.exec(['-i', inputName]);
    return { hasAudio: parseHasAudio(logLines) };
  } catch {
    return {
      hasAudio: false,
      warning: `Could not probe audio stream for ${inputName}; treating as video-only.`,
    };
  } finally {
    ffmpeg.off('log', handleLog);
  }
}

async function handleStart(
  args: string[],
  inputs: FFmpegInputFile[],
  outputName: string,
  plan?: ExportPlan,
): Promise<void> {
  const ffmpeg = new FFmpeg();
  activeFFmpeg = ffmpeg;
  isCancelled = false;

  const createdFiles: string[] = [];

  try {
    const { coreURL, wasmURL } = await loadCoreUrls(toBlobURL);
    await ffmpeg.load({ coreURL, wasmURL });

    if (isCancelled) return;

    for (const input of inputs) {
      const bytes = await fetchFile(input.sourceUrl);
      if (isCancelled) return;
      await ffmpeg.writeFile(input.name, bytes);
      createdFiles.push(input.name);
    }

    const audioCapableInputs = new Set<string>();
    const probeWarnings: string[] = [];
    for (const input of inputs) {
      if (isCancelled) return;
      if (input.kind === 'image') {
        continue;
      }
      const probe = await probeInputHasAudio(ffmpeg, input.name);
      if (probe.hasAudio) {
        audioCapableInputs.add(input.name);
      } else if (input.kind === 'audio') {
        probeWarnings.push(
          probe.warning ??
            `Audio input ${input.name} had no playable audio stream and was skipped.`,
        );
      } else if (probe.warning) {
        probeWarnings.push(probe.warning);
      }
    }

    const finalArgs = plan ? buildFFmpegCommand(plan, audioCapableInputs).args : args;

    ffmpeg.on('progress', ({ progress }) => {
      if (isCancelled) return;
      const percent = Math.min(100, Math.max(0, Math.round(progress * 100)));
      workerScope.postMessage({ type: 'progress', percent });
    });

    const exitCode = await ffmpeg.exec(finalArgs);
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
    workerScope.postMessage(
      {
        type: 'done',
        data: outputBytes,
        warnings: probeWarnings.length > 0 ? probeWarnings : undefined,
      },
      [outputBytes.buffer],
    );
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

  void handleStart(message.args, message.inputs, message.outputName, message.plan);
};
