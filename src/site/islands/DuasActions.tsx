// RQ-014 v1.1 (kit v51): the item buttons of a duas page and of Home's dua of the day (AC36 to
// AC49). One island per page; the buttons are in the static HTML (components/DuaItem.astro) and are
// shown once this island has loaded. Nothing here is sent anywhere.
//  - Save (D-451 A): a Quranic item toggles the bookmark of its first ayah in rifq.saves, as the
//    reader does (AC39); any other item toggles its id in rifq.duas (AC40). States follow changes in
//    other tabs (AC45). Failures show the existing messages (AC44).
//  - Share (D-438, AC47, AC48): Web Share with { text } only, else the clipboard, else a dialog with
//    the text selected. The text is the item's text as on the page (the stored code points) and the
//    two lines the page gives in data attributes.
//  - Play (AC36, AC37): ayat a to b with the reader's reciter through the tab's recitation engine,
//    which stops after b; the mini-player shows. Pause with a visible mark.
import { useEffect, useRef, useState } from 'react';
import { t, type Lang } from '../../core/strings.ts';
import { addBookmark, getStorage, isBookmarked, load, removeBookmark } from '../../core/store.ts';
import { DUAS_EVENT, DUAS_MAX, readDuas, shareOrCopy, shareText, toggleDua } from '../client/duas.ts';
import { closeModal, openModal, trap } from '../client/modal.ts';
import { getEngine } from '../client/recitation.ts';

type Msg = { text: string; alert: boolean; seq: number } | null;

// The share text of one item card (RQ-014 "Share"): the ayat (each as stored, joined by a space) or
// the source text, then the two lines.
export function itemShareText(card: HTMLElement, btn: HTMLElement): string {
  const ayat = [...card.querySelectorAll<HTMLElement>('[data-du-q] p.ayah')].map((p) => p.textContent ?? '');
  const body = ayat.length ? ayat.join(' ') : card.querySelector<HTMLElement>('[data-du-text]')?.textContent ?? '';
  return shareText([body, btn.dataset.line2 ?? '', btn.dataset.line3 ?? '']);
}

