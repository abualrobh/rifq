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
import { DUA_AUDIO, getEngine } from '../client/recitation.ts';
// Kit v56 (RQ-014 v1.3): the duas audio module, loaded when the page has a dua Play or save box.
type DuaAudio = typeof import('../client/duas-audio.ts');
import type { Block, Card } from '../client/share-image.ts';

type Msg = { text: string; alert: boolean; seq: number } | null;

// The share text of one item card (RQ-014 "Share"): the ayat (each as stored, joined by a space) or
// the source text, then the two lines.
export function itemShareText(card: HTMLElement, btn: HTMLElement): string {
  const ayat = [...card.querySelectorAll<HTMLElement>('[data-du-q] p.ayah')].map((p) => p.textContent ?? '');
  const body = ayat.length ? ayat.join(' ') : card.querySelector<HTMLElement>('[data-du-text]')?.textContent ?? '';
  return shareText([body, btn.dataset.line2 ?? '', btn.dataset.line3 ?? '']);
}

// Kit v55 (SP-3, SP-10, SP-11, SP-12): the image cards of one item, from the item's own elements
// (the text as stored, RIFQ's ayat as the reader shows them) and the data the page gives on the Share
// button. Items 70, 76 and 99: one surah per image, with its title and the basmala (D-512), the
// source text before (99) or after it on the first or last image.
// Kit v55.1 (FIND-GS): `used` receives every element whose text is drawn, for verifySource.
export function hisnCards(lang: Lang, card: HTMLElement, b: HTMLElement, used: Element[] = []): Card[] {
  const tx = (e: Element | null) => { if (e) used.push(e); return e?.textContent ?? ''; };
  const d = b.dataset;
  const base = { lang, t1: d.shareT1 ?? '', t2: d.shareT2 ?? '' };
  const quranSrc = t(lang, 'shareQuranSource', { quranSource: t(lang, 'quranSourceShort') }), hisnSrc = t(lang, 'shareHisnSource');
  const pill = d.sharePill || undefined;
  const surahs = [...card.querySelectorAll<HTMLElement>('[data-du-surah]')];
  if (surahs.length) {
    const before = card.querySelector('[data-du-cut$=":before"]'), after = card.querySelector('[data-du-cut$=":after"]');
    return surahs.map((sec, i) => {
      const blocks: Block[] = [];
      if (i === 0 && before) blocks.push({ font: 'text', src: tx(before) });
      blocks.push({ font: 'title', src: tx(sec.querySelector('[data-du-surah-title]')), dir: lang === 'ar' ? 'rtl' : 'ltr' });
      blocks.push({ font: 'quran', src: tx(sec.querySelector('[data-du-basmala]')) });
      blocks.push({ font: 'quran', src: [...sec.querySelectorAll('p.ayah')].map((e) => tx(e)).join(' ') });
      if (i === surahs.length - 1 && after) blocks.push({ font: 'text', src: tx(after) });
      return { ...base, what: `hisn-${d.id ?? ''}-${i + 1}of${surahs.length}`, t3: t(lang, 'sharePartOf', { i: i + 1, n: surahs.length }), body: { kind: 'blocks', blocks: blocks.filter((x) => x.src) }, pill: i === surahs.length - 1 ? pill : undefined, sources: [quranSrc, hisnSrc] } as Card;
    });
  }
  const ayat = [...card.querySelectorAll('[data-du-q] p.ayah')].map((e) => tx(e));
  if (ayat.length) return [{ ...base, what: `hisn-${d.id ?? ''}`, body: { kind: 'flow', font: 'quran', src: ayat.join(' ') }, pill, refs: card.querySelector('[data-du-ref]')?.textContent || undefined, sources: [quranSrc, hisnSrc] }];
  const text = tx(card.querySelector('[data-du-text]'));
  if (!text) return [];
  const refs = card.querySelector('.du-ayat')?.textContent ?? undefined;
  return [{ ...base, what: `hisn-${d.id ?? ''}`, body: { kind: 'flow', font: 'text', src: text }, pill, refs, sources: [hisnSrc] }];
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
    for (const b of document.querySelectorAll<HTMLElement>('.du-btn[data-pending]:not([data-du-audio]):not([data-du-chapter-play])')) { b.removeAttribute('data-pending'); b.removeAttribute('tabindex'); }
    sync(); paint();
    const off = eng?.subscribe(paint);
    // Kit v57 (D-590): the hub's dua of the day, taller than three of its own lines at the reader's
    // size, is clamped to three lines with a fade; «duaMore» opens it in place and becomes «duaLess».
    // Nothing is added to the text, and the whole text stays for screen readers (CSS only).
    // Kit v57.1 (QA FIND-IA): the clamp itself is CSS from the first paint (global.css); here a short
    // item loses the fade and keeps «duaMore» invisible in its room, a tall one shows «duaMore», and a
    // link in the hidden part stays out of the tab order (it is put back when in view or opened).
    const clamp = () => {
      for (const box of document.querySelectorAll<HTMLElement>('[data-du-clamp]')) {
        const btn = box.parentElement?.querySelector<HTMLButtonElement>('[data-du-more]');
        if (!btn || !box.offsetParent) continue;
        const open = btn.getAttribute('aria-expanded') === 'true';
        box.classList.toggle('is-open', open);
        box.classList.remove('is-short');
        const tall = open || box.scrollHeight > box.clientHeight + 2;
        box.classList.toggle('is-short', !tall);
        if (tall) { btn.removeAttribute('data-pending'); btn.removeAttribute('data-du-short'); btn.removeAttribute('tabindex'); }
        else { btn.setAttribute('data-du-short', ''); btn.setAttribute('tabindex', '-1'); }
        const bottom = box.getBoundingClientRect().bottom;
        for (const a of box.querySelectorAll<HTMLElement>('a[href]')) {
          if (!open && tall && a.getBoundingClientRect().bottom > bottom + 1) a.setAttribute('tabindex', '-1');
          else a.removeAttribute('tabindex');
        }
      }
    };
    clamp();
    const onMore = (e: MouseEvent) => {
      const btn = (e.target as Element | null)?.closest<HTMLButtonElement>('[data-du-more]');
      if (!btn || btn.hasAttribute('data-pending') || btn.hasAttribute('data-du-short')) return;
      const box = document.getElementById(btn.getAttribute('aria-controls') ?? '');
      if (!box) return;
      const open = btn.getAttribute('aria-expanded') !== 'true';
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.textContent = (open ? btn.dataset.labelLess : btn.dataset.labelMore) ?? '';
      clamp();
    };
    document.addEventListener('click', onMore);
    window.addEventListener('resize', clamp);
    // Kit v56: item and chapter Play show once the audio module is here (a press then starts at once,
    // inside the tap, as iPhone needs); the chapter's save box is wired.
    let da: DuaAudio | null = null, offDa: (() => void) | null = null, offSave: (() => void) | null = null, gone = false;
    if (DUA_AUDIO && eng && document.querySelector('[data-du-audio], [data-du-chapter-play], [data-du-save-box]')) {
      void import('../client/duas-audio.ts').then((m) => {
        if (gone || !m.paintButtons) return;
        da = m;
        offSave = m.mountSave(lang);
        offDa = eng.subscribe(m.paintButtons);
        m.paintButtons();
        for (const b of document.querySelectorAll<HTMLElement>('[data-du-audio][data-pending], [data-du-chapter-play][data-pending]')) { b.removeAttribute('data-pending'); b.removeAttribute('tabindex'); }
      }).catch(() => undefined);
    }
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
        // Kit v55 (D-505, SP-3): the one Share opens the share sheet, image first; the D-438 text
        // share is kept there unchanged (shareTextBtn).
        const textShare = async () => {
          const text = itemShareText(card, b);
          const r = await shareOrCopy(text);
          if (r === 'copied') say(t(lang, 'shareCopied'));
          else if (r === 'dialog') setCopy(text);
        };
        const used: Element[] = [];
        const cards = hisnCards(lang, card, b, used);
        if (!cards.length) { void textShare(); return; }
        void import('../client/share-sheet.ts').then((m) => m.openShare({ lang, sub: b.dataset.shareT1 ?? '', previewRef: b.dataset.shareT1 ?? '', primary: 'shareImageBtn', cards, textShare: () => void textShare(), verify: () => m.verify(used) }, b));
        return;
      }
      if (DUA_AUDIO && da && da.onPlayClick(b)) return;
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
    return () => { document.removeEventListener('click', onMore); window.removeEventListener('resize', clamp); gone = true; off?.(); offDa?.(); offSave?.(); document.removeEventListener('click', onClick); window.removeEventListener('storage', onStore); document.removeEventListener(DUAS_EVENT, sync); };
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
