// RQ-011 v1.1 (D-343 A, kit v45): the journey's parts of the Settings screen, in builds with the
// journey only (AC6).
// - DatesPart (AC100 to AC106, P-18, P-19): "Dates", after Appearance: Gregorian, Hijri, or Hijri and
//   Gregorian (default), and, for Hijri or both, the Hijri adjustment -1, 0, +1 (the one D-310 value).
//   Stored in rifq.settings on this device only; applies at once.
// - JourneyData (AC3, AC62, P-9): in "Data on this device": the recording switch and Clear journey
//   data with its confirm step.
import { useEffect, useRef, useState } from 'react';
import { t, type Lang } from '../../core/strings.ts';
import { hijriAvailable, readDateSettings, type Cal, type HijriAdj } from '../../core/journey-dates.ts';
import { writeDateFields } from './Settings.tsx';
import { announce, JOURNEY_EVENT, readJourney, removeJourney, startJourney, writeJourney, type Loaded } from '../client/journey.ts';
import { ClearDialog } from './Journey.tsx';

export function DatesPart({ lang }: { lang: Lang }) {
  const [cal, setCal] = useState<Cal>('b');
  const [adj, setAdj] = useState<HijriAdj>(0);
  const [hasH, setHasH] = useState(true);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    try { const v = readDateSettings(JSON.parse(localStorage.getItem('rifq.settings') ?? '{}')); setCal(v.cal); setAdj(v.adj); } catch { /* defaults */ }
    setHasH(hijriAvailable());
  }, []);
  const store = (c: Cal, a: HijriAdj) => {
    setCal(c); setAdj(a);
    if (!writeDateFields(c, a)) { setMsg(''); requestAnimationFrame(() => setMsg(t(lang, 'settingsNotRemembered'))); }
    announce();
  };
  const opts: [Cal, 'calGregorian' | 'calHijri' | 'calBoth'][] = [['g', 'calGregorian'], ['h', 'calHijri'], ['b', 'calBoth']];
  return (
    <section className="set-sec" aria-labelledby="set-dates-h" data-set-dates>
      <h3 id="set-dates-h">{t(lang, 'dateCalendar')}</h3>
      <div className="set-choices set-radios" role="radiogroup" aria-labelledby="set-dates-h" aria-describedby="set-dates-help">
        {opts.map(([c, k]) => (
          <label key={c} className="ap-choice set-radio"><input type="radio" name="set-cal" value={c} checked={cal === c} onChange={() => store(c, adj)} data-set-cal={c}
            aria-describedby={!hasH && c !== 'g' ? 'set-hijri-na' : undefined} /> {t(lang, k)}</label>
        ))}
      </div>
      <p className="hint" id="set-dates-help">{t(lang, 'dateCalendarHelp')}</p>
      {!hasH && <p className="hint" id="set-hijri-na" data-set-hijri-na>{t(lang, 'hijriUnavailable')}</p>}
      {hasH && cal !== 'g' && <>
        <h3 id="set-hadj-h" className="set-h3">{t(lang, 'hijriAdjust')}</h3>
        <div className="set-choices set-radios" role="radiogroup" aria-labelledby="set-hadj-h" aria-describedby="set-hadj-help" data-set-hadj>
          {([[-1, 'hijriMinus'], [0, 'hijriNone'], [1, 'hijriPlus']] as const).map(([a, k]) => (
            <label key={a} className="ap-choice set-radio"><input type="radio" name="set-hadj" value={a} checked={adj === a} onChange={() => store(cal, a)} data-set-hadj-opt={a} /> {t(lang, k)}</label>
          ))}
        </div>
        <p className="hint" id="set-hadj-help">{t(lang, 'hijriAdjustHelp')}</p>
      </>}
      <p className="msg alert" role="status" aria-live="polite" data-set-dates-status>{msg}</p>
    </section>
  );
}

// Kit v57 (D-602 A): `part` splits it in the Settings Journey group: the switch first, Clear last.
// Kit v57.1 (J45-06): after Clear the focus goes to the switch, which is in the other part.
export function JourneyData({ lang, part = 'all' }: { lang: Lang; part?: 'all' | 'switch' | 'clear' }) {
  const [st, setSt] = useState<Loaded | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [msg, setMsg] = useState('');
  const [note, setNote] = useState('');
  const sw = useRef<HTMLButtonElement>(null);
  const clr = useRef<HTMLButtonElement>(null);
  const refresh = () => setSt(readJourney());
  useEffect(() => {
    refresh();
    addEventListener('storage', refresh);
    document.addEventListener(JOURNEY_EVENT, refresh);
    return () => { removeEventListener('storage', refresh); document.removeEventListener(JOURNEY_EVENT, refresh); };
  }, []);
  const say = (x: string) => { setMsg(''); requestAnimationFrame(() => setMsg(x)); };
  if (!st) return null;
  const j = !st.blocked && st.kind === 'ok' ? st.j : null;
  const on = !!j?.on;
  function toggle() {
    if (st!.blocked) { setNote(t(lang, 'journeyBlocked')); return; }
    if (!j) {
      if (st!.kind === 'bad') return; // AC68: only Clear removes it
      const w = startJourney();
      if (w !== 'ok') { setNote(t(lang, w === 'full' ? 'journeyFull' : 'journeyBlocked')); return; }
      say(t(lang, 'journeyStarted'));
    } else {
      const w = writeJourney({ ...j, on: !j.on });
      if (w !== 'ok') { setNote(t(lang, w === 'full' ? 'journeyFull' : 'journeyBlocked')); return; }
    }
    refresh(); announce();
  }
  const hasData = !st.blocked && st.kind !== 'none';
  return (
    <div className="set-journey" data-set-journey>
      {part !== 'clear' && <><button ref={sw} type="button" role="switch" className="switch" aria-checked={on} data-journey-switch onClick={toggle} disabled={!st.blocked && st.kind === 'bad'}>
        <span className="switch-label">{t(lang, 'journeySwitch')}</span>
        <span className="switch-track" aria-hidden="true"><span className="switch-thumb" /></span>
      </button>
      {j && !j.on && <p className="hint" data-set-journey-paused>{t(lang, 'journeyPaused')}</p>}
      {!st.blocked && st.kind === 'bad' && <p className="msg" data-set-journey-bad>{t(lang, 'journeyUnreadable')}</p>}
      {note && <p className="msg" data-set-journey-note>{note}</p>}</>}
      {part !== 'switch' && hasData && <p><button ref={clr} type="button" className="btn" data-set-clear-journey onClick={() => setConfirm(true)}>{t(lang, 'clearJourney')}</button></p>}
      {confirm && <ClearDialog lang={lang} onClose={() => setConfirm(false)} onConfirm={() => {
        setConfirm(false);
        if (removeJourney()) { refresh(); announce(); say(t(lang, 'clearJourneyDone')); requestAnimationFrame(() => (sw.current ?? document.querySelector<HTMLElement>('[data-journey-switch]'))?.focus({ preventScroll: true })); }
        else setNote(t(lang, 'journeyBlocked'));
      }} />}
      <p className="sr-only" role="status" aria-live="polite" data-set-journey-status>{msg}</p>
    </div>
  );
}
