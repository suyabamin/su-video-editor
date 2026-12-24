# ClipForge — Premiere-Style Implementation Roadmap

> **গুরুত্বপূর্ণ:** Adobe Premiere Pro-র UI, icon, logo, panel নাম হুবহু copy করা যাবে না (Adobe-র copyright)।
> এই roadmap-এর লক্ষ্য হলো **Premiere-এর মতো professional workspace ও feature set, কিন্তু সম্পূর্ণ original design-এ**।
> Session-only privacy নিয়ম সব phase-এ অপরিবর্তিত থাকবে: কোনো backend, account, cloud storage,
> media upload, localStorage/IndexedDB persistence নয়।

তারিখ: 2026-12-24 · ভিত্তি: branch `clipforge-complete` (main-এ merged, 186 test pass)

---

## 1. বর্তমান অবস্থা (Current-State Inventory)

প্রমাণ: 2026-12-24 feature test (headless Chromium, production build, synthetic media) + 186/186 unit test।

| Feature | অবস্থা | প্রমাণ / নোট |
|---|---|---|
| Media import MP4/MP3/WAV/JPG/PNG + validation | ✅ আছে | Browser test PASS, unsupported reject হয় |
| Multi-track timeline (2 video, 2 audio, 1 text) | ✅ আছে | `src/engine/types.ts`, `TrackList/TrackRow` |
| Split / trim / move / delete / duplicate / ripple | ✅ আছে | Browser test PASS |
| Undo/Redo, zoom, snapping toggle | ✅ আছে | Keyboard + UI দুটোই PASS |
| Source Monitor In/Out + Insert, Program Monitor | ✅ আছে | `SourceMonitor.tsx`, In/Out → clip PASS |
| Preview play/pause/scrub, canvas render | ✅ আছে | `renderFrame.ts`, timecode এগোয় |
| Text overlay (বাংলা যুক্তাক্ষরসহ) preview+export | ✅ আছে | Exported frame-এ যাচাই করা |
| Effects: brightness/contrast/saturation/blur/glow | ✅ আছে | Slider + export প্রয়োগ PASS |
| Enhancement: loudness stabilizer, rumble reducer, compressor, EQ, crop stabilizer | ⚠️ আংশিক | UI toggle + export PASS; **preview-তে শোনা/দেখা যায় না**, rumble = highpass মাত্র, crop stabilizer আসল vidstab নয় |
| Transitions fade/slide/zoom export | ⚠️ আংশিক | তিনটাই export PASS; slide cross-slide নয় (black/আগের frame-এর ওপর দিয়ে আসে) |
| Export 720p/1080p H.264+AAC, progress, cancel, download | ✅ আছে | হুবহু 8.000s, A/V sync ঠিক, full decode OK |
| Muted track (ছবি থাকে, audio silent) | ✅ আছে | −91 dB যাচাই করা |
| Keyboard shortcuts, clear session, beforeunload | ✅ আছে | সব PASS |
| Privacy (storage খালি, external request শূন্য) | ✅ আছে | `crossOriginIsolated=true` |
| Responsive 390/768/1920 | ✅ আছে | Overflow 0 |
| Dark professional theme / panel resize / workspace preset | ❌ নেই | এখন light theme, fixed layout |
| Timeline thumbnail / audio waveform / marker | ❌ নেই | Clip শুধু রঙিন block |
| Keyframe animation | ❌ নেই | কোনো keyframe data model নেই |
| Color panel (Lumetri-style) / LUT | ❌ নেই | শুধু basic slider |
| Audio mixer / per-track meter / ducking | ❌ নেই | AudioMeter আছে, mixer নেই |
| Chroma key / mask / blend mode / adjustment layer / nested sequence | ❌ নেই | — |
| Export preset / bitrate / fps / 4K / GIF | ✅ আছে | Phase 7: preset/custom/range/queue, WebM VP8, MP3/WAV; 4K short clip verified |
| Captions / proxy workflow | ✅ আছে | Phase 8: manual/SRT/burn-in captions, opt-in auto-caption, 640×360 proxy, preview scale/cache/FPS meter |

