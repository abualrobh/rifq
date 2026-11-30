// Kit v45 (D-342 A; BA change note RQ-008-009-change-v45-v0.1, AC130 to AC150, P-25 to P-32): the
// reader header's surah button and the surah list over the page.
// - The static HTML holds a plain link to the surah index with the button's visible text (P-25,
//   AC133); this script turns it into a button (aria-haspopup="dialog", aria-expanded, AC132) in the
//   same place and size, so nothing moves (AC149).
// - The list is a modal bottom sheet (native dialog: the page behind is inert; focus stays inside,
//   AC134, AC136): the heading surahListTitle, a 44 px close button, the filter box with the surah
//   index's own matching code (core/index-filter.ts, AC137: D-064, D-091, D-092, D-105, D-050, D-072,
//   100 characters) and messages, and the 114 rows with the index rows' content (AC134). The current
//   surah (on a Mushaf page: the surah of its first ayah, P-26) is marked surahCurrent and
//   aria-current, scrolled into view and focused (AC135, AC136, P-27: the keyboard does not open).
// - Esc, ✕, a swipe down from the heading area (or with the list at its top, P-29) and a tap on the
//   dimmed area (P-28) close it; focus returns to the button (AC141). D-345 (Hamzeh, 2026-11-29,
//   replaces P-30): opening adds one history entry on the same address, so the phone's Back gesture
//   closes the list and stays on the page; every other way of closing goes Back over that entry. The
//   filter text stays in memory only and is empty at each opening (AC139, P-32).
// - A row opens that surah at its start; the reading view rules of client/view.ts make it the Mushaf
//   page in page mode (AC140). While open the page counts as having a panel open (AC143).
// All data is in the build (client/meta.ts); nothing is requested (AC144).
import { filterIndex, visibleRows, type FilterResult } from '../../core/index-filter.ts';
import { MAX_CHARS } from '../../core/query.ts';
import { ayahPath, ayatLabel, surahPath, t, type Lang } from '../../core/strings.ts';
import { META } from './meta.ts';
import { FOCUSABLE } from './modal.ts';
import { navigate } from 'astro:transitions/client';
import { popFirst } from './pop-first.ts';

