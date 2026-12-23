const BYTE_UNITS = ['B', 'KB', 'MB', 'GB'] as const;

/** Format a byte count into a human-readable string (e.g. "512 KB", "1.2 GB"). */
export function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n <= 0) {
    return '0 B';
  }
  let value = n;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < BYTE_UNITS.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  if (unitIndex === 0) {
    return `${Math.round(value)} B`;
  }
  const rounded = Number(value.toFixed(1));
  return `${rounded} ${BYTE_UNITS[unitIndex]}`;
}

/** Format a duration in seconds as mm:ss, or h:mm:ss when one hour or longer. */
export function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) {
    return '00:00';
  }
  const totalSeconds = Math.floor(sec);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (v: number): string => String(v).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

/** Format a time in seconds as HH:MM:SS:FF (default 30 fps) for monitor timecodes. */
export function formatTimecode(sec: number, fps = 30): string {
  const safeFps = Number.isFinite(fps) && fps > 0 ? Math.round(fps) : 30;
  if (!Number.isFinite(sec) || sec <= 0) {
    return '00:00:00:00';
  }
  const totalFrames = Math.floor(sec * safeFps + 1e-6);
  const frames = totalFrames % safeFps;
  const totalSeconds = Math.floor(totalFrames / safeFps);
  const seconds = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const minutes = totalMinutes % 60;
  const hours = Math.floor(totalMinutes / 60);
  const pad = (v: number): string => String(v).padStart(2, '0');
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}:${pad(frames)}`;
}
