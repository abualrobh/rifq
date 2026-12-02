// RQ-011 v1.1 (D-343 A, kit v45): Home's "Today" section with the journey card (D-311 B, artboard 13,
// P-2), after the continue card and before mySaved (AC58). The card is one link to the journey
// page (AC57); its bar is decoration and the link's name carries progressValue (P-12). Before the
// island loads the early script's class (html.rifq-jn-*, P-14) keeps the card's room, so the go-to
// box never moves and nothing below it jumps.
import { useEffect, useState, type ReactNode } from 'react';
import { Icon } from './Icon.tsx';
import { dailyPath, duasPath, journeyPath, t, type Lang } from '../../core/strings.ts';
import PrayerCard, { WidgetReserve } from './PrayerCard.tsx';
import { usePrayer } from './PrayerView.tsx';
import HomeDate from './HomeDate.tsx';
import { dateParts } from '../../core/journey-dates.ts';
import { pagesWeek, portionDone, portionFor, progress } from '../../core/journey.ts';
import { journeyTables } from '../client/meta.ts';
import { JOURNEY_EVENT, readJourney, today, writeJourney, type Loaded } from '../client/journey.ts';
import { onDeviceChange } from '../client/device-events.ts';
import { Bar, DevNote } from './Journey.tsx';
import { CongratsDialog, DateShown, N, congratsDue, fillNodes, markShown, plural } from './JourneyParts.tsx';

// Kit v52 (D-466 A): in duas builds only (--duas), a link card to the duas hub after the prayer widget
// and the journey card, before the Daily link; the Daily page keeps its own card. Its words are the
// Daily card's (duasHubTitle); no new string. Left out of other builds (a define literal).
declare const __RIFQ_DUAS__: boolean | undefined;
const DUAS = typeof __RIFQ_DUAS__ !== 'undefined' && __RIFQ_DUAS__;
// Kit v54 (D-492, D-494): with Hamzeh's chapter tags built in (--duas-tags), two cards side by side,
// the duas and the adhkar, each opening its list on the hub. Off until a tags file exists.
declare const __RIFQ_DUAS_SPLIT__: boolean | undefined;
const SPLIT = DUAS && typeof __RIFQ_DUAS_SPLIT__ !== 'undefined' && __RIFQ_DUAS_SPLIT__;
function DuasCards({ lang, reserve = false }: { lang: Lang; reserve?: boolean }) {
  const card = (href: string, k: 'dua' | 'dhikr' | '', icon: 'duas' | 'adhkar', key: 'duasHubTitle' | 'duasCardDuas' | 'duasCardAdhkar') => <p className="jn-hcard du-hcard"><a {...(reserve ? {} : { href, 'data-du-home-link': k })}><span className="jn-hk"><Icon name={icon} />{t(lang, key)}</span></a></p>;
  if (!SPLIT) return card(duasPath(lang), '', 'duas', 'duasHubTitle');
  return <div className="du-hpair" data-du-home-pair>{card(`${duasPath(lang)}#du-duas-h`, 'dua', 'duas', 'duasCardDuas')}{card(`${duasPath(lang)}#du-adhkar-h`, 'dhikr', 'adhkar', 'duasCardAdhkar')}</div>;
}

