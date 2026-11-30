// RQ-013 v1.0 (kit v47): the prayer settings page's island (artboard 15, AC3 to AC17, AC20, AC24,
// AC48, AC49, AC55, AC62, AC63, AC80; builder brief 3.3). City search (the list loads on the first
// search only), "use my location" (asked only on a tap, rounded at once to 2 decimals, D-375 A), the
// method, Asr, the Ramadan switch, the time format, the Hijri adjustment (the one RQ-011 value), and
// Clear. Everything is kept in this browser only; nothing about the place is sent anywhere (AC57).
import { useEffect, useRef, useState } from 'react';
import { t, type Key, type Lang } from '../../core/strings.ts';
import {
  cityPlace, deviceOffset, deviceZone, METHOD_KEY, METHODS, nearestCity, newSettings, round2, searchCities, umalquraAvailable, zoneOffset,
  type City, type Method, type Place, type PrayerSettings,
} from '../../core/prayer.ts';
import { readDateSettings, type HijriAdj } from '../../core/journey-dates.ts';
import { writeDateFields } from './Settings.tsx';
import { announce as announceJourney } from '../client/journey.ts';
import { announcePrayer, loadCities, removePrayer, writePrayer } from '../client/prayer.ts';
import { Modal } from './JourneyParts.tsx';
import { placeName, usePrayer } from './PrayerCard.tsx';
// The Arabic comma and a space, joining parts of a name or label (punctuation only, not a string;
// written as a code point because only strings.ts may hold Arabic-script characters).
const LIST_SEP_AR = String.fromCodePoint(0x60c) + ' ';

const searchIcon = <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M20 20l-3.5-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>;
const locIcon = <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>;
const checkIcon = <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;

function country(lang: Lang, cc: string): string {
  try { return new Intl.DisplayNames([lang === 'ar' ? 'ar' : 'en'], { type: 'region' }).of(cc) ?? cc; } catch { return cc; }
}
const cityName = (lang: Lang, c: City) => (lang === 'ar' && c[2] ? c[2] : c[1]);
// P-10: hidden when the API is missing or the policy blocks it.
function locationAllowed(): boolean {
  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) return false;
  try { const fp = (document as unknown as { featurePolicy?: { allowsFeature(f: string): boolean } }).featurePolicy; if (fp && !fp.allowsFeature('geolocation')) return false; } catch { /* unknown: shown */ }
  return true;
}

