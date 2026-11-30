// RQ-013 v1.0 (D-379, kit v47): prayer times on the device with adhan-js 4.4.6 (D-301 A). Pure
// functions shared by Home, the Daily page, the prayer settings page, the journey's Fajr source
// (D-331) and the unit tests. Nothing here is stored or sent; the caller reads and writes
// `rifq.prayer` (client/prayer.ts). No religious text: prayer names come from strings.ts.
import { foldQuery } from './variants.ts';
import { CalculationMethod, Coordinates, HighLatitudeRule, Madhab, PolarCircleResolution, PrayerTimes } from 'adhan';

export const PRAYER_KEY = 'rifq.prayer';
export const PRAYER_VERSION = 1;

// D-369 A: all twelve named adhan methods, Umm al-Qura first, in the order of the RQ-013 string table.
export const METHODS = ['UmmAlQura', 'MuslimWorldLeague', 'Egyptian', 'Karachi', 'Dubai', 'Qatar', 'Kuwait', 'MoonsightingCommittee', 'Singapore', 'Turkey', 'Tehran', 'NorthAmerica'] as const;
export type Method = typeof METHODS[number];
export const METHOD_KEY: Record<Method, string> = {
  UmmAlQura: 'mUmmAlQura', MuslimWorldLeague: 'mMWL', Egyptian: 'mEgyptian', Karachi: 'mKarachi', Dubai: 'mDubai', Qatar: 'mQatar',
  Kuwait: 'mKuwait', MoonsightingCommittee: 'mMoonsighting', Singapore: 'mSingapore', Turkey: 'mTurkey', Tehran: 'mTehran', NorthAmerica: 'mNorthAmerica',
};

// A place (Definitions): a city from the list, or "my location" rounded to 2 decimals (D-375 A).
export type CityPlace = { k: 'c'; id: number; n: string; na?: string; cc: string; lat: number; lon: number; tz: string };
export type LocPlace = { k: 'l'; lat: number; lon: number; tz: string; near?: { id: number; n: string; na?: string } };
export type Place = CityPlace | LocPlace;
// The stored value (P-2): v, place, method, Asr (h: Hanafi), Ramadan switch (r), time format (f).
export type PrayerSettings = { v: 1; p: Place; m: Method; h: boolean; r: boolean; f: 12 | 24 };
export type ReadResult = { kind: 'none' } | { kind: 'bad' } | { kind: 'ok'; s: PrayerSettings; rewrite: boolean };

export const round2 = (x: number) => Math.round(x * 100) / 100;
const decimals = (x: number) => { const m = /\.(\d+)$/.exec(String(x)); return m ? m[1].length : 0; };
export function zoneOk(tz: unknown): tz is string {
  if (typeof tz !== 'string' || !tz || tz.length > 64) return false;
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; }
}
const num = (x: unknown, lo: number, hi: number): x is number => typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi;
const str = (x: unknown, max = 120): x is string => typeof x === 'string' && x.length > 0 && x.length <= max;

// AC61: checked on every read. A "my location" with more than 2 decimals is rounded again and the
// caller rewrites it (rewrite: true).
export function parsePrayer(raw: string | null): ReadResult {
  if (raw === null) return { kind: 'none' };
  let v: any;
  try { v = JSON.parse(raw); } catch { return { kind: 'bad' }; }
  if (!v || typeof v !== 'object' || v.v !== PRAYER_VERSION) return { kind: 'bad' };
  const p = v.p;
  if (!p || typeof p !== 'object' || !num(p.lat, -90, 90) || !num(p.lon, -180, 180) || !zoneOk(p.tz)) return { kind: 'bad' };
  if (!(METHODS as readonly string[]).includes(v.m) || typeof v.h !== 'boolean' || typeof v.r !== 'boolean' || (v.f !== 12 && v.f !== 24)) return { kind: 'bad' };
  let place: Place;
  let rewrite = false;
  if (p.k === 'c') {
    if (!Number.isInteger(p.id) || !str(p.n) || (p.na !== undefined && !str(p.na)) || typeof p.cc !== 'string' || !/^[A-Z]{2}$/.test(p.cc)) return { kind: 'bad' };
    place = { k: 'c', id: p.id, n: p.n, ...(p.na ? { na: p.na } : {}), cc: p.cc, lat: p.lat, lon: p.lon, tz: p.tz };
  } else if (p.k === 'l') {
    const near = p.near && typeof p.near === 'object' && Number.isInteger(p.near.id) && str(p.near.n) && (p.near.na === undefined || str(p.near.na)) ? { id: p.near.id, n: p.near.n, ...(p.near.na ? { na: p.near.na } : {}) } : undefined;
    if (p.near !== undefined && !near) return { kind: 'bad' };
    rewrite = decimals(p.lat) > 2 || decimals(p.lon) > 2;
    place = { k: 'l', lat: round2(p.lat), lon: round2(p.lon), tz: p.tz, ...(near ? { near } : {}) };
  } else return { kind: 'bad' };
  return { kind: 'ok', s: { v: 1, p: place, m: v.m, h: v.h, r: v.r, f: v.f }, rewrite };
}
export const serializePrayer = (s: PrayerSettings) => JSON.stringify(s);
// Defaults for a new place (D-302 A: Umm al-Qura, Shafi; D-372 A: Ramadan on; D-367 A: 12-hour).
export const newSettings = (p: Place, old?: PrayerSettings | null): PrayerSettings => ({ v: 1, p, m: old?.m ?? 'UmmAlQura', h: old?.h ?? false, r: old?.r ?? true, f: old?.f ?? 12 });

