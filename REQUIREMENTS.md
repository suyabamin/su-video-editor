# Requirements

## 1. Product
- Product name: **[আপনার নাম এখানে দিন, যেমন "ClipForge"]**
- Type: Browser-only, session-only video editor
- Target user: people who want quick edits without creating an account

## 2. Scope by phase

### Phase 1: Core editor (MVP)
- Import video, audio, and image files from the user's computer
- Preview window with play, pause, and scrubbing
- Single-track timeline, then multi-track (2 video + 2 audio + 1 text track)
- Trim (left and right handles)
- Split at playhead
- Delete clip
- Move clip on timeline
- Undo and redo (at least 20 steps)
- Export to MP4 at 720p and 1080p
- Download exported file

### Phase 2: Editing tools
- Volume and mute per clip
- Fade in and fade out for audio
- Crop, rotate (90 degree steps), flip
- Speed control (0.5x, 1x, 2x)
- Text overlay: content, font size, color, position, basic animation
- Image and sticker overlay

### Phase 3: Effects and transitions
- Filters: brightness, contrast, saturation
- Blur and glow
- Transitions: fade, dissolve, slide, zoom
- Color grading (basic: exposure, temperature)

### Phase 4: Advanced (optional)
- Keyframes for position, scale, opacity
- Chroma key (green screen)
- Masking (rectangle, ellipse)
- Export at 4K (warn about memory and time)

## 3. Layout

- Top bar: project title, Undo, Redo, Export
- Left panel: Media (imported files), Text, Effects, Transitions
- Center: Preview
- Right panel: Clip Properties (selected clip settings)
- Bottom: Multi-track Timeline with ruler and playhead

## 4. Non-functional requirements
- Works in latest Chrome, Edge, and Firefox (Safari best effort)
- Initial load under 3 seconds on a normal laptop
- UI must not freeze during export (export runs in a Web Worker)
- Show progress bar during export
- Show clear error messages for unsupported formats

## 5. Out of scope
- User accounts or login
- Cloud sync or saving projects
- Collaboration
- Mobile phone layout (desktop first)
- Recording from camera or screen
- Music or stock library