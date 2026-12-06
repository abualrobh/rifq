// RQ-013 v1.0 (kit v47): the Home next-prayer card (artboard 13, AC32 to AC38, builder brief 3.1)
// and the helpers the Daily page, the prayer settings page and Settings share: the settings in use,
// a clock that ticks on the minute (AC26, AC31, AC33), labels for the place and the method, and the
// day's times at the place (D-366 A). Nothing here is announced by itself: the countdown is not a
// live region (AC33). Nothing is sent anywhere.
import { type ReactNode } from 'react';
import { dailyPath, prayerSettingsPath, STRINGS, t, type Key, type Lang } from '../../core/strings.ts';
import { countdown, PRAYERS, timeText, type PrayerName, type PrayerSettings } from '../../core/prayer.ts';
import { prayerDay, type PrayerDay } from '../../core/prayer-calc.ts';
import { nameLangOf, placeName, prayerName, useMinute, type PrayerState } from './PrayerView.tsx';
import { devNow } from '../client/dev-clock.ts';
export { methodName, nameLangOf, placeName, prayerName, useMinute, usePrayer, type PrayerState } from './PrayerView.tsx';
import { pluralOf } from '../../core/journey.ts';
import { hijriAdj } from '../client/prayer.ts';
import { fillNodes } from './JourneyParts.tsx';
import { methodName } from './PrayerView.tsx';
import { weekdayText, ymdText } from '../../core/prayer.ts';
import { dateParts } from '../../core/journey-dates.ts';
import { PRAYER_ICONS } from '../../core/prayer-icons.ts';
import type { Card } from '../client/share-image.ts';

// Kit v55 (D-505, SP-5, SP-6): the image of today's times at the reader's place: title, the city as
// named in the app, the date (weekday, Gregorian, Hijri with the reader's adjustment), the six times
// with their icons in the reader's 12/24-hour setting, the Ramadan Isha note when it applies, and the
// method and (for a city) the GeoNames credit. No next-prayer mark or countdown (the image outlives
// the moment). The file name holds the date only, never the place (SP-14).
export function prayerShareCard(lang: Lang, s: PrayerSettings, now: Date): Card | null {
  let d: Day;
  try { d = dayAt(s, now); } catch { return null; }
  const day = ymdText(d.today.date);
  const parts = dateParts(lang, day, 'b', hijriAdj(), d.today.date.y);
  const date = `${weekdayText(lang, d.today.date)} ${parts.length > 1 ? `${parts[1]} · ${parts[0]}` : parts[0]}`;
  const rows = PRAYERS.map((k) => { const at = d.today.times[k]; return { icon: PRAYER_ICONS[k], name: prayerName(lang, k, d.today.date), time: at ? timeText(lang, at, s.p.tz, s.f) : t(lang, 'timeUnavailable') }; });
  return {
    lang, what: `prayer-${day}`, t1: t(lang, 'prayerTimesTitle'), t2: placeName(lang, s.p), t3: date,
    body: { kind: 'prayer', rows, ...(d.today.ramadanIsha ? { note: t(lang, 'ramadanIshaNote') } : {}) },
    sources: [t(lang, 'shareMethodLine', { method: methodName(lang, s) }), ...(s.p.k === 'c' ? [t(lang, 'geonamesCredit')] : [])],
  };
}
export function sharePrayer(lang: Lang, s: PrayerSettings, opener: HTMLElement) {
  const card = prayerShareCard(lang, s, devNow());
  if (!card) return;
  void import('../client/share-sheet.ts').then((m) => m.openShare({ lang, sub: `${card.t2} · ${card.t3}`, previewRef: card.t1, primary: 'shareBtn', cards: [card] }, opener));
}
const shareSvg = <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M5 13v6.5h14V13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
// The Arabic comma and a space, joining parts of a name or label (punctuation only, not a string;
// written as a code point because only strings.ts may hold Arabic-script characters).
const LIST_SEP_AR = String.fromCodePoint(0x60c) + ' ';

