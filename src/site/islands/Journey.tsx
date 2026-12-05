// RQ-011 v1.1 (D-343 A, kit v45): the journey page journeyTitle (/journey/, /en/journey/, P-1),
// artboard 16 with D-328 A tokens. Order (AC59): the plan card (or no plan, finished, off, paused,
// unreadable), the statistic tiles, the juz section, khatmas completed, the calm line, "How is
// progress counted?", the buttons; the device-only and Safari notes and the privacy link follow in
// the page itself. Everything is worked out on the device from `rifq.journey` and the build's page,
// surah and juz tables (A2, A3, AC15); nothing is sent (AC72).
import { useEffect, useRef, useState } from 'react';
import { ayahPath, settingsPath, t, type Lang } from '../../core/strings.ts';
import {
  PAGES, PRESETS, dailyAmount, dayOfPlan, pagesWeek, parseWhole, planStatus, portionDone, portionFor,
  progress, readIn, savePlan, setPlace, startNew, type Journey as J,
} from '../../core/journey.ts';
import { journeyTables, pagesFromDev } from '../client/meta.ts';
import { announce, JOURNEY_EVENT, readJourney, removeJourney, startJourney, today, writeJourney, type Loaded } from '../client/journey.ts';
import { currentView, pageHref, pagesOn } from '../client/view.ts';
import { CongratsDialog, DateShown, Modal, N, Phrase, congratsDue, fillNodes, markShown, plural } from './JourneyParts.tsx';

type Dlg = null | 'plan' | 'place' | 'clear' | 'fresh-plan' | 'fresh-place' | 'congrats';

export function continueHref(lang: Lang, s: number, a: number): string {
  // P-5: the reader's stored view (Mushaf page when chosen and in the build), else the scroll reader.
  if (pagesOn() && currentView() === 'pages') return pageHref(lang, s, a) || ayahPath(lang, s, a);
  return ayahPath(lang, s, a);
}
export const DevNote = ({ lang }: { lang: Lang }) => (pagesFromDev() ? <span className="jn-dev" data-jn-page-dev> {t(lang, 'pageNumberDev')}</span> : null);

export function Bar({ lang, r, real }: { lang: Lang; r: number; real: boolean }) {
  const pct = Math.round((r / PAGES) * 1000) / 10;
  const fill = <span className="jn-fill" style={{ inlineSize: `${pct}%` }} />;
  return real
    ? <div className="jn-bar" role="progressbar" aria-valuemin={0} aria-valuemax={PAGES} aria-valuenow={r} aria-valuetext={t(lang, 'progressValue', { r })} aria-label={t(lang, 'progressName')} data-jn-bar>{fill}</div>
    : <div className="jn-bar" aria-hidden="true" data-jn-bar>{fill}</div>;
}

