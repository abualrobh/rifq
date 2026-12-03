// RQ-008 stage 2 (kit v38): the ayah actions panel (AC26 to AC37, D-187 A, D-189 A, D-192 A) and the
// Tafseer panel over the reader (AC38 to AC49), on reader pages.
//
// Ayah actions panel. Each ayah has one actions button (static HTML in Reader.astro, shown once this
// island loads), named "Options for ayah {a}" (AC26). Tapping or clicking the ayah opens the same
// panel, unless the reader is selecting text, pressing long or dragging (AC26, R-3). The panel is a
// modal dialog (native <dialog>, showModal: the page behind is inert), named "Options for ayah {a}",
// with the surah name and ayah as its heading, a line with S:A and the juz (no page number, D-192 A),
// and these actions in this order: Play from here (audio builds), Tafseer (Tafseer builds), Play this
// ayah (audio builds), Bookmark, Copy reference (AC27). Focus moves in and stays in (AC33); Esc,
// Close or a tap on the dimmed area closes it and focus returns to the ayah's actions button (AC34);
// the grab handle is decoration only. Opening or closing it never scrolls the reader, and the last
// reading position does not change while a panel is open (AC35: the D-062 rule in ReaderTools waits
// while html[data-panel] is set, and starts again from zero when it closes).
//
// Tafseer panel. The same TafseerView island as the Tafseer page (A2, AC39), given a host: the panel
// shows the ayah's Quran text in its own Quran section, copied from the reader's own element for that
// ayah (the D-011 text as delivered, byte for byte, AC40; no Quran text is in this script), then the
// Tafseer section. Previous and next move the reader behind it (AC43); at a surah edge the next or
// previous surah's reader page opens in place with the panel on its first or last ayah (AC44, P-8).
// Its play button plays that ayah alone and becomes pause while it plays (AC45, P-9). It has the
// language link of D-181 C (AC75): the same ayah's Tafseer in the other interface language.
// P-6 (proposal, relied on): the reader address /S/#aN;tafseer (/en/S/#aN;tafseer) opens the reader
// at ayah N with the panel open (AC48). The hash is never sent to the server. Opening the panel adds
// one history entry, so Back closes it; moving in the panel replaces that entry. Closing it returns
// focus to the actions button of the ayah last shown, which is in view (AC46, P-7).
//
// Kit v40 (V39-H1): the actions button stays visually hidden (P-22) after a panel that was opened by
// a tap or click closes, while focus still returns to it (AC34, AC46): it gets data-quiet, which the
// P-22 rule in global.css respects, and loses it on the first key pressed on it or when focus leaves
// it. A panel opened from the keyboard (or by assistive technology, a click with no pointer), or
// closed with a key, returns focus to a visible button as before.
//
// Nothing here is sent anywhere except the Tafseer request TafseerView makes to RIFQ's own
// /api/tafseer (AC42). Bookmarks stay on the device (RQ-003). The clipboard is written only after a
// tap, with S:A only, and never read (AC32).
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { navigate } from 'astro:transitions/client';
import { addBookmark, getStorage, isBookmarked, load, removeBookmark } from '../../core/store.ts';
import { juzOfAyah } from '../../core/recent.ts';
import { surahPath, t, type Key, type Lang } from '../../core/strings.ts';
import { goReplace } from '../client/nav.ts';
import { asPageHref, pageHref } from '../client/view.ts';
import { mushafHash } from '../../core/mushaf.ts';
import { revealRow } from '../client/reveal.ts';
import { headerBottom } from '../client/place.ts';
import { useRecitation } from '../client/use-recitation.ts';
import type { Engine, Names } from '../client/recitation.ts';
import { fill, refNode } from '../client/fill.ts';
import { closeModal, openModal, trap } from '../client/modal.ts';
import TafseerView, { type TafseerHost } from './TafseerView.tsx';
import BidiText from './BidiText.tsx';
// Kit v47 (RQ-012): notes, in builds with the journey only (JOURNEY_BUILT; stand-ins elsewhere).
import { JOURNEY_BUILT } from '../client/flags.ts';
import { NOTES_EVENT, readNotes } from '../client/notes.ts';
import type { NoteDone } from './NoteSheet.tsx';
type NoteSheetT = typeof import('./NoteSheet.tsx').default;
// P-13: the sheet's code loads on the first open; the literal false of a build without the journey
// drops this import (no chunk).
declare const __RIFQ_JOURNEY__: boolean | undefined;
// Kit v48 (D-411 A): the page-view mark's size and its gap under the ornament glyph, in ems of the text.
export const MARK_EM = 0.34, MARK_GAP_EM = 0.06;
let placeCanvas: HTMLCanvasElement | null = null;
const loadNoteSheet = typeof __RIFQ_JOURNEY__ !== 'undefined' && __RIFQ_JOURNEY__ ? () => import('./NoteSheet.tsx') : null;
// Kit v48 (D-411 A): module level, and dropped from a build without the journey (the define literal).
// QA v48 FIND-ET: a Mushaf page where a surah starts has one list per surah; every list is placed
// (each is position: relative, so each mark is placed against its own list).
const placeMushafMarks: () => void = typeof __RIFQ_JOURNEY__ !== 'undefined' && __RIFQ_JOURNEY__ ? () => {
  const cx = (placeCanvas ??= document.createElement('canvas')).getContext('2d');
  for (const flow of document.querySelectorAll<HTMLElement>('ol.ayat.mp-flow')) {
  const fr = flow.getBoundingClientRect();
  for (const mk of flow.querySelectorAll<HTMLElement>('[data-nt-mark].nts-mark-mp')) {
    const orn = mk.closest('li')?.querySelector<HTMLElement>('.ayah-no');
    const rs = orn?.getClientRects();
    if (!orn || !rs?.length || !cx) continue;
    const r = rs[rs.length - 1], cs = getComputedStyle(orn), fs = parseFloat(cs.fontSize) || 16;
    cx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const m = cx.measureText(orn.textContent ?? '');
    const fd = Number.isFinite(m.fontBoundingBoxDescent) ? m.fontBoundingBoxDescent : 0.3 * fs;
    const ad = Number.isFinite(m.actualBoundingBoxDescent) ? m.actualBoundingBoxDescent : 0.3 * fs;
    const inkBottom = r.bottom - fd + ad; // baseline + the glyph's descent
    const size = Math.max(8, Math.round(MARK_EM * fs));
    mk.style.width = mk.style.height = `${size}px`;
    mk.style.top = `${Math.round(inkBottom + MARK_GAP_EM * fs - fr.top)}px`;
    mk.style.left = `${Math.round((r.left + r.right) / 2 - size / 2 - fr.left)}px`;
  }
  }
} : () => undefined;
const noteState = () => { if (!JOURNEY_BUILT) return null; const r = readNotes(); return r.blocked ? { blocked: true, bad: false, keys: new Set<string>() } : r.kind === 'bad' ? { blocked: false, bad: true, keys: new Set<string>() } : { blocked: false, bad: false, keys: new Set(r.v.notes.map((n) => `${n.s}:${n.a}`)) }; };
const noteIcon = (on: boolean) => <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 3h9l4 4v14H6z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />{on ? <path d="M9 11h7M9 14.5h7M9 18h5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /> : <path d="M12.5 10.5v7M9 14h7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />}</svg>;

