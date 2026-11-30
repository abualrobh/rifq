// RQ-012 v1.0 (kit v47): the note sheet (artboard 17, builder brief 2.3). A modal bottom sheet like
// the ayah actions panel (RQ-008 AC33, AC34): heading "My note · {surah} {a}", Close, the ayah box,
// the labelled text box, the counter or error, the device-only line, and a pinned footer with Save
// (and Delete and the link to My notes in Saved). Loaded on the first open only (P-13).
// The ayah box shows the text of the reader's own element for that ayah (the D-011 text as
// delivered, byte for byte, AC3, as the Tafseer panel does); no Quran text is in this script. On the
// Saved screen there is no ayah text on the page, so the box is left out there (kit v47 note).
// The note is the reader's own text: shown as plain text only, never in the Quran font (AC3, AC35).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { notesPath, t, type Lang } from '../../core/strings.ts';
import { chars, findNote, isEmptyText, NOTE_COUNTER_FROM, NOTE_MAX, NOTES_MAX, trimNote } from '../../core/notes.ts';
import { deleteNote, readNotes, saveNote } from '../client/notes.ts';
import { closeModal, openModal, trap } from '../client/modal.ts';
import { fillNodes, Modal, N } from './JourneyParts.tsx';

export type NoteDone = 'saved' | 'deleted' | 'closed';
type Props = { lang: Lang; s: number; a: number; name: string; ayahText: string | null; onDone: (r: NoteDone) => void };
const closeIcon = <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>;
const trashIcon = <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>;