export type Day = PrayerDay;
export const dayAt = (s: PrayerSettings, now: Date): Day => prayerDay(s, now, hijriAdj());
const hours = (lang: Lang, n: number) => t(lang, `hoursN_${pluralOf(lang, n)}` as Key, { n });
const minutes = (lang: Lang, n: number) => t(lang, `minutesN_${pluralOf(lang, n)}` as Key, { n });
// countdownSr for screen readers (AC32). With 0 hours or 0 minutes only the other part is said,
// after the string's own words before {hours} (no new text; noted for B-09).
export function countdownSr(lang: Lang, h: number, mm: number): string {
  if (h && mm) return t(lang, 'countdownSr', { hours: hours(lang, h), minutes: minutes(lang, mm) });
  const lead = STRINGS[lang].countdownSr.split('{hours}')[0];
  return lead + (h ? hours(lang, h) : minutes(lang, mm));
}
// Kit v49 (D-415 B, D-420 C): RIFQ's own line icons for the six times (UX/UI mockup v49; Asr is
// option C of asr-options.html). Decoration only: hidden from screen readers, in the text colour of
// the widget (green), never gold.
const pwIcon = (d: ReactNode) => <svg className="pw-ic" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">{d}</svg>;
const PW_ICONS: Record<PrayerName, ReactNode> = {
  fajr: pwIcon(<><path d="M2.5 17h19" /><path d="M8 17a4 3 0 0 1 8 0" /><path d="M4.5 17a7.5 6 0 0 1 15 0" strokeDasharray="1.6 2.4" /><path d="M7 20.5h10" /></>),
  sunrise: pwIcon(<><path d="M2.5 17h19" /><path d="M7.5 17a4.5 4.5 0 0 1 9 0" /><path d="M12 8.5v1.5M5.6 11.1l1.1 1.1M18.4 11.1l-1.1 1.1" /><path d="M12 2.5v3.5M10 4.3l2-1.8 2 1.8" /><path d="M7 20.5h10" /></>),
  dhuhr: pwIcon(<><circle cx="12" cy="9" r="3.5" /><path d="M12 2v1.6M12 14.4V16M5 9h1.6M17.4 9H19M7.05 4.05l1.1 1.1M15.85 12.85l1.1 1.1M7.05 13.95l1.1-1.1M15.85 5.15l1.1-1.1" /><path d="M3.5 20.5h17" /></>),
  asr: pwIcon(<><circle cx="16.5" cy="11.5" r="3" /><path d="M16.5 5.6v1.4M11.1 7.7l1 1M21.9 7.7l-1 1M10 12.5h1.4" /><path d="M2.5 17h19" /><path d="M7 20.5h10" /></>),
  maghrib: pwIcon(<><path d="M2.5 17h19" /><path d="M7.5 17a4.5 4.5 0 0 1 9 0" /><path d="M12 3v4.5M10 5.7l2 1.8 2-1.8" /><path d="M7 20.5h10" /></>),
  isha: pwIcon(<><path d="M10.38 5.02A8 8 0 1 0 18.58 15.56A6.8 6.8 0 0 1 10.38 5.02Z" /><path d="M19 2.6l.8 1.7 1.7.8-1.7.8-.8 1.7-.8-1.7-1.7-.8 1.7-.8z" /></>),
};
const chevron = <svg className="pry-chev" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>;

// The countdown as shown (not read: the card's label has countdownSr). The whole {h}:{mm} part of the
// string goes in one LTR isolate, so in Arabic it still reads hours, colon, minutes from left to right
// (two separate isolates let the colon take the RTL order: minutes first). The text around it and the
// separator come from the string itself; no new string.
export function CountdownText({ lang, h, mm }: { lang: Lang; h: number; mm: number }) {
  const tpl = STRINGS[lang].countdown;
  const i = tpl.indexOf('{h}');
  const j = tpl.indexOf('{mm}');
  const m = String(mm).padStart(2, '0');
  if (i < 0 || j < i) return <>{fillNodes(lang, 'countdown', { h: <bdi dir="ltr">{h}</bdi>, mm: <bdi dir="ltr">{m}</bdi> })}</>;
  const mid = tpl.slice(i + 3, j);
  return <>{tpl.slice(0, i)}<bdi dir="ltr">{`${h}${mid}${m}`}</bdi>{tpl.slice(j + 4)}</>;
}

