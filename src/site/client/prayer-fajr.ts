// RQ-013 AC51 to AC53 (kit v48, QA FIND-EK: apart from client/prayer.ts so that adhan loads only where
// times are worked out): the journey's Fajr source. Loaded on demand by client/journey.ts, and only on
// a device where prayer times are set up.
import { PRAYER_KEY } from '../../core/prayer.ts';
import { fajrFor } from '../../core/prayer-calc.ts';
import { PRAYER_EVENT, readPrayer } from './prayer.ts';

// ---------- the Fajr source (AC51 to AC53) ----------
// Per localDay in memory only; cleared when the prayer settings change in this or another tab.
const fajrCache = new Map<string, Date | null>();
let hooked = false;
export function prayerFajr(localDay: string): Date | null {
  if (!hooked && typeof window !== 'undefined') {
    hooked = true;
    window.addEventListener('storage', (e) => { if (e.key === PRAYER_KEY || e.key === null) fajrCache.clear(); });
    document.addEventListener(PRAYER_EVENT, () => fajrCache.clear());
  }
  if (fajrCache.has(localDay)) return fajrCache.get(localDay)!;
  let f: Date | null = null;
  try { const r = readPrayer(); f = !r.blocked && r.kind === 'ok' ? fajrFor(r.s, localDay) : null; } catch { f = null; }
  fajrCache.set(localDay, f);
  return f;
}

