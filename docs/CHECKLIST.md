# Acceptance Checklist

Run these checks after each phase. Mark each item only after testing in the browser.

## Setup

- [x] `npm install` succeeds with no errors
- [x] `npm run dev` opens the app at localhost
- [x] `npm run build` succeeds
- [x] `npm run typecheck` passes
- [x] Privacy test passes (no storage APIs in src/)

## Import

- [ ] Imports MP4 (H.264) video (validation and mocked import tested in Vitest; real H.264 browser test pending)
- [ ] Imports MP3 and WAV audio (validation and mocked import tested in Vitest; real audio browser test pending)
- [ ] Imports JPG and PNG images (validation and mocked import tested in Vitest; real image browser test pending)
- [x] Rejects unsupported file with a clear message
- [x] Large file (over 500 MB) shows a warning

## Timeline

- [x] Clip appears on timeline after drag or add
- [x] Track picker targets Video 1/Video 2 or Audio 1/Audio 2 by media kind
- [x] Overlap shift reports placement message and reveals new clip
- [x] Trim left and right changes duration correctly
- [x] Split creates two clips at playhead
- [x] Delete removes clip and its Blob URL is revoked (deleteSelectedClip removes clip; removeMedia revokes Blob URL)
- [x] Undo and redo work for each action
- [x] Image clip, Video 2 priority, unmuted audio mapping, and clock math tested
- [ ] Image and audio clip playback in preview (manual check)
- [ ] Playhead stays in sync with preview (manual check)

## Export

- [x] Export plan builder, FFmpeg command builder, worker message guards, and download helper tested
- [x] Export dialog progress bar, error alert, and cancel flow tested with mocked controller/worker
- [x] Embedded video audio plan, FFmpeg audio stream probe parser, audio-filtered command, and warnings tested
- [ ] 720p MP4 downloads and plays in VLC (manual check)
- [ ] 1080p MP4 downloads and plays in VLC (manual check)
- [ ] Audio is present and in sync (manual check)
- [ ] Exported MP4 from a video clip plays its own audio (manual check)
- [ ] Muted Video 1 track produces no audio in export (manual check)
- [ ] Progress bar moves from 0 to 100 in browser FFmpeg.wasm run (manual check)
- [ ] UI stays responsive during export (manual check)
- [ ] Export runs in `npm run dev` with no Vite overlay (manual check)
- [ ] Export runs in `npm run build` followed by `npm run preview` (manual check)

## Privacy

- [ ] Reload clears all media and timeline
- [ ] Network tab shows no upload of media
- [ ] Application tab shows no IndexedDB or LocalStorage entries for the project
- [ ] Closing tab with content shows warning

## Legal and naming

- [ ] No KineMaster or CapCut name in UI, code, or file names
- [ ] No KineMaster icons, images, or assets used

## Phase 2A

- [x] Clip properties (`volume`, `fadeInSec`, `fadeOutSec`, `rotation`, `flipH`, `flipV`) and `withClipDefaults`
- [x] Clip operation helpers (`setVolume`, `setFades`, `rotateClip`, `toggleFlip`, `fadeGain`)
- [x] Store actions for volume, fades, rotation/flip, track mute/lock, and lock guards
- [x] Right panel clip properties controls and track header Mute/Lock controls
- [x] Preview volume/mute/fade gain calculation and rotation/flip canvas transform
- [x] Export plan and FFmpeg command support for volume, fades, rotation, and flip
- [ ] Verify mute, volume slider, fade in/out, rotation, flip, and track lock in browser preview and exported MP4 (manual check)

## Phase 2B