// Kit v47 (D-396, QA v46 FIND-DZ): the room kept before the island loads holds the cards' real line
// structure, with the same strings and sample numbers, for every journey state (html.rifq-jn-*), and
// (RQ-013 AC36) the prayer card's room for each prayer state (html.rifq-pr-*: i not set up, s set up,
// u unreadable, b blocked), so nothing below moves when the island draws the real cards.
function sampleDate(lang: Lang) { let p: string[]; try { p = dateParts(lang, '2026-11-30', 'b', 0, 2026); } catch { p = ['\u00a0']; } return <span className="jn-date">{p.map((x, i) => <bdi key={i}>{i ? ' · ' : ''}{x}</bdi>)}</span>; }
function Reserve({ lang }: { lang: Lang }) {
  const bar = <span className="jn-bar" aria-hidden="true" />;
  const top = (plan: boolean) => <span className="jn-htop"><span className="jn-hk"><Icon name="journey" />{t(lang, 'journeyTitle')}{plan ? <> · {t(lang, 'planName', { days: plural(lang, 'daysN', 30) })}</> : null}</span><span className="jn-hpage">{fillNodes(lang, 'pageOfTotal', { c: <N n={604} /> })}<DevNote lang={lang} /></span></span>;
  const pr = (k: string, body: ReactNode) => <p className={`jn-hcard pry-hcard pry-rs pry-rs-${k}`}><a>{body}</a></p>;
  // Kit v49 (D-424 A): the invite card no longer has the on-device line (prayerInviteLine); kit v50
  // (D-428 A): its line is prayerInviteChoose.
  const inv = <><span className="jn-hk">{t(lang, 'prayerInviteTitle')}</span><span>{t(lang, 'prayerInviteChoose')}</span></>;
  return (
    <section className="home-sec jn-home jn-reserve-home" aria-hidden="true">
      <h2>{t(lang, 'todayHeading')}</h2>
      {pr('i', inv)}
      {pr('u', <>{inv}<span className="pry-extra">{t(lang, 'prayerUnreadable')}</span></>)}
      {pr('b', <>{inv}<span className="pry-extra">{t(lang, 'prayerBlocked')}</span></>)}
      <WidgetReserve lang={lang} />
      <p className="jn-hcard jn-rs jn-rs-x"><a><span className="jn-hk"><Icon name="journey" />{t(lang, 'journeyTitle')}</span><span>{'\u00a0'}</span></a></p>
      <p className="jn-hcard jn-rs jn-rs-i"><a><span className="jn-hk"><Icon name="journey" />{t(lang, 'journeyTitle')}</span><span>{t(lang, 'inviteLine')}</span></a></p>
      <p className="jn-hcard jn-rs jn-rs-u"><a><span className="jn-hk"><Icon name="journey" />{t(lang, 'journeyTitle')}</span><span>{t(lang, 'journeyUnreadable')}</span></a></p>
      <p className="jn-hcard jn-rs jn-rs-o"><a><span className="jn-hk"><Icon name="journey" />{t(lang, 'journeyTitle')}</span><span>{t(lang, 'journeyPaused')}</span></a></p>
      <p className="jn-hcard jn-rs jn-rs-f"><a><span className="jn-hk"><Icon name="journey" />{t(lang, 'journeyTitle')}</span><span className="jn-hb">{t(lang, 'khatmaComplete')}</span><span>{fillNodes(lang, 'completedOn', { date: sampleDate(lang) })}</span></a></p>
      <p className="jn-hcard jn-rs jn-rs-p"><a>{top(true)}<span className="jn-hb">{fillNodes(lang, 'portionRange', { a: <N n={600} />, b: <N n={604} /> })}</span>{bar}</a></p>
      <p className="jn-hcard jn-rs jn-rs-n"><a>{top(false)}{bar}<span>{fillNodes(lang, 'pagesWeekLine', { w: <N n={604} /> })}</span></a></p>
      {DUAS && <DuasCards lang={lang} reserve />}
      <p className="pry-daily"><a>{t(lang, 'dailyLink')}</a></p>
    </section>
  );
}

