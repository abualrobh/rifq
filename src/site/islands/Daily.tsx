// RQ-013 v1.0 (kit v47): the Daily page's island (artboard 14, AC27 to AC31, AC40, builder brief 3.2):
// the date line (weekday, then the place date in the D-330 choice), the prayer card with its table
// of six times (a real table with a caption and header cells), the next prayer in bold with the word
// "next", the line after Isha, the Ramadan note, the polar note, and the GeoNames credit for a city.
// D-417 A: the card no longer shows the on-device line (the computedOnDevice string is kept, unused).
// Worked out again on the minute and at the place's midnight (AC31); nothing is announced.
import { prayerSettingsPath, t, type Lang } from '../../core/strings.ts';
import { PRAYERS, timeText, ymdText } from '../../core/prayer.ts';
import { DateShown, fillNodes } from './JourneyParts.tsx';
import { dayAt, sharePrayer } from './PrayerCard.tsx';
import { methodName, nameLangOf, placeName, prayerName, useMinute, usePrayer } from './PrayerView.tsx';
import { weekdayText } from '../../core/prayer.ts';

const globe = <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M3.5 12h17M12 3.5c2.5 2.6 2.5 14.4 0 17M12 3.5c-2.5 2.6-2.5 14.4 0 17" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>;

export default function Daily({ lang }: { lang: Lang }) {
  const st = usePrayer();
  const now = useMinute();
  if (!st) return <div className="pry-reserve" aria-hidden="true" />;
  const setUp = <p><a className="btn primary pry-setup" href={prayerSettingsPath(lang)} data-pr-setup>{t(lang, 'prayerSetUp')}</a></p>;
  if (!st.s) { // AC1, AC38, AC62
    return (
      <section className="set-sec pry-card" aria-labelledby="pr-times-h" data-pr-daily="none">
        <h2 id="pr-times-h">{t(lang, 'prayerTimesTitle')}</h2>
        <p data-pr-not-set>{t(lang, st.blocked ? 'prayerBlocked' : st.bad ? 'prayerUnreadable' : 'prayerNotSet')}</p>
        {setUp}
      </section>
    );
  }
  const s = st.s;
  const d = dayAt(s, now);
  const place = placeName(lang, s.p);
  const day = ymdText(d.today.date);
  const next = d.next && !d.next.tomorrow ? d.next.name : null;
  const fajrTomorrow = d.tomorrow.times.fajr;
  const afterIsha = d.next?.tomorrow ?? false;
  return (
    <>
      <p className="pry-date" data-pr-date={day}>{fillNodes(lang, 'dailyDate', { weekday: <bdi>{weekdayText(lang, d.today.date)}</bdi>, date: <DateShown lang={lang} d={day} /> })}</p>
      <section className="set-sec pry-card" aria-labelledby="pr-times-h" data-pr-daily="set">
        <div className="pry-card-head">
          <h2 id="pr-times-h">{t(lang, 'prayerTimesTitle')}</h2>
          <a className="pry-pm" href={prayerSettingsPath(lang)} data-pr-place-method><span>{fillNodes(lang, 'placeMethod', { place: <bdi lang={nameLangOf(lang)}>{place}</bdi>, method: <bdi>{methodName(lang, s)}</bdi> })}</span></a>
        </div>
        {/* Kit v55 (SP-5 A): share today's times as an image. */}
        <p className="pry-share-row"><button type="button" className="btn pry-share" data-pr-share onClick={(e) => sharePrayer(lang, s, e.currentTarget)}>{t(lang, 'shareImage')}</button></p>
        {d.other && <p className="pry-zone-line" data-pr-zone>{globe}<span>{t(lang, 'tzOtherZone', { place })}</span></p>}
        <table className="pry-table" data-pr-table>
          <caption className="sr-only">{fillNodes(lang, 'tableCaption', { date: <DateShown lang={lang} d={day} />, place: <bdi>{place}</bdi> })}</caption>
          <thead className="sr-only"><tr><th scope="col">{t(lang, 'colPrayer')}</th><th scope="col">{t(lang, 'colTime')}</th></tr></thead>
          <tbody>
            {PRAYERS.map((k) => {
              const at = d.today.times[k];
              const isNext = k === next;
              const isNow = isNext && !!d.next?.now; // D-462 A: the tag reads prayerNow for 10 minutes
              return (
                <tr key={k} className={isNext ? 'pry-next' : undefined} data-pr-row={k} data-pr-next-row={isNext ? '1' : undefined}>
                  <th scope="row">{prayerName(lang, k, d.today.date)}{isNext && <> <span className="pry-tag" data-pr-tag data-pr-now={isNow ? k : undefined}>{t(lang, isNow ? 'prayerNow' : 'nextMarker')}</span></>}</th>
                  <td>{at ? <bdi dir="ltr" className="pry-t" data-pr-t>{timeText(lang, at, s.p.tz, s.f)}</bdi> : <span className="pry-na" data-pr-na>{t(lang, 'timeUnavailable')}</span>}
                    {k === 'isha' && d.today.ramadanIsha && at && <span className="pry-ram" data-pr-ramadan>{t(lang, 'ramadanIshaNote')}</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {afterIsha && fajrTomorrow && <p className="pry-tomorrow" data-pr-next-tomorrow>{fillNodes(lang, 'nextTomorrow', { time: <bdi dir="ltr">{timeText(lang, fajrTomorrow, s.p.tz, s.f)}</bdi> })}</p>}
        {d.today.anyInvalid && <p className="msg pry-polar" data-pr-polar>{t(lang, 'polarNote')}</p>}
      </section>
      {s.p.k === 'c' && <p className="ap-credit" data-pr-credit>{t(lang, 'geonamesCredit')}</p>}
    </>
  );
}