// ---------- dates at the place (D-366 A) ----------
export type Ymd = { y: number; m: number; d: number };
export const ymdText = (x: Ymd) => `${x.y}-${String(x.m).padStart(2, '0')}-${String(x.d).padStart(2, '0')}`;
export const ymdOf = (s: string): Ymd => { const [y, m, d] = s.split('-').map(Number); return { y, m, d }; };
export function addDaysYmd(x: Ymd, k: number): Ymd { const t = new Date(Date.UTC(x.y, x.m - 1, x.d + k, 12)); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }; }
// The calendar date at a time zone at an instant (A3).
export function placeDate(now: Date, tz: string): Ymd {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric', calendar: 'gregory', numberingSystem: 'latn' }).formatToParts(now);
  const g = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return { y: g('year'), m: g('month'), d: g('day') };
}
// The UTC offset of a time zone at an instant, in minutes (east positive).
export function zoneOffset(tz: string, at: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', calendar: 'gregory', numberingSystem: 'latn' }).formatToParts(at);
  const g = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const wall = Date.UTC(g('year'), g('month') - 1, g('day'), g('hour') % 24, g('minute'), g('second'));
  return Math.round((wall - Math.floor(at.getTime() / 1000) * 1000) / 60000);
}
export const deviceOffset = (at: Date) => -at.getTimezoneOffset();
export function deviceZone(): string | null { try { const z = Intl.DateTimeFormat().resolvedOptions().timeZone; return zoneOk(z) ? z : null; } catch { return null; } }

// ---------- Ramadan (Definitions, AC19, AC20) ----------
export function umalquraAvailable(): boolean {
  try { return new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { timeZone: 'UTC' }).resolvedOptions().calendar === 'islamic-umalqura'; } catch { return false; }
}
// The Umm al-Qura month of a place date, shifted by the Hijri adjustment (RQ-011 AC101, AC103); null
// when the browser has no Umm al-Qura calendar.
export function hijriMonth(x: Ymd, adj: -1 | 0 | 1, has = umalquraAvailable()): number | null {
  if (!has) return null;
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { timeZone: 'UTC', month: 'numeric', numberingSystem: 'latn' }).formatToParts(new Date(Date.UTC(x.y, x.m - 1, x.d + adj, 12)));
    const m = Number(parts.find((p) => p.type === 'month')?.value);
    return Number.isInteger(m) ? m : null;
  } catch { return null; }
}
export const isRamadan = (x: Ymd, adj: -1 | 0 | 1, has = umalquraAvailable()) => hijriMonth(x, adj, has) === 9;

// ---------- the Day times (Definitions, AC18, AC19, AC40) ----------
export const PRAYERS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
export type PrayerName = typeof PRAYERS[number];
export const PRAYER_KEYS: Record<PrayerName, string> = { fajr: 'prayerFajr', sunrise: 'prayerSunrise', dhuhr: 'prayerDhuhr', asr: 'prayerAsr', maghrib: 'prayerMaghrib', isha: 'prayerIsha' };
// Each instant, or null when it is an Invalid time (not a valid date, or out of order).
export type DayTimes = { date: Ymd; times: Record<PrayerName, Date | null>; ramadanIsha: boolean; anyInvalid: boolean };
export type Calc = (lat: number, lon: number, date: Ymd, m: Method, hanafi: boolean, ishaPlus: number) => Record<PrayerName, Date>;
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

