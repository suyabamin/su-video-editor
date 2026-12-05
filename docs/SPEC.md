# Feature Specification

Source: REA analysis of targets/com.nexstreaming.app.kinemasterfree.apk

## 1. REA Analysis Commands & Coverage

The following REA CLI (`npx rea-agents`) commands were executed against `targets/com.nexstreaming.app.kinemasterfree.apk` (73,445,516 bytes; SHA-256 `5b9f18a108fffd049ba3ed58a9e39bbcc31765dc14d2279f2e308cbba01122e0`):

- `npx rea-agents capabilities` — Succeeded; confirmed `rea-artifact-graph`, `rea-dotnet-static`, and `sqlite` providers available.
- `npx rea-agents --help` — Succeeded; enumerated 217 CLI commands including Android and artifact inspection commands.
- `npx rea-agents doctor --provider jadx --json` — Reported `"healthy": false`, `"classification": "missing_analysis_engine"`, `"detail": "REA_JADX_MCP_JAR is not set."`
- `npx rea-agents inspect-android-package targets/com.nexstreaming.app.kinemasterfree.apk --json` — Failed (`capability_unavailable`: `REA_JADX_MCP_JAR is not set`).
- `npx rea-agents search-android-classes targets/com.nexstreaming.app.kinemasterfree.apk "Activity" --limit 20 --json` — Failed (`capability_unavailable`: `REA_JADX_MCP_JAR is not set`).
- `npx rea-agents inspect-android-jni-bindings targets/com.nexstreaming.app.kinemasterfree.apk --detail summary --evidence_output ... --json` — Failed (`capability_unavailable`: `REA_JADX_MCP_JAR is not set`).
- `npx rea-agents inspect-apktool-client --json` — Failed (`capability_unavailable`: `apktool` launcher not found on Windows PATH).
- `npx rea-agents inspect-apk-signature targets/com.nexstreaming.app.kinemasterfree.apk --json` — Succeeded; verified v2/v3 APK signing metadata without executing code.
- `npx rea-agents inspect-artifact targets/com.nexstreaming.app.kinemasterfree.apk --detail summary --evidence_output ... --json` — Succeeded; complete container inventory of all 4,765 APK entries (`source_complete: true`).
- `npx rea-agents project-android-application-graph ... --evidence-bundle ... --json` — Succeeded; confirmed Dalvik/ART bytecode (`classes.dex`–`classes4.dex`, `assets/audience_network.dex`), binary manifest/resources, and zero native `.so` libraries in the base APK (`native_libraries: []`, so native `.so` analysis was skipped).
- `npx rea-agents inspect-analysis-view ... --evidence-bundle ... --format csv --filter-output normalized_result.items --columns logical_path,declared_size` — Succeeded; inspected the APK's 602 layout entries and 2,011 asset/navigation/menu/XML entries to summarize screens, editing features, and export options in our own words.

**Coverage note:** Because `REA_JADX_MCP_JAR` and `apktool` are not present, no features have `APK code (JADX)` evidence. Features observed in the APK's layout, navigation, menu, XML, or asset paths are marked `APK resource/layout name`; browser-specific scope, privacy, and implementation requirements not verifiable from APK paths alone are marked `Inferred from REQUIREMENTS.md`.

---

## 2. Observed Screens & User Flows (Summarized)

In the analyzed APK, the product is organized around:

- **Entry & workspace navigation:** Startup splash/onboarding, home/project browser, project creation, settings/preferences, and device capability checks. _(In our browser app, persistent project lists, accounts, templates, and asset stores are replaced by a single session-only desktop workspace with a first-load privacy notice.)_
- **Editor workspace:** Main preview player (plus full-screen and floating preview modes), multi-track timeline (primary visual track + secondary video, image, text, sticker, effect, and handwriting layers + audio/BGM/voice tracks + inter-clip transition slots), media/audio pickers, and a contextual clip properties/options panel.
- **Export flow:** Export settings screen (resolution, frame rate, bitrate, estimated size), active export progress screen, and output sharing. _(In our browser app, sharing is replaced by a local MP4 file download via Blob URL.)_

