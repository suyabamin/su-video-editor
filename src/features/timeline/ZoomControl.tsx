import type { ChangeEvent } from 'react';
import { useEditorStore } from '../../store/editorStore.ts';

export function ZoomControl() {
  const zoom = useEditorStore((s) => s.zoom);
  const setZoom = useEditorStore((s) => s.setZoom);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    setZoom(Number(event.target.value));
  };

  return (
    <label className="cf-zoom-control">
      <span>Zoom</span>
      <input
        type="range"
        aria-label="Zoom"
        min={10}
        max={200}
        value={zoom}
        onChange={handleChange}
      />
    </label>
  );
}
