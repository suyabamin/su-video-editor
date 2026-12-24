const activeUrls = new Set<string>();

/** Create an in-memory object URL for a File and track it for cleanup. */
export function createBlobUrl(file: File): string {
  const url = URL.createObjectURL(file);
  activeUrls.add(url);
  return url;
}

/** Create and track an object URL for a generated session-only Blob (e.g. proxy). */
export function createBlobUrlFromBlob(blob: Blob): string {
  const url = URL.createObjectURL(blob);
  activeUrls.add(url);
  return url;
}

/** Revoke a tracked object URL; unknown URLs are ignored as a no-op. */
export function revokeBlobUrl(url: string): void {
  if (!activeUrls.delete(url)) {
    return;
  }
  URL.revokeObjectURL(url);
}

/** Return the number of currently active tracked Blob URLs. */
export function activeBlobUrlCount(): number {
  return activeUrls.size;
}

/** Revoke all tracked Blob URLs and clear the registry. */
export function revokeAllBlobUrls(): void {
  for (const url of activeUrls) {
    URL.revokeObjectURL(url);
  }
  activeUrls.clear();
}
