// Kit v55 (D-505 to D-509, SP-2, SP-3, SP-7, SP-9, SP-15, builder notes 3 and 4): the share preview
// sheet, a modal <dialog> built here (no framework), loaded on the first share. The image is made when
// the sheet opens and again when the size or the long-text choice changes, so the Share tap shares a
// file that is ready (Safari runs navigator.share only straight from a tap). Files only, no text. If
// the device cannot share files: Save (a download link) and, where the browser has ClipboardItem, Copy.
// Nothing is sent anywhere. Focus goes to the heading and back to the opener on close.
import { t, type Key, type Lang } from '../../core/strings.ts';
import { cardFonts, make, options, ShareError, type Card, type Made } from './share-image.ts';
import { FOCUSABLE } from './modal.ts';
export { verifySource as verify } from './source-check.ts';

export type ShareReq = {
  lang: Lang;
  sub: string; // the sheet's second line: the reference
  cards: Card[]; // one card, or one per surah (items 70, 76, 99: SP-11)
  primary: 'shareBtn' | 'shareImageBtn';
  textShare?: () => void; // duas and adhkar: the D-438 text share, unchanged (SP-3)
  previewRef: string; // {ref} of the preview's alt text
  // Kit v55.1 (QA v55 FIND-GS): true when every text the cards draw equals RIFQ's build-time data
  // (verifySource in source-check.ts). False: nothing is drawn or shared (data-share-check="source").
  verify?: () => Promise<boolean>;
};
const SIZE_KEY = 'rifq.shareSize';
type Size = 'portrait' | 'square';
const readSize = (): Size => { try { return localStorage.getItem(SIZE_KEY) === 'square' ? 'square' : 'portrait'; } catch { return 'portrait'; } };
const writeSize = (s: Size) => { try { localStorage.setItem(SIZE_KEY, s); } catch { /* a convenience only */ } };
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...kids: (Node | string)[]) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  e.append(...kids);
  return e;
};
const shareIcon = () => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('width', '20'); s.setAttribute('height', '20'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false'); s.innerHTML = '<path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M5 13v6.5h14V13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'; return s; };

let open: HTMLDialogElement | null = null;
export async function openShare(req: ShareReq, opener: HTMLElement | null) {
  if (open) return;
  const { lang } = req;
  const T = (k: Key, v?: Record<string, string | number>) => t(lang, k, v);
  let size: Size = readSize();
  let long: 'several' | 'one' = 'several';
  let made: Made[] = [];
  let seq = 0;

  const d = el('dialog', { class: 'sheet sheet-tall share-sheet', 'aria-modal': 'true', 'aria-labelledby': 'sh-h', 'data-share-sheet': '', dir: lang === 'ar' ? 'rtl' : 'ltr', lang });
  const h = el('h2', { id: 'sh-h', class: 'sheet-title', tabindex: '-1', 'data-share-title': '' }, T('shareSheetTitle'));
  const sub = el('p', { class: 'sheet-sub', 'data-share-sub': '' }, req.sub);
  const close = el('button', { type: 'button', class: 'btn icon-btn sheet-close', 'aria-label': T('close'), title: T('close'), 'data-share-close': '' });
  close.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
  const prev = el('div', { class: 'share-prev', 'data-share-prev': '' });
  const partsNote = el('p', { class: 'hint share-parts-note', 'data-share-parts-note': '', hidden: '' });
  const radio = (name: string, value: string, label: string, extra = '') => {
    const i = el('input', { type: 'radio', name, value, [`data-share-${name}`]: value });
    const l = el('label', { class: 'ap-choice set-radio' }, i, ' ', label, ...(extra ? [' ', el('bdi', { dir: 'ltr' }, extra)] : []));
    return { i: i as HTMLInputElement, l };
  };
  const sp = radio('size', 'portrait', T('shareSizePortrait'), '4:5'), sq = radio('size', 'square', T('shareSizeSquare'), '1:1');
  const sizeSet = el('fieldset', { class: 'share-seg', 'data-share-sizes': '' }, el('legend', {}, T('shareSizeLegend')), sp.l, sq.l);
  const lsev = radio('long', 'several', T('shareSeveralImages')), lone = radio('long', 'one', T('shareOneImage'));
  const tallNote = el('p', { class: 'hint', 'data-share-tall-note': '', hidden: '' }, T('shareOneTallNote'));
  const longSet = el('fieldset', { class: 'share-seg', 'data-share-longs': '', hidden: '' }, el('legend', {}, T('shareLongLegend')), lsev.l, lone.l, tallNote);
  const go = el('button', { type: 'button', class: 'btn primary', 'data-share-go': '', disabled: '' }, shareIcon(), el('span', {}, T(req.primary)));
  const textBtn = req.textShare ? el('button', { type: 'button', class: 'btn', 'data-share-text': '' }, T('shareTextBtn')) : null;
  const save = el('button', { type: 'button', class: 'btn', 'data-share-save': '', disabled: '' }, T('shareSaveImage'));
  const canCopy = typeof (window as unknown as { ClipboardItem?: unknown }).ClipboardItem === 'function' && !!navigator.clipboard?.write;
  const copy = canCopy ? el('button', { type: 'button', class: 'btn', 'data-share-copy': '', disabled: '' }, T('shareCopyImage')) : null;
  const hold = el('p', { class: 'hint', 'data-share-hold': '', hidden: '' }, T('shareHoldToSave'));
  const status = el('p', { class: 'msg sheet-status', role: 'status', 'aria-live': 'polite', 'data-share-status': '' });
  const btns = el('div', { class: 'share-btns' }, go, ...(textBtn ? [textBtn] : []), save, ...(copy ? [copy] : []));
  const head = el('div', { class: 'sheet-head' }, el('div', { class: 'sheet-titles' }, h, sub), close);
  d.append(el('div', { class: 'sheet-in' }, el('div', { class: 'sheet-grab', 'aria-hidden': 'true' }), head, el('div', { class: 'sheet-body' }, prev, partsNote, sizeSet, longSet, btns, hold, status)));
  document.body.append(d);
  open = d;

  const revoke = () => { for (const m of made) for (const u of m.urls) URL.revokeObjectURL(u); };
  const files = () => made.flatMap((m) => m.files);
  const setBusy = (b: boolean) => { for (const x of [go, save, copy]) if (x) (x as HTMLButtonElement).disabled = b; };
  const fail = (check?: string) => {
    d.dataset.shareState = 'failed';
    if (check !== undefined) d.dataset.shareCheck = check;
    prev.replaceChildren();
    status.textContent = T('shareFailed');
    setBusy(true);
  };
  const sourceOk = (req.verify ?? (() => Promise.resolve(true)))().catch(() => false);
  const render = async () => {
    const my = ++seq;
    d.dataset.shareState = 'preparing';
    setBusy(true);
    status.textContent = T('sharePreparing');
    sp.i.checked = size === 'portrait'; sq.i.checked = size === 'square';
    // FIND-GS: the texts are RIFQ's (build-time SHA-256), else nothing is planned or drawn.
    if (!(await sourceOk)) { if (my === seq) fail('source'); return; }
    // FIND-GT: the fonts are loaded and checked before the plan is measured.
    try { for (const c of req.cards) await cardFonts(c); } catch { if (my === seq) fail(); return; }
    if (my !== seq) return;
    // The long-text choice shows only when the text needs it (SP-15): a single flow card whose fixed
    // fit fails and that can be both several images and one tall image.
    const o = req.cards.length === 1 ? options(req.cards[0], size) : null;
    longSet.hidden = !o?.needsChoice;
    lsev.i.checked = long === 'several'; lone.i.checked = long === 'one';
    const tall = !!o && !o.plan?.fixed && (long === 'one' ? o.tall : !o.several && o.tall);
    tallNote.hidden = !tall;
    sp.i.disabled = sq.i.disabled = tall;
    try {
      const next: Made[] = [];
      for (const c of req.cards) next.push(await make(c, size, long));
      if (my !== seq) { for (const m of next) for (const u of m.urls) URL.revokeObjectURL(u); return; }
      revoke();
      made = next;
      prev.replaceChildren(...made.flatMap((m) => m.urls).map((u, i, all) => el('img', { src: u, alt: T('sharePreviewAlt', { ref: req.previewRef }) + (all.length > 1 ? ` (${T('sharePartOf', { i: i + 1, n: all.length })})` : ''), 'data-share-img': String(i + 1) })));
      const n = files().length;
      prev.classList.toggle('share-prev-many', n > 1);
      partsNote.hidden = !(n > 1 && req.cards.length === 1);
      if (n > 1) partsNote.textContent = T(n === 2 ? 'sharePartsN_two' : 'sharePartsN_few', { n }) /* n is 2 to 4 (MAX_PARTS) */;
      save.textContent = T(n > 1 ? 'shareSaveImages' : 'shareSaveImage');
      if (copy) copy.hidden = n > 1;
      const canFiles = !!navigator.canShare?.({ files: files() });
      hold.hidden = canFiles;
      d.dataset.shareState = 'ready';
      d.dataset.shareParts = String(n);
      d.dataset.shareMode = made.length === 1 ? made[0].mode : 'several';
      d.dataset.shareLines = made.map((m) => m.lines.join('+')).join(',');
      d.dataset.sharePx = String(made[0]?.px ?? '');
      d.dataset.shareNames = files().map((f) => f.name).join(' ');
      d.dataset.shareCheck = made.every((m) => m.check) ? 'ok' : 'failed';
      status.textContent = '';
      setBusy(false);
    } catch (e) {
      if (my !== seq) return;
      fail(e instanceof ShareError && e.message === 'check' ? 'failed' : undefined);
    }
  };
  const saveAll = () => {
    for (const f of files()) {
      const u = URL.createObjectURL(f);
      const a = el('a', { href: u, download: f.name, rel: 'noopener' });
      a.style.display = 'none'; // CSSOM, not a style attribute (the CSP allows no inline style)
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 30000);
    }
    // D-515 (QA v55 FIND-GY): the plural message after saving 2 to 4 images.
    status.textContent = T(files().length > 1 ? 'shareSavedMany' : 'shareSaved');
  };
  const done = () => {
    if (!open) return;
    seq++;
    revoke();
    try { d.close(); } catch { /* already closed */ }
    d.remove();
    open = null;
    opener?.focus?.({ preventScroll: true });
  };

  go.addEventListener('click', () => {
    if (d.dataset.shareState !== 'ready') return;
    const fs = files();
    // From the tap itself, with no await before it (Safari); files only (builder note 3).
    if (navigator.canShare?.({ files: fs }) && navigator.share) {
      navigator.share({ files: fs }).catch((e: unknown) => { if ((e as { name?: string })?.name !== 'AbortError') saveAll(); });
    } else saveAll();
  });
  save.addEventListener('click', () => { if (d.dataset.shareState === 'ready') saveAll(); });
  copy?.addEventListener('click', () => {
    const f = files()[0];
    if (!f) return;
    const C = (window as unknown as { ClipboardItem: new (x: Record<string, Blob>) => ClipboardItem }).ClipboardItem;
    navigator.clipboard.write([new C({ 'image/png': f })]).then(() => { status.textContent = T('shareImageCopied'); }, () => { status.textContent = T('shareFailed'); });
  });
  textBtn?.addEventListener('click', () => { const ts = req.textShare!; done(); ts(); });
  close.addEventListener('click', done);
  d.addEventListener('cancel', (e) => { e.preventDefault(); done(); });
  d.addEventListener('click', (e) => { if (e.target === d) done(); });
  d.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const f = [...d.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.getClientRects().length > 0);
    if (!f.length) return;
    const i = f.indexOf(document.activeElement as HTMLElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
  });
  for (const r of [sp.i, sq.i]) r.addEventListener('change', () => { size = r.value === 'square' ? 'square' : 'portrait'; writeSize(size); void render(); });
  for (const r of [lsev.i, lone.i]) r.addEventListener('change', () => { long = r.value === 'one' ? 'one' : 'several'; void render(); });

  const x = scrollX, y = scrollY;
  try { d.showModal(); } catch { d.setAttribute('open', ''); }
  h.focus({ preventScroll: true });
  if (scrollX !== x || scrollY !== y) window.scrollTo({ left: x, top: y, behavior: 'instant' as ScrollBehavior });
  await render();
}
