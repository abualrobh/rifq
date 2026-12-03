// Home page panel (RQ-003): continue reading, the bookmark list and remove. Kit v55.2/v55.3 (D-527 A,
// D-526 A): clear all and clear the last reading position are in Settings. Saved references are untrusted: each one is checked against this build's source
// before it becomes a link, and one that does not exist shows a message instead (AC10).
import { useEffect, useRef, useState } from 'react';
import { getStorage, load, refExists, removeBookmark, type Saves, type StorageLike } from '../../core/store.ts';
import { ayahPath, t, type Lang } from '../../core/strings.ts';
import { onDeviceChange } from '../client/device-events.ts';
import { JOURNEY_BUILT } from '../client/flags.ts';
import SavedNotes from './SavedNotes.tsx';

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
  const [msg, setMsg] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);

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
  const lastOk = last ? refExists(counts, last) : false;

  // Kit v54 (D-479 A, D-478 A, mockup P6): the privacy sentence once, at the top; Continue; each
  // bookmark row is one link to its ayah with a 44 px button for its options (Remove). Kit v55.3
  // (D-526 A, after D-527 A): both clear actions are in Settings, so Saved has no "Manage data" part.
  const [menu, setMenu] = useState('');
  useEffect(() => {
    if (!menu) return;
    const close = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !(e.target as Element).closest?.(`[data-bm="${menu}"]`)) setMenu(''); };
    document.addEventListener('keydown', close); document.addEventListener('pointerdown', close);
    return () => { document.removeEventListener('keydown', close); document.removeEventListener('pointerdown', close); };
  }, [menu]);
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
    {/* Kit v55.3 (D-526 A): Clear the reading position is in Settings only (as Clear all, D-527 A). */}
    <p role="status" aria-live="polite" className="msg" data-saved-status>{msg}</p>
  </>);
}
