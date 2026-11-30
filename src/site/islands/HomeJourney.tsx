// RQ-011 v1.1 (D-343 A, kit v45): Home's "Today" section with the journey card (D-311 B, artboard 13,
// P-2), after the continue card and before mySaved (AC58). The card is one link to the journey
// page (AC57); its bar is decoration and the link's name carries progressValue (P-12). Before the
// island loads the early script's class (html.rifq-jn-*, P-14) keeps the card's room, so the go-to
// box never moves and nothing below it jumps.
import { useEffect, useState, type ReactNode } from 'react';
import { journeyPath, t, type Lang } from '../../core/strings.ts';
import { pagesWeek, portionDone, portionFor, progress } from '../../core/journey.ts';
import { journeyTables } from '../client/meta.ts';
import { JOURNEY_EVENT, readJourney, today, writeJourney, type Loaded } from '../client/journey.ts';
import { onDeviceChange } from '../client/device-events.ts';
import { Bar, DevNote } from './Journey.tsx';
import { CongratsDialog, DateShown, N, congratsDue, fillNodes, markShown, plural } from './JourneyParts.tsx';

export default function HomeJourney({ lang }: { lang: Lang }) {
  const tb = journeyTables();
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
  // Kit v46 (D-356 A: with no Go to box above it, a jump here shows at the top of Home): before the
  // island has read the device, the room for the card holds the same words as the card for the cases
  // whose text is fixed (invite, unreadable, paused: html.rifq-jn-i, -u, -o from the early script),
  // hidden, so the room is the card's height at any width and text size; the others keep a line of
  // room each and the min-heights in global.css.
  if (!state) return <section className="home-sec jn-home jn-reserve-home" aria-hidden="true"><h2>{t(lang, 'todayHeading')}</h2><p className="jn-hcard"><a><span className="jn-hk">{t(lang, 'journeyTitle')}</span><span className="jn-rs jn-rs-x">{'\u00a0'}</span><span className="jn-rs jn-rs-i">{t(lang, 'inviteLine')}</span><span className="jn-rs jn-rs-u">{t(lang, 'journeyUnreadable')}</span><span className="jn-rs jn-rs-o">{t(lang, 'journeyPaused')}</span></a></p></section>;
  if (state.blocked) return null; // AC56: the storageBlocked message above covers it

  let body: ReactNode;
  let kind: string;
  if (state.kind === 'none') { kind = 'invite'; body = <><span className="jn-hk">{t(lang, 'journeyTitle')}</span><span>{t(lang, 'inviteLine')}</span></>; }
  else if (state.kind === 'bad') { kind = 'bad'; body = <><span className="jn-hk">{t(lang, 'journeyTitle')}</span><span>{t(lang, 'journeyUnreadable')}</span></>; }
  else {
    const x = state.j;
    const pr = progress(tb, x.a);
    if (x.f) { kind = 'finished'; body = <><span className="jn-hk">{t(lang, 'journeyTitle')}</span><span className="jn-hb">{t(lang, 'khatmaComplete')}</span><span>{fillNodes(lang, 'completedOn', { date: <DateShown lang={lang} d={x.f} /> })}</span></>; }
    else if (!x.on) { kind = 'paused'; body = <><span className="jn-hk">{t(lang, 'journeyTitle')}</span><span>{t(lang, 'journeyPaused')}</span></>; }
    else {
      const top = x.p
        ? <span className="jn-htop"><span className="jn-hk">{t(lang, 'journeyTitle')} · {t(lang, 'planName', { days: plural(lang, 'daysN', x.p.n) })}</span><span className="jn-hpage">{fillNodes(lang, 'pageOfTotal', { c: <N n={pr.c || 604} /> })}<DevNote lang={lang} /></span></span>
        : <span className="jn-htop"><span className="jn-hk">{t(lang, 'journeyTitle')}</span><span className="jn-hpage">{fillNodes(lang, 'pageOfTotal', { c: <N n={pr.c || 604} /> })}<DevNote lang={lang} /></span></span>;
      const portion = x.p && x.t && x.t.d === day ? x.t : null;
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
      <p className="jn-hcard"><a href={href} data-jn-card={kind}>{body}</a></p>
      {full && <p className="msg" data-jn-full>{t(lang, 'journeyFull')}</p>}
      {cg && <CongratsDialog lang={lang} onClose={() => setCg(false)} />}
    </section>
  );
}
