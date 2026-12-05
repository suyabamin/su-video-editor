const AUDIO_STREAM_PATTERN = /Stream #\d+:\d+.*Audio:/;

/** Return true if FFmpeg log output contains an audio stream declaration. */
export function parseHasAudio(logLines: string[]): boolean {
  return logLines.some((line) => AUDIO_STREAM_PATTERN.test(line));
}
