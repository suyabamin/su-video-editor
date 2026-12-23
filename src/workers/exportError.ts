export const OOM_EXPORT_ERROR_MESSAGE = 'Export ran out of memory. Try a shorter timeline or 720p.';

const OOM_PATTERN =
  /out of memory|\boom\b|cannot enlarge memory|not enough memory|memory access out of bounds|std::bad_alloc|allocation failed/i;

/** Map raw FFmpeg/WASM out-of-memory errors or log lines to a clear user-facing message. */
export function formatExportErrorMessage(err: unknown, logLines: readonly string[] = []): string {
  const rawMessage = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  if (OOM_PATTERN.test(rawMessage) || logLines.some((line) => OOM_PATTERN.test(line))) {
    return OOM_EXPORT_ERROR_MESSAGE;
  }
  const detail = logLines
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(-6)
    .join(' | ');
  if (rawMessage && detail && !rawMessage.includes(detail)) {
    return `${rawMessage} ${detail}`;
  }
  return rawMessage || detail || 'Export failed.';
}