Core user flows for our original browser editor:

1. **Import -> Edit -> Preview -> Export:** Open session-only workspace -> import local video, audio, or image files -> arrange clips on multi-track timeline -> trim, split, move, undo/redo -> preview playback -> configure MP4 export (720p/1080p, fps) -> watch progress bar -> download MP4 locally.
2. **Clip properties editing:** Select a clip or layer on the timeline -> adjust audio, transform, speed, filter, or color settings in the right panel -> inspect changes immediately in the canvas preview.
3. **Overlays & transitions:** Add text, image, or sticker overlays from the left panel -> set position, styling, and animation -> insert transitions between adjacent visual clips -> preview -> export.

---

## 3. Feature List

### Feature Count Summary

- **Total features:** 32
- **By Priority:** Must: 17 | Should: 8 | Could: 7
- **By Phase:** Phase 1: 12 (12 Must) | Phase 2: 8 (5 Must, 3 Should) | Phase 3: 5 (5 Should) | Phase 4: 7 (7 Could)
- **By Evidence:** APK code (JADX): 0 | APK resource/layout name: 19 | Inferred from REQUIREMENTS.md: 13

| Area        | Feature                                                                                                         | Priority | Phase | Evidence                      |
| ----------- | --------------------------------------------------------------------------------------------------------------- | -------- | ----- | ----------------------------- |
| Workspace   | 5-area desktop layout (top bar, left panel, center preview, right clip properties, bottom timeline)             | Must     | 1     | Inferred from REQUIREMENTS.md |
| Privacy     | First-load session-only notice and `beforeunload` warning when timeline has content                             | Must     | 1     | Inferred from REQUIREMENTS.md |
| Media       | Local import of video, audio, and image files via in-memory Blob URLs with format validation and clear errors   | Must     | 1     | Inferred from REQUIREMENTS.md |
| Media       | Large file (> 500 MB) warning and imported media list in left panel                                             | Must     | 1     | Inferred from REQUIREMENTS.md |
| Preview     | Canvas preview window with play, pause, timeline scrubbing/seek, and full-preview toggle                        | Must     | 1     | APK resource/layout name      |
| Timeline    | Multi-track timeline (2 video + 2 audio + 1 text track) with time ruler, playhead, zoom, and snap               | Must     | 1     | APK resource/layout name      |
| Timeline    | Trim clip with left and right handles                                                                           | Must     | 1     | APK resource/layout name      |
| Timeline    | Split clip at playhead                                                                                          | Must     | 1     | APK resource/layout name      |
| Timeline    | Add clip to timeline, move/reorder clip, and delete clip (revoking unused Blob URLs)                            | Must     | 1     | Inferred from REQUIREMENTS.md |
| History     | In-memory undo and redo (at least 20 steps; max 50 snapshots)                                                   | Must     | 1     | Inferred from REQUIREMENTS.md |
| Export      | MP4 export at 720p and 1080p (30 fps) running in a Web Worker with FFmpeg.wasm and 0–100% progress bar          | Must     | 1     | Inferred from REQUIREMENTS.md |
| Export      | Local file download via Blob URL and anchor click; non-freezing UI and error recovery keeping project in memory | Must     | 1     | Inferred from REQUIREMENTS.md |
| Audio       | Volume control and mute toggle per clip and track (audio mixer controls)                                        | Must     | 2     | APK resource/layout name      |
| Audio       | Audio fade in and fade out                                                                                      | Must     | 2     | Inferred from REQUIREMENTS.md |
| Video       | Crop, rotate (90-degree steps), and horizontal/vertical flip                                                    | Must     | 2     | APK resource/layout name      |
| Video       | Playback speed control (0.5x, 1x, 2x)                                                                           | Must     | 2     | APK resource/layout name      |
| Text        | Text overlay (content, font size, color, position, duration, basic in/out animation)                            | Must     | 2     | APK resource/layout name      |
| Overlay     | Image and sticker overlay using user-imported files or original open-licensed assets                            | Should   | 2     | APK resource/layout name      |
| Text        | Extended text styling (outline, shadow, glow, background highlight)                                             | Should   | 2     | APK resource/layout name      |
| Video       | Clip opacity control, blending modes, and pan-and-zoom framing                                                  | Should   | 2     | APK resource/layout name      |
| Effects     | Filters: brightness, contrast, saturation                                                                       | Should   | 3     | Inferred from REQUIREMENTS.md |
| Effects     | Blur and glow effects                                                                                           | Should   | 3     | Inferred from REQUIREMENTS.md |
| Effects     | Basic color grading (exposure, temperature)                                                                     | Should   | 3     | Inferred from REQUIREMENTS.md |
| Transitions | Inter-clip transitions (fade, dissolve, slide, zoom)                                                            | Should   | 3     | APK resource/layout name      |
| Export      | Export bitrate and frame-rate selection with estimated output size info                                         | Should   | 3     | APK resource/layout name      |
| Animation   | Keyframes for position, scale, and opacity                                                                      | Could    | 4     | APK resource/layout name      |
| Effects     | Chroma key (green screen) with threshold/curve tuning                                                           | Could    | 4     | APK resource/layout name      |
| Effects     | Shape masking (rectangle, ellipse)                                                                              | Could    | 4     | APK resource/layout name      |
| Export      | 4K MP4 export with memory and processing-time warning                                                           | Could    | 4     | Inferred from REQUIREMENTS.md |
| Timeline    | Clip reverse and slip-trim tools                                                                                | Could    | 4     | APK resource/layout name      |
| Audio       | Audio EQ, reverb, and voice-effect presets (client-side DSP/filters)                                            | Could    | 4     | APK resource/layout name      |
| Overlay     | Freehand drawing/handwriting overlay and client-side background segmentation                                    | Could    | 4     | APK resource/layout name      |

