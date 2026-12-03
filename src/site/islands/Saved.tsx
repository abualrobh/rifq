// Home page panel (RQ-003): continue reading, clear the last reading position with a confirm step
// (v1.3 AC14 to AC23, D-103), the bookmark list, remove, and clear all with a confirm step. Saved references are untrusted: each one is checked against this build's source
// before it becomes a link, and one that does not exist shows a message instead (AC10).
import { useEffect, useRef, useState } from 'react';
import { clearBookmarks, clearLast, getStorage, load, refExists, removeBookmark, type Saves, type StorageLike } from '../../core/store.ts';
import { ayahPath, t, type Lang } from '../../core/strings.ts';
import { onDeviceChange } from '../client/device-events.ts';
import { JOURNEY_BUILT } from '../client/flags.ts';
// Only whether rifq.journey exists is read (AC64: the journey is not touched).
const journeyKept = () => { if (!JOURNEY_BUILT) return false; try { return localStorage.getItem('rifq.journey') !== null; } catch { return false; } };
// Kit v47 (RQ-012 AC41): with notes on the device, the done message also says they did not change.
import { notesExist } from '../client/notes.ts';
import SavedNotes from './SavedNotes.tsx';
const notesKept = () => JOURNEY_BUILT && notesExist();
// Kit v51 (RQ-014 AC43, D-451 A): Clear all keeps rifq.duas and says so when items are saved there
// (builds with the duas only: the define literal leaves this out of other builds).
const duasKept = () => { try { const v = JSON.parse(localStorage.getItem('rifq.duas') ?? 'null'); return Array.isArray(v?.ids) && v.ids.length > 0; } catch { return false; } };

import SavedDuas from './SavedDuas.tsx';
declare const __RIFQ_DUAS__: boolean | undefined;
// Kit v51: duas parts only in builds with the duas (a define literal: other builds leave them out
// entirely; the duas modules are empty stand-ins there, astro.config.mjs).
const DUAS = typeof __RIFQ_DUAS__ !== 'undefined' && __RIFQ_DUAS__;
type Props = { lang: Lang; counts: number[]; names: [string, string][]; duasItems?: Record<number, [number, string]> };

