// RQ-008 Settings screen (AC70 to AC78, kit v37). Everything here is kept on this device only and is
// never sent anywhere (rifq.settings, rifq.saves, rifq.recent).
// - Appearance: the light/dark switch (AC71, D-102): one control, role="switch" with aria-checked,
//   visible label night. It applies at once and is stored in rifq.settings as before; the layout's
//   early script still applies the stored theme before paint (AC72).
// - Text size: the 5 sizes of D-065, "Text size: n of 5" (AC70, AC73).
// - Interface language (D-181 C, AC75): Arabic and English; choosing one opens this screen in that
//   language. The reading place is kept by the last reading position (the Read tab).
// - Reciter (audio builds only): today's list and stored choice (RQ-006 AC15, AC16), from RIFQ's own
//   /api/audio/reciters, as the reader page does. Kit v38 (Hamzeh, v37 test): the row shows the
//   chosen reciter's name as Quran Foundation gives it, in the Arabic and the English interface
//   alike. So the list (a POST of {lang} only) is asked for when this screen opens; this screen is
//   where the reciter list lives. The name line keeps its space, so it moves nothing when it fills.
//   D-206 A (2026-11-23, QA v38 FIND-BY): this request when Settings opens is an approved change to
//   RQ-006 AC3; the reader page itself still requests nothing before play or opening the list.
// - Data on this device: clear last reading position (RQ-003 v1.3 behaviour, D-184 A), clear recently
//   read (D-183 A, AC74), and a link to the Saved screen for bookmarks.
// - A link to the privacy page (kit v48.1, D-414 A: the footer's link only, one per page).
// AC76: when a setting cannot be stored it still applies to this page, and settingsNotRemembered says
// it will not be remembered.
// - Tips (kit v40, RQ-008 stage 4, AC85): Show tips again clears "tips seen", so tip 1 shows the next
//   time a reader page opens, and tipsAgainDone says so. With storage blocked nothing can be cleared
//   or remembered, so the tips open here at once instead (AC81: "they can still be opened from
//   Settings").
import { currentView, pagesOn, writeView, type View } from '../client/view.ts';
import { useEffect, useRef, useState } from 'react';
import { clearBookmarks, clearLast, getStorage, load, refExists, type Saves, type StorageLike } from '../../core/store.ts';
import { notesExist } from '../client/notes.ts';
import { clearRecent, loadRecent } from '../../core/recent.ts';
import { savedPath, settingsPath, sourcesPath, t, type Lang } from '../../core/strings.ts';
import { apply, read, SIZES, THEMES, type SettingsValue } from './Settings.tsx';
import { useRecitation } from '../client/use-recitation.ts';
import { creditNode } from '../client/credit.ts';
import { fill } from '../client/fill.ts';
import { onDeviceChange } from '../client/device-events.ts';
import { clearTipsSeen, tipList } from '../../core/tips.ts';
import { TipsDialog } from './Tips.tsx';
import { DatesPart, JourneyData } from './SettingsJourney.tsx';
import { JourneyPlan } from './Journey.tsx';
import { mount as mountBar } from '../client/set-bar.ts';
import { AyahHourSwitch } from './AyahHourSwitch.tsx';
import { JOURNEY_BUILT } from '../client/flags.ts';
import { NotesSettings, PrayerClearData, PrayerPart } from './PrayerPart.tsx';

import DuasSettings from './DuasSettings.tsx';
declare const __RIFQ_DUAS__: boolean | undefined;
// Kit v51: duas parts only in builds with the duas (a define literal: other builds leave them out
// entirely; the duas modules are empty stand-ins there, astro.config.mjs).
const DUAS = typeof __RIFQ_DUAS__ !== 'undefined' && __RIFQ_DUAS__;
// Kit v55.2 (D-527 A): Clear all bookmarks moved here from Saved, unchanged: the done message also says
// what it kept (D-063: the last position, the journey, the tadabbur notes and the saved duas stay).
const journeyKept = () => { if (!JOURNEY_BUILT) return false; try { return localStorage.getItem('rifq.journey') !== null; } catch { return false; } };
const notesKept = () => JOURNEY_BUILT && notesExist();
const duasKept = () => { try { const v = JSON.parse(localStorage.getItem('rifq.duas') ?? 'null'); return Array.isArray(v?.ids) && v.ids.length > 0; } catch { return false; } };
type Props = { lang: Lang; counts: number[]; names: [string, string][]; audio: boolean; tafseer?: boolean; dev: boolean; journey?: boolean; duasPool?: number };

