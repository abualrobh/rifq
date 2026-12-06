// RQ-008 home (kit v37): the continue-reading card (AC11, AC12) and the mySaved row (AC14 to
// AC16, D-185 A), read from the device's saves (RQ-003). Nothing is sent anywhere. Saved references
// are untrusted: each is checked against this build's source before it becomes a link (RQ-003 AC10).
// With storage blocked, the storageBlocked message shows once here and no cards show (AC13).
// The full list, Remove, Clear all and clear last position are on the Saved screen (AC22).
import { useEffect, useState } from 'react';
import { Icon } from './Icon.tsx';
import { getStorage, load, refExists, type Saves } from '../../core/store.ts';
import { juzOfAyah } from '../../core/recent.ts';
import { ayahPath, indexPath, savedPath, searchPath, surahPath, t, type Lang } from '../../core/strings.ts';
import HomeRecent from './HomeRecent.tsx';
import { onDeviceChange } from '../client/device-events.ts';
import HomeJourney from './HomeJourney.tsx';
import { JOURNEY_BUILT } from '../client/flags.ts';

import DuasActions from './DuasActions.tsx';
declare const __RIFQ_DUAS__: boolean | undefined;
// Kit v51: duas parts only in builds with the duas (a define literal: other builds leave them out
// entirely; the duas modules are empty stand-ins there, astro.config.mjs).
const DUAS = typeof __RIFQ_DUAS__ !== 'undefined' && __RIFQ_DUAS__;
// Kit v57.1 (D-681 B): with the ayah of the hour, Home draws this island twice around the card
// (Home.astro): part 'top' (Continue or the start card, recently read) and part 'rest' (Today, Saved),
// so the card sits after recently read and before Today. 'all' (no card) is the one island as before.
type Part = 'all' | 'top' | 'rest';
type Props = { lang: Lang; counts: number[]; names: [string, string][]; juz: { juz: number; s: number; a: number }[]; juzOk: boolean; journey?: boolean; dod?: boolean; part?: Part };

export const HOME_BOOKMARKS = 3;