// The card itself (inside Home's Today section, first).
export default function PrayerCard({ lang, st }: { lang: Lang; st: PrayerState }) {
  const now = useMinute();
  const invite = (extra: Key | null, kind: string) => (
    <p className="jn-hcard pry-hcard"><a href={prayerSettingsPath(lang)} data-pr-card={kind}>
      <span className="jn-hk">{t(lang, 'prayerInviteTitle')}</span><span data-pr-invite-line>{t(lang, 'prayerInviteChoose')}</span>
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
  // Kit v49 (D-415 B, D-418 A, D-419 A): the widget. The heading is the card's one link to the Daily
  // page and its box covers the card (a tap anywhere opens Daily); the six times are a list for
  // screen readers (name and time; the next one adds nextMarker and the spoken countdown). The
  // visible countdown is hidden from them (AC32); nothing is a live region (AC33). A grid of six
  // tiles (3 x 2, one row from 52rem), or a list on narrow screens and at large text (rifq-pw-list).
  const n = d.next;
  const c = countdown(n.at, now); // not shown while n.now (D-462 A)
  const zone = d.other ? t(lang, 'tzOtherZone', { place }) : '';
  const sep = lang === 'ar' ? LIST_SEP_AR : ', ';
  return (
    <section className="pw-card" aria-labelledby="pw-h" data-pr-widget>
      <a className="pw-head" id="pw-h" href={dailyPath(lang)} data-pr-card="next">
        <span className="pw-hl">{fillNodes(lang, 'nextPrayerLine', { place: <bdi lang={nameLangOf(lang)}>{place}</bdi> })}</span>
        {chevron}
      </a>
      {/* Kit v55 (SP-5 A): share today's times as an image; outside the header link, above its cover. */}
      <button type="button" className="btn icon-btn pw-share" aria-label={t(lang, 'prayerShareSr')} title={t(lang, 'prayerShareSr')} data-pr-share onClick={(e) => sharePrayer(lang, s, e.currentTarget)}>{shareSvg}</button>
      {zone && <p className="pw-zone" data-pr-zone>{zone}</p>}
      <ol className="pw-grid" aria-label={t(lang, 'prayerTimesTitle')} data-pr-grid>
        {PRAYERS.map((k) => {
          const isNext = k === n.name;
          const isNowTile = isNext && !!n.now;
          const at = isNext && n.tomorrow ? n.at : d.today.times[k];
          // D-462 A: the prayer that began less than 10 minutes ago reads "{prayer}, now" (its time is
          // shown but not read, as the requirement words it); nothing is announced by itself (D-368).
          return (
            <li key={k} className={isNext ? 'pw-t pw-next' : 'pw-t'} data-pr-tile={k} data-pr-next={isNext ? k : undefined} data-pr-now={isNowTile ? k : undefined}>
              {PW_ICONS[k]}
              <span className="pw-n">{prayerName(lang, k, isNext && n.tomorrow ? d.tomorrow?.date ?? null : d.today.date)}</span>
              {at ? <span className="pw-tm" aria-hidden={isNowTile ? 'true' : undefined}><bdi dir="ltr" data-pr-time={isNext ? '' : undefined}>{timeText(lang, at, s.p.tz, s.f)}</bdi></span>
                : <span className="pw-tm pw-na" data-pr-na>{t(lang, 'timeUnavailable')}</span>}
              {isNext && n.tomorrow && <span className="pw-tom" data-pr-tomorrow>{t(lang, 'tomorrowTag')}</span>}
              {isNext && !n.now && <span className="sr-only" data-pr-next-sr>{sep + t(lang, 'nextMarker') + sep + countdownSr(lang, c.h, c.mm)}</span>}
              {isNext && !n.now && <span className="pw-cd" aria-hidden="true" data-pr-countdown><CountdownText lang={lang} h={c.h} mm={c.mm} /></span>}
              {isNowTile && <span className="sr-only" data-pr-now-sr>{sep + t(lang, 'prayerNow')}</span>}
              {isNowTile && <span className="pw-cd" aria-hidden="true" data-pr-now-text>{t(lang, 'prayerNow')}</span>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// Kit v49 (RQ-013 AC36, D-415 B): the widget's room on Home before the island loads (html.rifq-pr-s):
// the same boxes and lines (heading, six tiles with their names, one tile with the countdown line),
// sample blanks for the place and the times, so nothing below moves when the island draws it.
export function WidgetReserve({ lang }: { lang: Lang }) {
  return (
    <section className="pw-card pry-rs pry-rs-s">
      <span className="pw-head"><span className="pw-hl">{t(lang, 'nextPrayerLine', { place: '\u00a0' })}</span>{chevron}</span>
      <span className="btn icon-btn pw-share" aria-hidden="true" />
      <ol className="pw-grid">
        {PRAYERS.map((k, i) => (
          <li key={k} className={i === 0 ? 'pw-t pw-next' : 'pw-t'}>
            {PW_ICONS[k]}
            <span className="pw-n">{prayerName(lang, k)}</span>
            <span className="pw-tm">{'\u00a0'}</span>
            {i === 0 && <span className="pw-cd">{'\u00a0'}</span>}
          </li>
        ))}
      </ol>
    </section>
  );
}
