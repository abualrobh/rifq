// RQ-011 v1.1 (D-343 A, kit v45): My journey with the Quran. Pure TypeScript, shared by the build
// (Node), the unit tests and the browser. No Quran text and no names here: the journey works with
// ayah positions (1:1 is position 0 of 6,236), page numbers, surah and juz numbers only (A2, A3).
//
// Stored value (`rifq.journey`, device only, "Personal data"; at most 4 KB, AC69):
//   { v: 1, on, ks, a, p, t, w, f, k, c, sh }
//   v  format version 1                 on recording on (true) or off (false)
//   ks the current khatma's start date (journey date "YYYY-MM-DD")
//   a  one bit per ayah in Quran order (counted or not), packed into base64 (1,040 characters)
//   p  the plan { n: days 1..365, s: start date, b: base pages 0..604 } or null
//   t  today's portion { d: date, f: first page, l: last page } or null
//   w  up to 7 daily entries [date, pages completed by reading that day]
//   f  the finished date or null        k  khatmas completed
//   c  the congratulation option 1..3 of the current completion or null, sh whether it was shown
// Nothing else is stored: no times of day, no durations, no page-by-page dates (Personal data).
export const JOURNEY_KEY = 'rifq.journey';
export const JOURNEY_VERSION = 1;
export const PAGES = 604;
export const MAX_DAYS = 365;
export const PRESETS = [7, 10, 15, 20, 30, 60, 90] as const;

export type Plan = { n: number; s: string; b: number };
export type Portion = { d: string; f: number; l: number };
export type Journey = {
  v: 1; on: boolean; ks: string; a: Uint8Array; p: Plan | null; t: Portion | null;
  w: [string, number][]; f: string | null; k: number; c: number | null; sh: boolean;
};

// ---------- tables (A2, AC90, AC91) ----------
// counts[s] = ayat of surah s (index 0 unused); pageStarts[p] = s * 1000 + a of page p's first ayah
// (index 0 unused, 605 entries); juzStarts = the first ayah of each juz. All from the build's file.
export type Tables = {
  n: number; surahOf: Uint8Array; ayahOf: Uint16Array; pageOf: Uint16Array; juzOf: Uint8Array;
  first: Int32Array; last: Int32Array; surahStart: Int32Array;
};
export function makeTables(counts: readonly number[], pageStarts: readonly number[], juzStarts: readonly { juz: number; s: number; a: number }[]): Tables {
  let n = 0;
  for (let s = 1; s < counts.length; s++) n += counts[s];
  const surahOf = new Uint8Array(n), ayahOf = new Uint16Array(n), pageOf = new Uint16Array(n), juzOf = new Uint8Array(n);
  const surahStart = new Int32Array(counts.length);
  const first = new Int32Array(PAGES + 2).fill(-1), last = new Int32Array(PAGES + 2).fill(-1);
  const js = [...juzStarts].sort((x, y) => x.s - y.s || x.a - y.a);
  let i = 0, p = 0, j = 0, ji = 0;
  for (let s = 1; s < counts.length; s++) {
    surahStart[s] = i;
    for (let a = 1; a <= counts[s]; a++, i++) {
      const key = s * 1000 + a;
      while (p + 1 < pageStarts.length && pageStarts[p + 1] <= key) p++;
      while (ji < js.length && (js[ji].s < s || (js[ji].s === s && js[ji].a <= a))) { j = js[ji].juz; ji++; }
      surahOf[i] = s; ayahOf[i] = a; pageOf[i] = p; juzOf[i] = j;
      if (p >= 1 && p <= PAGES) { if (first[p] < 0) first[p] = i; last[p] = i; }
    }
  }
  return { n, surahOf, ayahOf, pageOf, juzOf, first, last, surahStart };
}
export const posOf = (tb: Tables, s: number, a: number) => (s >= 1 && s < tb.surahStart.length && a >= 1 ? tb.surahStart[s] + a - 1 : -1);
// AC90: the tables agree with the reader's own data for every ayah (page, surah, juz of the file).
export function checkTables(tb: Tables, list: readonly { sora: number; aya_no: number; page?: number; jozz?: number }[]): string[] {
  const bad: string[] = [];
  if (tb.n !== list.length) bad.push(`count ${tb.n} != ${list.length}`);
  list.forEach((x, i) => {
    if (tb.surahOf[i] !== x.sora || tb.ayahOf[i] !== x.aya_no) bad.push(`position ${i}: order`);
    else if (tb.pageOf[i] !== x.page) bad.push(`${x.sora}:${x.aya_no}: page`);
    else if (Number.isInteger(x.jozz) && tb.juzOf[i] !== x.jozz) bad.push(`${x.sora}:${x.aya_no}: juz`);
  });
  for (let p = 1; p <= PAGES; p++) if (tb.first[p] < 0) bad.push(`page ${p}: no ayah`);
  return bad.slice(0, 20);
}