**Architecture সারসংক্ষেপ:** React 19 + TypeScript + Vite, Zustand store (`editorStore.ts` ~1,700 লাইন),
pure engine (`src/engine/`: clipOps, timeline, renderFrame, exportPlan, ffmpegCommand),
FFmpeg.wasm export Web Worker-এ, Canvas 2D preview। এই গঠনই roadmap-এর সব phase-এর ভিত্তি —
নতুন feature মানে মূলত: `types.ts`-এ data model → engine-এ pure logic → preview (`renderFrame`)
+ export (`ffmpegCommand`) দুই জায়গায় parity → UI panel → test।

---

## 2. Priority ক্রমের যুক্তি

1. **আগে workspace (Phase 1–2):** Editor প্রতিদিন ব্যবহারের জিনিস; dark theme, panel resize,
   thumbnail/waveform না থাকলে বাকি feature যোগ হলেও "professional" মনে হবে না।
2. **তারপর keyframe (Phase 3):** এটা সবচেয়ে বড় unlock — crop, pan-zoom, volume automation,
   color animation সবই keyframe engine-এর ওপর দাঁড়ায়। একবার বানালে বাকিগুলো সস্তা হয়।
3. **Color ও Audio (Phase 4–5):** Premiere ব্যবহারকারীরা সবচেয়ে বেশি এই দুই panel-এ সময় কাটায়।
4. **Compositing (Phase 6):** Chroma/mask শক্তিশালী কিন্তু কম ব্যবহৃত; keyframe-এর পরেই অর্থবহ।
5. **Export ও Performance (Phase 7–8):** Feature বাড়লে export option ও proxy দরকার হবে;
   আগে করলে ব্যবহারকারী কম পাবে।

প্রতিটা phase শেষে: typecheck + lint + full test + production build + headless browser যাচাই +
export decode — এই gate pass না হলে পরের phase শুরু নয়।

---

## Phase 1 — Dark Professional Theme ও Workspace Layout

**Goal:** দেখতে ও ব্যবহারে professional NLE workspace; কোনো editing logic বদল নয়।

**Features**
- Dark theme (original color palette: গাঢ় ধূসর panel, একটা accent রঙ) — CSS variable দিয়ে, যাতে পরে theme বদল সহজ হয়
- Panel resize: বাম/ডান panel ও timeline-এর উচ্চতা drag করে বদলানো
- Workspace preset: Editing / Color / Audio (panel সাজানো বদলায়; preset session-only, save নয়)
- Panel tab system গোছানো (Project / Effects / Properties), ছোট desktop button-গুলো 32px+ করা
- Timeline ও monitor-এর চারপাশে focus indicator, keyboard navigation উন্নতি

**Files:** `src/styles/global.css` (সবচেয়ে বড় কাজ), `src/app/layout/{TopBar,LeftPanel,RightPanel,BottomTimeline}.tsx`,
`src/App.tsx`; নতুন `src/app/layout/WorkspaceBar.tsx`, `src/lib/panelResize.ts` (+test)

**Data model:** Store-এ শুধু UI state: `workspace: 'editing'|'color'|'audio'`, panel size (session-only)।
Clip/track model অপরিবর্তিত।

**Preview/Export parity:** প্রযোজ্য নয় (শুধু UI)।

**Tests:** panelResize pure logic unit test; ৯ viewport responsive regression; screenshot তুলনা
(desktop/mobile/tablet); keyboard-only navigation smoke test।

**Effort:** M · **Dependencies:** নেই (প্রথম phase)
**Risks:** CSS regression-এ mobile layout ভাঙা — responsive test gate বাধ্যতামূলক।
**Acceptance:** Dark workspace render হয়, panel drag-resize কাজ করে, ৩ preset বদলায়,
কোনো viewport-এ overflow নেই, 186 test-এর একটাও fail নয়।

