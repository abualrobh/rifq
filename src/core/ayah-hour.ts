// Kit v57 (D-579, D-583 to D-588): the ayah of the hour. Shared by the measuring script, the build and
// Home's client code. Numbers and refs only; the text comes from the approved file by program.
export const AH_FORMAT = 'rifq-ayah-hour-list';
// The card's text box at a 390 px viewport: gutter 1rem x 2, card border 1px x 2, padding 1rem x 2.
export const AH_TEXT_WIDTH = 390 - 32 - 2 - 32;
export const AH_FONT_PX = 24; // 1.5 rem, the default text size (D-065)
export const AH_LINE_HEIGHT = 2.2; // the reader's ayah line height
export const AH_PER_FILE = 24;
export const AH_DIR = 'data/ayah-hour';
// Kit v57.1 (D-678 A): the reserve sweep. Widths of the card's text box in em of the ayah size (the
// narrowest real case, 320 px with 200% text and 2.5 rem, is about 2.4 em; the widest, Home's 48 rem
// column at 1.25 rem, about 36.7 em), and every real ayah size in px: 1.25, 1.5, 1.75, 2 and 2.5 rem
// at a root of 16 px and of 32 px (200% text).
export const AH_RESERVE = { from: 1.5, to: 38, step: 0.25, sizesPx: [20, 24, 28, 32, 40, 48, 56, 64, 80] } as const;
export type AyahHourReserve = { from: number; to: number; step: number; sizesPx: readonly number[]; steps: [number, number][]; rises: number; sizeSpread: number; atPoolWidth: number[] };
// From the most lines per measured width (ascending widths) to steps [from width em, lines], fewest
// steps: a width between two measured ones gets the larger of the two (lines fall as width grows), and
// the room never grows with width.
export function reserveSteps(widths: number[], max: number[]): [number, number][] {
  const r = widths.map((_, i) => Math.max(max[i], max[i + 1] ?? max[i]));
  for (let i = r.length - 2; i >= 0; i--) r[i] = Math.max(r[i], r[i + 1]);
  const out: [number, number][] = [];
  r.forEach((l, i) => { if (!out.length || l < out[out.length - 1][1]) out.push([widths[i], l]); });
  return out;
}
// The card's CSS (Home.astro, inline, hashed in the CSP): the card's body (the ayah and its reference
// line, D-680 B) keeps room for L lines of the ayah's own line height (2.2 em of the ayah size) plus the
// reference line (AH_REF_ROOM) from each width up; the card is the size container and carries the
// ayah size, so em in the queries is the ayah size (CSS containment level 3). D-679 B: the room is
// capped at --ah-cap (global.css: half the space between the header and the tab bar); above the cap the
// card grows when a longer ayah comes.
export const AH_REF_ROOM = '3rem'; // .ah-ref: .25rem margin + a 2.75rem link line
export function reserveCss(steps: [number, number][]): string {
  return steps.map(([w, l], i) => { const r = `.ah-body{min-height:min(calc(${Math.round(l * AH_LINE_HEIGHT * 1000) / 1000}em + ${AH_REF_ROOM}),var(--ah-cap))}`; return i === 0 ? r : `@container (min-width:${w}em){${r}}`; }).join('');
}

export type AyahHourList = {
  format: typeof AH_FORMAT; v: 1; source: string; seed: number;
  settings: { width: number; textWidth: number; fontPx: number; lineHeight: number; fonts: Record<string, string>; numberCss: string; engines: { name: string; version: string; heightVsBoxes: number; faces?: number }[] };
  rules: { maxLines: number; oneWordLeftOut: number; leftOut11: boolean };
  items: { s: number; a: number; lines: number }[];
  order: number[];
  reserve: AyahHourReserve;
};
// Kit v57.2 (V571-H1): h is the build-time SHA-256 (hex, UTF-8) of t, the same textHash as the reader's
// data-h, so the share sheet's source check (client/source-check.ts) can check the card's ayah.
export type DayFile = { v: 1; k: number; items: { s: number; a: number; t: string; h: string }[] };

// A small seeded generator (mulberry32) and a Fisher-Yates shuffle: the fixed order (D-584 A).
export function rng(seed: number): () => number {
  let x = seed >>> 0;
  return () => { x = (x + 0x6d2b79f5) >>> 0; let t = x; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function seededOrder(n: number, seed: number): number[] {
  const r = rng(seed);
  const o = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; }
  return o;
}

// H: whole hours from 2026-01-01 00:00 local time to the local date and hour (D-584 A): the days
// between the local dates times 24, plus the local hour. Clock changes repeat or skip one hour only.
export function hourIndex(local: { y: number; m: number; d: number; h: number }): number {
  const days = Math.round((Date.UTC(local.y, local.m - 1, local.d) - Date.UTC(2026, 0, 1)) / 864e5);
  return days * 24 + local.h;
}
export const hourIndexOf = (at: Date) => hourIndex({ y: at.getFullYear(), m: at.getMonth() + 1, d: at.getDate(), h: at.getHours() });
// The slot in the order (non-negative modulo), and where it is: day file k, entry i.
export function slotOf(h: number, n: number): { idx: number; file: number; entry: number } {
  const idx = ((h % n) + n) % n;
  return { idx, file: Math.floor(idx / AH_PER_FILE), entry: idx % AH_PER_FILE };
}
export const fileCount = (n: number) => Math.ceil(n / AH_PER_FILE);