- [x] Clip speed and text fields (`withSpeedDefault`, `withTextDefaults`) and `clipTimelineDuration` / `sourceTimeAt` / `setSpeed`
- [x] Store actions (`addTextClip`, `setClipSpeed`, `setTextProps`) and speed-aware split/trim/undo
- [x] Properties panel speed select and text controls, EditToolbar `Add text` button, and Text 1 clip styling
- [x] Preview `playbackRate` speed sync and canvas text overlay drawing with fade opacity
- [x] Export plan `TextSegment` pixel/font scaling, FFmpeg PNG `overlay` + `setpts`/`atempo` filters, and `OffscreenCanvas` text PNG rendering
- [x] Bundled font registry, `fontLoader`, `setTextFont`, and `PropertiesPanel` Font picker
- [x] Shared `drawTextLayer` canvas helper for preview and worker PNG export
- [ ] Add text, edit its text and color, text shows in preview (manual check)
- [ ] Text shows in exported MP4 at the right time (manual check)
- [ ] 2x speed clip plays twice as fast in preview and export (manual check)
- [ ] 0.5x speed clip plays at half speed, with audio pitch kept (manual check)
- [ ] Bangla text in preview looks correct with Tiro Bangla (manual check)
- [ ] Bangla text in exported MP4 matches the preview: conjuncts and vowel signs in place (manual check)
- [ ] Imperial Script text in export matches preview (manual check)
- [ ] Font picker changes text in preview and export (manual check)

## Phase 3

- [x] Clip effect/transition fields and pure math (`effects.ts`, `colorMatrixFor`, `computeTransitionState`)
- [x] Store actions (`setClipEffects`, `setClipTransition`, `resetClipEffects`) and half-clip clamping
- [x] Properties panel Effects sliders, Transition controls, and Reset button
- [x] Preview `ctx.filter`, screen glow pass, and transition transforms in `renderFrame`
- [x] Export `eq`, `colorchannelmixer`, `gblur`, screen `blend` glow, and `fade` transitions
- [ ] Brightness, contrast, saturation visible in preview (manual check)
- [ ] Same settings visible in exported MP4 (manual check)
- [ ] Fade transition plays in preview and export (manual check)
- [ ] Slide and zoom work in preview only (manual check)

## Stress test

- [ ] Import 1080p 2-minute MP4: loads, duration correct (manual check)
- [ ] Preview plays without stutter at 1080p (manual check)
- [ ] Export 720p of a 1080p 2-minute clip: completes, time noted (manual check)
- [ ] Export 1080p of the same clip: completes or shows a clear memory message (manual check)
- [ ] Import a 3-minute MP3: loads, plays in preview (manual check)
- [ ] Cancel during a long export: stops, page stays responsive (manual check)

## Completion pass (2026-12-24)

- [x] White blank screen root cause fixed: duplicate `buildVideoEffectFilters`
  declaration in `ffmpegCommand.ts` threw a SyntaxError that stopped the whole
  app bundle from loading (verified in headless Chromium before/after)
- [x] Enhancement effects wired end to end: Effects panel presets ->
  `toggleClipEnhancement` store action -> export plan -> FFmpeg filters
  (audio stabilizer loudnorm/dynaudnorm, rumble reducer highpass, compressor,
  equalizer, video crop-stabilizer fallback)
- [x] Slide and zoom transitions export in FFmpeg (slide reveals over the
  previous frame/black; not a two-sided cross-slide)
- [x] Muted video track keeps picture in export, embedded audio silenced
- [x] Vercel config with COOP/COEP headers; session notice; beforeunload
  warning; clear-session confirmation; Space does not hijack focused buttons
- [x] Verified: typecheck, lint, 185/185 unit tests, production build
- [x] Verified headless Chromium (synthetic media): import MP4/MP3/PNG,
  timeline add, preview play, 720p export download (H.264+AAC, 8.000s,
  full decode OK), storage empty, zero external requests,
  `crossOriginIsolated === true`, no horizontal overflow at 390/768/1920 widths
- [ ] Manual: real media, Bangla text export, VLC playback, lip-sync,
  real-device touch, live Vercel deployment verification