export default function DuasActions({ lang }: { lang: Lang }) {
  const [msg, setMsg] = useState<Msg>(null);
  const [copy, setCopy] = useState<string | null>(null);
  const seq = useRef(0);
  const say = (text: string, alert = false) => { seq.current++; setMsg({ text, alert, seq: seq.current }); };

  useEffect(() => {
    const st = getStorage(window);
    const sync = () => {
      const d = readDuas();
      const saves = load(st).saves;
      for (const b of document.querySelectorAll<HTMLButtonElement>('[data-du-save]')) {
        const on = b.dataset.duSave === 'quran' ? isBookmarked(saves, [Number(b.dataset.s), Number(b.dataset.a)]) : d.ids.includes(Number(b.dataset.id));
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        b.setAttribute('aria-label', (on ? b.dataset.labelOn : b.dataset.labelOff) ?? '');
      }
    };
    const eng = getEngine();
    const paint = () => {
      const s = eng?.get();
      for (const b of document.querySelectorAll<HTMLButtonElement>('[data-du-play]')) {
        const on = !!s && s.mode === 'ayah' && s.playing && s.s === Number(b.dataset.s) && s.current >= Number(b.dataset.a) && s.current <= Number(b.dataset.b);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        b.setAttribute('aria-label', (on ? b.dataset.labelPause : b.dataset.labelPlay) ?? '');
      }
    };
    for (const b of document.querySelectorAll<HTMLElement>('.du-btn[data-pending]')) { b.removeAttribute('data-pending'); b.removeAttribute('tabindex'); }
    sync(); paint();
    const off = eng?.subscribe(paint);
    const onClick = async (e: MouseEvent) => {
      const b = (e.target as Element | null)?.closest<HTMLButtonElement>('.du-btn');
      if (!b || b.hasAttribute('data-pending')) return;
      if (b.hasAttribute('data-du-save')) {
        if (b.dataset.duSave === 'quran') {
          const r: [number, number] = [Number(b.dataset.s), Number(b.dataset.a)];
          if (isBookmarked(load(st).saves, r)) say(t(lang, removeBookmark(st, r) === 'failed' ? 'saveFailed' : 'removed'), false);
          else { const x = addBookmark(st, r); say(t(lang, x === 'saved' || x === 'exists' ? 'saved' : x === 'limit' ? 'limit' : 'saveFailed'), x === 'failed'); }
        } else {
          const on = b.getAttribute('aria-pressed') !== 'true';
          const x = toggleDua(Number(b.dataset.id), on);
          if (x === 'limit') say(t(lang, 'hisnLimit', { max: DUAS_MAX }), true);
          else if (x !== 'ok') say(t(lang, 'saveFailed'), true);
        }
        sync();
        return;
      }
      if (b.hasAttribute('data-du-share')) {
        const card = b.closest<HTMLElement>('[data-du-item]');
        if (!card) return;
        const text = itemShareText(card, b);
        const r = await shareOrCopy(text);
        if (r === 'copied') say(t(lang, 'shareCopied'));
        else if (r === 'dialog') setCopy(text);
        return;
      }
      if (b.hasAttribute('data-du-play') && eng) {
        const s = Number(b.dataset.s), a = Number(b.dataset.a), z = Number(b.dataset.b);
        if (b.getAttribute('aria-pressed') === 'true') { eng.pauseOrResume(); return; }
        eng.start('ayah', s, a, { count: Number(b.dataset.count), names: { ar: b.dataset.nameAr ?? '', en: b.dataset.nameEn ?? '' } }, null, false, z);
      }
    };
    document.addEventListener('click', onClick);
    const onStore = (e: StorageEvent) => { if (e.key === null || e.key === 'rifq.duas' || e.key === 'rifq.saves') sync(); };
    window.addEventListener('storage', onStore);
    document.addEventListener(DUAS_EVENT, sync);
    return () => { off?.(); document.removeEventListener('click', onClick); window.removeEventListener('storage', onStore); document.removeEventListener(DUAS_EVENT, sync); };
  }, []);

  return (<>
    <p className="sr-only" role="status" aria-live="polite" data-du-status>{msg && !msg.alert ? msg.text : ''}</p>
    {msg?.alert && <p className="msg alert du-msg" role="alert" data-du-alert>{msg.text}</p>}
    {copy !== null && <CopyDialog lang={lang} text={copy} onClose={() => setCopy(null)} onCopied={() => { setCopy(null); say(t(lang, 'shareCopied')); }} />}
  </>);
}

// AC48: the last fallback. The text is shown selected in a read-only box, with Copy and Close.
function CopyDialog({ lang, text, onClose, onCopied }: { lang: Lang; text: string; onClose: () => void; onCopied: () => void }) {
  const d = useRef<HTMLDialogElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const back = useRef<Element | null>(null);
  useEffect(() => {
    back.current = document.activeElement;
    openModal(d.current, '[data-du-copy-text]');
    box.current?.select();
    const el = d.current;
    return () => { closeModal(el); (back.current as HTMLElement | null)?.focus?.({ preventScroll: true }); };
  }, []);
  const doCopy = async () => {
    box.current?.select();
    try { if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); onCopied(); return; } } catch { /* the text stays selected for the reader to copy */ }
    try { if (document.execCommand('copy')) { onCopied(); return; } } catch { /* as above */ }
  };
  return (
    <dialog ref={d} className="du-dlg du-copy" aria-modal="true" aria-labelledby="du-copy-h" data-du-copy onCancel={(e) => { e.preventDefault(); onClose(); }} onKeyDown={trap}>
      <h2 id="du-copy-h" tabIndex={-1} data-dlg-h>{t(lang, 'shareCopyTitle')}</h2>
      <textarea ref={box} className="du-copy-text" readOnly dir="rtl" lang="ar" rows={6} value={text} data-du-copy-text />
      <p className="du-dlg-actions">
        <button type="button" className="btn primary" onClick={() => void doCopy()} data-du-copy-btn>{t(lang, 'shareCopyBtn')}</button>
        <button type="button" className="btn" onClick={onClose} data-du-copy-close>{t(lang, 'close')}</button>
      </p>
    </dialog>
  );
}