### Phase 1 — শুরুর concrete task তালিকা (ready to start)
1. `global.css`-এর সব রঙ CSS variable-এ তোলা (`--bg`, `--panel`, `--panel-2`, `--text`, `--muted`, `--accent`, `--border`)
2. Dark palette বসানো, light theme-এর variable set সংরক্ষণ (পরে toggle চাইলে)
3. Contrast যাচাই: text/background অন্তত 4.5:1
4. `panelResize.ts`: drag delta → clamp করা size (min/max) pure function + unit test
5. Left/Right panel ও BottomTimeline-এ resize handle (pointer events, touch-এও চলবে)
6. Store-এ `workspace` state + TopBar-এ preset button; preset অনুযায়ী panel দেখানো/লুকানো
7. Desktop ছোট button audit: 32px-এর নিচেরগুলো বড় করা
8. Screenshot: 1920/768/390 — before/after তুলনা, overflow check
9. Full gate: typecheck/lint/test/build + browser smoke (import → timeline → preview)

---

## Phase 2 — Timeline Thumbnail, Waveform, Marker ও Trim Tools

**Goal:** Timeline দেখেই বোঝা যাবে কোথায় কী আছে; Premiere-ধাঁচের trim workflow।

**Features**
- Video clip-এ thumbnail strip (import-এর সময় canvas দিয়ে frame ধরা, Blob URL session-only)
- Audio clip-এ waveform (Web Audio `decodeAudioData` → peak array; বড় ফাইলে downsample)
- Timeline marker (M key), marker list, marker-এ jump
- Track controls: lock, hide (video), mute/solo (audio) — hide/solo export-এও মানতে হবে
- Trim tools: ripple trim, roll edit, slip, slide; blade tool cursor; trim mode keyboard (Q/W ripple trim to playhead)

**Files:** নতুন `src/engine/thumbnails.ts`, `src/engine/waveform.ts`, `src/engine/markers.ts`;
`src/features/timeline/{TrackRow,TrackList,ToolStrip,EditToolbar}.tsx`, `src/engine/clipOps.ts`,
`src/store/editorStore.ts`, `src/engine/exportPlan.ts` (hide/solo)

**Data model:** `MediaAsset.thumbnailUrls?`, `MediaAsset.peaks?: Float32Array` (serialize নয়, session-only);
`Project.markers: {id, time, label}[]`; `Track.hidden?`, `Track.solo?`।

**Parity:** Thumbnail/waveform/marker শুধু UI; **hide/solo preview ও export দুটোতেই** একই আচরণ বাধ্যতামূলক।

**Tests:** waveform peak হিসাব unit test; marker ops test; hide/solo export test (muted-track test-এর মতো
volume/frame যাচাই); trim tool-গুলোর clipOps test; browser-এ thumbnail/waveform render screenshot।

**Effort:** L · **Dependencies:** Phase 1 (timeline জায়গা/resize)
**Risks:** বড় ফাইলে waveform decode memory; thumbnail generation import ধীর করা — lazy + cache (session RAM)।
**Acceptance:** Thumbnail/waveform দেখা যায়, marker jump কাজ করে, hide/solo export-এ প্রমাণিত,
ripple/roll/slip/slide unit + browser test PASS।

---

## Phase 3 — Keyframe Engine + Crop / Pan-Zoom

**Goal:** Premiere-এর প্রাণ — সময়ের সঙ্গে property বদলানো। পরের সব phase-এর ভিত্তি।

**Features**
- Keyframe: position (x/y), scale, rotation, opacity, volume — linear interpolation প্রথমে, পরে ease in/out
- Effect Controls panel: property row, keyframe diamond, prev/next keyframe navigation
- Crop (left/right/top/bottom) + pan & zoom (Ken Burns) keyframe দিয়ে
- Speed ramping-এর ভিত্তি (পরে সম্পূর্ণ)

**Files:** নতুন `src/engine/keyframes.ts` (interpolate, add/remove/move keyframe — pure),
`src/engine/types.ts`, `src/engine/renderFrame.ts` (preview-তে interpolated মান),
`src/engine/ffmpegCommand.ts` (export-এ time-varying expression: `scale`, `rotate`, `overlay x/y`, `volume` expression),
`src/features/properties/PropertiesPanel.tsx` → নতুন `EffectControls.tsx`, `src/store/editorStore.ts`