## Phase 1 — Dark Workspace (2026-12-24)
- [x] Dark professional theme (original palette, CSS variables, contrast ≥4.5:1 for body/muted text)
- [x] Panel resize handles: left/right/timeline, pointer drag + keyboard arrows, in-memory only
- [x] Workspace presets: Editing / Color / Audio (session-only, reload resets)
- [x] Focus-visible indicators, desktop buttons ≥32px, mobile ≥44px
- [x] Verified: 192/192 tests, typecheck/lint/build, headless Chromium resize/preset/export smoke, overflow 0 at 390/768/1920

## Phase 2 — Timeline Thumbnail/Waveform/Marker/Trim (2026-12-24)
- [x] Thumbnail strip, audio waveform, markers (M/Shift+M), track solo, hide/solo in preview+export, ripple/roll/slip/slide trim modes, Q/W ripple trim
- [x] Verified: 205/205 tests, headless Chromium thumbnail/waveform/marker render, 720p export 6.000s decode OK

## Phase 3 — Keyframe Engine + Crop/Pan-Zoom (2026-12-24)
- [x] Keyframes: position X/Y, scale, rotation, opacity, volume; linear + ease-in/out/in-out; add/remove at playhead (◆), prev/next navigation, keyframe chips, undo/redo
- [x] Effect Controls panel with sliders, crop L/R/T/B, Pan & Zoom presets (zoom in/out, pan left/right)
- [x] Preview interpolation (canvas) and export parity (FFmpeg per-frame scale/rotate/overlay/alpha/volume expressions from same keyframe math)
- [x] Verified headless Chromium (synthetic media): scale 100→160%, positionX 0→25%, opacity 100→50%, volume 100→10% keyframed via UI; 720p export H.264+AAC 6.000s full decode; exported frames show growing/shifting/fading subject; volume mean -21.7 dB (first 1s) → -35.9 dB (last 1s); overflow 0, console errors 0, storage empty
- [ ] Manual: real-device touch keyframe editing, live Vercel verification

## Phase 4 — Color Panel + LUT (2026-12-24)
- [x] Original color panel: temperature/tint/exposure/contrast/highlights/shadows/whites/blacks/saturation/vibrance/sharpness, HSL secondary (8 hue ranges), RGB/master curves canvas, histogram + luma waveform scopes, original look presets, before/after bypass, reset
- [x] `.cube` 3D LUT import (session RAM only, size/domain validation), intensity slider; preview trilinear CPU application, export via FFmpeg `lut3d` with intensity baked into the LUT file written to worker MEMFS
- [x] Preview CPU grading on transparent offscreen (letterbox stays black); export mapping: eq + colorchannelmixer + vibrance + huesaturation + curves (tonal ranges in master curve) + lut3d + unsharp
- [x] Verified headless Chromium (synthetic red/grey/blue media + swap-RB .cube): preview avg RGB 126.9/42.7/127.8 -> exposure+40/temperature+50/shadows+30 -> 149.2/61.7/133.8 -> LUT swap -> 133.8/61.7/149.2; before/after bypass restored original; scopes rendered; overflow 0 desktop/mobile/tablet; console errors 0; storage empty; crossOriginIsolated=true
- [x] 720p export H.264+AAC 4.000s full decode OK; exported frame avg RGB 137/87/158 vs source 126/54/125 (brighter, blue>red from LUT swap; preview is a close CPU approximation, not bit-identical)
- [x] Fixed inverted FFmpeg eq gamma exposure mapping found during parity measurement (gamma>1 brightens) and color slider keyboard focus loss
- [ ] Manual: real-media grading, real-device touch, live Vercel verification

