export interface Marker { id: string; time: number; label: string; }

export function addMarker(markers: Marker[], marker: Marker): Marker[] {
  if (!Number.isFinite(marker.time) || marker.time < 0) return markers;
  if (markers.some((m) => Math.abs(m.time - marker.time) < 0.001)) return markers;
  return [...markers, marker].sort((a, b) => a.time - b.time);
}
export function removeMarker(markers: Marker[], id: string): Marker[] {
  return markers.filter((m) => m.id !== id);
}
export function nextMarker(markers: Marker[], time: number): Marker | undefined {
  return markers.find((m) => m.time > time + 0.001);
}
export function prevMarker(markers: Marker[], time: number): Marker | undefined {
  const before = markers.filter((m) => m.time < time - 0.001);
  return before[before.length - 1];
}