**Data model:** `Clip.keyframes?: Partial<Record<KeyframeProperty, Keyframe[]>>`,
`Keyframe { time: number /* clip-local */, value: number, easing?: 'linear'|'ease-in'|'ease-out' }`;
`Clip.crop?: {left,right,top,bottom}`। History snapshot-এ keyframe অন্তর্ভুক্ত (undo কাজ করবে)।

**Parity:** সবচেয়ে কঠিন অংশ — preview-র interpolation আর FFmpeg expression হুবহু এক হতে হবে।
একই pure function থেকে দুটোই generate করা; frame extract করে তুলনা test।

**Tests:** interpolate unit test (boundary, easing); export-এ নির্দিষ্ট সময়ে frame ধরে position/scale মাপা;
volume keyframe-এ segment volume মাপা; undo/redo keyframe সহ।

**Effort:** L · **Dependencies:** Phase 2 (timeline UI-তে keyframe lane বসানোর জায়গা)
**Risks:** FFmpeg expression জটিলতা ও render ধীর হওয়া; expression ভুল হলে পুরো export fail —
প্রতিটা property আলাদা export test ছাড়া merge নয়।
**Acceptance:** ৫ property keyframe preview+export-এ মিলে যায় (frame/volume প্রমাণ),
crop/pan-zoom কাজ করে, পুরনো project (keyframe ছাড়া) আগের মতোই চলে।

---

## Phase 4 — Color Panel (Lumetri-Style, Original) + LUT

**Goal:** Basic slider থেকে professional color grading।

**Features**
- Basic correction: temperature, tint, exposure, contrast, highlights, shadows, whites, blacks, saturation, vibrance
- HSL secondary-র সরল সংস্করণ (hue অনুযায়ী saturation/luminance)
- Curves (RGB) — canvas UI, spline → LUT bake করা
- `.cube` LUT import (user ফাইল, session-only), intensity slider
- Scopes: histogram, waveform (canvas, preview frame থেকে) — সম্ভব হলে

**Files:** নতুন `src/engine/colorGrade.ts` (parameter → FFmpeg filter + preview approximation),
`src/engine/lut.ts` (.cube parse), `src/features/effects/ColorPanel.tsx`,
`src/engine/renderFrame.ts`, `src/engine/ffmpegCommand.ts` (`eq`, `curves`, `haldclut`/`lut3d` যাচাই করে)

**Data model:** `Clip.colorGrade?: {...params, lutId?: string, lutIntensity?: number}`;
LUT ফাইল session RAM-এ, export worker-এ পাঠানো।

**Parity:** Preview Canvas 2D দিয়ে exact color math কঠিন — WebGL preview বিবেচনা করা যেতে পারে,
নইলে documented approximation; export-ই সত্যের উৎস। এই সীমাবদ্ধতা UI-তে সৎভাবে লেখা থাকবে।

**Tests:** .cube parse unit test; প্রতিটা parameter export frame-এর গড় রঙ বদল মাপা;
LUT export যাচাই; preview/export পার্থক্য document করা।

**Effort:** L · **Dependencies:** Phase 3 (color keyframe পরে যোগ করা যাবে)
**Risks:** FFmpeg.wasm-এ `lut3d` filter আছে কিনা আগে যাচাই; না থাকলে haldclut পথ।
**Acceptance:** সব parameter export-এ প্রমাণিত বদল আনে, LUT import+export কাজ করে,
preview approximation-এর সীমা documented।

---

## Phase 5 — Audio Mixer, EQ/Reverb/Ducking

**Goal:** Enhancement effect-গুলোকে আসল audio workflow-তে তোলা, preview-তেও শোনা যাবে।