export default function HomeJourney({ lang }: { lang: Lang }) {
  const tb = journeyTables();
  const pst = usePrayer();
  const [state, setState] = useState<Loaded | null>(null);
  const [full, setFull] = useState(false);
  const [cg, setCg] = useState(false);
  useEffect(() => {
    const read = () => setState(readJourney());
    read();
    const off = onDeviceChange(read);
    document.addEventListener(JOURNEY_EVENT, read);
    const iv = window.setInterval(read, 60000); // AC50
    return () => { off(); document.removeEventListener(JOURNEY_EVENT, read); clearInterval(iv); };
  }, []);
  const j = state && !state.blocked && state.kind === 'ok' ? state.j : null;
  const day = today();
  useEffect(() => {
    if (!j || !tb) return;
    if (!cg && congratsDue() && markShown()) { setCg(true); return; } // AC94 b
    if (!j.on || !j.p || j.f) return;
    const r = portionFor(j, tb, day);
    if (r.changed) { const x = { ...j, t: r.portion }; const w = writeJourney(x); if (w === 'ok') setState({ blocked: false, kind: 'ok', j: x }); else if (w === 'full') setFull(true); }
  }, [j, day]);

  if (!tb) return null;
  const href = journeyPath(lang);
  if (!state || !pst) return <Reserve lang={lang} />;
  const prayer = <PrayerCard lang={lang} st={pst} />;
  const daily = <p className="pry-daily"><a href={dailyPath(lang)} data-pr-daily-link>{t(lang, 'dailyLink')}</a></p>;
  const duasCard = DUAS ? <DuasCards lang={lang} /> : null;
  // AC56: with storage blocked the storageBlocked message above covers the journey; the Today section
  // keeps the prayer invite with prayerBlocked (RQ-013 AC38, AC2).
  if (state.blocked) return <section className="home-sec jn-home" aria-labelledby="home-today-h" data-home-today><h2 id="home-today-h">{t(lang, 'todayHeading')}</h2>{prayer}{duasCard}{daily}<HomeDate lang={lang} /></section>;

  let body: ReactNode;
  let kind: string;
  if (state.kind === 'none') { kind = 'invite'; body = <><span className="jn-hk"><Icon name="journey" />{t(lang, 'journeyTitle')}</span><span>{t(lang, 'inviteLine')}</span></>; }
  else if (state.kind === 'bad') { kind = 'bad'; body = <><span className="jn-hk"><Icon name="journey" />{t(lang, 'journeyTitle')}</span><span>{t(lang, 'journeyUnreadable')}</span></>; }
  else {
    const x = state.j;
    const pr = progress(tb, x.a);
    if (x.f) { kind = 'finished'; body = <><span className="jn-hk"><Icon name="journey" />{t(lang, 'journeyTitle')}</span><span className="jn-hb">{t(lang, 'khatmaComplete')}</span><span>{fillNodes(lang, 'completedOn', { date: <DateShown lang={lang} d={x.f} /> })}</span></>; }
    else if (!x.on) { kind = 'paused'; body = <><span className="jn-hk"><Icon name="journey" />{t(lang, 'journeyTitle')}</span><span>{t(lang, 'journeyPaused')}</span></>; }
    else {
      const top = x.p
        ? <span className="jn-htop"><span className="jn-hk"><Icon name="journey" />{t(lang, 'journeyTitle')} · {t(lang, 'planName', { days: plural(lang, 'daysN', x.p.n) })}</span><span className="jn-hpage">{fillNodes(lang, 'pageOfTotal', { c: <N n={pr.c || 604} /> })}<DevNote lang={lang} /></span></span>
        : <span className="jn-htop"><span className="jn-hk"><Icon name="journey" />{t(lang, 'journeyTitle')}</span><span className="jn-hpage">{fillNodes(lang, 'pageOfTotal', { c: <N n={pr.c || 604} /> })}<DevNote lang={lang} /></span></span>;
      // Kit v47 (D-396): today's portion is shown from the first draw (worked out here when the stored
      // one is from another day; the effect above stores it), so the line does not appear a moment later.
      const portion = x.p ? (x.t && x.t.d === day ? x.t : portionFor(x, tb, day).portion) : null;
      const line = x.p
        ? (portion ? <span className="jn-hb">{portionDone(tb, x.a, portion) ? t(lang, 'portionDone') : portion.f === portion.l ? fillNodes(lang, 'portionOne', { a: <N n={portion.f} /> }) : fillNodes(lang, 'portionRange', { a: <N n={portion.f} />, b: <N n={portion.l} /> })}</span> : null)
        : <span>{fillNodes(lang, 'pagesWeekLine', { w: <N n={pagesWeek(x.w, day)} /> })}</span>;
      kind = x.p ? 'plan' : 'noplan';
      body = <>{top}{x.p ? line : null}<Bar lang={lang} r={pr.r} real={false} />{x.p ? null : line}<span className="sr-only">{t(lang, 'progressValue', { r: pr.r })}</span></>;
    }
  }
  return (
    <section className="home-sec jn-home" aria-labelledby="home-today-h" data-home-today>
      <h2 id="home-today-h">{t(lang, 'todayHeading')}</h2>
      {prayer}
      <p className="jn-hcard"><a href={href} data-jn-card={kind}>{body}</a></p>
      {duasCard}
      {daily}
      <HomeDate lang={lang} />
      {full && <p className="msg" data-jn-full>{t(lang, 'journeyFull')}</p>}
      {cg && <CongratsDialog lang={lang} onClose={() => setCg(false)} />}
    </section>
  );
}