const SVG = 'http://www.w3.org/2000/svg';
const lang = (): Lang => (document.documentElement.lang === 'en' ? 'en' : 'ar');
type El = HTMLElement;
function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...kids: (Node | string | null)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  for (const k of kids) if (k !== null) e.append(k);
  return e;
}
function closeIcon(): SVGSVGElement {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('width', '22'); s.setAttribute('height', '22'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
  const p = document.createElementNS(SVG, 'path');
  p.setAttribute('d', 'M6 6l12 12M18 6L6 18'); p.setAttribute('stroke', 'currentColor'); p.setAttribute('stroke-width', '2.2'); p.setAttribute('stroke-linecap', 'round');
  s.append(p);
  return s;
}

let open: { dlg: HTMLDialogElement; btn: HTMLButtonElement; navigating: boolean; pushed: boolean } | null = null;
// D-345: after the list's own history entry is left (Back), what to do next: nothing, or open a row.
let afterBack: { href: string | null } | null = null;
const SL = 'rifqSurahList';

function rowOf(l: Lang, s: number, current: number, onMushaf: boolean): HTMLLIElement {
  const m = META!;
  const dir = l === 'ar' ? 'rtl' : 'ltr';
  const label = h('span', { class: 'surah-label' }, h('bdi', { dir, 'data-sn': '' }, `${s}.`), ' ', h('span', { lang: l, 'data-name': '' }, l === 'ar' ? m.ar[s] : m.en[s]));
  if (l === 'en') label.append(' ', h('bdi', { class: 'surah-alt', lang: 'ar', dir: 'rtl' }, m.ar[s]));
  if (s === current) label.append(' ', h('span', { class: 'ss-current', 'data-ss-current': '' }, t(l, 'surahCurrent')));
  const meta = h('span', { class: 'surah-meta' }, h('span', { class: 'surah-count' }, ayatLabel(l, m.c[s])), ' ', h('span', { class: 'surah-juz' }, t(l, 'juzOf', { n: m.j[s] })));
  const a = h('a', { href: surahPath(l, s), 'data-ss-link': String(s) }, label, ' ', meta);
  if (s === current) a.setAttribute('aria-current', onMushaf ? 'true' : 'page');
  return h('li', { 'data-row': String(s) }, a);
}

function build(btn: HTMLButtonElement): HTMLDialogElement {
  const l = lang(), m = META!;
  const current = Number(btn.dataset.surahSwitch) || 0;
  const onMushaf = !!document.querySelector('[data-mushaf]');
  const total = m.c.length - 1;
  const title = h('h2', { class: 'sheet-title', id: 'ss-h', tabindex: '-1' }, t(l, 'surahListTitle'));
  const close = h('button', { type: 'button', class: 'btn icon-btn sheet-close', 'aria-label': t(l, 'closeSurahList'), title: t(l, 'closeSurahList'), 'data-ss-close': '' }, closeIcon());
  const head = h('div', { class: 'ss-top', 'data-ss-top': '' }, h('div', { class: 'sheet-grab', 'aria-hidden': 'true' }), h('div', { class: 'sheet-head' }, title, close));
  const input = h('input', { id: 'ss-q', type: 'search', dir: 'auto', autocomplete: 'off', spellcheck: 'false', maxlength: String(MAX_CHARS), placeholder: t(l, 'surahListPlaceholder'), 'aria-describedby': 'ss-hint', 'aria-controls': 'ss-list', 'data-ss-filter': '' }) as HTMLInputElement;
  const clear = h('button', { type: 'button', class: 'btn', 'data-ss-clear': '', hidden: '' }, t(l, 'filterClear'));
  const status = h('p', { class: 'msg', role: 'status', 'aria-live': 'polite', 'data-ss-status': '' });
  const offer = h('p', { class: 'offers', hidden: '' });
  const filter = h('div', { class: 'index-filter ss-filter', role: 'search' },
    h('label', { for: 'ss-q', class: 'search-label' }, t(l, 'filterLabel')),
    h('div', { class: 'search-row' }, input, clear),
    h('p', { id: 'ss-hint', class: 'hint' }, t(l, l === 'en' ? 'filterHintEn' : 'filterHint')),
    status, offer);
  const list = h('ol', { id: 'ss-list', class: 'surah-list ss-list', 'aria-label': t(l, 'indexListLabel', { n: total }), 'data-ss-list': '' });
  for (let s = 1; s <= total; s++) list.append(rowOf(l, s, current, onMushaf));
  const scroll = h('div', { class: 'ss-scroll', 'data-ss-scroll': '' }, list);
  const dlg = h('dialog', { class: 'sheet sheet-tall ss-sheet', 'aria-labelledby': 'ss-h', 'aria-modal': 'true', 'data-surah-list': '' }, head, filter, scroll) as HTMLDialogElement;

  // AC137, AC138: the index filter's code and messages; the count once typing pauses.
  const folded = m.f, en = l === 'en' ? m.k : undefined;
  let timer = 0;
  const apply = () => {
    const q = input.value;
    const res: FilterResult = filterIndex(folded, m.c, q, en);
    const rows = visibleRows(res);
    const want = rows ? new Set(rows) : null;
    let shown = 0;
    for (const li of list.children as HTMLCollectionOf<El>) { const on = !want || want.has(Number(li.dataset.row)); li.hidden = !on; if (on) shown++; }
    clear.hidden = !q;
    offer.replaceChildren();
    offer.hidden = true;
    if (res.kind === 'ref' && res.a !== undefined) {
      offer.hidden = false;
      offer.append(h('a', { href: ayahPath(l, res.s, res.a), 'data-ss-ayah': `${res.s}:${res.a}` }, t(l, 'offerAyah', { s: res.s, a: res.a, name: '' }), h('bdi', { lang: l }, l === 'ar' ? m.ar[res.s] : m.en[res.s])));
    }
    const alert = res.kind === 'latin' || res.kind === 'too_long' || res.kind === 'missing' || (res.kind === 'names' && !res.list.length);
    const text = res.kind === 'latin' ? t(l, 'latinOnly') : res.kind === 'too_long' ? t(l, 'tooLong', { n: [...q].length }) : res.kind === 'missing' ? t(l, 'refMissing')
      : res.kind === 'names' && !res.list.length ? t(l, 'filterNone') : res.kind === 'all' ? t(l, 'filterAll', { n: total }) : t(l, 'filterCount', { n: shown });
    status.className = alert ? 'msg alert' : 'msg';
    clearTimeout(timer);
    timer = window.setTimeout(() => { status.textContent = text; }, 400);
  };
  input.addEventListener('input', apply);
  clear.addEventListener('click', () => { input.value = ''; apply(); input.focus(); });
  close.addEventListener('click', () => shut());
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); shut(); });
  // P-28: a tap on the dimmed area (outside the sheet's box).
  dlg.addEventListener('click', (e) => {
    if (e.target !== dlg) return;
    const r = dlg.getBoundingClientRect();
    const x = (e as MouseEvent).clientX, y = (e as MouseEvent).clientY;
    if (x < r.left || x > r.right || y < r.top || y > r.bottom) shut();
  });
  // AC136: Tab and Shift+Tab stay inside.
  dlg.addEventListener('focusin', () => { jumpOnce = false; });
  dlg.addEventListener('keydown', (e) => {
    // Esc closes, also from the filter box (where a search field would first only empty itself).
    if (e.key === 'Escape') { e.preventDefault(); shut(); return; }
    if (e.key !== 'Tab') return;
    const f = [...dlg.querySelectorAll<El>(FOCUSABLE)].filter((x) => x.getClientRects().length > 0);
    if (!f.length) return;
    const i = f.indexOf(document.activeElement as El);
    // Kit v46 (P-27, QA v45 FIND-DQ): from the current surah's row (where focus opens), one Shift+Tab
    // reaches the filter (or the clear button or ayah offer after it, as in DOM order), not the row
    // before it. Every other row keeps the plain order.
    // Kit v47 (D-399 (1), QA v46 FIND-DY): only on the first key press after the list opens; any key
    // or focus move after that ends it, so walking back up with Shift+Tab is plain row order.
    const once = jumpOnce;
    jumpOnce = false;
    if (once && e.shiftKey && i > 0 && (document.activeElement as El).matches('a[aria-current]')) {
      const before = f.slice(0, i).filter((x) => !list.contains(x));
      if (before.length) { e.preventDefault(); before[before.length - 1].focus(); return; }
    }
    if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
  });
  // AC140: a row (or the ayah offer) opens in place; the list closes without moving focus back.
  // D-345: first Back over the list's entry, then the in-place change to the row's address (its
  // href is already the stored view's, client/view.ts rewrites it in the capture phase).
  dlg.addEventListener('click', (e) => {
    const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
    if (!a || !open) return;
    const me = e as MouseEvent;
    if (me.button !== 0 || me.metaKey || me.ctrlKey || me.shiftKey || me.altKey) return;
    open.navigating = true;
    if (!open.pushed) return; // no entry: the router follows the link as usual
    e.preventDefault();
    e.stopPropagation();
    shut(false, a.getAttribute('href'));
  });
  document.addEventListener('astro:before-swap', () => { if (open?.dlg === dlg) shut(true); }, { once: true });
  // AC142, P-29: a swipe down from the top area, or with the list at its top, closes it.
  let st: { y: number; x: number; ok: boolean } | null = null;
  dlg.addEventListener('touchstart', (e) => {
    st = null;
    if (e.touches.length !== 1) return;
    const fromTop = !!(e.target as Element).closest('[data-ss-top]');
    st = { y: e.touches[0].clientY, x: e.touches[0].clientX, ok: fromTop || scroll.scrollTop <= 0 };
  }, { passive: true });
  dlg.addEventListener('touchmove', (e) => { if (st && e.touches.length !== 1) st.ok = false; }, { passive: true });
  dlg.addEventListener('touchend', (e) => {
    const s0 = st; st = null;
    if (!s0 || !s0.ok || e.changedTouches.length !== 1) return;
    const sel = getSelection();
    if (sel && !sel.isCollapsed) return;
    const dy = e.changedTouches[0].clientY - s0.y, dx = e.changedTouches[0].clientX - s0.x;
    if (dy > 60 && dy > 2 * Math.abs(dx)) shut();
  }, { passive: true });
  return dlg;
}

