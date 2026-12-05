# Privacy and Session Rules

## Goal

User media and edits exist only while the tab is open. Nothing is stored, uploaded, or sent anywhere except the file the user explicitly downloads.

## Allowed

- Holding File objects and Blob URLs in JavaScript memory
- Zustand in-memory state
- Web Workers for processing (memory only)
- Downloading the exported MP4 through a user click

## Forbidden

- IndexedDB
- LocalStorage
- SessionStorage
- Cache API and Service Worker caching of media
- Cookies used to store project data
- Any fetch/XHR/WebSocket that sends media or project data
- Analytics that include media names, timeline content, or file contents

## Enforcement

- Add a test that fails if `localStorage`, `sessionStorage`, `indexedDB`, or `caches` appear in `src/`, except in comments.
- Add a CI check (grep) for the same.
- Add a `beforeunload` warning when the timeline has unsaved content, to make the session-only behavior clear to the user.

## User notice (shown on first load)

"Your media and edits are kept only in this browser tab. Closing or reloading the page deletes them. Export your video before you leave."