**Features**
- Audio Mixer panel: প্রতি track fader, pan, mute/solo, live level meter (Web Audio AnalyserNode)
- Preview-তে effect শোনা: Web Audio graph (BiquadFilter EQ, DynamicsCompressor, convolver reverb-এর সরল সংস্করণ)
- 3-band EQ UI, reverb (room size/mix), ducking (voice track থাকলে music auto-কমা — export-এ sidechain/গণনা করে volume keyframe)
- Normalize (peak/loudness) এক click-এ; audio keyframe Phase 3 থেকে

**Files:** নতুন `src/engine/audioGraph.ts` (preview), `src/features/effects/AudioMixer.tsx`,
`src/features/preview/AudioTrackPlayer.tsx`, `src/engine/ffmpegCommand.ts`
(`equalizer`, `acompressor`, `aecho`/`afir` যাচাই করে, ducking-এ `sidechaincompress`)

**Data model:** `Track.pan?`, `Track.volumeDb?`; `Clip.audioFx?: {eq, reverb, ...}` —
বিদ্যমান `audioEffects` model-এর সম্প্রসারণ, ভাঙা যাবে না।

**Parity:** Preview Web Audio আর export FFmpeg হুবহু এক শোনাবে না — parameter এক, চরিত্র কাছাকাছি;
limitation documented। Ducking export-এ volume মেপে যাচাই।

**Tests:** mixer fader → export volume মাপা; ducking segment volume তুলনা; EQ band export
frequency বিশ্লেষণ (ffmpeg astats/astats বা spectrum); preview graph smoke test।

**Effort:** L · **Dependencies:** Phase 2 (waveform/meter), Phase 3 (volume keyframe)
**Risks:** FFmpeg.wasm filter availability; Web Audio graph ও timeline clock sync।
**Acceptance:** Mixer থেকে বদল export-এ মাপা যায়, ducking প্রমাণিত, preview-তে effect শোনা যায়।

---

## Phase 6 — Chroma Key, Mask, Blend Mode, Adjustment Layer, Nested Sequence

**Goal:** Compositing শক্তি — Premiere-এর layer workflow।

**Features**
- Chroma key: color pick, similarity, smoothness, spill কমানো
- Mask: rectangle/ellipse, feather, invert; mask keyframe (Phase 3 engine)
- Blend mode: normal, multiply, screen, overlay ইত্যাদি
- Adjustment layer: নিচের সব clip-এ color/effect প্রয়োগ
- Nested sequence: clip group-কে একটা clip হিসেবে (সরল সংস্করণ)

**Files:** `src/engine/types.ts`, `src/engine/renderFrame.ts` (compositing ক্রম নতুন করে),
`src/engine/ffmpegCommand.ts` (`chromakey`, `blend`, mask-এ alpha channel),
নতুন `src/features/effects/{ChromaPanel,MaskPanel}.tsx`, `src/engine/exportPlan.ts`

**Data model:** `Clip.chromaKey?`, `Clip.mask?`, `Clip.blendMode?`;
`Track.kind`-এ `'adjustment'` যোগ; nested-এ `Clip.sequenceId?` + sequence store।

**Parity:** Preview canvas compositing বনাম FFmpeg filtergraph — দুটোতেই একই ক্রম ও math;
frame তুলনা test অপরিহার্য।

**Tests:** সবুজ পর্দা synthetic video export frame যাচাই; mask feather frame; blend mode pixel মান;
adjustment layer নিচের clip বদলায় কিনা; nested export duration।

**Effort:** L (সবচেয়ে বড়) · **Dependencies:** Phase 3, 4
**Risks:** Filtergraph বিস্ফোরণ, export ধীর/memory; nested sequence জটিলতা — সরল সংস্করণে সীমা রাখা।
**Acceptance:** প্রতিটা compositing feature export frame দিয়ে প্রমাণিত, পুরনো timeline ভাঙে না।

**Status (2026-12-24):** Implemented and verified (244/244 tests, headless Chromium preview + 720p export pixel checks for chroma/mask/blend/adjustment/nested). Partial: mask keyframes not implemented (static mask); nested sequence is a session snapshot flattened at preview/export, not an editable nested timeline; despill green/blue only. Details in `docs/CHECKLIST.md` Phase 6.