export default function NoteSheet({ lang, s, a, name, ayahText, onDone }: Props) {
  const dlg = useRef<HTMLDialogElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const delBtn = useRef<HTMLButtonElement>(null);
  const foot = useRef<HTMLDivElement>(null);
  const [kb, setKb] = useState(false);
  const start = useRef(readNotes());
  const st0 = start.current;
  const blocked = st0.blocked;
  const stored = !st0.blocked && st0.kind === 'ok' ? findNote(st0.v, s, a) : null;
  const count = !st0.blocked && st0.kind === 'ok' ? st0.v.notes.length : 0;
  const [text, setText] = useState(stored?.text ?? '');
  const [msg, setMsg] = useState<'' | 'notesLimit' | 'notesFull' | 'noteEmpty' | 'notesBlocked'>('');
  const [ask, setAsk] = useState<'' | 'discard' | 'delete'>('');
  const tall = typeof document !== 'undefined' && document.documentElement.classList.contains('rifq-tall-text');
  // Kit v49 (QA v48 FIND-EU): with the keyboard open the sheet uses the large-text layout too (the
  // delete button and the Saved link move into the scrolling part), so only Save is pinned.
  const compact = tall || kb;
  const n = chars(trimNote(text));
  const tooLong = n > NOTE_MAX;
  const empty = isEmptyText(text);
  const changed = text !== (stored?.text ?? '');
  const off = empty || blocked; // AC10, AC43: Save looks off but stays focusable

  useEffect(() => {
    openModal(dlg.current, '[data-nt-text]');
    const d = dlg.current;
    // Kit v48 (D-412 A, AC5): with the on-screen keyboard open, iPhone Safari keeps the layout viewport
    // and shrinks the visual viewport; a sheet fixed to the layout bottom then has its Save button under
    // the keyboard's toolbar. The sheet is fitted to the visual viewport instead (bottom and height), so
    // its pinned footer with Save always sits just above the keyboard and its toolbar.
    const vv = window.visualViewport;
    // Kit v49 (QA v48 FIND-EU): in a short visual viewport (a small phone with the keyboard, or large
    // text) the whole sheet scrolls with Save pinned at its bottom, and the text box is never smaller
    // than about three lines: it is sized to the room above Save and scrolled into view.
    const fitBox = () => {
      const b = box.current, f = foot.current, inner = f?.parentElement;
      if (!d || !vv || !b || !f || !inner || !d.hasAttribute('data-nt-kb')) { b?.style.removeProperty('max-height'); inner?.style.removeProperty('scroll-padding-bottom'); return; }
      const lh = parseFloat(getComputedStyle(b).lineHeight) || 24;
      const cs = getComputedStyle(inner);
      const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
      const fh = f.getBoundingClientRect().height;
      // The part of the sheet's scrolling area that the pinned footer does not cover.
      const room = Math.floor(inner.clientHeight - pad - fh - 8);
      b.style.maxHeight = `${Math.max(Math.ceil(3 * lh + 20), room)}px`;
      inner.style.scrollPaddingBottom = `${Math.ceil(fh + parseFloat(cs.paddingBottom))}px`;
      if (document.activeElement === b) b.scrollIntoView({ block: 'nearest' });
    };
    const fit = () => {
      if (!d || !vv) return;
      const layoutH = document.documentElement.clientHeight;
      const below = Math.max(0, Math.round(layoutH - (vv.offsetTop + vv.height)));
      if (below < 1) { d.style.removeProperty('bottom'); d.style.removeProperty('max-height'); d.style.removeProperty('top'); d.removeAttribute('data-nt-kb'); setKb(false); requestAnimationFrame(fitBox); return; }
      d.style.bottom = `${below}px`;
      d.style.top = `${Math.round(vv.offsetTop) + 4}px`;
      d.style.maxHeight = `${Math.round(vv.height) - 4}px`;
      d.setAttribute('data-nt-kb', '');
      setKb(true);
      requestAnimationFrame(fitBox);
    };
    vv?.addEventListener('resize', fit);
    vv?.addEventListener('scroll', fit);
    fit();
    // Kit v49 (D-425 A): while the sheet is open the page behind it is locked (the body is fixed at
    // the current scroll position, so neither a swipe nor iPhone Safari's rubber band moves it, and
    // a touch move outside the sheet's own scrolling parts is stopped), and the tab bar and the
    // mini-player are hidden (html.rifq-sheet-open; they keep their size, so nothing reflows).
    // Closing restores both and the exact scroll position.
    const root = document.documentElement, body = document.body;
    const x = scrollX, y = scrollY;
    const was = { position: body.style.position, top: body.style.top, left: body.style.left, right: body.style.right, width: body.style.width };
    body.style.position = 'fixed'; body.style.top = `-${y}px`; body.style.left = '0'; body.style.right = '0'; body.style.width = '100%';
    root.classList.add('rifq-sheet-open');
    const stopMove = (e: TouchEvent) => { const tg = e.target; if (!d || !(tg instanceof Node) || tg === d || !d.contains(tg)) e.preventDefault(); };
    document.addEventListener('touchmove', stopMove, { passive: false });
    return () => {
      vv?.removeEventListener('resize', fit); vv?.removeEventListener('scroll', fit);
      document.removeEventListener('touchmove', stopMove);
      closeModal(d);
      Object.assign(body.style, was);
      root.classList.remove('rifq-sheet-open');
      window.scrollTo({ left: x, top: y, behavior: 'instant' as ScrollBehavior });
    };
  }, []);
  // AC5: the text box grows with the text up to the sheet's height, then scrolls inside itself.
  useEffect(() => { const b = box.current; if (!b) return; b.style.height = 'auto'; b.style.height = `${Math.min(b.scrollHeight + 2, Math.round(innerHeight * 0.45))}px`; }, [text]);

  const say = (k: typeof msg) => { setMsg(''); requestAnimationFrame(() => setMsg(k)); };
  function requestClose() {
    if (ask) return;
    if (changed) { setAsk('discard'); return; } // AC11
    onDone('closed');
  }
  function save() {
    if (blocked) { say('notesBlocked'); return; }
    if (empty) { if (stored) setAsk('delete'); else say('noteEmpty'); return; } // AC10
    if (tooLong) return; // AC6: nothing is saved until the text is L or less
    const r = saveNote(s, a, text);
    if (r === 'ok') { onDone('saved'); return; }
    if (r === 'limit') say('notesLimit');
    else if (r === 'full') say('notesFull');
    else say('notesBlocked');
  }
  function doDelete() {
    const r = deleteNote(s, a, stored?.edited ?? null);
    setAsk('');
    if (r === 'ok') onDone('deleted');
    else say(r === 'full' ? 'notesFull' : 'notesBlocked');
  }

  const descIds = [n >= NOTE_COUNTER_FROM || tooLong ? 'nt-count' : '', msg ? 'nt-msg' : '', 'nt-device'].filter(Boolean).join(' ');
  const delButton = stored ? <button ref={delBtn} type="button" className="btn nts-del" data-nt-delete onClick={() => setAsk('delete')}>{trashIcon}<span>{t(lang, 'noteDelete')}</span></button> : null;
  const link = <a className="nts-link" href={notesPath(lang)} data-nt-in-saved><span>{fillNodes(lang, 'notesInSaved', { n: <N n={count} /> })}</span></a>;
  const title: ReactNode = fillNodes(lang, 'noteSheetTitle', { surah: <bdi lang={lang === 'ar' ? 'ar' : 'en'}>{name}</bdi>, a: <bdi dir="ltr">{a}</bdi> });
  return (<>
    <dialog ref={dlg} className="sheet sheet-tall nts-sheet" aria-modal="true" aria-labelledby="nt-title" data-note-sheet
      onCancel={(e) => { e.preventDefault(); requestClose(); }} onClick={(e) => { if (e.target === e.currentTarget) requestClose(); }} onKeyDown={trap}>
      <div className="sheet-in nts-in" data-a={a}>
        <div className="sheet-grab" aria-hidden="true" />
        <div className="sheet-head">
          <h2 id="nt-title" className="sheet-title" tabIndex={-1} data-nt-title>{title}</h2>
          <button type="button" className="btn icon-btn sheet-close" data-nt-close aria-label={t(lang, 'close')} title={t(lang, 'close')} onClick={requestClose}>{closeIcon}</button>
        </div>
        <div className="nts-body">
          {ayahText !== null && <figure className="nts-ayah" aria-label={t(lang, 'noteAyahLabel')} data-nt-ayah-box tabIndex={0}>
            <blockquote className="ayah" lang="ar" dir="rtl" translate="no" data-nt-ayah>{ayahText}</blockquote>
          </figure>}
          <label className="nts-label" htmlFor="nt-text">{t(lang, 'noteLabel')}</label>
          <textarea ref={box} id="nt-text" className="nts-text" dir="auto" rows={6} value={text} placeholder={t(lang, 'notePlaceholder')}
            aria-describedby={descIds} aria-invalid={tooLong ? 'true' : undefined} data-nt-text onChange={(e) => { setText(e.currentTarget.value); if (msg === 'noteEmpty') setMsg(''); }} />
          {(n >= NOTE_COUNTER_FROM || tooLong) && <p id="nt-count" className={tooLong ? 'msg alert nts-too-long' : 'hint nts-count'} data-nt-count={tooLong ? 'long' : 'count'}>
            {tooLong ? fillNodes(lang, 'noteTooLong', { max: <N n={NOTE_MAX.toLocaleString('en')} /> }) : fillNodes(lang, 'noteCount', { n: <N n={n.toLocaleString('en')} />, max: <N n={NOTE_MAX.toLocaleString('en')} /> })}</p>}
          <p id="nt-msg" className={msg && msg !== 'noteEmpty' ? 'msg alert' : 'msg'} role="status" aria-live="polite" data-nt-msg>{msg ? (msg === 'notesLimit' ? fillNodes(lang, 'notesLimit', { max: <N n={NOTES_MAX} /> }) : t(lang, msg)) : null}</p>
          {blocked ? <p id="nt-device" className="msg alert" data-nt-blocked>{t(lang, 'notesBlocked')}</p> : <p id="nt-device" className="hint" data-nt-device>{t(lang, 'noteDeviceOnly')}</p>}
          {compact && <div className="nts-more">{delButton}{link}</div>}
        </div>
        <div className="nts-foot" ref={foot}>
          <div className="nts-actions">
            <button type="button" className={off ? 'btn primary nts-save nts-off' : 'btn primary nts-save'} aria-disabled={off ? 'true' : undefined} data-nt-save onClick={save}>{t(lang, 'noteSave')}</button>
            {!compact && delButton}
          </div>
          {!compact && link}
        </div>
      </div>
    </dialog>
      {ask === 'discard' && <Modal labelId="nt-discard-h" onClose={() => { setAsk(''); requestAnimationFrame(() => box.current?.focus({ preventScroll: true })); }} data="note-discard">
        <h2 id="nt-discard-h" tabIndex={-1} data-dlg-h>{t(lang, 'noteDiscardTitle')}</h2>
        <p className="jn-actions">
          <button type="button" className="btn danger" data-nt-discard onClick={() => { setAsk(''); onDone('closed'); }}>{t(lang, 'noteDiscardConfirm')}</button>
          <button type="button" className="btn" data-nt-keep onClick={() => { setAsk(''); requestAnimationFrame(() => box.current?.focus({ preventScroll: true })); }}>{t(lang, 'noteKeepEditing')}</button>
        </p>
      </Modal>}
      {ask === 'delete' && <Modal labelId="nt-delete-h" onClose={() => { setAsk(''); requestAnimationFrame(() => delBtn.current?.focus({ preventScroll: true })); }} data="note-delete">
        <h2 id="nt-delete-h" tabIndex={-1} data-dlg-h>{t(lang, 'noteDeleteTitle')}</h2>
        <p>{t(lang, 'noteDeleteBody')}</p>
        <p className="jn-actions">
          <button type="button" className="btn danger" data-nt-delete-confirm onClick={doDelete}>{t(lang, 'noteDeleteConfirm')}</button>
          <button type="button" className="btn" data-nt-delete-cancel onClick={() => { setAsk(''); requestAnimationFrame(() => delBtn.current?.focus({ preventScroll: true })); }}>{t(lang, 'cancel')}</button>
        </p>
      </Modal>}
  </>);
}
