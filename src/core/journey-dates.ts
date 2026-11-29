// RQ-011 AC49, AC100 to AC106 (D-330, D-310 A, kit v45): how a stored journey date is shown.
// Worked out only when shown (AC52): nothing here is stored. Month names come from the browser's
// Intl data (Umm al-Qura and Gregorian calendars); RIFQ adds no month names. Latin digits (D-065).
import { t, type Lang } from './strings.ts';

export type Cal = 'g' | 'h' | 'b';
export type HijriAdj = -1 | 0 | 1;
export const DEFAULT_CAL: Cal = 'b'; // P-18: Hijri and Gregorian
const loc = (lang: Lang) => (lang === 'ar' ? 'ar' : 'en');
// Noon UTC of the stored date, formatted in UTC, so no time zone can move it to another day.
const at = (d: string, k = 0) => { const [y, m, x] = d.split('-').map(Number); return new Date(Date.UTC(y, m - 1, x + k, 12)); };

// AC105: whether this browser has the Umm al-Qura calendar.
export function hijriAvailable(): boolean {
  try { return new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', { timeZone: 'UTC' }).resolvedOptions().calendar === 'islamic-umalqura'; } catch { return false; }
}
// AC101: day, long month name and year, Umm al-Qura, shifted by the adjustment (AC103).
export function hijriText(lang: Lang, d: string, adj: HijriAdj): string {
  return new Intl.DateTimeFormat(loc(lang), { calendar: 'islamic-umalqura', numberingSystem: 'latn', timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }).format(at(d, adj));
}
// AC102: day and long month name, and the year when it is not the current Gregorian year.
export function gregorianText(lang: Lang, d: string, currentYear: number): string {
  const withYear = Number(d.slice(0, 4)) !== currentYear;
  return new Intl.DateTimeFormat(loc(lang), { calendar: 'gregory', numberingSystem: 'latn', timeZone: 'UTC', day: 'numeric', month: 'long', ...(withYear ? { year: 'numeric' as const } : {}) }).format(at(d));
}
// The date shown: { parts } so the caller can isolate each in bdi (AC104).
export function dateParts(lang: Lang, d: string, cal: Cal, adj: HijriAdj, currentYear: number, hasHijri = hijriAvailable()): string[] {
  const c: Cal = hasHijri ? cal : 'g';
  if (c === 'g') return [gregorianText(lang, d, currentYear)];
  if (c === 'h') return [hijriText(lang, d, adj)];
  return [hijriText(lang, d, adj), gregorianText(lang, d, currentYear)];
}
export function dateText(lang: Lang, d: string, cal: Cal, adj: HijriAdj, currentYear: number, hasHijri = hijriAvailable()): string {
  const p = dateParts(lang, d, cal, adj, currentYear, hasHijri);
  return p.length === 2 ? t(lang, 'dateBoth', { hijri: p[0], gregorian: p[1] }) : p[0];
}
// The two values in rifq.settings (AC100, AC103): read defensively.
export function readDateSettings(raw: unknown): { cal: Cal; adj: HijriAdj } {
  const v = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const cal: Cal = v.cal === 'g' || v.cal === 'h' || v.cal === 'b' ? v.cal : DEFAULT_CAL;
  const adj: HijriAdj = v.hadj === -1 || v.hadj === 1 ? v.hadj : 0;
  return { cal, adj };
}