export default function Journey({ lang }: { lang: Lang }) {
  const tb = journeyTables();
  const [state, setState] = useState<Loaded | null>(null);
  const [dlg, setDlg] = useState<Dlg>(null);
  const [msg, setMsg] = useState('');
  const [note, setNote] = useState<'' | 'full' | 'blocked'>('');
  const [noFresh, setNoFresh] = useState(false);
  const [, setTick] = useState(0);
  const seq = useRef(0);
  const heading = () => document.querySelector<HTMLElement>('[data-jn-h]');
  const say = (text: string) => { const n = ++seq.current; setMsg(''); requestAnimationFrame(() => { if (n === seq.current) setMsg(text); }); };
  const refresh = () => setState(readJourney());

  useEffect(() => {
    refresh();
    const on = () => refresh();
    addEventListener('storage', on);
    document.addEventListener(JOURNEY_EVENT, on);
    // AC50: a new journey day while the page is open shows within 1 minute.
    const iv = window.setInterval(() => setTick((x) => x + 1), 60000);
    const vis = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', vis);
    return () => { removeEventListener('storage', on); document.removeEventListener(JOURNEY_EVENT, on); clearInterval(iv); document.removeEventListener('visibilitychange', vis); };
  }, []);
  // AC94 b: a due congratulation shows when this page is shown.
  useEffect(() => {
    if (!state || dlg) return;
    if (congratsDue() && markShown()) { setDlg('congrats'); return; }
    // From the reader's congratulation (AC95, AC40): a new khatma, then the plan dialog.
    if (location.hash === '#new' && !state.blocked && state.kind === 'ok' && state.j.f) {
      history.replaceState(history.state, '', location.pathname);
      doNewKhatma();
    }
  }, [state]);

  const day = today();
  const ok = state && !state.blocked && state.kind === 'ok' ? state.j : null;
  // Today's portion is fixed the first time it is worked out on a journey date (Definitions).
  useEffect(() => {
    if (!ok || !tb || !ok.on || !ok.p || ok.f) return;
    const r = portionFor(ok, tb, day);
    if (r.changed) { const j = { ...ok, t: r.portion }; const w = writeJourney(j); if (w === 'ok') setState({ blocked: false, kind: 'ok', j }); else if (w === 'full') setNote('full'); }
  }, [ok, day]);

  if (!tb) return null;
  if (!state) return <div className="jn-reserve" aria-hidden="true" />;

  // Writes that replace the value (AC70: plan, place, new khatma, switch, clear).
  const save = (j: J): boolean => {
    const w = writeJourney(j);
    if (w === 'ok') { setState({ blocked: false, kind: 'ok', j }); announce(); return true; }
    setNote(w === 'full' ? 'full' : 'blocked');
    return false;
  };
  const fresh = (): J | null => { const r = readJourney(); return !r.blocked && r.kind === 'ok' ? { ...r.j, a: new Uint8Array(r.j.a) } : null; };

  function doStart() {
    const w = startJourney();
    if (w !== 'ok') { setNote(w === 'full' ? 'full' : 'blocked'); return; }
    refresh(); announce();
    say(t(lang, 'journeyStarted'));
    requestAnimationFrame(() => heading()?.focus({ preventScroll: true }));
  }
  function doNewKhatma() {
    const j = fresh(); if (!j || !tb) return;
    startNew(j, tb, today());
    // D-604: no plan dialog after it any more; the page shows the Settings link (the plan carries on as
    // startNew leaves it).
    if (save(j)) say(t(lang, 'newKhatmaDone'));
  }
  function doClear() {
    setDlg(null);
    if (removeJourney()) { refresh(); announce(); say(t(lang, 'clearJourneyDone')); requestAnimationFrame(() => heading()?.focus({ preventScroll: true })); }
    else setNote('blocked');
  }

  const blockedNote = note === 'blocked' || state.blocked ? <p className="msg" data-jn-blocked>{t(lang, 'journeyBlocked')}</p> : null;
  const fullNote = note === 'full' ? <p className="msg" data-jn-full>{t(lang, 'journeyFull')}</p> : null;
  const live = <p className="sr-only" role="status" aria-live="polite" data-jn-status>{msg}</p>;
  // Kit v57 (D-605): one link to the Settings Journey group instead of the page's settings.
  const settingsLink = <p><a className="btn jn-set-link" href={`${settingsPath(lang)}#set-g-journey`} data-jn-settings-link>{t(lang, 'jnSettingsLink')}</a></p>;

  // AC1, AC66: no journey (or storage blocked).
  if (state.blocked || state.kind === 'none') {
    return (
      <div className="jn" data-jn-state={state.blocked ? 'blocked' : 'off'}>
        <p data-jn-intro>{t(lang, 'journeyIntro')}</p>
        <p><button type="button" className="btn primary" data-jn-start onClick={doStart}>{t(lang, 'journeyStart')}</button></p>
        {blockedNote}{fullNote}{live}
      </div>
    );
  }
  // AC68: unreadable: nothing counted, nothing overwritten; only Clear removes it.
  if (state.kind === 'bad') {
    return (
      <div className="jn" data-jn-state="bad">
        <p className="msg" data-jn-unreadable>{t(lang, 'journeyUnreadable')}</p>
        {settingsLink}
        {live}
      </div>
    );
  }

  const j = state.j;
  const pr = progress(tb, j.a);
  const ri = readIn(tb, j.a);
  const W = pagesWeek(j.w, day);
  const target = pr.target >= 0 ? { s: tb.surahOf[pr.target], a: tb.ayahOf[pr.target] } : null;
  const d = j.p ? dayOfPlan(j.p, day) : 0;
  const portion = j.p && j.t && j.t.d === day ? j.t : null;
  const juzRead = ri.juz.slice(1).filter(Boolean).length;
  const status = j.p ? planStatus(j.p, pr.r, d) : null;
  const pageOf = (c: number) => <>{fillNodes(lang, 'pageOfTotal', { c: <N n={c} /> })}<DevNote lang={lang} /></>;
  const portionLine = portion ? (portionDone(tb, j.a, portion) ? t(lang, 'portionDone')
    : portion.f === portion.l ? fillNodes(lang, 'portionOne', { a: <N n={portion.f} /> }) : fillNodes(lang, 'portionRange', { a: <N n={portion.f} />, b: <N n={portion.l} /> })) : null;
  const statusLine = status ? (status.kind === 'ahead' ? plural(lang, 'aheadBy', status.k) : t(lang, status.kind === 'on' ? 'onPlan' : 'planAnyTime')) : null;
  const cont = target && <p><a className="btn primary jn-cont" href={continueHref(lang, target.s, target.a)} data-jn-continue={`${target.s}:${target.a}`}>{fillNodes(lang, 'continueFrom', { c: <N n={pr.c} /> })}</a></p>;

  let main;
  if (j.f) {
    main = (
      <section className="jn-card jn-plan" aria-labelledby="jn-done-h" data-jn-finished>
        <h2 id="jn-done-h">{t(lang, 'khatmaComplete')}</h2>
        <Phrase lang={lang} c={j.c} />
        <p data-jn-count>{fillNodes(lang, 'khatmasCompleted', { n: <N n={j.k} /> })}</p>
        <p data-jn-done-on>{fillNodes(lang, 'completedOn', { date: <DateShown lang={lang} d={j.f} /> })}</p>
        <p><button type="button" className="btn primary" data-jn-new onClick={doNewKhatma}>{t(lang, 'startNewKhatma')}</button></p>
      </section>
    );
  } else if (!j.on) {
    main = <section className="jn-card" data-jn-paused><p>{t(lang, 'journeyPaused')}</p><p>{pageOf(pr.c)}</p><Bar lang={lang} r={pr.r} real /></section>;
  } else if (j.p) {
    main = (
      <section className="jn-card jn-plan" aria-labelledby="jn-plan-h" data-jn-plan>
        <h2 id="jn-plan-h" className="jn-plan-h">{t(lang, 'planMine', { days: plural(lang, 'daysN', j.p.n) })}</h2>
        <p className="jn-sub" data-jn-started>{fillNodes(lang, 'planStarted', { date: <DateShown lang={lang} d={j.p.s} /> })}</p>
        {portionLine && <p className="jn-portion" data-jn-portion>{portionLine}</p>}
        <Bar lang={lang} r={pr.r} real />
        <p data-jn-page>{pageOf(pr.c)}</p>
        <p className="jn-status" data-jn-statusline={status?.kind}>{statusLine}</p>
        {cont}
      </section>
    );
  } else {
    main = (
      <section className="jn-card" data-jn-noplan>
        <p className="jn-plan-h">{t(lang, 'noPlan')}</p>
        <Bar lang={lang} r={pr.r} real />
        <p data-jn-page>{pageOf(pr.c)}</p>
        {cont}
        {settingsLink}
      </section>
    );
  }

  return (
    <div className="jn" data-jn-state={j.f ? 'finished' : !j.on ? 'paused' : j.p ? 'plan' : 'noplan'}>
      {blockedNote}{fullNote}
      {main}
      <div className="jn-tiles">
        <p className="jn-tile" data-jn-week><span className="jn-num"><N n={W} /></span><span>{t(lang, 'statPagesWeek')}</span></p>
        <p className="jn-tile" data-jn-surahs><span className="jn-num"><N n={ri.surahs} /></span><span>{t(lang, 'statSurahs')}</span></p>
      </div>
      <section className="jn-juz" aria-labelledby="jn-juz-h" data-jn-juz>
        <h2 id="jn-juz-h">{t(lang, 'juzHeading')}</h2>
        <p data-jn-juz-summary>{fillNodes(lang, 'juzSummary', { n: <N n={juzRead} /> })}</p>
        <ol className="jn-juz-grid">
          {ri.juz.slice(1).map((on, i) => (
            <li key={i} className={on ? 'jn-cell on' : 'jn-cell'} aria-label={t(lang, on ? 'juzReadIn' : 'juzNotYet', { j: i + 1 })} data-jn-cell={i + 1} data-read={on ? '1' : '0'}>
              <span aria-hidden="true"><bdi dir="ltr">{i + 1}</bdi>{on && <svg className="jn-check" width="10" height="10" viewBox="0 0 12 12" focusable="false"><path d="M2 6.5l2.5 2.5L10 3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>}</span>
            </li>
          ))}
        </ol>
      </section>
      {j.k >= 1 && !j.f && <p data-jn-khatmas>{fillNodes(lang, 'khatmasCompleted', { n: <N n={j.k} /> })}</p>}
      <p className="jn-calm" data-jn-calm>{t(lang, 'calmLine')}</p>
      {/* Kit v57 (D-601, D-605): plan, place, the note and Clear are in Settings (Journey group). */}
      {settingsLink}
      {live}
      {dlg === 'congrats' && <CongratsDialog lang={lang} onClose={() => setDlg(null)} onNew={() => { setTimeout(doNewKhatma, 0); }} />}
    </div>
  );
}

export function ConfirmNew({ lang, onClose, onConfirm }: { lang: Lang; onClose: () => void; onConfirm: () => void }) {
  return (
    <Modal labelId="jn-new-h" onClose={onClose} data="new">
      <h2 id="jn-new-h" tabIndex={-1} data-dlg-h>{t(lang, 'newKhatmaTitle')}</h2>
      <p>{t(lang, 'newKhatmaBody')}</p>
      <p className="jn-actions">
        <button type="button" className="btn danger" data-jn-new-confirm onClick={onConfirm}>{t(lang, 'newKhatmaConfirm')}</button>
        <button type="button" className="btn" data-jn-new-cancel onClick={onClose}>{t(lang, 'cancel')}</button>
      </p>
    </Modal>
  );
}
export function ClearDialog({ lang, onClose, onConfirm }: { lang: Lang; onClose: () => void; onConfirm: () => void }) {
  return (
    <Modal labelId="jn-clear-h" onClose={onClose} data="clear">
      <h2 id="jn-clear-h" tabIndex={-1} data-dlg-h>{t(lang, 'clearJourneyTitle')}</h2>
      <p>{t(lang, 'clearJourneyBody')}</p>
      <p className="jn-actions">
        <button type="button" className="btn danger" data-jn-clear-confirm onClick={onConfirm}>{t(lang, 'clearJourneyConfirm')}</button>
        <button type="button" className="btn" data-jn-clear-cancel onClick={onClose}>{t(lang, 'cancel')}</button>
      </p>
    </Modal>
  );
}

// AC21 to AC26: the plan dialog. P-4: no preset is chosen at first for a reader with no plan.
function PlanDialog({ lang, j, r, c, noFresh, onClose, onSave, onRemove }: { lang: Lang; j: J; r: number; c: number; noFresh: boolean; onClose: () => void; onSave: (n: number, fresh: boolean) => void; onRemove: () => void }) {
  const cur = j.p?.n ?? 0;
  const [choice, setChoice] = useState<number | 'other' | 0>(cur ? ((PRESETS as readonly number[]).includes(cur) ? cur : 'other') : 0);
  const [other, setOther] = useState(cur && !(PRESETS as readonly number[]).includes(cur) ? String(cur) : '');
  const [start, setStart] = useState<'keep' | 'fresh'>('keep');
  const [bad, setBad] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const showStart = r > 0 && !noFresh;
  const n = choice === 'other' ? parseWhole(other) : choice || null;
  const valid = n !== null && n >= 1 && n <= 365;
  const base = showStart && start === 'fresh' ? 0 : r;
  function submit() {
    if (!valid) { setBad(true); return; }
    if (showStart && start === 'fresh') { setConfirm(true); return; }
    onSave(n!, false);
  }
  if (confirm) return <ConfirmNew lang={lang} onClose={() => setConfirm(false)} onConfirm={() => onSave(n!, true)} />;
  return (
    <Modal labelId="jn-plan-dh" onClose={onClose} data="plan">
      <h2 id="jn-plan-dh" tabIndex={-1} data-dlg-h>{t(lang, 'planDialogTitle')}</h2>
      <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <fieldset className="jn-radios">
          <legend>{t(lang, 'planFinishIn')}</legend>
          {PRESETS.map((x) => (
            <label key={x} className="ap-choice set-radio"><input type="radio" name="jn-days" value={x} checked={choice === x} onChange={() => { setChoice(x); setBad(false); }} data-jn-days={x} /> {plural(lang, 'daysN', x)}</label>
          ))}
          <label className="ap-choice set-radio"><input type="radio" name="jn-days" value="other" checked={choice === 'other'} onChange={() => { setChoice('other'); setBad(false); }} data-jn-days="other" /> {t(lang, 'planOther')}</label>
        </fieldset>
        {choice === 'other' && <p className="jn-field">
          <label htmlFor="jn-other">{t(lang, 'planDaysField')}</label>
          <input id="jn-other" inputMode="numeric" autoComplete="off" value={other} onChange={(e) => { setOther(e.currentTarget.value); setBad(false); }}
            aria-invalid={bad || undefined} aria-describedby={bad ? 'jn-other-err' : undefined} data-jn-other />
        </p>}
        {bad && <p className="msg alert" id="jn-other-err" data-jn-days-invalid>{t(lang, 'planDaysInvalid')}</p>}
        {valid && <p data-jn-perday>{fillNodes(lang, 'planPerDay', { p: <N n={dailyAmount({ n: n!, b: base }, 1)} /> })}</p>}
        {showStart && <fieldset className="jn-radios">
          <legend>{t(lang, 'planStartFrom')}</legend>
          <label className="ap-choice set-radio"><input type="radio" name="jn-start" checked={start === 'keep'} onChange={() => setStart('keep')} data-jn-keep /> {t(lang, 'planKeep', { c })}</label>
          <label className="ap-choice set-radio"><input type="radio" name="jn-start" checked={start === 'fresh'} onChange={() => setStart('fresh')} data-jn-fresh /> {t(lang, 'planFresh')}</label>
        </fieldset>}
        <p className="jn-actions">
          <button type="submit" className="btn primary" data-jn-plan-save>{t(lang, 'planSave')}</button>
          <button type="button" className="btn" data-jn-plan-cancel onClick={onClose}>{t(lang, 'cancel')}</button>
          {j.p && <button type="button" className="btn" data-jn-plan-remove onClick={onRemove}>{t(lang, 'planRemove')}</button>}
        </p>
      </form>
    </Modal>
  );
}

// AC42 (D-324 B): "I have read up to page P".
function PlaceDialog({ lang, onClose, onSave }: { lang: Lang; onClose: () => void; onSave: (p: number) => void }) {
  const [v, setV] = useState('');
  const [bad, setBad] = useState(false);
  return (
    <Modal labelId="jn-place-h" onClose={onClose} data="place">
      <h2 id="jn-place-h" tabIndex={-1} data-dlg-h>{t(lang, 'setPlace')}</h2>
      <form onSubmit={(e) => { e.preventDefault(); const p = parseWhole(v); if (p === null || p > PAGES) { setBad(true); return; } onSave(p); }}>
        <p className="jn-field">
          <label htmlFor="jn-place">{t(lang, 'setPlaceField')}</label>
          <input id="jn-place" inputMode="numeric" autoComplete="off" value={v} onChange={(e) => { setV(e.currentTarget.value); setBad(false); }}
            aria-invalid={bad || undefined} aria-describedby={bad ? 'jn-place-help jn-place-err' : 'jn-place-help'} data-jn-place />
        </p>
        <p className="hint" id="jn-place-help">{t(lang, 'setPlaceHelp')}</p>
        {bad && <p className="msg alert" id="jn-place-err" data-jn-place-invalid>{t(lang, 'setPlaceInvalid')}</p>}
        <p className="jn-actions">
          <button type="submit" className="btn primary" data-jn-place-save>{t(lang, 'setPlaceSave')}</button>
          <button type="button" className="btn" data-jn-place-cancel onClick={onClose}>{t(lang, 'cancel')}</button>
        </p>
      </form>
    </Modal>
  );
}

// Kit v57 (D-601, D-602 A): the plan and place part of the Settings Journey group: the plan line with
// Set plan / Change plan and Set my place, using the journey page's own dialogs, checks, messages and
// storage (rifq.journey, the journey event), so Home's card and the journey page follow at once.
// With the journey off, unreadable or storage blocked, both are disabled with the existing message.
export function JourneyPlan({ lang }: { lang: Lang }) {
  const tb = journeyTables();
  const [state, setState] = useState<Loaded | null>(null);
  const [dlg, setDlg] = useState<'' | 'plan' | 'place' | 'fresh-place'>('');
  const [msg, setMsg] = useState('');
  const [note, setNote] = useState('');
  const back = useRef<HTMLButtonElement | null>(null);
  const refresh = () => setState(readJourney());
  useEffect(() => {
    refresh();
    addEventListener('storage', refresh);
    document.addEventListener(JOURNEY_EVENT, refresh);
    return () => { removeEventListener('storage', refresh); document.removeEventListener(JOURNEY_EVENT, refresh); };
  }, []);
  if (!tb || !state) return null;
  const say = (x: string) => { setMsg(''); requestAnimationFrame(() => setMsg(x)); };
  const j = !state.blocked && state.kind === 'ok' ? state.j : null;
  const usable = !!j && j.on && !j.f;
  const why = state.blocked ? t(lang, 'journeyBlocked') : state.kind === 'bad' ? t(lang, 'journeyUnreadable') : j && !j.on ? t(lang, 'journeyPaused') : '';
  const fresh = (): J | null => { const r = readJourney(); return !r.blocked && r.kind === 'ok' ? { ...r.j, a: new Uint8Array(r.j.a) } : null; };
  const close = () => { setDlg(''); requestAnimationFrame(() => back.current?.focus({ preventScroll: true })); };
  const save = (x: J): boolean => { const w = writeJourney(x); if (w === 'ok') { refresh(); announce(); return true; } setNote(t(lang, w === 'full' ? 'journeyFull' : 'journeyBlocked')); return false; };
  const pr = j ? progress(tb, j.a) : null;
  return (
    <div className="set-journey-plan" data-set-journey-plan>
      <p data-set-plan-line>{j?.p ? t(lang, 'planMine', { days: plural(lang, 'daysN', j.p.n) }) : t(lang, 'noPlan')}</p>
      <p className="set-row-btns">
        <button type="button" className="btn" data-set-plan disabled={!usable} aria-describedby={why ? 'set-jn-why' : undefined}
          onClick={(e) => { back.current = e.currentTarget; setDlg('plan'); }}>{t(lang, j?.p ? 'changePlan' : 'setPlan')}</button>
        <button type="button" className="btn" data-set-place disabled={!usable} aria-describedby={why ? 'set-jn-why' : undefined}
          onClick={(e) => { back.current = e.currentTarget; setDlg('place'); }}>{t(lang, 'setPlace')}</button>
      </p>
      {why && <p className="hint" id="set-jn-why" data-set-jn-why>{why}</p>}
      {note && <p className="msg" data-set-jn-note>{note}</p>}
      <p className="sr-only" role="status" aria-live="polite" data-set-jn-status>{msg}</p>
      {dlg === 'plan' && j && pr && <PlanDialog lang={lang} j={j} r={pr.r} c={pr.c} noFresh={false} onClose={close}
        onSave={(n, freshK) => {
          const x = fresh(); if (!x) return;
          if (freshK) startNew(x, tb, today());
          savePlan(x, tb, n, today());
          if (save(x)) { close(); say(t(lang, 'planSaved')); }
        }}
        onRemove={() => { const x = fresh(); if (!x) return; x.p = null; x.t = null; if (save(x)) { close(); say(t(lang, 'planRemovedDone')); } }} />}
      {dlg === 'place' && <PlaceDialog lang={lang} onClose={close}
        onSave={(P) => {
          if (P === 0) { setDlg('fresh-place'); return; }
          const x = fresh(); if (!x) return;
          setPlace(x, tb, P, today());
          if (save(x)) { close(); const c = progress(tb, x.a).c; if (c) say(t(lang, 'setPlaceDone', { c })); }
        }} />}
      {dlg === 'fresh-place' && <ConfirmNew lang={lang} onClose={close} onConfirm={() => {
        const x = fresh(); if (!x) return;
        startNew(x, tb, today());
        if (save(x)) { close(); say(t(lang, 'setPlaceDone', { c: 1 })); }
      }} />}
    </div>
  );
}
