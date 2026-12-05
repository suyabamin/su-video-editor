# ClipForge

A browser-based, session-only video editor with a multi-track timeline, trimming, splitting, and MP4 export.

## Key properties

- Runs entirely in the browser
- No account, no login
- No server upload, no cloud storage, no database
- Nothing is saved between sessions. Closing or reloading the page discards all media and edits.
- Exported MP4 is downloaded to the user's computer.

## Tech stack

- React + TypeScript + Vite
- Zustand (editor state)
- HTML Canvas (preview)
- FFmpeg.wasm (MP4 encoding)
- Web Workers (background processing)

## Getting started

```bash
npm install
npm run dev
```

Open http://localhost:5173

## Scripts

- `npm run dev` start development server
- `npm run build` production build
- `npm run test` run tests
- `npm run typecheck` TypeScript check

## Limitations

- Large 4K files may hit browser memory limits.
- FFmpeg.wasm export is CPU-based and can be slow.
- Cross-origin isolation headers are required for FFmpeg.wasm multi-threading (see ARCHITECTURE.md).

## Legal

Original software. Not affiliated with KineMaster or CapCut. Any product names mentioned are used for comparison only.
