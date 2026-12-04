// RQ-013 v1.0 (kit v47): Settings' "Prayer times" part after "Dates" (AC39, P-12; builder brief 3.4)
// and the Clear prayer times data button in "Data on this device" (AC55, AC78); and RQ-012's notes part
// of "Data on this device" (AC42; builder brief 2.6). Journey builds only.
import { useRef, useState } from 'react';
import { dailyPath, notesPath, prayerSettingsPath, t, type Lang } from '../../core/strings.ts';
import { fillNodes, N } from './JourneyParts.tsx';
import { methodName, nameLangOf, placeName, usePrayer } from './PrayerView.tsx';
import { ClearPrayer } from './PrayerSettings.tsx';
import NotesData, { useNotes } from './NotesData.tsx';

export function PrayerPart({ lang }: { lang: Lang }) {
  const st = usePrayer();
  const s = st?.s ?? null;
  return (
    <section className="set-sec" aria-labelledby="set-prayer-h" data-set-prayer>
      <h2 id="set-prayer-h" tabIndex={-1}>{t(lang, 'prayerSettingsPart')}</h2>
      {st && (s
        ? <>
            <p><a className="set-link" href={prayerSettingsPath(lang)} data-set-prayer-link><span>{fillNodes(lang, 'placeMethod', { place: <bdi lang={nameLangOf(lang)}>{placeName(lang, s.p)}</bdi>, method: <bdi>{methodName(lang, s)}</bdi> })}</span></a></p>
            <p><a className="set-link" href={dailyPath(lang)} data-set-daily-link>{t(lang, 'dailyLink')}</a></p>
          </>
        : <>
            <p data-set-prayer-none>{t(lang, st.blocked ? 'prayerBlocked' : st.bad ? 'prayerUnreadable' : 'prayerNotSet')}</p>
            <p><a className="btn pry-setup" href={prayerSettingsPath(lang)} data-set-prayer-setup>{t(lang, 'prayerSetUp')}</a></p>
          </>)}
    </section>
  );
}

export function PrayerClearData({ lang }: { lang: Lang }) {
  const st = usePrayer();
  const [ask, setAsk] = useState(false);
  const [msg, setMsg] = useState('');
  if (!st || (!st.s && !st.bad)) return msg ? <p className="msg" role="status" aria-live="polite" data-set-prayer-status>{msg}</p> : null;
  return (
    <>
      <p><button type="button" className="btn" data-set-clear-prayer onClick={() => setAsk(true)}>{t(lang, 'clearPrayer')}</button></p>
      {ask && <ClearPrayer lang={lang} onClose={() => setAsk(false)} onDone={(ok) => {
        setAsk(false);
        setMsg(''); requestAnimationFrame(() => setMsg(t(lang, ok ? 'clearPrayerDone' : 'prayerBlocked')));
        requestAnimationFrame(() => document.getElementById('set-prayer-h')?.focus({ preventScroll: true }));
      }} />}
      <p className="msg" role="status" aria-live="polite" data-set-prayer-status>{msg}</p>
    </>
  );
}

export function NotesSettings({ lang, counts }: { lang: Lang; counts: number[] }) {
  const st = useNotes();
  const countLine = useRef<HTMLParagraphElement>(null);
  if (!st) return null;
  const n = !st.blocked && st.kind === 'ok' ? st.v.notes.length : null;
  return (
    <div className="set-notes" id="set-notes" data-set-notes>
      {st.blocked && <p className="msg alert" data-set-notes-blocked>{t(lang, 'notesBlocked')}</p>}
      {!st.blocked && st.kind === 'bad' && <p className="msg alert" data-set-notes-bad>{t(lang, 'notesUnreadable')}</p>}
      {n !== null && <p ref={countLine} tabIndex={-1} data-set-notes-count>{fillNodes(lang, 'notesSettingsCount', { n: <N n={n} /> })}</p>}
      <NotesData lang={lang} st={st} counts={counts} where="settings" onCleared={() => requestAnimationFrame(() => (countLine.current ?? document.getElementById('set-data-h'))?.focus({ preventScroll: true }))} />
      {n !== null && <p><a className="set-link nts-link" href={notesPath(lang)} data-set-notes-link><span>{fillNodes(lang, 'notesInSaved', { n: <N n={n} /> })}</span></a></p>}
    </div>
  );
}