export default function PrayerSettings({ lang }: { lang: Lang }) {
  const st = usePrayer();
  const [q, setQ] = useState('');
  const [list, setList] = useState<readonly City[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [results, setResults] = useState<City[]>([]);
  const [count, setCount] = useState('');
  const [say, setSay] = useState('');
  const [locMsg, setLocMsg] = useState<'' | 'locDenied' | 'locUnavailable'>('');
  const [note, setNote] = useState('');
  const [hadj, setHadj] = useState<HijriAdj>(0);
  const [cal, setCal] = useState<'g' | 'h' | 'b'>('b');
  const [clear, setClear] = useState(false);
  const [locOk, setLocOk] = useState(false);
  const chosen = useRef<HTMLParagraphElement>(null);
  const [focusChosen, setFocusChosen] = useState(0);
  useEffect(() => { if (focusChosen) chosen.current?.focus({ preventScroll: true }); }, [focusChosen]);
  const pause = useRef(0);
  useEffect(() => {
    setLocOk(locationAllowed());
    try { const v = readDateSettings(JSON.parse(localStorage.getItem('rifq.settings') ?? '{}')); setHadj(v.adj); setCal(v.cal); } catch { /* defaults */ }
    const onSt = () => { try { const v = readDateSettings(JSON.parse(localStorage.getItem('rifq.settings') ?? '{}')); setHadj(v.adj); setCal(v.cal); } catch { /* defaults */ } };
    addEventListener('storage', onSt);
    return () => removeEventListener('storage', onSt);
  }, []);
  const announce = (x: string) => { setSay(''); requestAnimationFrame(() => setSay(x)); };
  if (!st) return <div className="pry-reserve" aria-hidden="true" />;
  const s = st.s;

  function store(next: PrayerSettings, msg?: string) {
    const ok = writePrayer(next);
    setNote(ok ? '' : t(lang, 'settingsNotRemembered')); // AC63
    announceJourney(); // AC54: the journey's day uses the new Fajr from now on
    if (msg) announce(msg);
  }
  async function ensureList(): Promise<readonly City[] | null> {
    if (list) return list;
    try { const l = await loadCities(); setList(l); setFailed(false); return l; } catch { setFailed(true); return null; } // AC7
  }
  async function onType(v: string) {
    setQ(v);
    clearTimeout(pause.current);
    const l = await ensureList();
    const r = l ? searchCities(l, v) : [];
    setResults(r);
    setCount('');
    // AC5: the number of results is announced once typing pauses.
    pause.current = window.setTimeout(() => { if ([...v.trim()].length >= 2 && l) setCount(r.length ? t(lang, 'cityResults', { n: r.length }) : t(lang, 'cityNone')); }, 600);
  }
  function choose(c: City) {
    const p = cityPlace(c);
    store(newSettings(p, s), t(lang, 'placeSaved', { place: placeName(lang, p) }));
    setQ(''); setResults([]); setCount('');
    setFocusChosen((x) => x + 1); // AC6: focus on the chosen row (after it is drawn)
  }
  function useLocation() { // AC8 to AC10
    setLocMsg('');
    try {
      navigator.geolocation.getCurrentPosition(async (pos) => {
        // AC9: rounded at once; only the rounded values are kept; accuracy, altitude, speed and the
        // timestamp are not read.
        const lat = round2(pos.coords.latitude), lon = round2(pos.coords.longitude);
        const tz = deviceZone() ?? 'UTC';
        const l = await ensureList();
        const near = l ? nearestCity(l, lat, lon) : null;
        const p: Place = { k: 'l', lat, lon, tz, ...(near ? { near: { id: near[0], n: near[1], ...(near[2] ? { na: near[2] } : {}) } } : {}) };
        store(newSettings(p, s), t(lang, 'placeSaved', { place: placeName(lang, p) }));
        setFocusChosen((x) => x + 1);
      }, (e) => setLocMsg(e && e.code === 1 ? 'locDenied' : 'locUnavailable'), { enableHighAccuracy: false, timeout: 20000, maximumAge: 600000 });
    } catch { setLocMsg('locUnavailable'); }
  }
  const radios = (name: string, label: string, opts: [string, Key][], cur: string, on: (v: string) => void, data: string) => (
    <fieldset className="pry-fs" data-pr-group={data}>
      <legend>{label}</legend>
      <div className="set-choices set-radios pry-gap8">
        {opts.map(([v, k]) => <label key={v} className="ap-choice set-radio"><input type="radio" name={name} value={v} checked={cur === v} onChange={() => on(v)} data-pr-opt={`${data}:${v}`} /> {t(lang, k)}</label>)}
      </div>
    </fieldset>
  );
  const hijriShown = (s?.m ?? 'UmmAlQura') === 'UmmAlQura' || cal !== 'g'; // AC49, P-14
  const moved = s?.p.k === 'l' && zoneOffset(s.p.tz, new Date()) !== deviceOffset(new Date());
  const dupes = (c: City) => results.filter((x) => x[1] === c[1] && x[3] === c[3]).length > 1;

  if (st.bad) { // AC62
    return (
      <div className="pry-settings" data-pr-settings="bad">
        <p className="msg alert" data-pr-unreadable>{t(lang, 'prayerUnreadable')}</p>
        <p><button type="button" className="btn" data-pr-clear onClick={() => setClear(true)}>{t(lang, 'clearPrayer')}</button></p>
        {clear && <ClearPrayer lang={lang} onClose={() => setClear(false)} onDone={(ok) => { setClear(false); if (ok) announce(t(lang, 'clearPrayerDone')); }} />}
        <p className="sr-only" role="status" aria-live="polite" data-pr-status>{say}</p>
      </div>
    );
  }
  return (
    <div className="pry-settings" data-pr-settings={s ? 'set' : 'none'}>
      {st.blocked && <p className="msg alert" data-pr-blocked>{t(lang, 'prayerBlocked')}</p>}
      <section className="set-sec" aria-labelledby="pr-city-l" data-pr-city>
        <label id="pr-city-l" className="pry-label" htmlFor="pr-q">{t(lang, 'cityLabel')}</label>
        <div className="goto-field pry-field">{searchIcon}<input id="pr-q" type="search" autoComplete="off" enterKeyHint="search" value={q} data-pr-q
          onChange={(e) => void onType(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }} /></div>
        {failed && <p className="msg alert" data-pr-list-failed>{t(lang, 'cityListFailed')} <button type="button" className="btn" data-pr-retry onClick={() => { setFailed(false); void onType(q); }}>{t(lang, 'retry')}</button></p>}
        {results.length > 0 && <ul className="pry-results" data-pr-results>
          {results.map((c) => <li key={c[0]}><button type="button" className="pry-res" data-pr-result={c[0]} onClick={() => choose(c)}>
            <span>{cityName(lang, c)}{dupes(c) && c[4] ? `, ${c[4]}` : ''}{lang === 'ar' ? LIST_SEP_AR : ', '}{country(lang, c[3])}</span></button></li>)}
        </ul>}
        {/* Kit v47.1 (QA v47 FIND-EH, AC5): the result count is for screen readers; "no city" is also
            shown on screen (the same element, so it is announced once). */}
        <p className={count && count === t(lang, 'cityNone') ? 'msg' : 'sr-only'} role="status" aria-live="polite" data-pr-count>{count}</p>
        {q === '' && s && <p ref={chosen} tabIndex={-1} className="pry-res pry-chosen" aria-current="true" data-pr-chosen={s.p.k}>{checkIcon}<span>{placeName(lang, s.p)}{s.p.k === 'c' ? `${lang === 'ar' ? LIST_SEP_AR : ', '}${country(lang, s.p.cc)}` : ''}</span></p>}
        {locOk && <p><button type="button" className="btn pry-loc" data-pr-use-location onClick={useLocation}>{locIcon}<span>{t(lang, s?.p.k === 'l' ? 'updateLocation' : 'useLocation')}</span></button></p>}
        {locMsg && <p className="msg" role="status" data-pr-loc-msg={locMsg}>{t(lang, locMsg)}</p>}
        {moved && <p className="msg" data-pr-moved>{t(lang, 'tzMoved')}</p>}
        <p className="hint" data-pr-loc-note>{t(lang, 'locationNote')}</p>
      </section>
      {s && <section className="set-sec" aria-labelledby="pr-calc-h" data-pr-calc>
        <h2 id="pr-calc-h" className="sr-only">{t(lang, 'methodLabel')}</h2>
        <label className="pry-label" htmlFor="pr-method">{t(lang, 'methodLabel')}</label>
        <select id="pr-method" className="pry-select" value={s.m} aria-describedby="pr-method-help" data-pr-method onChange={(e) => store({ ...s, m: e.currentTarget.value as Method })}>
          {METHODS.map((m, i) => <option key={m} value={m}>{i === 0 ? t(lang, 'methodDefault', { method: t(lang, METHOD_KEY[m] as Key) }) : t(lang, METHOD_KEY[m] as Key)}</option>)}
        </select>
        <p className="hint" id="pr-method-help">{t(lang, 'methodHelp')}</p>
        {s.p.lat > 48 && <p className="msg" data-pr-highlat>{t(lang, 'highLatLine')}</p>}
        {radios('pr-asr', t(lang, 'asrLabel'), [['s', 'asrStandard'], ['h', 'asrHanafi']], s.h ? 'h' : 's', (v) => store({ ...s, h: v === 'h' }), 'asr')}
        {s.m === 'UmmAlQura' && <div className="pry-ram-sw">
          <button type="button" role="switch" className="switch" aria-checked={s.r} aria-describedby={umalquraAvailable() ? undefined : 'pr-ram-unknown'} data-pr-ramadan-switch onClick={() => store({ ...s, r: !s.r })}>
            <span className="switch-label">{t(lang, 'ramadanIsha')}</span>
            <span className="switch-track" aria-hidden="true"><span className="switch-thumb" /></span>
          </button>
          {!umalquraAvailable() && <p className="hint" id="pr-ram-unknown" data-pr-ram-unknown>{t(lang, 'ramadanUnknown')}</p>}
        </div>}
        {radios('pr-fmt', t(lang, 'timeFormat'), [['12', 'time12'], ['24', 'time24']], String(s.f), (v) => store({ ...s, f: v === '24' ? 24 : 12 }), 'fmt')}
      </section>}
      {hijriShown && <section className="set-sec" aria-labelledby="pr-hadj-h" data-pr-hijri>
        <h2 id="pr-hadj-h">{t(lang, 'hijriAdjust')}</h2>
        <div className="set-choices set-radios pry-gap8" role="radiogroup" aria-labelledby="pr-hadj-h" aria-describedby="pr-hadj-help">
          {([[-1, 'hijriMinus'], [0, 'hijriNone'], [1, 'hijriPlus']] as const).map(([a, k]) => (
            <label key={a} className="ap-choice set-radio"><input type="radio" name="pr-hadj" value={a} checked={hadj === a} data-pr-hadj={a}
              onChange={() => { setHadj(a); if (!writeDateFields(cal, a)) setNote(t(lang, 'settingsNotRemembered')); announceJourney(); announcePrayer(); }} /> {t(lang, k)}</label>
          ))}
        </div>
        <p className="hint" id="pr-hadj-help">{t(lang, 'hijriAdjustPrayerHelp')}</p>
      </section>}
      {note && <p className="msg alert" data-pr-note>{note}</p>}
      {s && <p><button type="button" className="btn" data-pr-clear onClick={() => setClear(true)}>{t(lang, 'clearPrayer')}</button></p>}
      {clear && <ClearPrayer lang={lang} onClose={() => setClear(false)} onDone={(ok) => { setClear(false); if (ok) { announce(t(lang, 'clearPrayerDone')); requestAnimationFrame(() => document.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true })); } else setNote(t(lang, 'prayerBlocked')); }} />}
      <p className="sr-only" role="status" aria-live="polite" data-pr-status>{say}</p>
    </div>
  );
}

// AC55: the confirm step; on confirm rifq.prayer is removed (the Hijri adjustment stays).
export function ClearPrayer({ lang, onClose, onDone }: { lang: Lang; onClose: () => void; onDone: (ok: boolean) => void }) {
  return (
    <Modal labelId="pr-clear-h" onClose={onClose} data="prayer-clear">
      <h2 id="pr-clear-h" tabIndex={-1} data-dlg-h>{t(lang, 'clearPrayerTitle')}</h2>
      <p>{t(lang, 'clearPrayerBody')}</p>
      <p className="jn-actions">
        <button type="button" className="btn danger" data-pr-clear-confirm onClick={() => { const ok = removePrayer(); announceJourney(); onDone(ok); }}>{t(lang, 'clearPrayerConfirm')}</button>
        <button type="button" className="btn" data-pr-clear-cancel onClick={onClose}>{t(lang, 'cancel')}</button>
      </p>
    </Modal>
  );
}