export default function HomeSaved({ lang, counts, names, juz, juzOk, journey = false, dod = false, part = 'all' }: Props) {
  const top = part !== 'rest', rest = part !== 'top';
  const [ready, setReady] = useState(false);
  const [ok, setOk] = useState(true);
  const [saves, setSaves] = useState<Saves>({ v: 1, b: [], l: null });
  useEffect(() => {
    const st = getStorage(window);
    const read = () => { const r = load(st); setOk(r.ok); setSaves(r.saves); };
    read(); setReady(true);
    // AC24: a change made in another RIFQ tab shows without a reload; kit v38: also after the
    // back-forward cache or when the tab is shown again (client/device-events.ts).
    return onDeviceChange(read);
  }, []);

  const name = (s: number) => names[s - 1]?.[lang === 'ar' ? 0 : 1] ?? '';
  const nameLang = lang === 'ar' ? 'ar' : 'en';
  const last = saves.l;
  // D-185 A: the first 3 bookmarks in Quran order, as stored. AC15: a reference not in the source is
  // not shown as a card (the Saved screen shows its badRef message).
  const cards = saves.b.filter((r) => refExists(counts, r)).slice(0, HOME_BOOKMARKS);
  const j = last && juzOk ? juzOfAyah(juz, last[0], last[1]) : 0;

  // Kit v53 (D-470 A, mockup P1): Home in one order: (the dua of the day, drawn by Home.astro) →
  // Continue, or the start card (D-469 A) → recently read → Today (todayHeading) (prayer widget, journey card,
  // duas card) → Saved as a list of up to 3 rows, only when something is saved (D-469 A) → Browse
  // (Home.astro, D-471 A). D-480 A: before the island loads the kept rooms show quiet static shapes
  // (no motion) and the region is aria-busy; the early script's classes (rifq-last, rifq-rc,
  // rifq-bm) say which rooms to keep.
  const startCard = (
    <div className="home-start" data-home-start>
      <p className="continue home-continue home-start-card">
        <a data-start-link href={surahPath(lang, 1)}>
          <span className="cc-kicker"><Icon name="continue" />{t(lang, 'startKicker')}</span>
          <span className="cc-name"><bdi lang={nameLang} data-start-name>{t(lang, 'pageSurahTitle', { name: name(1) })}</bdi></span>
          <span className="cc-sub">{t(lang, 'startOr')}</span>
          <span className="cc-go" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" focusable="false"><path className="cc-arrow" d="M9 6l6 6-6 6" fill="none" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
        </a>
      </p>
      <ul className="chips home-start-chips">
        <li><a href={indexPath(lang)} data-start-index>{t(lang, 'surahIndex')}</a></li>
        <li><a href={searchPath(lang)} data-start-goto>{t(lang, 'goToAyahChip')}</a></li>
      </ul>
    </div>
  );
  return (
    <div className={part === 'rest' ? 'home-saved home-rest' : 'home-saved'} {...(part === 'rest' ? { 'data-home-rest': '' } : { 'data-home-saved': '' })} aria-busy={ready ? undefined : 'true'}>
      {top && ready && !ok && <p className="msg alert" data-storage-blocked>{t(lang, 'storageBlocked')}</p>}
      {top && ready && ok && last && (refExists(counts, last)
        ? <p className="continue home-continue">
            <a data-continue href={ayahPath(lang, last[0], last[1])}>
              <span className="cc-kicker"><Icon name="continue" />{t(lang, 'continueCard')}</span>
              <span className="cc-name"><bdi lang={nameLang} data-continue-name>{name(last[0])}</bdi></span>
              <span className="cc-sub" data-continue-sub>{j ? t(lang, 'cardAyahJuz', { a: last[1], j }) : t(lang, 'audioNowAyah', { a: last[1] })}</span>
              <span className="cc-go" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" focusable="false"><path className="cc-arrow" d="M9 6l6 6-6 6" fill="none" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
            </a>
          </p>
        : <p className="msg alert" data-bad-last>{t(lang, 'badRef', { s: last[0], a: last[1] })}</p>)}
      {/* AC93 (P-4): before the island loads, room for the card when the early script saw a saved
          position (html.rifq-last), drawn as a quiet shape (D-480 A); no text. */}
      {top && !ready && <p className="continue home-continue reserve-last ph" aria-hidden="true"><a><span className="cc-kicker"><Icon name="continue" />{'\u00a0'}</span><span className="cc-name">{'\u00a0'}</span><span className="cc-sub">{'\u00a0'}</span><span className="cc-go" /></a></p>}
      {/* D-469 A: with no last position, the start card in Continue's place. It is static, so it is in
          the first paint too (hidden there by CSS when html.rifq-last says a position is saved). */}
      {top && (!ready || !last) && startCard}
      {/* D-470 A: recently read, under Continue. Room kept (html.rifq-rc) before the island loads. */}
      {top && (ready ? <HomeRecent lang={lang} counts={counts} names={names} /> : <section className="home-sec home-recent reserve-rc ph" aria-hidden="true"><h2>{t(lang, 'recentTitle')}</h2><ul className="chips"><li><a>{'\u00a0'}</a></li></ul></section>)}
      {/* RQ-011 AC58 (kit v45): the "Today" section. */}
      {rest && JOURNEY_BUILT && journey && <HomeJourney lang={lang} />}
      {/* D-470 A, D-469 A: Saved as up to 3 rows, only when something is saved; the Saved tab keeps
          its empty state. Room kept (html.rifq-bm) before the island loads. */}
      {rest && (ready ? ok && cards.length > 0 : true) && (
        <section className={ready ? 'home-sec home-saved-sec' : 'home-sec home-saved-sec reserve-bm-sec'} aria-labelledby="my-saved-h" data-my-saved aria-hidden={ready ? undefined : 'true'}>
          <div className="home-sec-head">
            <h2 id={ready ? 'my-saved-h' : undefined}>{t(lang, 'mySaved')}</h2>
            {ready ? <a href={savedPath(lang)} data-view-all>{t(lang, 'viewAll')}</a> : <a>{t(lang, 'viewAll')}</a>}
          </div>
          {/* Kit v54 (D-478 A): no privacy sentence on Home (it is on Saved and Settings). */}
          {ready
            ? <ul className="bm-rows" data-bm-cards>
                {cards.map(([s, a]) => (
                  <li key={`${s}:${a}`}>
                    <a href={ayahPath(lang, s, a)} data-bm-card={`${s}:${a}`}>
                      <span className="bm-row-title"><bdi lang={nameLang}>{name(s)}</bdi></span>
                      <bdi dir="ltr" className="bm-row-ref">{`${s}:${a}`}</bdi>
                      <span className="sr-only">{t(lang, 'bookmarkKind')}</span>
                      <svg className="bm-row-ic" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 4h10v16l-5-4-5 4z" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" /></svg>
                    </a>
                  </li>
                ))}
              </ul>
            : <ul className="bm-rows ph" aria-hidden="true"><li><a>{'\u00a0'}</a></li><li><a>{'\u00a0'}</a></li><li><a>{'\u00a0'}</a></li></ul>}
        </section>
      )}
      {/* Kit v51 (RQ-014 AC51): the buttons of the dua of the day card (drawn by Home.astro). */}
      {rest && DUAS && dod && <DuasActions lang={lang} />}
    </div>
  );
}
