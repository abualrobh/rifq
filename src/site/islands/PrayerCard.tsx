// RQ-013 v1.0 (kit v47): the Home next-prayer card (artboard 13, AC32 to AC38, builder brief 3.1)
// and the helpers the Daily page, the prayer settings page and Settings share: the settings in use,
// a clock that ticks on the minute (AC26, AC31, AC33), labels for the place and the method, and the
// day's times at the place (D-366 A). Nothing here is announced by itself: the countdown is not a
// live region (AC33). Nothing is sent anywhere.
import { useEffect, useState, type ReactNode } from 'react';
import { dailyPath, prayerSettingsPath, STRINGS, t, type Key, type Lang } from '../../core/strings.ts';
import {
  addDaysYmd, countdown, dayTimes, METHOD_KEY, nextPrayer, otherZone, placeDate, PRAYER_KEYS, timeText,
  type DayTimes, type Next, type Place, type PrayerSettings,
} from '../../core/prayer.ts';
import { pluralOf } from '../../core/journey.ts';
import { currentPrayer, hijriAdj, PRAYER_EVENT } from '../client/prayer.ts';
import { fillNodes } from './JourneyParts.tsx';
// The Arabic comma and a space, joining parts of a name or label (punctuation only, not a string;
// written as a code point because only strings.ts may hold Arabic-script characters).
const LIST_SEP_AR = String.fromCodePoint(0x60c) + ' ';

export type PrayerState = ReturnType<typeof currentPrayer>;
// The settings in use, read again on a change in this tab (PRAYER_EVENT), another tab (storage,
// AC17) or when the tab is shown again.
export function usePrayer(): PrayerState | null {
  const [st, setSt] = useState<PrayerState | null>(null);
  useEffect(() => {
    const read = () => setSt(currentPrayer());
    read();
    addEventListener('storage', read);
    document.addEventListener(PRAYER_EVENT, read);
    const vis = () => { if (document.visibilityState === 'visible') read(); };
    document.addEventListener('visibilitychange', vis);
    return () => { removeEventListener('storage', read); document.removeEventListener(PRAYER_EVENT, read); document.removeEventListener('visibilitychange', vis); };
  }, []);
  return st;
}
// A clock that ticks on the minute, and again when the tab is shown or the clock or zone changed
// (AC26: within 1 minute).
export function useMinute(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let to = 0;
    const tick = () => { setNow(new Date()); to = window.setTimeout(tick, 60000 - (Date.now() % 60000) + 50); };
    to = window.setTimeout(tick, 60000 - (Date.now() % 60000) + 50);
    const vis = () => { if (document.visibilityState === 'visible') setNow(new Date()); };
    document.addEventListener('visibilitychange', vis);
    addEventListener('pageshow', vis);
    return () => { clearTimeout(to); document.removeEventListener('visibilitychange', vis); removeEventListener('pageshow', vis); };
  }, []);
  return now;
}
export const nameLangOf = (lang: Lang) => (lang === 'ar' ? 'ar' : 'en');
export function placeName(lang: Lang, p: Place): string {
  if (p.k === 'c') return lang === 'ar' && p.na ? p.na : p.n;
  if (!p.near) return t(lang, 'myLocation');
  return t(lang, 'myLocationNear', { city: lang === 'ar' && p.near.na ? p.near.na : p.near.n });
}
export const methodName = (lang: Lang, s: PrayerSettings) => t(lang, METHOD_KEY[s.m] as Key);
export const prayerName = (lang: Lang, k: keyof typeof PRAYER_KEYS) => t(lang, PRAYER_KEYS[k] as Key);
export type Day = { today: DayTimes; tomorrow: DayTimes; next: Next; other: boolean };
export function dayAt(s: PrayerSettings, now: Date): Day {
  const adj = hijriAdj();
  const d = placeDate(now, s.p.tz);
  const today = dayTimes(s, d, adj);
  const tomorrow = dayTimes(s, addDaysYmd(d, 1), adj);
  return { today, tomorrow, next: nextPrayer(today, tomorrow, now), other: otherZone(s.p.tz, now) };
}
const hours = (lang: Lang, n: number) => t(lang, `hoursN_${pluralOf(lang, n)}` as Key, { n });
const minutes = (lang: Lang, n: number) => t(lang, `minutesN_${pluralOf(lang, n)}` as Key, { n });
// countdownSr for screen readers (AC32). With 0 hours or 0 minutes only the other part is said,
// after the string's own words before {hours} (no new text; noted for B-09).
export function countdownSr(lang: Lang, h: number, mm: number): string {
  if (h && mm) return t(lang, 'countdownSr', { hours: hours(lang, h), minutes: minutes(lang, mm) });
  const lead = STRINGS[lang].countdownSr.split('{hours}')[0];
  return lead + (h ? hours(lang, h) : minutes(lang, mm));
}
const clockIcon = <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M12 7.5V12l3 2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>;
const chevron = <svg className="pry-chev" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>;

