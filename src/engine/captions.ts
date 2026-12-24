import type { Caption, CaptionStyle } from './types.ts';

export const DEFAULT_CAPTION_STYLE: CaptionStyle = {
  fontSizePct: 4.2,
  color: '#ffffff',
  backgroundColor: '#000000',
  backgroundOpacity: 0.72,
  yPct: 90,
  fontId: 'roboto-regular',
};

export function normalizeCaptionStyle(input?: Partial<CaptionStyle>): CaptionStyle {
  const d = DEFAULT_CAPTION_STYLE;
  const clamp = (v: number | undefined, min: number, max: number, fallback: number) =>
    Number.isFinite(v) ? Math.min(max, Math.max(min, v as number)) : fallback;
  const color = (v: string | undefined, fallback: string) =>
    v && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : fallback;
  return {
    fontSizePct: clamp(input?.fontSizePct, 2, 10, d.fontSizePct),
    color: color(input?.color, d.color),
    backgroundColor: color(input?.backgroundColor, d.backgroundColor),
    backgroundOpacity: clamp(input?.backgroundOpacity, 0, 1, d.backgroundOpacity),
    yPct: clamp(input?.yPct, 10, 97, d.yPct),
    fontId: input?.fontId || d.fontId,
  };
}

export function normalizeCaption(input: Caption): Caption {
  const start = Number.isFinite(input.start) ? Math.max(0, input.start) : 0;
  const rawEnd = Number.isFinite(input.end) ? input.end : start + 2;
  return {
    id: input.id,
    start,
    end: Math.max(start + 0.1, rawEnd),
    text: input.text.replace(/\r\n?/g, '\n').trim(),
  };
}

export function sortCaptions(captions: readonly Caption[]): Caption[] {
  return captions.map(normalizeCaption).filter((c) => c.text.length > 0)
    .sort((a, b) => a.start - b.start || a.end - b.end);
}

export function activeCaptionAt(captions: readonly Caption[], time: number): Caption | undefined {
  return sortCaptions(captions).find((c) => time >= c.start && time < c.end);
}

function parseSrtTime(value: string): number | null {
  const m = value.trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{1,3})$/);
  if (!m) return null;
  return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) +
    Number(m[4].padEnd(3, '0')) / 1000;
}

export function formatSrtTime(seconds: number): string {
  const totalMs = Math.max(0, Math.round(seconds * 1000));
  const ms = totalMs % 1000;
  const totalSec = Math.floor(totalMs / 1000);
  const s = totalSec % 60;
  const m = Math.floor(totalSec / 60) % 60;
  const h = Math.floor(totalSec / 3600);
  const pad = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms, 3)}`;
}

/** Parse SubRip text. Invalid blocks are skipped; ids are deterministic by order. */
export function parseSrt(content: string, idPrefix = 'caption'): Caption[] {
  const normalized = content.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const blocks = normalized.split(/\n\s*\n/);
  const out: Caption[] = [];
  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trimEnd()).filter((l) => l.trim().length > 0);
    if (lines.length < 2) continue;
    const timeIndex = lines.findIndex((l) => l.includes('-->'));
    if (timeIndex < 0 || timeIndex >= lines.length - 1) continue;
    const [startRaw, endRaw] = lines[timeIndex].split('-->');
    const start = parseSrtTime(startRaw);
    const end = parseSrtTime((endRaw ?? '').trim().split(/\s+/)[0]);
    if (start === null || end === null || end <= start) continue;
    const text = lines.slice(timeIndex + 1).join('\n')
      .replace(/<[^>]+>/g, '').trim();
    if (!text) continue;
    out.push({ id: `${idPrefix}-${out.length + 1}`, start, end, text });
  }
  return sortCaptions(out);
}

export function serializeSrt(captions: readonly Caption[]): string {
  return sortCaptions(captions).map((c, i) =>
    `${i + 1}\n${formatSrtTime(c.start)} --> ${formatSrtTime(c.end)}\n${c.text}\n`,
  ).join('\n');
}

/** Split a transcript into readable caption cues at word boundaries. */
export function transcriptToCaptions(
  transcript: string,
  startAt: number,
  wordsPerCue = 7,
  secondsPerCue = 2.4,
): Caption[] {
  const words = transcript.trim().split(/\s+/).filter(Boolean);
  const out: Caption[] = [];
  for (let i = 0; i < words.length; i += wordsPerCue) {
    const start = startAt + out.length * secondsPerCue;
    out.push({
      id: `auto-caption-${out.length + 1}`,
      start,
      end: start + secondsPerCue,
      text: words.slice(i, i + wordsPerCue).join(' '),
    });
  }
  return out;
}
