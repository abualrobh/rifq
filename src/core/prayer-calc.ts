// RQ-013 (kit v48, QA FIND-EK): the parts that call adhan-js 4.4.6 (D-301 A), apart from core/prayer.ts so
// that only the pages that work out times load adhan: Home's card, the Daily page and (loaded on
// demand) the journey's Fajr source. Moved unchanged from core/prayer.ts.
import { CalculationMethod, Coordinates, HighLatitudeRule, Madhab, PolarCircleResolution, PrayerTimes } from 'adhan';
import { addDaysYmd, currentPrayer, deviceOffset, isRamadan, nextPrayer, NOW_MIN, otherZone, placeDate, PRAYERS, sameYmd, umalquraAvailable, ymdOf, zoneOffset, type Calc, type Next, type DayTimes, type PrayerName, type PrayerSettings, type Ymd } from './prayer.ts';

// The adhan call with the Parameters of the Definitions: method, madhab, recommended high-latitude
// rule, polar resolution Unresolved (D-371 A), adhan's default rounding, no per-prayer minutes
// (D-370 A); ishaPlus is the Ramadan +30 (AC19) or 0.
export const adhanCalc: Calc = (lat, lon, date, m, hanafi, ishaPlus) => {
  const c = new Coordinates(lat, lon);
  const p = CalculationMethod[m]();
  p.madhab = hanafi ? Madhab.Hanafi : Madhab.Shafi;
  p.highLatitudeRule = HighLatitudeRule.recommended(c);
  p.polarCircleResolution = PolarCircleResolution.Unresolved;
  if (ishaPlus) p.adjustments.isha = ishaPlus;
  // adhan reads the year, month and day of this Date in the device's zone: built from local parts.
  const pt = new PrayerTimes(c, new Date(date.y, date.m - 1, date.d), p);
  return { fajr: pt.fajr, sunrise: pt.sunrise, dhuhr: pt.dhuhr, asr: pt.asr, maghrib: pt.maghrib, isha: pt.isha };
};
export function dayTimes(s: PrayerSettings, date: Ymd, adj: -1 | 0 | 1, opts: { calc?: Calc; hasHijri?: boolean } = {}): DayTimes {
  const calc = opts.calc ?? adhanCalc;
  const ram = s.m === 'UmmAlQura' && s.r && isRamadan(date, adj, opts.hasHijri ?? umalquraAvailable());
  const raw = calc(s.p.lat, s.p.lon, date, s.m, s.h, ram ? 30 : 0);
  const times = {} as Record<PrayerName, Date | null>;
  let last = -Infinity, anyInvalid = false;
  for (const k of PRAYERS) {
    const d = raw[k];
    const ok = d instanceof Date && Number.isFinite(d.getTime()) && d.getTime() > last;
    times[k] = ok ? d : null;
    if (ok) last = d.getTime(); else anyInvalid = true;
  }
  return { date, times, ramadanIsha: ram, anyInvalid };
}

// ---------- the Fajr source for the journey day (D-331, AC51 to AC53) ----------
// For the device's local date `localDay`: the Fajr instant of that calendar date at the reader's
// place, or null when not set up, unreadable, Fajr is invalid that day, or the place's UTC offset at
// localDay noon differs from the device's (P-15). Ramadan +30 never touches Fajr.
export function fajrFor(s: PrayerSettings | null, localDay: string, calc: Calc = adhanCalc): Date | null {
  if (!s) return null;
  const x = ymdOf(localDay);
  if (!x.y || !x.m || !x.d) return null;
  const noon = new Date(x.y, x.m - 1, x.d, 12);
  try { if (zoneOffset(s.p.tz, noon) !== deviceOffset(noon)) return null; } catch { return null; }
  const raw = calc(s.p.lat, s.p.lon, x, s.m, s.h, 0);
  const f = raw.fajr, sr = raw.sunrise;
  if (!(f instanceof Date) || !Number.isFinite(f.getTime())) return null;
  if (sr instanceof Date && Number.isFinite(sr.getTime()) && sr.getTime() <= f.getTime()) return null;
  return f;
}


// The day shown by Home's widget and the Daily page (moved from islands/PrayerCard.tsx dayAt, kit
// v51.1, so it can be tested without a browser): the place's date (D-366 A), today's and tomorrow's
// times, and the highlighted item. D-462 A: a prayer of the five that began less than NOW_MIN minutes
// ago stays the highlighted item (next.now); when it is the place's previous day's (Isha just before
// the place's midnight), the day shown stays that day until its minutes end, so the item, its time
// and the Daily table agree. Then the next item is as before (nextPrayer: never Sunrise, P-4).
export type PrayerDay = { today: DayTimes; tomorrow: DayTimes; next: Next; other: boolean };
export function prayerDay(s: PrayerSettings, now: Date, adj: -1 | 0 | 1, opts: { calc?: Calc; hasHijri?: boolean } = {}): PrayerDay {
  const d = placeDate(now, s.p.tz);
  const other = otherZone(s.p.tz, now);
  const back = placeDate(new Date(now.getTime() - NOW_MIN * 60000), s.p.tz);
  if (!sameYmd(back, d)) {
    const y = dayTimes(s, back, adj, opts);
    const c = currentPrayer(y, now);
    if (c) return { today: y, tomorrow: dayTimes(s, d, adj, opts), next: { ...c, tomorrow: false, now: true }, other };
  }
  const today = dayTimes(s, d, adj, opts);
  const tomorrow = dayTimes(s, addDaysYmd(d, 1), adj, opts);
  const c = currentPrayer(today, now);
  return { today, tomorrow, next: c ? { ...c, tomorrow: false, now: true } : nextPrayer(today, tomorrow, now), other };
}