---

## Phase 7 — Export Presets, Bitrate/FPS, 4K, GIF/WebM

**Goal:** Premiere-ধাঁচের Export panel।

**Features**
- Preset: YouTube 1080p/4K, Facebook, WhatsApp ছোট ফাইল, GIF, WebM (VP9 যাচাই করে), শুধু audio (MP3/WAV)
- Bitrate slider + আনুমানিক ফাইল size, fps choice (24/25/30/60), resolution custom
- 4K export memory warning সহ; range export (In–Out অংশটুকু)
- Export queue (একাধিক preset পরপর) — session-only

**Files:** `src/features/export/*`, `src/engine/exportPlan.ts`, `src/engine/ffmpegCommand.ts`,
`src/workers/exportWorker.ts`

**Data model:** `ExportSettings {preset, width, height, fps, bitrateKbps, format, range?}`।

**Parity:** প্রযোজ্য নয়; প্রতিটা preset-এর আসল output ffprobe দিয়ে যাচাই।

**Tests:** প্রতি preset export + ffprobe (codec/resolution/fps/bitrate কাছাকাছি); GIF frame count;
range export duration; 4K ছোট clip সফল বা পরিষ্কার memory error।

**Effort:** M · **Dependencies:** Phase 6 পর্যন্ত স্থিতিশীল export graph
**Risks:** 4K-তে FFmpeg.wasm memory শেষ; VP9 encode অত্যন্ত ধীর — warning বাধ্যতামূলক।
**Acceptance:** সব preset-এর output যাচাই করা, size estimate বাস্তবের ±20%-এর মধ্যে।

---

## Phase 8 — Captions, Proxy ও Performance

**Goal:** বড় প্রজেক্টেও ব্যবহারযোগ্য রাখা।

**Features**
- Caption track: হাতে লেখা caption, SRT import/export, export-এ burn-in বা আলাদা .srt
- Auto-caption: browser SpeechRecognition (Chrome, সীমিত, online হতে পারে — privacy warning সহ, opt-in)
- Proxy workflow: বড় ভিডিওর হালকা preview copy (session RAM), export আসল ফাইল দিয়ে
- Performance: preview resolution toggle (Full/1-2/1-4), render cache (session), memory meter ও সতর্কতা

**Files:** নতুন `src/engine/captions.ts`, `src/features/text/CaptionPanel.tsx`,
`src/engine/proxy.ts`, `src/features/preview/PreviewCanvas.tsx`, `src/workers/*`

**Data model:** `Project.captions: {id, start, end, text}[]`; `MediaAsset.proxyUrl?`।

**Parity:** Caption preview ও burn-in একই text rendering (`textLayer.ts` পুনঃব্যবহার)।

**Tests:** SRT parse/serialize round-trip; burn-in frame-এ caption; proxy preview/export
আসল ফাইল ব্যবহারের প্রমাণ; বড় ফাইল (1080p 2min) stress test।

**Effort:** L · **Dependencies:** Phase 2–3
**Risks:** SpeechRecognition browser-ভেদে অনুপস্থিত/online — কখনো default চালু নয়;
proxy বানাতে সময় ও RAM।
**Acceptance:** Caption SRT round-trip + burn-in প্রমাণিত, proxy দিয়ে preview সাবলীল,
privacy নিয়ম অটুট (auto-caption opt-in warning সহ)।

---

## 3. Browser-এ কঠিন / সম্ভব নয় (সৎ তালিকা)

