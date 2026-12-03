// RQ-012 v1.0 (kit v47): "My notes" on the Saved screen, after the bookmarks (AC17 to AC23, P-4;
// builder brief 2.4). Heading with the count (D-393 A: notesHeadingPlain when the count cannot
// be read), the device-only and browser lines, the last export date, Export, Import, Clear, the list
// (newest edited first, 50 at a time), and the note sheet over Saved for Edit (AC18).
// Note text is shown as plain text only (AC22, AC35). Nothing is sent anywhere.
import { useEffect, useRef, useState } from 'react';
import { ayahPath, settingsPath, t, type Lang } from '../../core/strings.ts';
import { listOrder, refOk, type Note } from '../../core/notes.ts';
import { deleteNote } from '../client/notes.ts';
import { useNotes } from './NotesData.tsx';
import NoteSheet, { type NoteDone } from './NoteSheet.tsx';
import { DateShown, fillNodes, N } from './JourneyParts.tsx';

// Kit v55.1 (V54-H1): "{surah name} · {ayah}", with a space each side of the dot, as the duas rows
// (V51-H1). The line is one span, so the link's inline-flex box keeps the spaces.
const SEP = ' \u00b7 ';
type Props = { lang: Lang; counts: number[]; names: [string, string][] };
export const PAGE = 50;
const utcDay = (edited: string) => { const d = new Date(edited.replace('Z', ':00Z')); const p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };

export default function SavedNotes({ lang, counts, names }: Props) {
  const st = useNotes();
  const [shown, setShown] = useState(PAGE);
  const [edit, setEdit] = useState<Note | null>(null);
  const [msg, setMsg] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const firstNew = useRef(-1);
  useEffect(() => {
    if (firstNew.current < 0) return;
    document.querySelector<HTMLElement>(`[data-nt-row-i="${firstNew.current}"] a, [data-nt-row-i="${firstNew.current}"] button`)?.focus({ preventScroll: false });
    firstNew.current = -1;
  }, [shown]);
  // A link to /saved/#notes shows the section once it is drawn.
  useEffect(() => { if (st && location.hash === '#notes') document.getElementById('notes')?.scrollIntoView(); }, [!!st]);
  const name = (s: number) => names[s - 1]?.[lang === 'ar' ? 0 : 1] ?? '';
  const nameLang = lang === 'ar' ? 'ar' : 'en';
  if (!st) return <section className="nts-sec" id="notes" aria-hidden="true" />;
  const unknown = st.blocked || st.kind === 'bad';
  const notes = !unknown ? listOrder(st.v.notes) : [];
  const hidden = !unknown ? st.v.hidden.length : 0;
  const say = (x: string) => { setMsg(''); requestAnimationFrame(() => setMsg(x)); };
  function done(n: Note, r: NoteDone) {
    setEdit(null);
    if (r !== 'closed') say(t(lang, r === 'saved' ? 'noteSaved' : 'noteDeleted'));
    requestAnimationFrame(() => (document.querySelector<HTMLElement>(`[data-nt-row="${n.s}:${n.a}"] [data-nt-edit]`) ?? heading.current)?.focus({ preventScroll: true }));
  }
  return (
    <section className="nts-sec" id="notes" aria-labelledby="notes-h" data-saved-notes>
      <h2 id="notes-h" ref={heading} tabIndex={-1} data-nt-heading>{unknown ? t(lang, 'notesHeadingPlain') : fillNodes(lang, 'notesHeading', { n: <N n={notes.length} /> })}</h2>
      {st.blocked && <p className="msg alert" data-nt-blocked>{t(lang, 'notesBlocked')}</p>}
      {/* Kit v55.3 (QA v55.2 FIND-HF): the save-to-file and clear buttons are in Settings only (D-525 A),
          so the message says so and links there. */}
      {!st.blocked && st.kind === 'bad' && <>
        <p className="msg alert" data-nt-unreadable>{t(lang, 'notesUnreadableSaved')}</p>
        <p><a className="set-link" href={`${settingsPath(lang)}#set-notes`} data-nt-settings-link>{t(lang, 'tabSettings')} › {t(lang, 'notesHeadingPlain')}</a></p>
      </>}
      {!unknown && <>
        {/* Kit v54 (D-478 A): the privacy sentence is once per page, at the top of Saved. */}
        {notes.length > 0 && <p className="hint" data-nt-safari>{t(lang, 'notesSafariNote')}</p>}
        {notes.length > 0 && <p className="hint" data-nt-last-export>{st.v.x ? fillNodes(lang, 'notesLastExport', { date: <DateShown lang={lang} d={st.v.x} /> }) : t(lang, 'notesNeverExported')}</p>}
      </>}
      {/* Kit v55.2 (D-525 A): export, import and clear are in Settings only (NotesSettings). */}
      {hidden > 0 && <p className="msg alert" data-nt-some-unreadable>{fillNodes(lang, 'notesSomeUnreadable', { n: <N n={hidden} /> })}</p>}
      {!unknown && notes.length === 0 && <p data-nt-none>{t(lang, 'notesNone')}</p>}
      {notes.length > 0 && <ul className="nts-list" data-nt-list>
        {notes.slice(0, shown).map((n, i) => {
          const ok = refOk(counts, n.s, n.a);
          const id = `nt-ref-${n.s}-${n.a}`;
          return (
            <li key={`${n.s}:${n.a}`} data-nt-row={`${n.s}:${n.a}`} data-nt-row-i={i}>
              {ok
                ? <a id={id} className="nts-ref" href={ayahPath(lang, n.s, n.a)} data-nt-ref><span data-nt-ref-line><bdi lang={nameLang}>{name(n.s)}</bdi>{SEP}<bdi dir="ltr">{n.a}</bdi></span></a>
                : <p className="msg alert" id={id} data-nt-bad-ref>{t(lang, 'badRef', { s: n.s, a: n.a })}</p>}
              <p className="nts-text-row" dir="auto" data-nt-row-text>{n.text}</p>
              <div className="nts-row-foot">
                <span className="nts-edited">{fillNodes(lang, 'noteEditedOn', { date: <DateShown lang={lang} d={utcDay(n.edited)} /> })}</span>
                {ok
                  ? <button type="button" className="btn" aria-describedby={id} data-nt-edit onClick={() => setEdit(n)}>{t(lang, 'noteEditRow')}</button>
                  : <button type="button" className="btn" aria-describedby={id} data-nt-delete-row onClick={() => { const w = deleteNote(n.s, n.a, n.edited); say(t(lang, w === 'ok' ? 'noteDeleted' : 'notesBlocked')); requestAnimationFrame(() => heading.current?.focus({ preventScroll: true })); }}>{t(lang, 'noteDeleteRow')}</button>}
              </div>
            </li>
          );
        })}
      </ul>}
      {notes.length > shown && <p><button type="button" className="btn" data-nt-more onClick={() => { firstNew.current = shown; setShown(shown + PAGE); }}>{fillNodes(lang, 'notesShowMore', { n: <N n={Math.min(PAGE, notes.length - shown)} /> })}</button></p>}
      <p className="sr-only" role="status" aria-live="polite" data-nt-saved-status>{msg}</p>
      {edit && <NoteSheet lang={lang} s={edit.s} a={edit.a} name={name(edit.s)} ayahText={null} onDone={(r) => done(edit, r)} />}
    </section>
  );
}