// silent: the page is being replaced (no focus, no history). fromPop: Back already left the entry.
function shut(silent = false, href: string | null = null, fromPop = false) {
  if (!open) return;
  const { dlg, btn, navigating, pushed } = open;
  open = null;
  if (pushed && !silent && !fromPop && history.state?.[SL]) { afterBack = { href }; history.back(); }
  else if (href) void navigate(href);
  const x = scrollX, y = scrollY;
  try { dlg.close(); } catch { /* closed */ }
  dlg.remove();
  delete document.documentElement.dataset.panel;
  btn.setAttribute('aria-expanded', 'false');
  if (!silent && !navigating) { window.scrollTo({ left: x, top: y, behavior: 'instant' as ScrollBehavior }); btn.focus({ preventScroll: true }); }
}

// D-399 (1): set when the list opens on the current row; the first key press or focus move clears it.
let jumpOnce = false;
function show(btn: HTMLButtonElement) {
  if (open || !META) return;
  const dlg = build(btn);
  document.body.append(dlg);
  const x = scrollX, y = scrollY;
  document.documentElement.dataset.panel = '1';
  try { dlg.showModal(); } catch { dlg.setAttribute('open', ''); }
  let pushed = false;
  try { history.pushState({ ...(history.state ?? {}), [SL]: 1 }, ''); pushed = true; } catch { /* no entry: still works */ }
  open = { dlg, btn, navigating: false, pushed };
  btn.setAttribute('aria-expanded', 'true');
  const cur = dlg.querySelector<El>('a[aria-current]');
  const scroller = dlg.querySelector<El>('[data-ss-scroll]')!;
  if (cur) {
    const li = cur.parentElement!;
    // AC135: the current row fully visible at the top of the list area (more rows below it).
    scroller.scrollTop = Math.max(0, li.offsetTop - scroller.offsetTop - 4);
    cur.focus({ preventScroll: true });
    jumpOnce = true; // D-399 (1): after the opening focus, which the focusin listener would clear
  } else dlg.querySelector<El>('#ss-h')?.focus({ preventScroll: true });
  if (scrollX !== x || scrollY !== y) window.scrollTo({ left: x, top: y, behavior: 'instant' as ScrollBehavior });
}