export default function Saved({ lang, counts, names, duasItems }: Props) {
  const [ready, setReady] = useState(false);
  const [st, setSt] = useState<StorageLike | null>(null);
  const [ok, setOk] = useState(true);
  const [saves, setSaves] = useState<Saves>({ v: 1, b: [], l: null });
  const [confirm, setConfirm] = useState(false);
  const [confirmLast, setConfirmLast] = useState(false);
  const [msg, setMsg] = useState('');
  // AC20 (P-5): where focus goes after the confirm step opens or closes, so it is never lost.
  const [focusTo, setFocusTo] = useState<'' | 'confirm' | 'button' | 'heading'>('');
  const lastBtn = useRef<HTMLButtonElement>(null);
  const lastConfirmBtn = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!focusTo) return;
    const el = focusTo === 'confirm' ? lastConfirmBtn.current : focusTo === 'button' ? lastBtn.current : heading.current;
    el?.focus({ preventScroll: true });
    setFocusTo('');
  }, [focusTo]);

  const refresh = (s: StorageLike | null) => { const r = load(s); setOk(r.ok); setSaves(r.saves); };
  useEffect(() => {
    const s = getStorage(window);
    setSt(s); refresh(s); setReady(true);
    return onDeviceChange(() => refresh(s));
  }, []);

  const name = (s: number) => names[s - 1]?.[lang === 'ar' ? 0 : 1] ?? '';
  const last = saves.l;

  function remove(s: number, a: number) {
    setMsg(removeBookmark(st, [s, a]) === 'failed' ? t(lang, 'saveFailed') : t(lang, 'removed'));
    refresh(st);
  }
  function clear() {
    // RQ-011 AC114 (D-335, kit v45): when journey data exists, the done message also says it is kept.
    setMsg(clearBookmarks(st) ? t(lang, 'cleared') + (journeyKept() ? ' ' + t(lang, 'clearedJourneyKept') : '') + (notesKept() ? ' ' + t(lang, 'clearedNotesKept') : '') + (DUAS && duasKept() ? ' ' + t(lang, 'clearedDuasKept') : '') : t(lang, 'saveFailed'));
    setConfirm(false);
    refresh(st);
  }

  // AC16: only the last position is removed; bookmarks and settings stay. AC19: if it cannot be
  // written, the shortcut stays as it was and the failure message is shown.
  function removeLast() {
    const r = clearLast(st);
    setMsg(r === 'failed' ? t(lang, 'clearLastFailed') : t(lang, 'clearLastDone'));
    setConfirmLast(false);
    refresh(st);
    setFocusTo(r === 'failed' ? 'button' : 'heading');
  }
  const lastOk = last ? refExists(counts, last) : false;
  useEffect(() => { if (!last) setConfirmLast(false); }, [last]);

  // Kit v54 (D-479 A, D-478 A, mockup P6): the privacy sentence once, at the top; Continue; each
  // bookmark row is one link to its ayah with a 44 px button for its options (Remove); the two clear
  // actions are at the end of the page, in "Manage data".
  const [menu, setMenu] = useState('');
  useEffect(() => {
    if (!menu) return;
    const close = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !(e.target as Element).closest?.(`[data-bm="${menu}"]`)) setMenu(''); };
    document.addEventListener('keydown', close); document.addEventListener('pointerdown', close);
    return () => { document.removeEventListener('keydown', close); document.removeEventListener('pointerdown', close); };
  }, [menu]);
  const manage = ready && ok && (last || saves.b.length > 0);
  return (<>
    <section className="saved" aria-labelledby="saved-h" data-saved>
      <p className="hint" data-saved-privacy>{t(lang, 'bookmarksNote')}</p>
      {ready && !ok && <p className="msg alert" data-storage-blocked>{t(lang, 'storageBlocked')}</p>}
      {ready && last && (lastOk
        ? <p className="continue"><a data-continue href={ayahPath(lang, last[0], last[1])}>{t(lang, 'continueReading', { name: name(last[0]), a: last[1] })}</a></p>
        : <p className="msg alert" data-bad-last>{t(lang, 'badRef', { s: last[0], a: last[1] })}</p>)}
      {/* RQ-008 P-17 (kit v38, QA v37 FIND-BO): before the island loads, the continue link keeps its
          room when the early script saw a saved position (html.rifq-last). Hidden, no text. */}
      {!ready && <div className="reserve-last" aria-hidden="true"><p className="continue"><a>{'\u00a0'}</a></p></div>}
      <h2 id="saved-h" ref={heading} tabIndex={-1}>{t(lang, 'bookmarks')}</h2>
      {ready && ok && saves.b.length === 0 && <p data-empty>{t(lang, 'noBookmarks')}</p>}
      {/* Before the island loads, the empty-state line keeps its space (hidden), so the surah list
          below does not move when it appears and a tap during loading opens the surah under it. */}
      {!ready && <p className="reserve" aria-hidden="true">{t(lang, 'noBookmarks')}</p>}
      {ready && saves.b.length > 0 && (
        <ul className="bookmarks bm-rows" data-bookmarks>
          {saves.b.map(([s, a]) => { const k = `${s}:${a}`; const open = menu === k; return (
            <li key={k} data-bm={k}>
              {refExists(counts, [s, a])
                ? <a href={ayahPath(lang, s, a)} data-bm-link><span className="bm-row-title"><bdi lang={lang === 'ar' ? 'ar' : 'en'}>{name(s)}</bdi></span>{' '}<bdi dir="ltr" className="bm-row-ref" data-bm-ref>{s}:{a}</bdi></a>
                : <span className="msg alert" data-bad-bm>{t(lang, 'badRef', { s, a })}</span>}
              <button type="button" className="btn icon-btn bm-more" aria-label={t(lang, 'bmMenu', { name: name(s) || String(s), a })} aria-expanded={open} aria-controls={`bm-menu-${s}-${a}`} onClick={() => setMenu(open ? '' : k)} data-bm-more>
                <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="5.5" r="1.7" fill="currentColor" /><circle cx="12" cy="12" r="1.7" fill="currentColor" /><circle cx="12" cy="18.5" r="1.7" fill="currentColor" /></svg>
              </button>
              <div className="bm-menu" id={`bm-menu-${s}-${a}`} hidden={!open} data-bm-menu>
                <button type="button" className="btn" aria-label={t(lang, 'removeBookmark', { name: name(s) || String(s), a })} onClick={() => { setMenu(''); remove(s, a); }} data-bm-remove>{t(lang, 'remove')}</button>
              </div>
            </li>); })}
        </ul>
      )}
      {/* Kit v47 (RQ-012 AC17, P-4): My notes after the bookmarks (journey builds only). */}
      {JOURNEY_BUILT && <SavedNotes lang={lang} counts={counts} names={names} />}
    </section>
    {/* Kit v51 (RQ-014 AC41): saved duas and adhkar. */}
    {DUAS && duasItems && <SavedDuas lang={lang} items={duasItems} />}
    <section className="set-sec saved-manage" aria-labelledby="saved-manage-h" data-saved-manage hidden={!manage}>
      <h2 id="saved-manage-h">{t(lang, 'dataManage')}</h2>
      {/* AC14: shown only when a last position is saved. AC23: a reference not in the source keeps the
          button, with the plain button text as its name. */}
      {ready && ok && last && (!confirmLast
        ? <p><button type="button" className="btn" data-clear-last ref={lastBtn}
            aria-label={lastOk ? t(lang, 'clearLastName', { name: name(last[0]), a: last[1] }) : undefined}
            onClick={() => { setConfirmLast(true); setFocusTo('confirm'); }}>{t(lang, 'clearLast')}</button></p>
        : <div className="confirm-step" data-clear-last-step>
            <p className="hint" data-clear-last-note>{t(lang, 'clearLastNote')}</p>
            <p className="confirm">
              <button type="button" className="btn danger" data-clear-last-confirm ref={lastConfirmBtn} onClick={removeLast}>{t(lang, 'clearLastConfirm')}</button>
              <button type="button" className="btn" data-clear-last-cancel onClick={() => { setConfirmLast(false); setFocusTo('button'); }}>{t(lang, 'cancel')}</button>
            </p>
          </div>)}
      {ready && saves.b.length > 0 && (!confirm
        ? <p><button type="button" className="btn" data-clear onClick={() => setConfirm(true)}>{t(lang, 'clearAll')}</button></p>
        : <p className="confirm">
            <button type="button" className="btn danger" data-clear-confirm onClick={clear}>{t(lang, 'clearConfirm')}</button>
            <button type="button" className="btn" data-clear-cancel onClick={() => setConfirm(false)}>{t(lang, 'cancel')}</button>
          </p>)}
    </section>
    <p role="status" aria-live="polite" className="msg" data-saved-status>{msg}</p>
  </>);
}