---

## 4. Excluded

The following APK-observed features conflict with `AGENTS.md` or `REQUIREMENTS.md` Section 5 (Out of Scope) and are excluded from the feature table:

- **User accounts, sign-in, profile editing, and subscriptions/paywalls** — Conflicts with `AGENTS.md` Rule 5 (no backend, no database, no accounts, no login) and `REQUIREMENTS.md` Section 5.
- **Online Asset Store, remote font/asset downloads, and missing-asset cloud recovery** — Conflicts with `AGENTS.md` Rules 1, 4, and 5 (never copy KineMaster assets; no network downloads/stock library) and `REQUIREMENTS.md` Section 5.
- **Cloud project sync, social feed ("Mix"), template uploads, comments/likes, and persistent saved project lists** — Conflicts with `AGENTS.md` Rules 4 and 5 (session-only privacy; no IndexedDB, LocalStorage, SessionStorage, Cache API, cookies, or backend).
- **In-app ads, remote config, and telemetry/analytics consent flows** — Conflicts with `AGENTS.md` Rule 4 and `docs/PRIVACY.md` (no tracking/analytics of user media or project data).
- **OS share-sheet social upload flows** — Conflicts with `AGENTS.md` Rules 4 and 6 (export must be a local download via Blob URL + anchor click, with no network upload).
- **Camera/camcorder video recording and microphone voiceover recording** — Excluded per `REQUIREMENTS.md` Section 5 (Out of Scope).

---

## 5. Original Design Decisions

- Use an original visual design, color palette, typography, and open-licensed icons (e.g., Lucide) — never copy KineMaster screens, icons, logos, fonts, images, strings, or code.
- Never use "KineMaster" in product UI, identifiers, or file names (finalize the product name replacing the placeholder in `REQUIREMENTS.md`).
- Keep all media and editor state strictly in browser memory for the lifetime of the open tab.