// The link becomes the button, keeping its children, classes and data (AC133, AC149).
function upgrade() {
  if (!META) return;
  for (const a of document.querySelectorAll<HTMLAnchorElement>('a[data-surah-switch]')) {
    const b = document.createElement('button');
    b.type = 'button';
    for (const at of a.getAttributeNames()) if (at !== 'href' && at !== 'aria-label') b.setAttribute(at, a.getAttribute(at)!);
    b.setAttribute('aria-haspopup', 'dialog');
    b.setAttribute('aria-expanded', 'false');
    b.setAttribute('aria-label', a.dataset.switchName ?? '');
    b.append(...a.childNodes);
    a.replaceWith(b);
    b.addEventListener('click', () => show(b));
  }
}

// D-345: Back with the list open closes it, and the router never sees this step, so the page is not
// fetched, swapped or reloaded and focus stays on the button (kit v46, D-352, QA v45 FIND-DO: the
// hook runs from client/pop-first.ts, whose listener is added before the router's; a capture
// listener added here ran after it). Kit v46 (QA v45 FIND-DS): an entry of the list that is no longer
// open (after a reload with the list open, or Forward onto it) is left at once with Back, so the
// reader's next Back leaves the page as expected.
function onPop(e: PopStateEvent): boolean {
  if (open) { shut(false, null, true); return true; }
  if (afterBack) {
    const go = afterBack.href;
    afterBack = null;
    if (go) void navigate(go);
    return true;
  }
  // Only when this entry is the page on screen; otherwise the router shows its page first, and the
  // page-load check below then leaves the entry.
  if ((e.state as Record<string, unknown> | null)?.[SL] && here() === shown) { leaveStale(); return true; }
  return false;
}
const here = () => location.pathname + location.search;
let shown = typeof location === 'undefined' ? '' : here();
function leaveStale() {
  afterBack = { href: null };
  try { history.back(); } catch { afterBack = null; }
}
const w = (typeof window === 'undefined' ? {} : window) as unknown as { __rifqSwitch?: boolean };
if (typeof document !== 'undefined' && !w.__rifqSwitch) {
  w.__rifqSwitch = true;
  if (!popFirst(onPop)) window.addEventListener('popstate', (e) => { if (onPop(e)) e.stopImmediatePropagation(); }, { capture: true });
  const loaded = () => { shown = here(); upgrade(); if (history.state?.[SL] && !open && !afterBack) leaveStale(); };
  document.addEventListener('astro:page-load', loaded);
  loaded();
}
