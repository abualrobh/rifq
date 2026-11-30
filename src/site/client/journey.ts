// RQ-011 v1.1 (D-343 A, kit v45): My journey in the browser: reading and writing `rifq.journey`
// (device only), and the recorder the reader's D-062 check feeds (AC7 to AC14, AC70). Nothing is
// sent anywhere and nothing is shown in the reader while counting (AC5, AC72, AC74).
import {
  JOURNEY_KEY, countRead, journeyToday, mergeForWrite, newJourney, parseJourney, serializeJourney,
  type FajrSource, type Journey, type Read,
} from '../../core/journey.ts';
import { journeyBuilt, journeyTables } from './meta.ts';

// AC111, RQ-013 AC51 (kit v47, D-331): the Fajr source is RQ-013's: the Fajr of the reader's place
// for the device's local date, or null (not set up, unreadable, blocked, Fajr invalid, or the place's
// clock differs from the phone's, AC52, P-15), which keeps midnight days (AC107).
// Kit v48 (QA FIND-EK): the source's code (with adhan) loads on the first call, and only on a device where
// prayer times are set up; until it has loaded, the source gives null and midnight days apply (AC52:
// "adhan not loaded"). Pages that never work out the journey's day never load it.
let fajrFn: FajrSource | null = null;
let fajrAsked = false;
function askFajr() {
  fajrAsked = true;
  try {
    if (typeof window !== 'undefined' && window.localStorage.getItem('rifq.prayer') !== null) void import('./prayer-fajr.ts').then((m) => { fajrFn = m.prayerFajr; }, () => { fajrAsked = false; });
  } catch { /* storage blocked: no place can be read */ }
}
export const fajrSource: FajrSource | null = (localDay) => { if (!fajrAsked) askFajr(); return fajrFn ? fajrFn(localDay) : null; };
export const today = (now = new Date()) => journeyToday(now, fajrSource);

type St = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export function storage(): St | null {
  try { const s = window.localStorage; s.getItem(JOURNEY_KEY); return s; } catch { return null; }
}
export type Loaded = { blocked: true } | ({ blocked: false } & Read);
export function readJourney(st: St | null = storage()): Loaded {
  const tb = journeyTables();
  if (!st || !tb) return { blocked: true };
  try { return { blocked: false, ...parseJourney(st.getItem(JOURNEY_KEY), tb.n) }; } catch { return { blocked: true }; }
}
// 'ok', 'full' (quota: the stored value is left as it was, AC67) or 'blocked'.
export type WriteResult = 'ok' | 'full' | 'blocked';
export function writeJourney(j: Journey, st: St | null = storage()): WriteResult {
  if (!st) return 'blocked';
  try { st.setItem(JOURNEY_KEY, serializeJourney(j)); return 'ok'; } catch (e) {
    const n = (e as { name?: string })?.name ?? '';
    return /quota/i.test(n) || (e as { code?: number })?.code === 22 ? 'full' : 'blocked';
  }
}
export function removeJourney(st: St | null = storage()): boolean {
  if (!st) return false;
  try { st.removeItem(JOURNEY_KEY); return true; } catch { return false; }
}
// AC2, AC3: start (or switch on with no data); AC71 (P-8): persist() once, result not kept or shown.
export function startJourney(): WriteResult {
  const tb = journeyTables();
  if (!tb) return 'blocked';
  const r = writeJourney(newJourney(tb.n, today()));
  try { void (navigator.storage as StorageManager | undefined)?.persist?.().catch(() => undefined); } catch { /* nothing */ }
  return r;
}
export const hasJourneyData = () => { const r = readJourney(); return !r.blocked && r.kind !== 'none'; };
export const JOURNEY_EVENT = 'rifq:journey';
export const announce = () => document.dispatchEvent(new CustomEvent(JOURNEY_EVENT));

// ---------- the recorder (reader pages) ----------
// One per tab. The reader's 500 ms D-062 tick passes the positions that have been in view for 3 s
// (AC7, AC8); they are joined in memory, and written at most once every 5 s and when the page is
// hidden or closed (AC70, P-10). Before each write the stored value is read again: missing, off,
// unreadable or another khatma stops this tab's counting (AC3, AC65).
export const WRITE_MS = 5000;
type Rec = { j: Journey; dirty: boolean; last: number; stopped: boolean; full: boolean; finished: boolean };
let rec: Rec | null = null;
let hooked = false;
function load(): Rec | null {
  const r = readJourney();
  if (r.blocked || r.kind !== 'ok' || !r.j.on || r.j.f) return null;
  return { j: r.j, dirty: false, last: 0, stopped: false, full: false, finished: false };
}
export function flush(force = false): void {
  if (!rec || !rec.dirty || rec.stopped) return;
  const now = Date.now();
  if (!force && now - rec.last < WRITE_MS) return;
  rec.last = now;
  const tb = journeyTables();
  if (!tb) return;
  const sr = readJourney();
  const m = mergeForWrite(sr.blocked ? { kind: 'bad' } : sr, rec.j, tb, today());
  if (m.stop || !m.write) { rec.stopped = true; return; }
  const w = writeJourney(m.write);
  if (w === 'ok') { rec.j = m.write; rec.dirty = false; rec.full = false; announce(); }
  else rec.full = w === 'full'; // AC67: counting continues in memory for this page only
}
function hook() {
  if (hooked) return;
  hooked = true;
  addEventListener('pagehide', () => flush(true));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(true); });
  // AC3, AC61, AC65: another tab switched off, cleared or started a new khatma: stop within 1 s.
  addEventListener('storage', (e) => {
    if (e.key !== JOURNEY_KEY && e.key !== null) return;
    if (!rec) { rec = load(); return; }
    const r = readJourney();
    if (r.blocked || r.kind !== 'ok' || !r.j.on || r.j.ks !== rec.j.ks || r.j.f) { rec.stopped = true; rec = null; }
  });
}
// Called on each reader page load; returns whether this page records.
export function startRecorder(): boolean {
  if (!journeyBuilt()) return false;
  hook();
  if (rec && rec.dirty) flush(true);
  rec = load();
  return !!rec;
}
// Positions counted on this tick. Returns true when this tick finished the khatma (AC38, AC94 a).
export function record(positions: readonly number[]): boolean {
  if (!rec || rec.stopped) return false;
  if (!positions.length) { flush(); return false; } // a pending write goes out once 5 s have passed
  const tb = journeyTables();
  if (!tb) return false;
  const r = countRead(rec.j, tb, positions, today());
  if (r.changed) rec.dirty = true;
  if (r.finished) { rec.finished = true; flush(true); return true; }
  flush();
  return false;
}
export const recording = () => !!rec && !rec.stopped;