type Props = {
  lang: Lang; s: number; count: number; names: Names; prevCount: number; last: number;
  juz: { juz: number; s: number; a: number }[]; juzOk: boolean; tafseer: boolean; audio: boolean; dev?: boolean;
  // Kit v43 (RQ-009 v0.3): on a Mushaf page, one instance per surah part of the page; ayat are
  // #mS-A there, the Tafseer panel #mS-A;tafseer, and moving to an ayah on another page turns the page.
  mushaf?: boolean;
};

// P-6: the reader hash that opens the Tafseer panel on ayah N.
export const TF_HASH = /^#a(\d{1,4});tafseer$/;
type Msg = { key: Key; ref?: boolean } | null;
// FIND-BX: how long a click on the ayah waits for a second click (a double click selects a word).
export const DOUBLE_CLICK_MS = 350;

const playIcon = <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 4.5v15l12-7.5z" fill="currentColor" /></svg>;
const pauseIcon = <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" /></svg>;
const closeIcon = <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>;

// The offline message is set at once when a play is chosen without a connection (RQ-006 AC22). The
// panel then stays open and says it, so the message is not left only at the top of the surah.
const offline = (engine: Engine) => engine.get().msg?.key === 'audioOffline' && engine.get().mode === 'idle';

export default function AyahPanels({ lang, s, count, names, prevCount, last, juz, juzOk, tafseer, audio, dev = false, mushaf = false }: Props) {
  const { snap, engine } = useRecitation(dev);
  const [act, setAct] = useState(0);
  const [msg, setMsg] = useState<Msg>(null);
  const [bmTick, setBmTick] = useState(0);
  const [tfA, setTfA] = useState(0);
  const [tfStart, setTfStart] = useState(0);
  const [tfKey, setTfKey] = useState(0);
  const [tfText, setTfText] = useState('');
  const [tfMsg, setTfMsg] = useState('');
  // Kit v47 (RQ-012 AC1, AC2, P-13): the note sheet's ayah, and its code once loaded.
  const [noteA, setNoteA] = useState(0);
  const [NoteComp, setNoteComp] = useState<NoteSheetT | null>(null);
  const [noteMsg, setNoteMsg] = useState('');
  const notes = useRef<ReturnType<typeof noteState>>(null);
  const actDlg = useRef<HTMLDialogElement>(null);
  const tfDlg = useRef<HTMLDialogElement>(null);
  const actA = useRef(0);
  const actAt = useRef(0);
  const tfOpen = useRef(false);
  const tfLast = useRef(0);
  const seq = useRef(0);
  const st = useRef(typeof window === 'undefined' ? null : getStorage(window));
  const info = { count, names };
  const name = names[lang];
  const nameLang = lang === 'ar' ? 'ar' : 'en';
  const other: Lang = lang === 'ar' ? 'en' : 'ar';

  // The reader's own element for the ayah: its text is the D-011 text as delivered (AC40).
  const textOf = (n: number) => document.querySelector(`ol.ayat p.ayah[data-r="${s}:${n}"]`)?.textContent ?? '';
  // Kit v43: by surah and ayah (a Mushaf page can hold more than one surah).
  const rowOf = (n: number) => document.querySelector<HTMLElement>(`li.ayah-row[data-s="${s}"][data-a="${n}"]`);
  // The reader address of ayah n's place (and of its Tafseer panel) in this view.
  const hashOf = (n: number, tf = false) => (mushaf ? mushafHash(s, n, tf) : `#a${n}${tf ? ';tafseer' : ''}`);
  const tfRe = mushaf ? new RegExp(`^#m${s}-(\\d{1,3});tafseer$`) : TF_HASH;
  const reveal = (n: number) => { const r = rowOf(n); if (r) revealRow(r); };
  // How the open panel was opened ('pointer', 'key', or unknown for a P-6 link) and the last input.
  const openedBy = useRef<'pointer' | 'key' | ''>('');
  const lastInput = useRef<'pointer' | 'key' | ''>('');
  const focusAct = (n: number) => {
    const b = rowOf(n)?.querySelector<HTMLElement>('button.ayah-act');
    if (!b) return;
    const quiet = lastInput.current === 'pointer' && openedBy.current !== 'key';
    openedBy.current = '';
    if (quiet) {
      b.setAttribute('data-quiet', '');
      const clear = () => { b.removeAttribute('data-quiet'); b.removeEventListener('keydown', clear); b.removeEventListener('blur', clear); };
      b.addEventListener('keydown', clear);
      b.addEventListener('blur', clear);
    } else b.removeAttribute('data-quiet');
    b.focus({ preventScroll: true });
  };
  const say = (m: Msg) => {
    const k = ++seq.current;
    setMsg(null);
    requestAnimationFrame(() => { if (k === seq.current) setMsg(m); });
  };

  // AC31 (P-11): a bookmarked ayah shows a bookmark mark after its text, with "Bookmarked" for screen
  // readers. Added to the page here (outside the Quran text element), so the static HTML has none.
  function syncMarks() {
    const { saves } = load(st.current);
    // Kit v47 (RQ-012 AC14, AC15, D-362 A, D-392 A): one read of rifq.notes per sync.
    notes.current = noteState();
    const nk = notes.current?.keys;
    for (const row of document.querySelectorAll<HTMLElement>(`ol.ayat[data-surah="${s}"] li.ayah-row`)) {
      const a = Number(row.dataset.a);
      const on = isBookmarked(saves, [s, a]);
      // D-392 A, scroll view: the bookmark mark and the note mark share one row under the actions
      // button (bookmark first, note at the end side), so the tools column stays 44 px wide.
      const tools = row.querySelector<HTMLElement>('.ayah-tools');
      let marks: HTMLElement | null = tools;
      const noteOn = !!nk?.has(`${s}:${a}`);
      if (JOURNEY_BUILT && !mushaf && tools) {
        marks = tools.querySelector<HTMLElement>('.ayah-marks');
        if (!marks && (on || noteOn)) { marks = document.createElement('span'); marks.className = 'ayah-marks'; tools.append(marks); }
        if (!marks) marks = tools;
      }
      row.classList.toggle('is-bm', on);
      let mk = row.querySelector<HTMLElement>('[data-bm-mark]');
      // Kit v43 (RQ-009 AC30, P-19): on a Mushaf page the mark is the icon only, and its words go to
      // the actions button as its description, so no text joins the flow of ayat (AC110).
      if (mushaf) { const b = row.querySelector('button.ayah-act'); if (on) b?.setAttribute('aria-describedby', 'mp-bm-desc'); else b?.removeAttribute('aria-describedby'); }
      if (on && !mk) {
        mk = document.createElement('span');
        mk.className = 'bm-mark';
        mk.setAttribute('data-bm-mark', '');
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('width', '16'); svg.setAttribute('height', '16'); svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
        const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        p.setAttribute('d', 'M6 3h12v18l-6-4-6 4z'); p.setAttribute('fill', 'currentColor');
        svg.append(p);
        const txt = document.createElement('span');
        txt.className = 'sr-only';
        txt.textContent = t(lang, 'bookmarkedMark');
        if (mushaf) mk.append(svg); else mk.append(svg, txt);
        if (marks && marks !== tools && marks.firstChild) marks.insertBefore(mk, marks.firstChild); else marks?.append(mk);
      } else if (!on && mk) mk.remove();
      if (JOURNEY_BUILT) {
        syncNoteMark(row, a, noteOn);
        const m = tools?.querySelector('.ayah-marks');
        if (m && !m.firstChild) m.remove();
      }
    }
    if (JOURNEY_BUILT && mushaf) placeMushafMarks();
    setBmTick((x) => x + 1);
  }

  // RQ-012 AC14 (D-392 A): the note mark (an outline note icon, aria-hidden) and "Has a note" in the
  // actions button's name. Page view: placed under the ayah sign in the line gap, no inline width.
  function syncNoteMark(row: HTMLElement, a: number, on: boolean) {
    const b = row.querySelector<HTMLElement>('button.ayah-act');
    const base = t(lang, 'ayahActions', { a });
    b?.setAttribute('aria-label', on ? `${base}${lang === 'ar' ? '\u060c ' : ', '}${t(lang, 'noteMarkSr')}` : base);
    let mk = row.querySelector<HTMLElement>('[data-nt-mark]');
    if (on && !mk) {
      mk = document.createElement('span');
      mk.className = mushaf ? 'nts-mark nts-mark-mp' : 'nts-mark';
      mk.setAttribute('data-nt-mark', '');
      mk.setAttribute('aria-hidden', 'true');
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('width', '16'); svg.setAttribute('height', '16'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('focusable', 'false');
      for (const d of ['M6 3h9l4 4v14H6z', 'M9 11h7M9 14.5h7M9 18h5']) {
        const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        p.setAttribute('d', d); p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'currentColor'); p.setAttribute('stroke-width', '2'); p.setAttribute('stroke-linejoin', 'round'); p.setAttribute('stroke-linecap', 'round');
        svg.append(p);
      }
      mk.append(svg);
      const tools = row.querySelector<HTMLElement>('.ayah-tools');
      // Kit v48 (D-411 A): on a Mushaf page the mark is a child of the row (not of the inline tools box),
      // placed by placeMushafMarks() from the ornament glyph's measured ink.
      (mushaf ? row : tools?.querySelector('.ayah-marks') ?? tools)?.append(mk);
    } else if (!on && mk) mk.remove();
  }

  // Kit v48 (D-411 A, QA FIND-ES, replacing the CSS placement of kit v47.1): on a Mushaf page the note
  // mark goes into the empty space just under the ayah-number ornament's drawn glyph. The glyph's ink
  // can be larger than its layout box and the inline box's geometry differs between browsers, so the
  // glyph's real extent is measured with the browser's own text metrics (canvas measureText of the
  // ornament element's characters in its font; nothing is drawn) and the mark is placed against the
  // block flow (.mp-flow, position: relative), never inside the Quran text element. Lines do not move.
  // ----- the note sheet (RQ-012 AC2 to AC13) -----
  function openNote(a: number) {
    closeAct(false);
    setNoteMsg('');
    if (NoteComp) { setNoteA(a); return; }
    if (!loadNoteSheet) return;
    void loadNoteSheet().then((m) => { setNoteComp(() => m.default); setNoteA(a); }, () => focusAct(a));
  }
  function noteDone(a: number, r: NoteDone) {
    setNoteA(0);
    syncMarks();
    if (r !== 'closed') { const k = r === 'saved' ? 'noteSaved' : 'noteDeleted'; requestAnimationFrame(() => setNoteMsg(t(lang, k))); }
    // After the sheet's dialog has closed (closing a dialog puts focus back where it was before).
    requestAnimationFrame(() => focusAct(a));
  }

  // ----- the actions panel -----
  function openAct(a: number, by: 'pointer' | 'key') {
    if (a < 1 || a > count) return;
    openedBy.current = by;
    actA.current = a;
    setMsg(null);
    setAct(a);
  }
  function closeAct(focus = true) {
    const a = actA.current;
    closeModal(actDlg.current);
    actA.current = 0;
    setAct(0);
    setMsg(null);
    if (focus && a) focusAct(a);
  }
  // FIND-BX: a slower double click (past DOUBLE_CLICK_MS) has its second click land on the dimmed
  // area just after the panel opened; that click does not close it again, so the panel never flickers.
  useEffect(() => {
    if (!act) return;
    actAt.current = performance.now();
    openModal(actDlg.current, '[data-act-title]');
    // Kit v54 (D-474 A, mockup P4): the ayah the panel acts on is marked (tint and start edge) and
    // brought just above the panel, or to the top under the header when it is taller than the room
    // left, in one jump. The page lock (D-425) does not stop a scroll
    // made by the page itself.
    const row = rowOf(act);
    if (!row) return;
    row.classList.add('ayah-chosen');
    const place = () => {
      const sheet = actDlg.current?.getBoundingClientRect();
      if (!sheet) return;
      const r = row.getBoundingClientRect();
      const top = headerBottom() + 8, bottom = sheet.top - 8;
      const delta = r.height > bottom - top ? r.top - top : r.bottom > bottom ? r.bottom - bottom : r.top < top ? r.top - top : 0;
      // A jump, not a glide: the panel's page lock (D-425, D-412) must not meet a scroll still running.
      if (Math.abs(delta) > 1) window.scrollBy({ top: delta, behavior: 'instant' as ScrollBehavior });
    };
    requestAnimationFrame(place);
    return () => row.classList.remove('ayah-chosen');
  }, [act]);

  function playFrom(a: number) {
    if (!engine) return;
    engine.start('surah', s, a, info);
    if (offline(engine)) { say({ key: 'audioOffline' }); return; }
    closeAct();
  }
  // As the per-ayah play button of kit v37 (audioPlayAyah, TOG-1, QA v25 FIND-E): the ayah being
  // played pauses; any other ayah starts alone.
  function playAyah(a: number, close: () => void, onOffline: () => void) {
    if (!engine) return;
    const now = engine.get();
    if (now.s === s && now.mode !== 'idle' && now.current === a && !engine.el.paused) { engine.el.pause(); close(); return; }
    engine.start('ayah', s, a, info);
    if (offline(engine)) { onOffline(); return; }
    close();
  }
  function toggleBookmark(a: number) {
    const x = st.current;
    if (isBookmarked(load(x).saves, [s, a])) say({ key: removeBookmark(x, [s, a]) === 'failed' ? 'saveFailed' : 'removed' });
    else {
      const r = addBookmark(x, [s, a]);
      say({ key: r === 'saved' || r === 'exists' ? 'saved' : r === 'limit' ? 'limit' : 'saveFailed' });
    }
    syncMarks();
  }
  // Kit v55 (D-505, D-507 SP-1, SP-2): share the ayah as an image. The text is the ayah element's
  // own text (the build checks it equals RIFQ's file byte for byte); the image module draws only
  // slices of it and checks the cut before drawing. The panel closes; the share sheet returns focus
  // to the ayah's actions button.
  function shareImage(a: number) {
    const el = document.querySelector(`p.ayah[data-r="${s}:${a}"]`);
    const src = el?.textContent ?? '';
    if (!src) return;
    const j = juzOk ? juzOfAyah(juz, s, a) : 0;
    const t1 = t(lang, 'ayahActionsTitle', { name, a });
    const t2 = j ? t(lang, 'ayahActionsSub', { s, a, j }) : `${s}:${a}`;
    const opener = rowOf(a)?.querySelector<HTMLElement>('button.ayah-act') ?? null;
    closeAct(false);
    void import('../client/share-sheet.ts').then((m) => m.openShare({
      lang, sub: t2, previewRef: t1, primary: 'shareBtn', verify: () => m.verify([el]),
      cards: [{ lang, what: `${s}-${a}`, t1, t2, body: { kind: 'flow', font: 'quran', src }, sources: [t(lang, 'shareQuranSource', { quranSource: t(lang, 'quranSourceShort') })] }],
    }, opener));
  }
  function copy(a: number) {
    const ref = `${s}:${a}`;
    const clip = typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
    if (!clip?.writeText) { say({ key: 'copyFailed', ref: true }); return; }
    clip.writeText(ref).then(() => say({ key: 'copied', ref: true }), () => say({ key: 'copyFailed', ref: true }));
  }

  // ----- the Tafseer panel -----
  const viaRouter = () => !!document.querySelector('meta[name="astro-view-transitions-enabled"]') && !!history.state;
  function openTf(a: number, push: boolean) {
    if (!tafseer || a < 1 || a > count) return;
    tfOpen.current = true;
    tfLast.current = a;
    setTfStart(a); setTfA(a); setTfText(textOf(a)); setTfMsg('');
    setTfKey((k) => k + 1);
    reveal(a);
    if (!push) return;
    // P-6: one history entry, marked with the page it was opened on, so Close can go Back to it.
    const url = `${location.pathname}${hashOf(a, true)}`;
    const base = location.pathname;
    try {
      if (viaRouter()) {
        // Through Astro's router, so its own Back and Forward handling knows the entry (it stays on
        // this page and only restores the scroll position); then the entry gets today's scroll.
        void navigate(url);
        history.replaceState({ ...history.state, rifqTfBase: base, scrollX, scrollY }, '');
      } else history.pushState({ ...(history.state ?? {}), rifqTfBase: base }, '', url);
    } catch { /* the panel still works without the history entry */ }
  }
  // Back (or Close, which goes Back to the entry before the panel) ends here (AC46, P-7).
  function finishTf() {
    const a = tfLast.current;
    tfOpen.current = false;
    closeModal(tfDlg.current);
    setTfA(0);
    setTfMsg('');
    if (a) { reveal(a); focusAct(a); }
  }
  function closeTf() {
    const state = history.state as { rifqTfBase?: string } | null;
    if (state?.rifqTfBase === location.pathname && tfRe.test(location.hash)) { history.back(); return; }
    // Opened from a link, or moved here across a surah edge: the entry stays, without the panel.
    try {
      const { rifqTfBase: _drop, ...keep } = (state ?? {}) as Record<string, unknown>;
      history.replaceState(state ? keep : null, '', hashOf(tfLast.current));
    } catch { /* nothing else to undo */ }
    finishTf();
  }
  useEffect(() => { if (tfA && tfOpen.current) openModal(tfDlg.current, '[data-tfp-title]'); }, [tfA]);

  // The host given to TafseerView (one per opening).
  const host = useMemo<TafseerHost>(() => ({
    start: tfStart,
    show: (n, focus) => {
      // Kit v43 (RQ-009 AC29): an ayah on another Mushaf page: that page opens behind the panel.
      if (mushaf && !rowOf(n)) { const to = pageHref(lang, s, n, true); if (to) { goReplace(to); return; } }
      tfLast.current = n;
      setTfA(n);
      setTfText(textOf(n));
      setTfMsg('');
      try { if (tfRe.test(location.hash)) history.replaceState(history.state, '', hashOf(n, true)); } catch { /* still works */ }
      reveal(n);
      if (focus) requestAnimationFrame(() => tfDlg.current?.querySelector<HTMLElement>('[data-tf-ref]')?.focus());
    },
    edge: (dir) => {
      const to = dir < 0 ? `${surahPath(lang, s - 1)}#a${prevCount};tafseer` : `${surahPath(lang, s + 1)}#a1;tafseer`;
      goReplace(mushaf ? (asPageHref(to) ?? to) : to);
    },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [tfKey]);

  // ----- wiring on the reader page -----
  useEffect(() => {
    const list = document.querySelector<HTMLElement>(`ol.ayat[data-surah="${s}"]`);
    // The actions buttons keep their space while pending, so showing them moves no text.
    for (const b of document.querySelectorAll<HTMLButtonElement>('button.ayah-act')) { b.removeAttribute('data-pending'); b.removeAttribute('tabindex'); }
    syncMarks();
    let down: { x: number; y: number; t: number } | null = null;
    let pend = 0;
    const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; };
    const onClick = (e: MouseEvent) => {
      const el = e.target as Element;
      const btn = el.closest<HTMLButtonElement>('button.ayah-act');
      if (btn) { openAct(Number(btn.dataset.act), e.detail > 0 ? 'pointer' : 'key'); return; }
      const row = el.closest<HTMLElement>('li.ayah-row');
      if (!row || el.closest('a, button, input, summary, [data-bm-mark]')) return;
      // AC26: a long press, a drag or a text selection does not open the panel.
      const sel = getSelection();
      if (sel && !sel.isCollapsed && sel.toString().trim()) return;
      if (down && e.detail > 0 && (performance.now() - down.t > 600 || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10)) return;
      // Kit v39 (QA v38 FIND-BX): a double (or triple) click or tap selects a word (or line) as usual
      // and opens nothing. A pointer click on the ayah opens the panel only after the double-click
      // interval has passed with no second click; the second click cancels it. A click with no
      // pointer (detail 0: keyboard, assistive technology) opens at once, as does the actions button.
      clearTimeout(pend);
      if (e.detail > 1) { pend = 0; return; }
      const a = Number(row.dataset.a);
      if (e.detail === 0) { openAct(a, 'key'); return; }
      pend = window.setTimeout(() => {
        pend = 0;
        const sel2 = getSelection();
        if (sel2 && !sel2.isCollapsed && sel2.toString().trim()) return;
        openAct(a, 'pointer');
      }, DOUBLE_CLICK_MS);
    };
    list?.addEventListener('pointerdown', onDown, { passive: true });
    list?.addEventListener('click', onClick);
    // V39-H1: the last kind of input on the page (capture, so dialogs and the dimmed area count).
    const onAnyPointer = () => { lastInput.current = 'pointer'; };
    const onAnyKey = () => { lastInput.current = 'key'; };
    document.addEventListener('pointerdown', onAnyPointer, { capture: true, passive: true });
    document.addEventListener('keydown', onAnyKey, { capture: true });
    const onStorage = () => syncMarks();
    window.addEventListener('storage', onStorage);
    if (JOURNEY_BUILT) document.addEventListener(NOTES_EVENT, onStorage);
    // D-411 A: placed again when the text reflows (text size, width, font load).
    let ro: ResizeObserver | null = null;
    const replace = () => placeMushafMarks();
    if (JOURNEY_BUILT && mushaf) {
      // FIND-ET: each surah part watches its own list.
      const flow = list?.classList.contains('mp-flow') ? list : null;
      if (flow && typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(replace); ro.observe(flow); }
      void document.fonts?.ready.then(replace);
      addEventListener('resize', replace);
    }
    const onPop = () => {
      const m = tfRe.exec(location.hash);
      // A link to another ayah's panel on this page (a hash change) shows that ayah.
      if (m) { const k = Number(m[1]); if (!tfOpen.current || k !== tfLast.current) openTf(k, false); return; }
      if (tfOpen.current) finishTf();
    };
    window.addEventListener('popstate', onPop);
    window.addEventListener('hashchange', onPop);
    // AC48: a link of the P-6 form opens the reader with the panel on that ayah.
    const m = tfRe.exec(location.hash);
    if (m) openTf(Number(m[1]), false);
    return () => {
      list?.removeEventListener('pointerdown', onDown);
      list?.removeEventListener('click', onClick);
      document.removeEventListener('pointerdown', onAnyPointer, { capture: true });
      document.removeEventListener('keydown', onAnyKey, { capture: true });
      clearTimeout(pend);
      window.removeEventListener('storage', onStorage);
      if (JOURNEY_BUILT) document.removeEventListener(NOTES_EVENT, onStorage);
      ro?.disconnect();
      removeEventListener('resize', replace);
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('hashchange', onPop);
      delete document.documentElement.dataset.panel;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, count, lang]);

  // AC35, P-7: the D-062 rule waits while a panel is open.
  useEffect(() => {
    const root = document.documentElement;
    if (act || tfA || noteA) root.dataset.panel = '1'; else delete root.dataset.panel;
  }, [act, tfA, noteA]);

  const playingAyah = (a: number) => snap.s === s && snap.mode !== 'idle' && snap.current === a && snap.playing;
  const msgNode = (m: Msg, a: number): ReactNode => (m ? (m.ref ? fill(lang, m.key, { ref: refNode(s, a) }) : t(lang, m.key)) : null);

  // ----- the actions panel's content -----
  let actBody: ReactNode = null;
  if (act) {
    const a = act;
    void bmTick;
    const on = isBookmarked(load(st.current).saves, [s, a]);
    const j = juzOk ? juzOfAyah(juz, s, a) : 0;
    const pa = playingAyah(a);
    actBody = (
      <div className="sheet-in" data-a={a}>
        <div className="sheet-grab" aria-hidden="true" />
        <div className="sheet-head">
          <div className="sheet-titles">
            <h2 className="sheet-title" tabIndex={-1} data-act-title>{fill(lang, 'ayahActionsTitle', { name: <bdi lang={nameLang}>{name}</bdi>, a: <bdi dir="ltr">{a}</bdi> })}</h2>
            <p className="sheet-sub" data-act-sub>{j ? fill(lang, 'ayahActionsSub', { ref: refNode(s, a, { 'data-act-ref': '' }), j: <bdi dir="ltr">{j}</bdi> }) : refNode(s, a, { 'data-act-ref': '' })}</p>
          </div>
          <button type="button" className="btn icon-btn sheet-close" data-act-close aria-label={t(lang, 'close')} title={t(lang, 'close')} onClick={() => closeAct()}>{closeIcon}</button>
        </div>
        <div className="act-grid" data-act-list>
          {audio && <button type="button" className="act-btn act-primary" data-act-play-from disabled={!engine} onClick={() => playFrom(a)}>
            <svg width="22" height="22" viewBox="0 0 26 24" aria-hidden="true" focusable="false"><path d="M4 4.5v15l10-7.5z" fill="currentColor" /><path d="M17 6h6M17 12h6M17 18h6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
            <span>{t(lang, 'playFromHere')}</span></button>}
          {tafseer && <button type="button" className="act-btn act-soft" data-act-tafseer onClick={() => { closeAct(false); openTf(a, true); }}>
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M2 5h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H2zM22 5h-7a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h8z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>
            <span>{t(lang, 'tafseerTitle')}</span></button>}
          {audio && <button type="button" className="act-btn" data-act-play-ayah data-state={pa ? 'playing' : 'idle'} disabled={!engine} onClick={() => playAyah(a, () => closeAct(), () => say({ key: 'audioOffline' }))}>
            {pa ? pauseIcon : playIcon}
            <span>{t(lang, pa ? 'audioPauseAyah' : 'audioPlayAyah', { a })}</span></button>}
          <button type="button" className="act-btn" data-act-bookmark aria-pressed={on} onClick={() => toggleBookmark(a)}>
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 3h12v18l-6-4-6 4z" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>
            <span>{t(lang, on ? 'removeBookmarkShort' : 'addBookmark')}</span></button>
          {JOURNEY_BUILT && notes.current && !notes.current.bad && (() => { const has = notes.current!.keys.has(`${s}:${a}`); return (
            <button type="button" className="act-btn" data-act-note-btn={has ? 'edit' : 'add'} onClick={() => openNote(a)}>
              {noteIcon(has)}<span>{t(lang, has ? 'noteEdit' : 'noteAdd')}</span></button>); })()}
          <button type="button" className="act-btn" data-act-copy onClick={() => copy(a)}>
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="8" y="8" width="12" height="12" rx="2" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
            <span>{fill(lang, 'copyRef', { ref: refNode(s, a) })}</span></button>
          <button type="button" className="act-btn" data-act-share-image aria-label={t(lang, 'shareImageAyahSr', { a })} onClick={() => shareImage(a)}>
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M5 13v6.5h14V13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <span>{t(lang, 'shareImage')}</span></button>
        </div>
        {/* Kit v54 (D-478 A): no privacy sentence in the panel (it is on Saved and Settings). */}
        <p className="msg sheet-status" role="status" aria-live="polite" data-act-status>{msgNode(msg, a)}</p>
      </div>
    );
  }

  // ----- the Tafseer panel's content -----
  let tfBody: ReactNode = null;
  if (tfA) {
    const a = tfA;
    const pa = playingAyah(a);
    tfBody = (
      <div className="sheet-in" data-a={a}>
        <div className="sheet-grab" aria-hidden="true" />
        <div className="sheet-head">
          <h2 id="tfp-title" className="sheet-title" tabIndex={-1} data-tfp-title>{fill(lang, 'tafseerPanelTitle', { name: <bdi lang={nameLang}>{name}</bdi>, a: <bdi dir="ltr">{a}</bdi> })}</h2>
          {audio && <button type="button" className="btn icon-btn" data-tfp-play data-state={pa ? 'playing' : 'idle'} disabled={!engine}
            aria-label={t(lang, pa ? 'audioPauseAyah' : 'audioPlayAyah', { a })} title={t(lang, pa ? 'audioPauseAyah' : 'audioPlayAyah', { a })}
            onClick={() => playAyah(a, () => undefined, () => setTfMsg(t(lang, 'audioOffline')))}>{pa ? pauseIcon : playIcon}</button>}
          <button type="button" className="btn icon-btn sheet-close" data-tfp-close aria-label={t(lang, 'closeTafseer')} title={t(lang, 'closeTafseer')} onClick={closeTf}>{closeIcon}</button>
        </div>
        <div className="sheet-body">
          <p className="tfp-links"><a href={mushaf ? pageHref(other, s, a, true) : `${surahPath(other, s)}#a${a};tafseer`} data-view-keep lang={other} hrefLang={other} aria-label={t(lang, 'otherLangLabel')} data-tfp-lang>{t(lang, 'otherLang')}</a></p>
          <p className="msg alert tfp-status" role="status" aria-live="polite" data-tfp-status>{tfMsg}</p>
          {dev && <p className="msg" role="note" data-tafseer-dev><BidiText text={t(lang, 'tafseerDevNote')} lang={lang} /></p>}
          <section className="tf-section tf-quran" aria-labelledby="tfp-quran-h" data-tf-quran>
            <h2 id="tfp-quran-h">{t(lang, 'quranSection')}</h2>
            <ol className="tf-ayat" data-surah={s}>
              <li className="tf-row" data-a={a}>
                <p className="tf-ref" tabIndex={-1} data-tf-ref><bdi lang={nameLang}>{name}</bdi>{t(lang, 'resultRef', { s, a })}</p>
                <p className="ayah" lang="ar" dir="rtl" translate="no" data-r={`${s}:${a}`} data-tfp-ayah>{tfText}</p>
              </li>
            </ol>
          </section>
          <section className="tf-section tf-tafseer" aria-labelledby="tfp-tafseer-h" data-tf-tafseer>
            <h2 id="tfp-tafseer-h">{t(lang, 'tafseerSection')}</h2>
            <TafseerView key={tfKey} lang={lang} s={s} count={count} prevCount={prevCount} last={last} dev={dev} host={host} />
          </section>
        </div>
      </div>
    );
  }

  return (
    <>
      <dialog ref={actDlg} className="sheet" aria-modal="true" aria-label={act ? t(lang, 'ayahActions', { a: act }) : undefined} data-ayah-panel
        onCancel={(e) => { e.preventDefault(); closeAct(); }} onClose={() => { if (actA.current) closeAct(); }}
        onClick={(e) => { if (e.target === e.currentTarget && !(e.detail > 1 && performance.now() - actAt.current < 800)) closeAct(); }} onKeyDown={trap}>{actBody}</dialog>
      {tafseer && <dialog ref={tfDlg} className="sheet sheet-tall" aria-modal="true" aria-labelledby={tfA ? 'tfp-title' : undefined} data-tf-panel
        onCancel={(e) => { e.preventDefault(); closeTf(); }} onClose={() => { if (tfOpen.current) closeTf(); }}
        onClick={(e) => { if (e.target === e.currentTarget) closeTf(); }} onKeyDown={trap}>{tfBody}</dialog>}
      {JOURNEY_BUILT && NoteComp && noteA > 0 && <NoteComp key={noteA} lang={lang} s={s} a={noteA} name={name} ayahText={textOf(noteA)} onDone={(r) => noteDone(noteA, r)} />}
      {JOURNEY_BUILT && <p className="sr-only" role="status" aria-live="polite" data-nt-status>{noteMsg}</p>}
    </>
  );
}
