// RQ-013 v1.0 (kit v47): prayer settings in this browser's storage (`rifq.prayer`, P-2), the Hijri
// adjustment (the one RQ-011 value in rifq.settings, D-374 A), the journey's Fajr source (D-331,
// AC51 to AC53) and the city list (loaded only on the prayer settings page, AC46). Nothing about the
// place is sent anywhere (AC57).
import { fajrFor, parsePrayer, PRAYER_KEY, serializePrayer, type City, type PrayerSettings, type ReadResult } from '../../core/prayer.ts';
import { readDateSettings, type HijriAdj } from '../../core/journey-dates.ts';

type St = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export function prayerStorage(): St | null {
  try { const s = window.localStorage; s.getItem(PRAYER_KEY); return s; } catch { return null; }
}
export type Loaded = { blocked: true } | ({ blocked: false } & ReadResult);
// AC61: checked on every read; a "my location" with more decimals is rounded and written back.
export function readPrayer(st: St | null = prayerStorage()): Loaded {
  if (!st) return { blocked: true };
  try {
    const r = parsePrayer(st.getItem(PRAYER_KEY));
    if (r.kind === 'ok' && r.rewrite) { try { st.setItem(PRAYER_KEY, serializePrayer(r.s)); } catch { /* stays rounded in memory */ } }
    return { blocked: false, ...r };
  } catch { return { blocked: true }; }
}
// AC63: when it cannot be stored, it applies to this page only (the caller keeps it in memory).
let pageOnly: PrayerSettings | null = null;
export const PRAYER_EVENT = 'rifq:prayer';
export const announcePrayer = () => { fajrCache.clear(); document.dispatchEvent(new CustomEvent(PRAYER_EVENT)); };
export function writePrayer(s: PrayerSettings): boolean {
  const st = prayerStorage();
  let ok = false;
  if (st) { try { st.setItem(PRAYER_KEY, serializePrayer(s)); ok = st.getItem(PRAYER_KEY) === serializePrayer(s); } catch { ok = false; } }
  pageOnly = ok ? null : s;
  announcePrayer();
  return ok;
}
// The settings in use on this page: the stored ones, or the page-only ones after a failed write.
export function currentPrayer(): { blocked: boolean; bad: boolean; s: PrayerSettings | null } {
  const r = readPrayer();
  if (pageOnly) return { blocked: r.blocked, bad: false, s: pageOnly };
  if (r.blocked) return { blocked: true, bad: false, s: null };
  return { blocked: false, bad: r.kind === 'bad', s: r.kind === 'ok' ? r.s : null };
}
export function removePrayer(): boolean {
  const st = prayerStorage();
  pageOnly = null;
  if (!st) return false;
  try { st.removeItem(PRAYER_KEY); announcePrayer(); return true; } catch { return false; }
}
export function hijriAdj(): HijriAdj {
  try { return readDateSettings(JSON.parse(localStorage.getItem('rifq.settings') ?? '{}')).adj; } catch { return 0; }
}

// ---------- the Fajr source (AC51 to AC53) ----------
// Per localDay in memory only; cleared when the prayer settings change in this or another tab.
const fajrCache = new Map<string, Date | null>();
let hooked = false;
export function prayerFajr(localDay: string): Date | null {
  if (!hooked && typeof window !== 'undefined') {
    hooked = true;
    window.addEventListener('storage', (e) => { if (e.key === PRAYER_KEY || e.key === null) fajrCache.clear(); });
  }
  if (fajrCache.has(localDay)) return fajrCache.get(localDay)!;
  let f: Date | null = null;
  try { const r = readPrayer(); f = !r.blocked && r.kind === 'ok' ? fajrFor(r.s, localDay) : null; } catch { f = null; }
  fajrCache.set(localDay, f);
  return f;
}

// ---------- the city list (AC3, AC7, AC46, AC79) ----------
// A same-origin JavaScript module (script-src 'self' allows it; no fetch, so the CSP needs no
// connect-src). Loaded on the first search or "use my location" only.
let cities: Promise<readonly City[]> | null = null;
export function loadCities(): Promise<readonly City[]> {
  cities ??= import('./cities.ts').then((m) => m.CITIES).catch((e) => { cities = null; throw e; });
  return cities;
}