## Phase 5 — Audio Mixer / EQ / Reverb / Ducking (2026-12-24)
- [x] Audio Mixer panel (Audio tab + Audio workspace): per-track fader/pan/mute/solo, live analyser meters, ducking role (Voice/Music), master fader
- [x] Parametric 5-band EQ (frequency/gain/Q/enabled), reverb mix/room, compressor threshold/ratio per track; clip enhancement effects now audible in preview
- [x] Preview multi-track Web Audio graph: embedded video + Audio 1 + Audio 2 simultaneously, Biquad EQ, DynamicsCompressor, generated-IR convolver reverb, StereoPanner, master limiter, analyser-driven ducking gain
- [x] Export parity chain: FFmpeg lowshelf/equalizer/highshelf, acompressor, aecho room approximation, pan, fader dB, sidechaincompress ducking (voice bus -> music), loudnorm normalize, alimiter master ceiling
- [x] Verified headless Chromium (synthetic voice 880 Hz 2-4s + music 220 Hz + silent video): mixer fader -6 dB/pan L50/EQ +6 dB/reverb/compressor set via UI; preview master meter live, music duck readout -4 dB near voice end; overflow 0 desktop/mobile/tablet; console errors 0; storage empty; external requests 0; crossOriginIsolated=true
- [x] 720p exports with and without ducking: H.264 1280x720@30 + AAC stereo, exactly 6.000s, full decode OK; music 220 Hz band mean -42.4 dB before, -48.2 dB during voice with ducking (vs -42.2 dB without), -42.4 dB after; pan L50 channel RMS -40.4 dB left vs -45.8 dB right
- [x] Verified: typecheck, lint, 233/233 tests, production build, git diff --check
- [ ] Manual: real voice/music listening test, real-device touch, live Vercel verification; preview reverb/normalize are close approximations, not sample-identical to export

## Phase 6 — Chroma Key / Mask / Blend / Adjustment / Nested (2026-12-24)
- [x] Compositing panel (original design): blend mode select (normal/multiply/screen/overlay/darken/lighten/color-dodge/color-burn/hard-light/soft-light/difference/exclusion), chroma key enable + key color picker + similarity/smoothness/spill sliders, mask enable + rectangle/ellipse + X/Y/width/height/feather/invert, reset compositing; all session-only RAM, undoable
- [x] Multi-layer preview: program canvas composites every active video/adjustment layer bottom-to-top (hidden tracks skipped, nested flattened recursively depth<=4); chroma/mask pixel processing on offscreen layer, blend via canvas globalCompositeOperation, adjustment layer grades the composite below it
- [x] Export parity: FFmpeg chromakey + despill (green/blue), mask alpha via alphaextract + geq signed-distance feather + alphamerge, blend filter with alpha restore (transparent areas do not paint black), adjustment segments interleaved in track order, nested sequences flattened with time offset/scale and parent-range clipping
- [x] Adjustment track + toolbar Adjustment button (5s layer at playhead, color grade/effects apply below); Nest button snapshots current timeline as a nested sequence clip on Video 2 (originals remain in place)
- [x] Verified headless Chromium (synthetic blue background + green-screen red subject): preview chroma corner RGB 32/64/191 center 224/33/32; ellipse mask corner/top blue, inside green 0/255/2, center red; multiply corner 0/64/2 center 28/9/24; adjustment saturation -100 preview grey 191/191/191 corner, 65/65/65 center; overflow 0 desktop/tablet/mobile; console errors 0; storage empty; external requests 0; crossOriginIsolated=true
- [x] 720p exports H.264 1280x720@30 + AAC, full decode OK: chroma/mask/blend exactly 4.000s (chroma corner 31/62/191 center 222/30/29; mask corner/top blue inside 0/252/0; multiply corner 0/62/0 center 27/6/23), adjustment 5.000s desaturated frame 147/149/146 corner, nested 9.000s with nested content frame at 6s
- [x] Fixed empty-filter graph bug found during export verification (label-only chain needs no comma before next filter); export error message now includes FFmpeg log tail
- [x] Verified: typecheck, lint, 244/244 tests (50 files), production build, git diff --check
- [ ] Partial/manual: mask keyframes not implemented (static mask only); nested sequence is a snapshot (editing originals does not update it, no nested-timeline editor, parent transform/keyframe group compositing approximate in export flattening); despill green/blue only; preview/export chroma similarity and mask feather are close approximations, not bit-identical; real green-screen footage, real-device touch, live Vercel verification pending