// Next prayer (Definitions, P-4: never Sunrise).
export const FIVE = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
export type Next = { name: PrayerName; at: Date; tomorrow: boolean } | null;
export function nextPrayer(today: DayTimes, tomorrow: DayTimes, now: Date): Next {
  for (const k of FIVE) { const t = today.times[k]; if (t && t.getTime() > now.getTime()) return { name: k, at: t, tomorrow: false }; }
  for (const k of FIVE) { const t = tomorrow.times[k]; if (t && t.getTime() > now.getTime()) return { name: k, at: t, tomorrow: true }; }
  return null;
}
// D-368 A: hours and minutes, minutes rounded up, no seconds.
export function countdown(at: Date, now: Date): { h: number; mm: number } {
  const min = Math.max(0, Math.ceil((at.getTime() - now.getTime()) / 60000));
  return { h: Math.floor(min / 60), mm: min % 60 };
}
// Shown time (Definitions, AC69, AC80): in the place's zone, Latin digits, 12-hour or 24-hour.
export function timeText(lang: 'ar' | 'en', at: Date, tz: string, f: 12 | 24): string {
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar' : 'en', { timeZone: tz, hour: 'numeric', minute: '2-digit', hourCycle: f === 24 ? 'h23' : 'h12', numberingSystem: 'latn' }).format(at);
}
export function weekdayText(lang: 'ar' | 'en', x: Ymd): string {
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar' : 'en', { weekday: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(x.y, x.m - 1, x.d, 12)));
}
// AC24: the device's current UTC offset differs from the place's.
export const otherZone = (tz: string, now: Date) => zoneOffset(tz, now) !== deviceOffset(now);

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

// ---------- the city list (D-364 B, D-365 C) ----------
// One row of the list file: GeoNames ID, English/ASCII name, Arabic name (or ''), country code,
// region name (admin1, or ''), latitude, longitude, IANA zone, population.
export type City = [id: number, n: string, na: string, cc: string, adm: string, lat: number, lon: number, tz: string, pop: number];
// AC4: the RIFQ Arabic search form used for surah names (variants.ts foldQuery: hamza forms, ta
// marbuta, alef maqsura, marks ignored) and Latin case and accents ignored.
export function foldCity(s: string): string {
  const latin = s.replace(/[A-Za-z\u00c0-\u024f]+/g, (w) => w.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase());
  return foldQuery(latin).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}
// AC3, P-3: 2 or more letters; exact start of a name first, then the start of any word, then by
// population; at most 20.
export function searchCities(list: readonly City[], q: string, max = 20): City[] {
  const f = foldCity(q);
  if ([...f.replace(/ /g, '')].length < 2) return [];
  const scored: [number, City][] = [];
  for (const c of list) {
    let best = 0;
    for (const name of [c[1], c[2]]) {
      if (!name) continue;
      const n = foldCity(name);
      if (n.startsWith(f)) best = Math.max(best, 2);
      else if ((' ' + n).includes(' ' + f)) best = Math.max(best, 1);
    }
    if (best) scored.push([best, c]);
  }
  scored.sort((a, b) => b[0] - a[0] || b[1][8] - a[1][8]);
  return scored.slice(0, max).map((x) => x[1]);
}
// AC9: the nearest listed city within 50 km.
export function nearestCity(list: readonly City[], lat: number, lon: number, km = 50): City | null {
  let best: City | null = null, bd = Infinity;
  const r = Math.PI / 180;
  for (const c of list) {
    const dl = (c[5] - lat) * r, dn = (c[6] - lon) * r;
    const a = Math.sin(dl / 2) ** 2 + Math.cos(lat * r) * Math.cos(c[5] * r) * Math.sin(dn / 2) ** 2;
    const d = 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
    if (d < bd) { bd = d; best = c; }
  }
  return best && bd <= km ? best : null;
}
export const cityPlace = (c: City): CityPlace => ({ k: 'c', id: c[0], n: c[1], ...(c[2] ? { na: c[2] } : {}), cc: c[3], lat: c[5], lon: c[6], tz: c[7] });