// The card itself (inside Home's Today section, first).
export default function PrayerCard({ lang, st }: { lang: Lang; st: PrayerState }) {
  const now = useMinute();
  const invite = (extra: Key | null, kind: string) => (
    <p className="jn-hcard pry-hcard"><a href={prayerSettingsPath(lang)} data-pr-card={kind}>
      <span className="jn-hk">{t(lang, 'prayerInviteTitle')}</span><span>{t(lang, 'prayerInviteLine')}</span>
      {extra && <span className="pry-extra" data-pr-extra={extra}>{t(lang, extra)}</span>}
    </a></p>
  );
  if (st.blocked) return invite('prayerBlocked', 'blocked'); // AC38
  if (st.bad) return invite('prayerUnreadable', 'bad'); // AC62
  if (!st.s) return invite(null, 'invite'); // AC1
  const s = st.s;
  let d: Day | null = null;
  try { d = dayAt(s, now); } catch { d = null; }
  const place = placeName(lang, s.p);
  if (!d || !d.next) { // AC35
    return <p className="jn-hcard pry-hcard"><a href={dailyPath(lang)} data-pr-card="none"><span className="pry-line">{fillNodes(lang, 'nextPrayerLine', { place: <bdi lang={nameLangOf(lang)}>{place}</bdi> })}</span><span>{t(lang, 'prayerNotAvailable')}</span></a></p>;
  }
  const n = d.next;
  const time = timeText(lang, n.at, s.p.tz, s.f);
  const c = countdown(n.at, now);
  const zone = d.other ? t(lang, 'tzOtherZone', { place }) : '';
  const label = [t(lang, 'nextPrayerLine', { place }), zone, t(lang, 'nextPrayerTime', { prayer: prayerName(lang, n.name), time }) + (n.tomorrow ? ` ${t(lang, 'tomorrowTag')}` : ''), countdownSr(lang, c.h, c.mm)].filter(Boolean).join(lang === 'ar' ? LIST_SEP_AR : ', ');
  const body: ReactNode = <>
    <span className="pry-icon" aria-hidden="true">{clockIcon}</span>
    <span className="pry-main">
      <span className="pry-line">{fillNodes(lang, 'nextPrayerLine', { place: <bdi lang={nameLangOf(lang)}>{place}</bdi> })}</span>
      {zone && <span className="pry-zone" data-pr-zone>{zone}</span>}
      <span className="pry-time-row"><span className="pry-time" data-pr-next={n.name}>{fillNodes(lang, 'nextPrayerTime', { prayer: prayerName(lang, n.name), time: <bdi dir="ltr" data-pr-time>{time}</bdi> })}{n.tomorrow && <> <span data-pr-tomorrow>{t(lang, 'tomorrowTag')}</span></>}</span>
        <span className="pry-cd" aria-hidden="true" data-pr-countdown>{fillNodes(lang, 'countdown', { h: <bdi dir="ltr">{c.h}</bdi>, mm: <bdi dir="ltr">{String(c.mm).padStart(2, '0')}</bdi> })}</span></span>
    </span>
    {chevron}
  </>;
  return <p className="jn-hcard pry-hcard"><a href={dailyPath(lang)} aria-label={label} data-pr-card="next">{body}</a></p>;
}
