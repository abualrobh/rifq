// Kit v57 (D-579, D-583 to D-588): the ayah of the hour. Shared by the measuring script, the build and
// Home's client code. Numbers and refs only; the text comes from the approved file by program.
export const AH_FORMAT = 'rifq-ayah-hour-list';
// The card's text box at a 390 px viewport: gutter 1rem x 2, card border 1px x 2, padding 1rem x 2.
export const AH_TEXT_WIDTH = 390 - 32 - 2 - 32;
export const AH_FONT_PX = 24; // 1.5 rem, the default text size (D-065)
export const AH_LINE_HEIGHT = 2.2; // the reader's ayah line height
export const AH_PER_FILE = 24;
export const AH_DIR = 'data/ayah-hour';

export type AyahHourList = {
  format: typeof AH_FORMAT; v: 1; source: string; seed: number;
  settings: { width: number; textWidth: number; fontPx: number; lineHeight: number; fonts: Record<string, string>; numberCss: string; engines: { name: string; version: string; heightVsBoxes: number }[] };
  rules: { maxLines: number; oneWordLeftOut: number; leftOut11: boolean };
  items: { s: number; a: number; lines: number }[];
  order: number[];
};
export type DayFile = { v: 1; k: number; items: { s: number; a: number; t: string }[] };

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