| Premiere feature | অবস্থা | কারণ |
|---|---|---|
| আসল video stabilizer (Warp Stabilizer) | ❌ সম্ভব নয় এখন | FFmpeg.wasm build-এ vidstab নেই; crop-stabilizer fallback-ই সীমা |
| Plugin / effect marketplace | ❌ নয় | Browser sandbox, session-only মডেল |
| Premiere-এর মতো দ্রুত render | ⚠️ ধীর হবেই | FFmpeg.wasm CPU-only, GPU encode নেই |
| Multi-cam full workflow | ⚠️ সরল সংস্করণ সম্ভব | Sync ও angle switching জটিল; Phase 6-এর পর বিবেচনা |
| AI background removal / generative fill | ⚠️ সীমিত | Client-side segmentation ভারী ও মান অনিশ্চিত |
| 4K/60fps বড় প্রজেক্ট | ⚠️ ঝুঁকিপূর্ণ | WASM memory সীমা; proxy ছাড়া নয় |
| Project file save/open (.prproj-ধাঁচের) | ⚠️ সিদ্ধান্ত দরকার | Session-only নিয়মের সঙ্গে সাংঘর্ষিক — media ছাড়া শুধু edit-decision JSON export সম্ভব, তবে privacy নিয়ম বদলাতে তোমার স্পষ্ট অনুমতি লাগবে |

## 4. কাজের নিয়ম (প্রতিটা phase-এ)

1. Audit আগে, শুধু verified সমস্যা fix; original design — Adobe asset/UI copy নয়
2. Preview ও export parity ছাড়া feature "complete" নয়; export-only হলে UI-তে সৎভাবে লেখা
3. প্রতিটা bug fix-এ regression test; test দুর্বল করা নয়
4. Gate: typecheck + lint + full test + build + headless browser + export decode/ffprobe
5. ছোট lowercase commit; push শুধু তোমার অনুমতিতে; শুধু `su-video-editor` repo
6. Session-only privacy অপরিবর্তিত — নতুন storage/upload যোগ নয়

**অবস্থা:** Phase 1–8 implemented ও verified (সীমাবদ্ধতাগুলো প্রতিটা phase-এ documented)। পরের ধাপ live Vercel deployment verification ও real-media/real-device manual test।


### Phase 7 verification (2026-12-24)

- Presets: YouTube 1080p/4K, HD 720p, Reels/TikTok vertical 1080×1920 (fill), Facebook, WhatsApp small, WebM VP8, GIF, MP3/WAV audio-only; custom format/resolution/fps (24/25/30/60)/video+audio bitrate/aspect fit-fill-stretch, In–Out range, session-only export queue, estimated size.
- Headless Chromium + synthetic noisy 4s media: 720p H.264 1280×720@30 4.000s; vertical 1080×1920@30 4.000s; GIF 640×360 12fps 47 frames; MP3 4.000s; 24fps low-bitrate 332 KB vs high-bitrate 4.53 MB (estimate ~313 KB / ~4.0 MB); WebM VP8+Vorbis 640×360 range 2.003s; 4K range 1s H.264 3840×2160@30 1.000s. All full-decode OK. Queue GIF+MP3 completed sequentially.
- Honest limits: VP9 attempt failed in FFmpeg.wasm (memory/encoder), so WebM uses VP8; GIF size estimate is rough for noisy content; 4K long timelines may still run out of memory (warning shown); real-device/live Vercel unverified.


### Phase 8 verification (2026-12-24)

- Captions: manual add/edit/delete, style controls, SRT import/export round-trip, preview overlay and burn-in export share the same text renderer; auto-caption is opt-in SpeechRecognition with microphone/online privacy warning (microphone speech only, not timeline-audio transcription).
- Proxy: dedicated FFmpeg.wasm worker creates a session-only 640×360 max / 15 fps H.264 proxy; preview/source can toggle proxy/original, export always uses original media.
- Performance: preview Full / 1/2 / 1/4, paused-frame render cache, FPS/render-ms meter, session media+proxy bytes and JS heap readout when available.
- Headless Chromium synthetic 1920×1080 4s media: SRT round-trip exact; Full 53 fps / 3.8 ms render vs 1/4 58 fps / 0.2 ms; proxy ready in 21s with preview source switching proof; short 720p burn-in export range 0–2s H.264+AAC exactly 2.000s, full decode OK; overflow 0, console errors 0, storage empty.
- Honest limits: auto-caption not speech-verified headlessly and browser-dependent; proxy generation CPU-heavy on long files and has no audio track; render cache is paused-frame only; real-device/live Vercel verification pending.