// As the reader page player (AudioPlayer): a name with Latin letters is English, otherwise Arabic.
const nameLang = (n: string) => (/[A-Za-z]/.test(n) ? 'en' : 'ar');

export default function SettingsScreen({ lang, counts, names, audio, tafseer = false, dev, journey = false, duasPool }: Props) {
  const [tipsMsg, setTipsMsg] = useState('');
  const [tipsOpen, setTipsOpen] = useState(false);
  // AC85; AC81 with storage blocked.
  function tipsAgain() {
    if (clearTipsSeen(getStorage(window))) { setTipsMsg(''); requestAnimationFrame(() => setTipsMsg(t(lang, 'tipsAgainDone'))); }
    else setTipsOpen(true);
  }
  const [ready, setReady] = useState(false);
  const [s, setS] = useState<SettingsValue>({ size: 1.5, theme: 'auto' });
  const [setMsg, setSetMsg] = useState('');
  // Kit v43 (RQ-009 AC1, AC4, AC119): the reading view, on the device only; page mode builds only.
  const [view, setViewState] = useState<View>('scroll');
  const [viewMsg, setViewMsg] = useState('');
  useEffect(() => { setViewState(currentView()); }, []);
  // Kit v57 (D-581): the group bar's scroll position marking (client/set-bar.ts).
  useEffect(() => { mountBar(); }, []);
  const chooseView = (v: View) => {
    setViewState(v);
    const okV = writeView(v);
    setViewMsg('');
    if (!okV) requestAnimationFrame(() => setViewMsg(t(lang, 'settingsNotRemembered')));
  };
  const [st, setSt] = useState<StorageLike | null>(null);
  const [ok, setOk] = useState(true);
  const [saves, setSaves] = useState<Saves>({ v: 1, b: [], l: null });
  const [recent, setRecent] = useState<number[]>([]);
  const [confirmLast, setConfirmLast] = useState(false);
  const [confirmRecent, setConfirmRecent] = useState(false);
  const [confirmAll, setConfirmAll] = useState(false);
  const [dataMsg, setDataMsg] = useState('');
  const [focusTo, setFocusTo] = useState<'' | 'last-confirm' | 'last-button' | 'recent-confirm' | 'recent-button' | 'all-confirm' | 'all-button' | 'heading'>('');
  const lastBtn = useRef<HTMLButtonElement>(null);
  const lastConfirmBtn = useRef<HTMLButtonElement>(null);
  const recentBtn = useRef<HTMLButtonElement>(null);
  const recentConfirmBtn = useRef<HTMLButtonElement>(null);
  const allBtn = useRef<HTMLButtonElement>(null);
  const allConfirmBtn = useRef<HTMLButtonElement>(null);
  const dataHeading = useRef<HTMLHeadingElement>(null);

  const refresh = (x: StorageLike | null) => {
    const r = load(x); setOk(r.ok); setSaves(r.saves);
    setRecent(loadRecent(x).list);
  };
  useEffect(() => {
    setS(read());
    const x = getStorage(window);
    setSt(x); refresh(x); setReady(true);
    return onDeviceChange(() => { refresh(x); setS(read()); });
  }, []);
  useEffect(() => {
    if (!focusTo) return;
    const el = { 'last-confirm': lastConfirmBtn, 'last-button': lastBtn, 'recent-confirm': recentConfirmBtn, 'recent-button': recentBtn, 'all-confirm': allConfirmBtn, 'all-button': allBtn, heading: dataHeading }[focusTo].current;
    el?.focus({ preventScroll: true });
    setFocusTo('');
  }, [focusTo]);

  const change = (n: SettingsValue) => {
    const stored = apply(n);
    setS(n);
    // P-16 (proposal): the message shows once and stays for the rest of this page.
    if (!stored) setSetMsg(t(lang, 'settingsNotRemembered'));
  };
  const i = SIZES.indexOf(s.size);

  const name = (n: number) => names[n - 1]?.[lang === 'ar' ? 0 : 1] ?? '';
  const last = saves.l;
  const lastOk = last ? refExists(counts, last) : false;
  useEffect(() => { if (!last) setConfirmLast(false); }, [last]);
  useEffect(() => { if (!recent.length) setConfirmRecent(false); }, [recent.length]);
  useEffect(() => { if (!saves.b.length) setConfirmAll(false); }, [saves.b.length]);

  // RQ-003 v1.3 AC16 to AC20, as on the Saved screen: only the last position is removed.
  function removeLast() {
    const r = clearLast(st);
    setDataMsg(r === 'failed' ? t(lang, 'clearLastFailed') : t(lang, 'clearLastDone'));
    setConfirmLast(false);
    refresh(st);
    setFocusTo(r === 'failed' ? 'last-button' : 'heading');
  }
  // AC74: only recently read is removed; bookmarks, last position and settings stay.
  function removeRecent() {
    const r = clearRecent(st);
    setDataMsg(r === 'failed' ? t(lang, 'clearRecentFailed') : t(lang, 'clearRecentDone'));
    setConfirmRecent(false);
    refresh(st);
    setFocusTo(r === 'failed' ? 'recent-button' : 'heading');
  }

  // D-527 A (was on Saved, RQ-003): all bookmarks are removed; the last position and the rest stay.
  function removeAll() {
    const okC = clearBookmarks(st);
    setDataMsg(okC ? t(lang, 'cleared') + (journeyKept() ? ' ' + t(lang, 'clearedJourneyKept') : '') + (notesKept() ? ' ' + t(lang, 'clearedNotesKept') : '') + (DUAS && duasKept() ? ' ' + t(lang, 'clearedDuasKept') : '') : t(lang, 'saveFailed'));
    setConfirmAll(false);
    refresh(st);
    setFocusTo(okC ? 'heading' : 'all-button');
  }

  const { snap, engine } = useRecitation(dev);
  // D-206 A (RQ-006 AC3 as changed): the list is asked for when Settings opens, once per language
  // per tab, shared with the engine's own request after a language switch (FIND-BV).
  useEffect(() => { if (audio && engine) void engine.loadReciters(lang); }, [audio, engine, lang]);
  const list = snap.lists[lang] ?? null;
  // The name in this interface language once its list is in; until then, as the reader page does,
  // the name from the list of the other language, if that one is already in this tab.
  const reciter = (list ?? snap.lists.ar ?? snap.lists.en)?.find((r) => r.id === snap.rid) ?? null;
  const recMsg = snap.msg && (snap.msg.key === 'audioNotRemembered' || snap.msg.key === 'audioReciterGone') ? t(lang, snap.msg.key, snap.msg.vars) : '';

  return (
    <div className="settings-screen" data-settings-screen>
      {/* Kit v54 (D-476 A, mockup P5): five groups, with a line of links to them at the top. */}
      {/* Kit v57 (D-581, D-596 to D-598): framed links, sticky under the header, the group in view marked
          with aria-current (client/set-bar.ts); D-602 A adds the Journey group in journey builds. */}
      <nav className="set-jump" aria-label={t(lang, 'tabSettings')} data-set-jump>
        <a href="#set-g-reading" aria-current="true">{t(lang, 'groupReading')}</a>
        <a href="#set-g-appearance">{t(lang, 'appearance')}</a>
        {JOURNEY_BUILT && journey && <a href="#set-g-journey">{t(lang, 'journeyTitle')}</a>}
        {JOURNEY_BUILT && journey && <a href="#set-prayer-h">{t(lang, 'prayerTimesTitle')}</a>}
        <a href="#set-g-data">{t(lang, 'groupData')}</a>
        <a href="#set-g-sources">{t(lang, 'sourcesTitle')}</a>
      </nav>
      <h2 className="set-group-h" id="set-g-reading" tabIndex={-1}>{t(lang, 'groupReading')}</h2>
      <section className="set-sec" aria-labelledby="set-size-h">
        <h3 id="set-size-h">{t(lang, 'textSize')}</h3>
        <div className="set-size" role="group" aria-labelledby="set-size-h">
          <button type="button" className="btn" data-set-smaller aria-label={t(lang, 'smaller')} disabled={!ready || i <= 0} onClick={() => change({ ...s, size: SIZES[Math.max(0, i - 1)] })}><bdi dir="ltr">A-</bdi></button>
          <span className="size-label" data-set-size-label>{t(lang, 'fontSize', { n: i + 1, m: SIZES.length })}</span>
          <button type="button" className="btn" data-set-larger aria-label={t(lang, 'larger')} disabled={!ready || i >= SIZES.length - 1} onClick={() => change({ ...s, size: SIZES[Math.min(SIZES.length - 1, i + 1)] })}><bdi dir="ltr">A+</bdi></button>
        </div>
        <p className="msg alert" role="status" aria-live="polite" data-settings-status>{setMsg}</p>
      </section>
      {pagesOn() && (
        <section className="set-sec" aria-labelledby="set-view-h" data-set-view>
          <h3 id="set-view-h">{t(lang, 'readingView')}</h3>
          <div className="set-choices set-radios" role="radiogroup" aria-labelledby="set-view-h" aria-describedby="set-view-help">
            {(['scroll', 'pages'] as const).map((v) => (
              <label key={v} className="ap-choice set-radio"><input type="radio" name="set-view" value={v} checked={view === v} onChange={() => chooseView(v)} data-set-view-opt={v} /> {t(lang, v === 'scroll' ? 'viewScroll' : 'viewPages')}</label>
            ))}
          </div>
          <p className="hint" id="set-view-help" data-set-view-help>{t(lang, 'readingViewHelp')}</p>
          <p className="msg alert" role="status" aria-live="polite" data-set-view-status>{viewMsg}</p>
        </section>
      )}
      <AyahHourSwitch lang={lang} />
      {audio && (
        <section className="set-sec" aria-labelledby="set-reciter-h" data-set-reciter>
          <h3 id="set-reciter-h" tabIndex={-1}>{t(lang, 'audioReciter')}</h3>
          <p className="set-reciter-now" data-set-reciter-now>{reciter ? fill(lang, 'reciterChip', { name: <bdi lang={nameLang(reciter.name)} data-set-reciter-name>{reciter.name}</bdi> }) : null}</p>
          <details className="ap-more" data-set-reciter-more onToggle={(e) => { if ((e.currentTarget as HTMLDetailsElement).open) void engine?.loadReciters(lang); }}>
            <summary className="ap-summary">
              <span>{t(lang, 'audioMoreLabel')}</span>
            </summary>
            {list && (
              <fieldset className="ap-reciters" data-set-reciters>
                <legend>{t(lang, 'audioReciter')}</legend>
                {list.map((r) => (
                  <label key={r.id} className="ap-choice"><input type="radio" name="set-reciter" value={r.id} checked={r.id === snap.rid} onChange={() => engine?.chooseReciter(r.id)} data-set-reciter-id={r.id} /> <bdi lang={nameLang(r.name)}>{r.name}</bdi></label>
                ))}
              </fieldset>
            )}
          </details>
          {/* Kit v41 (D-254): the credit names the reciter and Quran Foundation. */}
          <p className="ap-credit" data-set-credit data-credit-named={reciter ? '1' : '0'}>{creditNode(lang, reciter?.name)}</p>
          <p className="msg alert" role="status" aria-live="polite" data-set-reciter-status>{recMsg}</p>
        </section>
      )}
      <h2 className="set-group-h" id="set-g-appearance" tabIndex={-1}>{t(lang, 'appearance')}</h2>
      <section className="set-sec" aria-labelledby="set-appearance-h" data-set-theme-sec>
        {/* Kit v54 (D-475 A): the colours, three choices; automatic (the default) follows the phone. */}
        <h3 id="set-appearance-h">{t(lang, 'themeLabel')}</h3>
        <div className="set-choices set-radios" role="radiogroup" aria-labelledby="set-appearance-h" aria-describedby="set-theme-help">
          {THEMES.map((v) => (
            <label key={v} className="ap-choice set-radio"><input type="radio" name="set-theme" value={v} checked={ready && s.theme === v} disabled={!ready} onChange={() => change({ ...s, theme: v })} data-set-theme={v} /> {t(lang, v === 'auto' ? 'themeAuto' : v === 'light' ? 'themeLight' : 'themeDark')}</label>
          ))}
        </div>
        <p className="hint" id="set-theme-help">{t(lang, 'themeAutoHelp')}</p>
      </section>
      <section className="set-sec" aria-labelledby="set-lang-h">
        <h3 id="set-lang-h">{t(lang, 'interfaceLanguage')}</h3>
        <ul className="set-choices" data-set-lang>
          {(['ar', 'en'] as const).map((l) => (
            <li key={l}>
              <a href={settingsPath(l)} hrefLang={l} data-set-lang-link={l} aria-current={l === lang ? 'true' : undefined}>
                <span className="set-check" aria-hidden="true">{l === lang ? '✓' : ''}</span>
                {t(lang, l === 'ar' ? 'langArabic' : 'langEnglish')}
              </a>
            </li>
          ))}
        </ul>
      </section>
      {/* Kit v57 (D-602 A): the Journey group, after Appearance and before Prayer times: the switch,
          the plan, the place, the dates, how progress is counted, and Clear journey. */}
      {JOURNEY_BUILT && journey && <>
        <h2 className="set-group-h" id="set-g-journey" tabIndex={-1}>{t(lang, 'journeyTitle')}</h2>
        <section className="set-sec" aria-labelledby="set-g-journey" data-set-journey-group>
          <JourneyData lang={lang} part="switch" />
          <JourneyPlan lang={lang} />
        </section>
        <DatesPart lang={lang} />
        <section className="set-sec" data-set-journey-how>
          <details className="jn-how" data-jn-how>
            <summary>{t(lang, 'howCountedTitle')}</summary>
            <p>{t(lang, 'howCountedBody')}</p>
          </details>
          <JourneyData lang={lang} part="clear" />
        </section>
      </>}
      {/* Kit v47 (RQ-013 AC39, P-12): Prayer times, after Dates (journey builds only). */}
      {JOURNEY_BUILT && journey && <PrayerPart lang={lang} />}
      <h2 className="set-group-h" id="set-g-data" tabIndex={-1}>{t(lang, 'groupData')}</h2>
      {/* RQ-008's table has no "Tips" heading string, so this part has the button only. */}
      <section className="set-sec" data-set-tips>
        <p><button type="button" className="btn" data-set-tips-again disabled={!ready} onClick={tipsAgain}>{t(lang, 'tipsAgain')}</button></p>
        <p role="status" aria-live="polite" className="msg" data-set-tips-status>{tipsMsg}</p>
        {tipsOpen && <TipsDialog lang={lang} ids={tipList(audio, tafseer)} onEnd={() => setTipsOpen(false)} />}
      </section>
      <section className="set-sec" aria-labelledby="set-data-h" data-set-data>
        <h3 id="set-data-h" ref={dataHeading} tabIndex={-1}>{t(lang, 'deviceData')}</h3>
        {/* D-478 A: the privacy sentence once on this page, where the data is managed. */}
        <p className="hint" data-set-privacy>{t(lang, 'bookmarksNote')}</p>
        {/* RQ-011 AC3, AC62 (kit v45): the journey switch and Clear journey data. */}
        {/* Kit v47 (RQ-012 AC42; RQ-013 AC55, AC78): notes, then Clear prayer times data. */}
        {JOURNEY_BUILT && journey && <NotesSettings lang={lang} counts={counts} />}
        {JOURNEY_BUILT && journey && <PrayerClearData lang={lang} />}
        {ready && !ok && <p className="msg alert" data-storage-blocked>{t(lang, 'storageBlocked')}</p>}
        {ready && ok && last && (!confirmLast
          ? <p><button type="button" className="btn" data-set-clear-last ref={lastBtn}
              aria-label={lastOk ? t(lang, 'clearLastName', { name: name(last[0]), a: last[1] }) : undefined}
              onClick={() => { setConfirmLast(true); setFocusTo('last-confirm'); }}>{t(lang, 'clearLast')}</button></p>
          : <div className="confirm-step" data-set-clear-last-step>
              <p className="hint" data-set-clear-last-note>{t(lang, 'clearLastNote')}</p>
              <p className="confirm">
                <button type="button" className="btn danger" data-set-clear-last-confirm ref={lastConfirmBtn} onClick={removeLast}>{t(lang, 'clearLastConfirm')}</button>
                <button type="button" className="btn" data-set-clear-last-cancel onClick={() => { setConfirmLast(false); setFocusTo('last-button'); }}>{t(lang, 'cancel')}</button>
              </p>
            </div>)}
        {ready && ok && recent.length > 0 && (!confirmRecent
          ? <p><button type="button" className="btn" data-set-clear-recent ref={recentBtn}
              onClick={() => { setConfirmRecent(true); setFocusTo('recent-confirm'); }}>{t(lang, 'clearRecent')}</button></p>
          : <div className="confirm-step" data-set-clear-recent-step>
              <p className="confirm">
                <button type="button" className="btn danger" data-set-clear-recent-confirm ref={recentConfirmBtn} onClick={removeRecent}>{t(lang, 'clearRecentConfirm')}</button>
                <button type="button" className="btn" data-set-clear-recent-cancel onClick={() => { setConfirmRecent(false); setFocusTo('recent-button'); }}>{t(lang, 'cancel')}</button>
              </p>
            </div>)}
        {ready && ok && saves.b.length > 0 && (!confirmAll
          ? <p><button type="button" className="btn" data-set-clear-all ref={allBtn}
              onClick={() => { setConfirmAll(true); setFocusTo('all-confirm'); }}>{t(lang, 'clearAll')}</button></p>
          : <div className="confirm-step" data-set-clear-all-step>
              <p className="confirm">
                <button type="button" className="btn danger" data-set-clear-all-confirm ref={allConfirmBtn} onClick={removeAll}>{t(lang, 'clearConfirm')}</button>
                <button type="button" className="btn" data-set-clear-all-cancel onClick={() => { setConfirmAll(false); setFocusTo('all-button'); }}>{t(lang, 'cancel')}</button>
              </p>
            </div>)}
        <p><a className="set-link" href={savedPath(lang)} data-set-saved-link>{t(lang, 'bookmarks')}</a></p>
        <p role="status" aria-live="polite" className="msg" data-set-data-status>{dataMsg}</p>
      </section>
      {/* Kit v51 (RQ-014 AC42, AC57): the dua of the day switch, the saved count and Clear. */}
      {DUAS && duasPool !== undefined && <DuasSettings lang={lang} pool={duasPool} />}
      <h2 className="set-group-h" id="set-g-sources" tabIndex={-1}>{t(lang, 'sourcesTitle')}</h2>
      {/* Kit v55 (D-514, QA v54 FIND-GG): its own class, styled in every build (the journey card rules are
          left out of builds without the journey). */}
      <p className="set-src-card"><a className="set-src-link" href={sourcesPath(lang)} data-set-sources-link>{t(lang, 'sourcesLink')}</a></p>
    </div>
  );
}
