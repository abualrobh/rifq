// RQ-013 (kit v48, QA FIND-EK: moved from PrayerCard.tsx unchanged, so pages that only show the place or
// the settings do not load adhan): the settings in use, a clock that ticks on the minute, and labels.
import { useEffect, useState } from 'react';
import { t, type Key, type Lang } from '../../core/strings.ts';
import { METHOD_KEY, PRAYER_KEYS, prayerKey, type Place, type PrayerSettings, type Ymd } from '../../core/prayer.ts';
import { devNow } from '../client/dev-clock.ts';
import { currentPrayer, PRAYER_EVENT } from '../client/prayer.ts';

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
  const [now, setNow] = useState(() => devNow());
  useEffect(() => {
    let to = 0;
    const tick = () => { setNow(devNow()); to = window.setTimeout(tick, 60000 - (Date.now() % 60000) + 50); };
    to = window.setTimeout(tick, 60000 - (Date.now() % 60000) + 50);
    const vis = () => { if (document.visibilityState === 'visible') setNow(devNow()); };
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
// Kit v57 (D-624): `day` is the place's date the time belongs to; a Friday names Dhuhr Jumu'ah.
export const prayerName = (lang: Lang, k: keyof typeof PRAYER_KEYS, day?: Ymd | null) => t(lang, prayerKey(k, day) as Key);