// ---------- bits ----------
export const bitsFor = (n: number) => new Uint8Array(Math.ceil(n / 8));
export const has = (b: Uint8Array, i: number) => (b[i >> 3] & (1 << (i & 7))) !== 0;
export const setBit = (b: Uint8Array, i: number) => { b[i >> 3] |= 1 << (i & 7); };
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export function packBits(b: Uint8Array): string {
  let out = '';
  for (let i = 0; i < b.length; i += 3) {
    const x = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    out += B64[(x >> 18) & 63] + B64[(x >> 12) & 63] + (i + 1 < b.length ? B64[(x >> 6) & 63] : '=') + (i + 2 < b.length ? B64[x & 63] : '=');
  }
  return out;
}
export function unpackBits(s: string, bytes: number): Uint8Array | null {
  if (typeof s !== 'string' || s.length !== Math.ceil(bytes / 3) * 4) return null;
  const out = new Uint8Array(bytes);
  let o = 0;
  for (let i = 0; i < s.length; i += 4) {
    const v = [0, 1, 2, 3].map((k) => (s[i + k] === '=' ? 0 : B64.indexOf(s[i + k])));
    if (v.some((x) => x < 0)) return null;
    const x = (v[0] << 18) | (v[1] << 12) | (v[2] << 6) | v[3];
    for (const sh of [16, 8, 0]) { if (o < bytes) out[o++] = (x >> sh) & 255; }
  }
  return out;
}

