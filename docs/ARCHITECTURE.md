# Architecture

## 1. High-level diagram

```
[ React UI ]
    |  reads/writes
[ Zustand store (editor state, in memory only) ]
    |                    |
[ Preview renderer ]   [ Export pipeline ]
(Canvas 2D / WebGL)    (Web Worker + FFmpeg.wasm)
    |                    |
[ Media objects ]  <-- Blob URLs from user-selected files
                         |
                  [ Download via Blob URL ]
```

No network calls for media. No backend.

## 2. Folder structure

```
src/
├── main.tsx
├── App.tsx
├── app/
│   └── layout/           TopBar, LeftPanel, RightPanel, BottomTimeline
├── features/
│   ├── media/            import, media list
│   ├── preview/          canvas preview, playback
│   ├── timeline/         tracks, clips, trim, split, drag
│   ├── properties/       clip settings panel
│   ├── text/             text overlays
│   ├── effects/          filters (phase 3)
│   ├── transitions/      transitions (phase 3)
│   └── export/           export dialog, progress
├── store/
│   ├── editorStore.ts    Zustand store (timeline, selection, playhead)
│   └── historyStore.ts   undo/redo snapshots
├── engine/
│   ├── renderFrame.ts    composes one frame to canvas
│   ├── timeMap.ts        timeline time <-> clip time
│   └── types.ts
├── workers/
│   └── exportWorker.ts   FFmpeg.wasm encoding
├── lib/
│   ├── blobUrls.ts       create and revoke object URLs
│   ├── fileValidation.ts supported formats and size check
│   └── format.ts
└── styles/
```

## 3. Core data model

```ts
type MediaId = string;      // crypto.randomUUID()

interface MediaAsset {
  id: MediaId;
  name: string;
  kind: 'video' | 'audio' | 'image';
  url: string;              // Blob URL, revoked on remove
  durationSec: number;
  width?: number;
  height?: number;
}

interface Clip {
  id: string;
  mediaId: MediaId;
  trackId: string;
  startOnTimeline: number;  // seconds
  inPoint: number;          // seconds within source
  outPoint: number;         // seconds within source
  volume: number;           // 0..2
  speed: number;            // 0.5..2
  rotation: 0 | 90 | 180 | 270;
  effects: EffectInstance[];
}

interface Track {
  id: string;
  kind: 'video' | 'audio' | 'text';
  clips: Clip[];
  muted: boolean;
  locked: boolean;
}

interface EditorState {
  tracks: Track[];
  assets: Record<MediaId, MediaAsset>;
  selectedClipId: string | null;
  playhead: number;
  duration: number;
  zoom: number;
  // actions defined in store
}
```

## 4. Rules for state
- Store holds only editor state (tracks, clips, playhead, selection).
- Media files are kept as File objects in memory and exposed as Blob URLs. Never serialized.
- Undo/redo stores snapshots of tracks and clips only, not media bytes.
- Max history depth: 50.

## 5. Preview rendering
- Use one `<canvas>` element. On each animation frame, call `renderFrame(time)`.
- `renderFrame` finds active clips at `time`, draws them in track order, applies transforms and volume.
- Video frames come from a hidden `<video>` element per clip (one element per active clip).
- Audio plays from `<video>`/`<audio>` elements, synced to the playhead.

## 6. Export pipeline
1. User clicks Export and picks resolution (720p or 1080p) and frame rate (30 fps).
2. Main thread builds a plain JSON edit list (no media bytes).
3. Worker receives the edit list and the source Blob URLs (or transferred ArrayBuffers).
4. Worker loads FFmpeg.wasm, builds an FFmpeg command from the edit list, runs it.
5. Worker posts progress messages (0 to 100).
6. Worker returns an output `Uint8Array` (MP4).
7. Main thread creates a Blob (`video/mp4`), creates an object URL, triggers download, then revokes the URL.
8. Worker is terminated and FFmpeg memory is freed.

## 7. FFmpeg.wasm notes
- Multi-threaded FFmpeg.wasm needs `SharedArrayBuffer`, which needs these HTTP headers:
  - `Cross-Origin-Opener-Policy: same-origin`
  - `Cross-Origin-Embedder-Policy: require-corp`
- Set these in `vite.config.ts` (dev server) and in the hosting config for production.
- If headers are missing, fall back to single-thread mode and show a warning.

## 8. Error handling
- Unsupported file: show toast with supported formats.
- Export failure: show error message, keep the project in memory so the user can retry.
- Out-of-memory: show message suggesting a lower resolution or shorter timeline.