## Color Engine v2 — Complex Math Rebuild (2026-12-24)
- [x] Gentle perceptual slider response (fine control near centre); exposure in shaped stops; temperature/tint via Planckian-locus Kelvin gains; eyedropper white balance (pick neutral in program monitor, linear gains, clear WB)
- [x] Filmic tonal curve: S-curve contrast with soft shoulders, smoothstep highlights/shadows/whites/blacks basis, tanh highlight shoulder/toe; monotonic at extreme combinations (unit-tested); monotone-cubic RGB curves (identity curve is exact)
- [x] Input color space select: Rec.709, Sony S-Log3, Panasonic V-Log, ARRI LogC3, DJI D-Log (approx); log decode to linear + ACES filmic display transform
- [x] Preview/export matching: one shared float pipeline; export bakes the whole grade (incl. imported LUT, stacked last) into a 33^3 .cube applied via FFmpeg lut3d tetrahedral; sharpness separate unsharp/convolution
- [x] Live slider preview while dragging (one undo step per drag)
- [x] Verified headless Chromium (synthetic gradient/color chart): eyedropper neutralised orange cast 187/142/96 -> 142/142/142; graded preview mean RGB 154.7/147.6/129.6 vs exported frame 151.4/144.9/126.4 (delta ~3 code values from YUV/compression); 720p export 4.000s full decode OK; console errors 0; storage empty; crossOriginIsolated=true
- [ ] Manual: real log footage grading, real-device touch, live Vercel verification

## Phase 8 — Captions / Proxy / Performance (2026-12-24)
- [x] Caption track state (session-only, undoable): manual add/edit/delete at playhead, timing + multiline text, style (font size, vertical position, text/background color, background opacity), preview overlay with shared text renderer, burn-in export through the same text-PNG pipeline
- [x] SRT import/export with round-trip preservation (including Bangla multiline cues); invalid blocks skipped
- [x] Auto-caption opt-in only: browser SpeechRecognition when available, explicit microphone/online-processing privacy warning before starting, never on by default; it transcribes microphone speech, not timeline audio directly
- [x] Proxy workflow: per-video 640x360 max / 15 fps H.264 proxy generated in a dedicated FFmpeg.wasm worker, session Blob URL only, preview/source toggle, remove proxy; export plan always uses original media URL (unit + browser verified)
- [x] Performance: preview resolution Full / 1/2 / 1/4, paused-frame render cache with hit counter, live FPS + render-ms meter, session media/proxy byte estimate and JS heap readout when the browser exposes it
- [x] Verified headless Chromium (synthetic 1920x1080 4s media + SRT): caption preview canvas dark/light pixel proof, SRT download round-trip exact, Full preview 53 fps / 3.8 ms render vs 1/4 preview 58 fps / 0.2 ms render (160x90 canvas), proxy generated in 21s and preview video switched 1920x1080 original -> 640x360 proxy and back via toggle, overflow 0 desktop/tablet/mobile, console errors 0, storage empty, external requests 0, crossOriginIsolated=true
- [x] Short 720p burn-in export (range 0-2s): H.264 1280x720@30 + AAC, exactly 2.000s, full decode OK, exported caption frame dark/light pixel proof
- [x] Verified: typecheck, lint, 265/265 tests (53 files), production build, git diff --check
- [ ] Partial/manual: auto-caption depends on browser/microphone and was not speech-verified headlessly; proxy generation is CPU-heavy for long/large files and proxy has no audio track (preview audio still comes from originals); preview cache is paused-frame only; real media/device touch and live Vercel verification pending