// ---------- dates (journey dates "YYYY-MM-DD", AC52) ----------
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
export function isDate(s: unknown): s is string {
  if (typeof s !== 'string') return false;
  const m = DATE.exec(s);
  if (!m) return false;
  const y = +m[1], mo = +m[2], d = +m[3];
  if (y < 2000 || y > 2200 || mo < 1 || mo > 12 || d < 1) return false;
  return d <= new Date(Date.UTC(y, mo, 0)).getUTCDate();
}
const dayNo = (s: string) => { const m = DATE.exec(s)!; return Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000); };
export const daysBetween = (from: string, to: string) => dayNo(to) - dayNo(from);
export function addDays(s: string, k: number): string {
  const d = new Date((dayNo(s) + k) * 86400000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}
export const localDate = (now: Date) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

// AC107 to AC111 (D-331): the one "today" function. `fajr`, when F3 exists and is set up, gives the
// Fajr time of a local calendar date at the reader's place (or null when it cannot, AC107). Before
// F3 exists nothing passes it, and the journey day runs from local midnight (P-3).
export type FajrSource = (localDay: string) => Date | null;
export function journeyToday(now: Date, fajr?: FajrSource | null): string {
  const day = localDate(now);
  if (!fajr) return day;
  let f: Date | null = null;
  try { f = fajr(day); } catch { f = null; }
  if (!f || !Number.isFinite(f.getTime())) return day;
  return now.getTime() >= f.getTime() ? day : addDays(day, -1);
}

// ---------- parse / serialize (AC68, AC69) ----------
export type Read = { kind: 'none' } | { kind: 'bad' } | { kind: 'ok'; j: Journey };
const int = (x: unknown, lo: number, hi: number): x is number => Number.isInteger(x) && (x as number) >= lo && (x as number) <= hi;
export function parseJourney(raw: string | null, n: number): Read {
  if (raw === null) return { kind: 'none' };
  if (raw.length > 8192) return { kind: 'bad' };
  let v: any;
  try { v = JSON.parse(raw); } catch { return { kind: 'bad' }; }
  if (!v || typeof v !== 'object' || v.v !== JOURNEY_VERSION || typeof v.on !== 'boolean' || !isDate(v.ks)) return { kind: 'bad' };
  const a = unpackBits(v.a, Math.ceil(n / 8));
  if (!a) return { kind: 'bad' };
  for (let i = n; i < a.length * 8; i++) if (has(a, i)) return { kind: 'bad' };
  let p: Plan | null = null;
  if (v.p !== null) {
    if (!v.p || !int(v.p.n, 1, MAX_DAYS) || !isDate(v.p.s) || !int(v.p.b, 0, PAGES)) return { kind: 'bad' };
    p = { n: v.p.n, s: v.p.s, b: v.p.b };
  }
  let t: Portion | null = null;
  if (v.t !== null) {
    if (!v.t || !isDate(v.t.d) || !int(v.t.f, 1, PAGES) || !int(v.t.l, 1, PAGES) || v.t.l < v.t.f) return { kind: 'bad' };
    t = { d: v.t.d, f: v.t.f, l: v.t.l };
  }
  if (!Array.isArray(v.w) || v.w.length > 14) return { kind: 'bad' };
  const w: [string, number][] = [];
  for (const e of v.w) { if (!Array.isArray(e) || e.length !== 2 || !isDate(e[0]) || !int(e[1], 0, PAGES)) return { kind: 'bad' }; w.push([e[0], e[1]]); }
  if (v.f !== null && !isDate(v.f)) return { kind: 'bad' };
  if (!int(v.k, 0, 100000) || typeof v.sh !== 'boolean') return { kind: 'bad' };
  // AC112: a missing or out-of-range option shows option 1 and is not rewritten; it does not make the
  // rest unreadable.
  const c = int(v.c, 1, 3) ? v.c : null;
  return { kind: 'ok', j: { v: 1, on: v.on, ks: v.ks, a, p, t, w, f: v.f, k: v.k, c, sh: v.sh } };
}
export const serializeJourney = (j: Journey) => JSON.stringify({ v: 1, on: j.on, ks: j.ks, a: packBits(j.a), p: j.p, t: j.t, w: j.w, f: j.f, k: j.k, c: j.c, sh: j.sh });
export const newJourney = (n: number, today: string): Journey => ({ v: 1, on: true, ks: today, a: bitsFor(n), p: null, t: null, w: [], f: null, k: 0, c: null, sh: false });

// ---------- progress (Definitions) ----------
export const pageComplete = (tb: Tables, a: Uint8Array, p: number) => {
  for (let i = tb.first[p]; i <= tb.last[p]; i++) if (!has(a, i)) return false;
  return tb.first[p] >= 0;
};
export function progress(tb: Tables, a: Uint8Array): { r: number; c: number; target: number } {
  let r = 0, c = 0;
  for (let p = 1; p <= PAGES; p++) { if (pageComplete(tb, a, p)) r++; else if (!c) c = p; }
  let target = -1;
  if (c) for (let i = tb.first[c]; i <= tb.last[c]; i++) if (!has(a, i)) { target = i; break; }
  return { r, c, target };
}
export function readIn(tb: Tables, a: Uint8Array): { surahs: number; juz: boolean[] } {
  const s = new Set<number>(), juz = Array<boolean>(31).fill(false);
  for (let i = 0; i < tb.n; i++) if (has(a, i)) { s.add(tb.surahOf[i]); juz[tb.juzOf[i]] = true; }
  return { surahs: s.size, juz };
}

// ---------- plan (Definitions) ----------
// T(k) = B + round((604 - B) * k / N), halves rounded up, in whole numbers; T(k) = 604 for k > N.
export function target(p: Pick<Plan, 'n' | 'b'>, k: number): number {
  if (k > p.n) return PAGES;
  if (k <= 0) return p.b;
  return p.b + Math.floor((2 * (PAGES - p.b) * k + p.n) / (2 * p.n));
}
export function dailyAmount(p: Pick<Plan, 'n' | 'b'>, d: number): number {
  const k = d <= p.n ? d : p.n;
  return Math.max(1, target(p, k) - target(p, k - 1));
}
export const dayOfPlan = (p: Plan, today: string) => Math.max(1, daysBetween(p.s, today) + 1);
export type Status = { kind: 'ahead'; k: number } | { kind: 'on' } | { kind: 'any' };
export function planStatus(p: Plan, r: number, d: number): Status {
  let k = 0;
  for (let x = 1; x <= p.n - d; x++) if (r >= target(p, d + x)) k = x;
  if (k >= 1) return { kind: 'ahead', k };
  if (r >= target(p, d - 1)) return { kind: 'on' };
  return { kind: 'any' };
}
// Today's portion: fixed the first time it is worked out on a journey date.
export function portionFor(j: Journey, tb: Tables, today: string): { portion: Portion | null; changed: boolean } {
  if (!j.p || j.f) return { portion: null, changed: false };
  if (j.t && j.t.d === today) return { portion: j.t, changed: false };
  const { c } = progress(tb, j.a);
  if (!c) return { portion: null, changed: false };
  const q = dailyAmount(j.p, dayOfPlan(j.p, today));
  return { portion: { d: today, f: c, l: Math.min(PAGES, c + q - 1) }, changed: true };
}
export function portionDone(tb: Tables, a: Uint8Array, t: Portion): boolean {
  for (let p = t.f; p <= t.l; p++) if (!pageComplete(tb, a, p)) return false;
  return true;
}

// ---------- W (pages in the last 7 days, D-323 A, D-335) ----------
export const pruneDays = (w: [string, number][], today: string) => w.filter(([d]) => { const k = daysBetween(d, today); return k >= 0 && k <= 6; });
export const pagesWeek = (w: [string, number][], today: string) => pruneDays(w, today).reduce((n, [, x]) => n + x, 0);
function bump(w: [string, number][], today: string, by: number): [string, number][] {
  const out = pruneDays(w, today);
  const e = out.find(([d]) => d === today);
  if (e) e[1] = Math.min(PAGES, e[1] + by); else out.push([today, Math.min(PAGES, by)]);
  return out.sort((x, y) => (x[0] < y[0] ? -1 : 1));
}

// ---------- changes ----------
export type Rnd = () => number;
// AC112: the congratulation option, uniform among 1, 2, 3, chosen once per completion.
export const pickOption = (rnd: Rnd) => Math.min(3, 1 + Math.floor(rnd() * 3));
function finishIfDone(j: Journey, tb: Tables, today: string, rnd: Rnd): boolean {
  if (j.f) return false;
  if (progress(tb, j.a).r < PAGES) return false;
  j.f = today; j.k += 1; j.p = null; j.t = null; j.c = pickOption(rnd); j.sh = false;
  return true;
}
// Reading: the counted positions join the khatma; pages that become complete count on today (W).
// Returns whether anything changed and whether the khatma finished now (AC38).
export function countRead(j: Journey, tb: Tables, positions: readonly number[], today: string, rnd: Rnd = Math.random): { changed: boolean; finished: boolean } {
  if (!j.on || j.f) return { changed: false, finished: false };
  const pages = new Set<number>();
  for (const i of positions) if (i >= 0 && i < tb.n && !has(j.a, i)) pages.add(tb.pageOf[i]);
  if (!pages.size) return { changed: false, finished: false };
  const before = new Map<number, boolean>();
  for (const p of pages) before.set(p, pageComplete(tb, j.a, p));
  for (const i of positions) if (i >= 0 && i < tb.n) setBit(j.a, i);
  let done = 0;
  for (const p of pages) if (!before.get(p) && pageComplete(tb, j.a, p)) done++;
  if (done) j.w = bump(j.w, today, done);
  return { changed: true, finished: finishIfDone(j, tb, today, rnd) };
}
// AC42, AC43 (D-324 B): pages 1..P counted, the rest not; W unchanged.
export function setPlace(j: Journey, tb: Tables, P: number, today: string, rnd: Rnd = Math.random): { finished: boolean } {
  const a = bitsFor(tb.n);
  if (P >= 1) for (let i = 0; i <= tb.last[P]; i++) setBit(a, i);
  j.a = a;
  j.t = null;
  return { finished: finishIfDone(j, tb, today, rnd) };
}
export function startNew(j: Journey, tb: Tables, today: string): void {
  j.a = bitsFor(tb.n); j.ks = today; j.p = null; j.t = null; j.f = null; j.c = null; j.sh = false;
}
export function savePlan(j: Journey, tb: Tables, n: number, today: string): void {
  const { r } = progress(tb, j.a);
  j.p = { n, s: today, b: r };
  j.t = null;
  j.t = portionFor(j, tb, today).portion;
}
// AC70: a counting write joins this tab's counted ayat with the stored ones (an ayah counted in
// either stays counted) and keeps the larger count of each daily entry. It writes nothing when the
// stored value is missing, off, unreadable or of another khatma (the tab then stops counting).
export function mergeForWrite(stored: Read, mine: Journey, tb: Tables, today: string, rnd: Rnd = Math.random): { write: Journey | null; stop: boolean } {
  if (stored.kind !== 'ok' || !stored.j.on || stored.j.ks !== mine.ks) return { write: null, stop: true };
  const s = stored.j;
  if (s.f) return { write: null, stop: true };
  const a = new Uint8Array(s.a);
  for (let i = 0; i < a.length; i++) a[i] |= mine.a[i] ?? 0;
  const w = new Map<string, number>(pruneDays(s.w, today));
  for (const [d, x] of pruneDays(mine.w, today)) w.set(d, Math.max(w.get(d) ?? 0, x));
  const out: Journey = { ...s, a, w: [...w.entries()].sort((x, y) => (x[0] < y[0] ? -1 : 1)) };
  if (mine.f && !out.f) { out.f = mine.f; out.k = s.k + 1; out.p = null; out.t = null; out.c = mine.c; out.sh = mine.sh; }
  else finishIfDone(out, tb, today, rnd);
  return { write: out, stop: false };
}

// ---------- plural forms (P-13) ----------
export type Plural = 'one' | 'two' | 'few' | 'many' | 'other';
export function pluralOf(lang: 'ar' | 'en', n: number): Plural {
  let c = 'other';
  try { c = new Intl.PluralRules(lang).select(n); } catch { c = n === 1 ? 'one' : 'other'; }
  return (['one', 'two', 'few', 'many'] as const).includes(c as never) ? (c as Plural) : 'other';
}
// AC50 to AC52: number input in Latin, Arabic-Indic or Extended Arabic-Indic digits (D-050, D-072).
export function parseWhole(s: string): number | null {
  let t = '';
  for (const ch of s.trim()) {
    const c = ch.codePointAt(0)!;
    t += c >= 0x0660 && c <= 0x0669 ? String(c - 0x0660) : c >= 0x06f0 && c <= 0x06f9 ? String(c - 0x06f0) : ch;
  }
  return /^\d{1,4}$/.test(t) ? Number(t) : null;
}
