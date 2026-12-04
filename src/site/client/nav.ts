// RQ-006 v1.3 (D-126 1A): pages change in place, so a recitation keeps playing across RIFQ.
//
// Choice: Astro's own client router (<ClientRouter /> in the layout) with the <audio> element and
// the mini-player persisted (transition:persist). Why: it is part of the Astro version RIFQ already
// pins (no new dependency, no code from another origin), it swaps head and body the way the static
// build expects (islands unmount and hydrate again, so each page's listeners and timers end with it,
// AC73), it keeps a live media element and an island's React state across swaps, it handles the
// browser's back and forward with scroll positions (AC69), and it announces the new title once
// (AC68). A hand-written router would have to redo all of that. What it does not do the way RIFQ
// needs is done here:
// - AC72, AC66: only RIFQ's own reader-facing pages (A1) are placed in the tab: a 200 answer with
//   the A1 marker, or RIFQ's own 404 page (status 404 with the A1 marker and the not-found marker,
//   QA v26 FIND-G). Any other answer
//   (the gate's 401, a lock-out, a rate limit, 503 or any error, a non-HTML answer, a page without
//   the A1 marker, /api/ or /dev/, a redirect away) or a fetch that fails or takes longer than
//   NAV_TIMEOUT_MS loads the address in full instead, so the browser shows it normally; the
//   recitation then stops, as AC66 says.
// - AC71: no prefetching at all (prefetch is off in astro.config.mjs), and this file asks for one
//   page per navigation, from RIFQ's origin, never /api/ or /dev/. Nothing is stored.
// - AC70, R-9: night mode and text size are kept on the root element across the swap (the router
//   replaces the root's attributes with the new page's), so there is no flash of the other palette
//   or size; the new page's lang and dir come with it.
// - AC68: after a change, focus goes to the start of the main content, or to the ayah row for a
//   link to an ayah; AC69: such a row is shown fully below the header and above the players.
// - AC67 h: page changes have no animated transition (global.css turns the view transition off).
// - RQ-008 AC73 (kit v38, QA v37 FIND-BN): Back or Forward to a reader page keeps the reading place
//   when the text size changed meanwhile. Each reader page's history entry remembers the ayah at the
//   top of the reading area, its offset and the text size (in the tab's history only; nothing is
//   stored or sent). The router restores the old pixel offset, which points at another ayah once the
//   text is larger or smaller; when the size differs, that ayah is put back at its place.
// - RQ-008 P-6 (kit v38): "#aN;tafseer" is the reader with the Tafseer panel open on ayah N: the row
//   is shown, and the panel (islands/AyahPanels.tsx) takes focus when it opens.
// - Kit v40 (QA v39 FIND-CE): the reader's Go to button opens the Go to screen with focus in its box
//   (the input is in the page's HTML, so it can take focus before its island hydrates). A phone may
//   still not open its keyboard by itself, because the focus comes after the page is fetched.
import { navigate } from 'astro:transitions/client';
import { revealRow } from './reveal.ts';
import { headerBottom, topRow } from './place.ts';

export const NAV_TIMEOUT_MS = 10000;
const FULL = /^\/(?:api|dev)(?:\/|$)/;

type PrepEvent = Event & { to: URL; navigationType: string; formData?: FormData; sourceElement?: Element; signal: AbortSignal; newDocument: Document; loader: () => Promise<void> };
type SwapEvent = Event & { swap: () => void };

let lastType = 'push';
let fromGoto = false;
let lastIndex = 0;

async function preloadStyles(doc: Document) {
  const waits: Promise<unknown>[] = [];
  for (const el of doc.querySelectorAll('head link[rel=stylesheet]')) {
    const href = el.getAttribute('href');
    if (!href || document.querySelector(`link[rel=stylesheet][href="${CSS.escape(href)}"]`)) continue;
    const l = document.createElement('link');
    l.rel = 'preload'; l.as = 'style'; l.href = href;
    waits.push(new Promise((r) => { l.addEventListener('load', r); l.addEventListener('error', r); }));
    document.head.append(l);
  }
  await Promise.all(waits);
}

// AC73: the reading place of the reader page on screen, kept in its own history entry.
// Kit v43 (RQ-009): `s` too, since a Mushaf page can hold ayat of more than one surah.
type Place = { a: number; s?: number; off: number; size: string };
const sizeNow = () => document.documentElement.style.getPropertyValue('--ayah-size').trim();
export function rememberPlace() {
  if (!document.querySelector('ol.ayat')) return;
  const top = topRow();
  const a = top ? Number((top.el as HTMLElement).dataset.a) : 0;
  if (!top || !a) return;
  const place: Place = { a, s: Number((top.el as HTMLElement).dataset.s) || undefined, off: Math.round(top.top - headerBottom()), size: sizeNow() };
  try { history.replaceState({ ...(history.state ?? {}), rifqPlace: place }, ''); } catch { /* the router's own scroll restore still applies */ }
}
function restorePlace() {
  const p = (history.state as { rifqPlace?: Place } | null)?.rifqPlace;
  if (!p || !Number.isInteger(p.a) || p.size === sizeNow()) return;
  const row = p.s ? document.querySelector<HTMLElement>(`li.ayah-row[data-s="${p.s}"][data-a="${p.a}"]`) : document.getElementById(`a${p.a}`);
  if (!row || !row.matches('li.ayah-row')) return;
  const d = row.getBoundingClientRect().top - headerBottom() - p.off;
  if (Math.abs(d) > 1) window.scrollBy({ top: d, behavior: 'instant' as ScrollBehavior });
}
let placeT = 0;
function onScrollPlace() {
  clearTimeout(placeT);
  placeT = window.setTimeout(rememberPlace, 250);
}

function onPrep(ev: Event) {
  const e = ev as PrepEvent;
  // Forms (search without JavaScript) carry data-astro-reload and never come here; anything else
  // that is not a plain page link is loaded in full.
  if (e.formData || FULL.test(e.to.pathname) || e.to.origin !== location.origin) { e.preventDefault(); return; }
  lastType = e.navigationType;
  fromGoto = !!e.sourceElement?.closest?.('a[data-reader-goto]');
  // AC73: the entry being left keeps its reading place (for Back and Forward to it later).
  if (e.navigationType !== 'traverse') { clearTimeout(placeT); rememberPlace(); }
  e.loader = async () => {
    const ctl = new AbortController();
    const abort = () => ctl.abort();
    e.signal.addEventListener('abort', abort, { once: true });
    const timer = setTimeout(abort, NAV_TIMEOUT_MS);
    try {
      const res = await fetch(e.to.href, { signal: ctl.signal, credentials: 'same-origin', headers: { accept: 'text/html' } });
      const type = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
      const notFound = res.status === 404;
      if ((res.status !== 200 && !notFound) || type !== 'text/html') { e.preventDefault(); return; }
      if (res.redirected) {
        const r = new URL(res.url);
        if (r.origin !== location.origin || FULL.test(r.pathname)) { e.preventDefault(); return; }
        r.hash = e.to.hash;
        e.to = r;
      }
      const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
      if (!doc.querySelector('meta[name="rifq-page"]') || !doc.querySelector('meta[name="astro-view-transitions-enabled"]')) { e.preventDefault(); return; }
      // A 404 is placed only if it is RIFQ's own 404 page; any other 404 is loaded in full.
      if (notFound && !doc.querySelector('meta[name="rifq-not-found"]')) { e.preventDefault(); return; }
      doc.querySelectorAll('noscript').forEach((n) => n.remove());
      await preloadStyles(doc);
      e.newDocument = doc;
    } catch {
      // A newer navigation took over (the router drops this one); otherwise offline, an error or the
      // time limit: load in full.
      if (!e.signal.aborted) e.preventDefault();
    } finally {
      clearTimeout(timer);
      e.signal.removeEventListener('abort', abort);
    }
  };
}

function onBeforeSwap(ev: Event) {
  const e = ev as SwapEvent;
  holdUnmounts();
  // An automatic (smooth) scroll still running on the old page must not carry on into the new one.
  window.scrollTo({ left: scrollX, top: scrollY, behavior: 'instant' as ScrollBehavior });
  const root = document.documentElement;
  const dark = root.classList.contains('dark');
  const theme = root.getAttribute('data-theme'); // kit v54 (D-475 A)
  const props = [...root.style].map((p) => [p, root.style.getPropertyValue(p)] as const);
  const swap = e.swap;
  e.swap = () => {
    swap();
    // Set through the CSS object model, which the policy allows (no style attribute is written).
    root.classList.toggle('dark', dark);
    if (theme) root.setAttribute('data-theme', theme);
    for (const [p, v] of props) root.style.setProperty(p, v);
    // Kit v55.4 (V553-H1): the swap gives the root the new page's attributes, which lack the marks the
    // early script set from the device's data (the dua of the day, data-dod; the rooms kept on Home:
    // rifq-last, rifq-bm, data-bmn, rifq-rc, rifq-jn-*, rifq-pr-*). The early script's own function
    // sets them again now, before the new page is painted. (The measured classes, rifq-tall-text,
    // rifq-one-row, rifq-big and rifq-pw-list, are set again on astro:page-load by tabbar.ts.)
    try { (window as unknown as { __rifqRoot?: () => void }).__rifqRoot?.(); } catch { /* the marks are only rooms and the card's day */ }
  };
}

// An island of the page being left may still be hydrating (React hydrates in a transition, after
// Astro has already marked the island done). Unmounting a root before its hydration has finished
// makes React report error #424 (seen in the tests on quick page changes). So the unmount the router
// asks for is held until that root has finished hydrating, then let through. The root is already
// out of the page, so nothing shows; its effects end with the unmount a moment later.
function stillHydrating(el: Element): boolean {
  const k = Object.keys(el).find((x) => x.startsWith('__reactContainer'));
  const fiber = k ? (el as unknown as Record<string, { memoizedState?: { isDehydrated?: boolean } } | undefined>)[k] : undefined;
  return !!fiber?.memoizedState?.isDehydrated;
}
function holdUnmounts() {
  for (const el of document.querySelectorAll('astro-island')) {
    if ((el as HTMLElement).dataset.rifqHold) continue;
    (el as HTMLElement).dataset.rifqHold = '1';
    el.addEventListener('astro:unmount', (e) => {
      if (!stillHydrating(el)) return;
      e.stopImmediatePropagation();
      const retry = () => { if (stillHydrating(el)) setTimeout(retry, 50); else el.dispatchEvent(new CustomEvent('astro:unmount')); };
      setTimeout(retry, 50);
    }, { capture: true });
  }
}

function onAfterSwap() {
  lastIndex = (history.state as { index?: number } | null)?.index ?? lastIndex;
  clearTimeout(placeT);
  // Kit v43 (RQ-009 AC24, AC25): on a Mushaf page the ayah is #mS-A (S and A in one id).
  const m = /^#a(\d{1,4})(;tafseer)?$/.exec(location.hash) ?? /^#(m\d{1,3}-\d{1,3})(;tafseer)?$/.exec(location.hash);
  const row = m && lastType !== 'traverse' ? document.getElementById(m[1].startsWith('m') ? m[1] : `a${m[1]}`) : null;
  if (row && row.matches('li.ayah-row') && m?.[2]) { revealRow(row); return; } // P-6: the panel takes focus
  if (lastType === 'traverse') restorePlace();
  // FIND-CE: from the reader's Go to button, focus goes to the Go to box.
  const box = fromGoto ? document.querySelector<HTMLInputElement>('main [data-goto-input]') : null;
  fromGoto = false;
  if (box) {
    window.scrollTo({ left: 0, top: 0, behavior: 'instant' as ScrollBehavior });
    box.focus({ preventScroll: true });
    return;
  }
  if (row && row.matches('li.ayah-row')) {
    revealRow(row);
    if (!row.hasAttribute('tabindex')) row.setAttribute('tabindex', '-1');
    row.focus({ preventScroll: true });
    return;
  }
  // Kit v53.1 (QA v53 FIND-FV, D-471 A): a link to a named place on another page (for example Home's
  // juz row to /surahs/#juz-h) lands there, as a full load would: the place is scrolled to the top
  // (under the sticky header, by its scroll margin) and takes focus, so the next Tab starts there.
  // Back and Forward keep their own restored place (above).
  const hash = lastType !== 'traverse' && /^#[A-Za-z][\w-]{0,63}$/.test(location.hash) ? document.getElementById(location.hash.slice(1)) : null;
  if (hash && hash.getClientRects().length) {
    const go = () => hash.scrollIntoView({ block: 'start', behavior: 'instant' as ScrollBehavior });
    go();
    requestAnimationFrame(go);
    // The page can still change size for a moment after the swap (its large-text classes are set again
    // when it has loaded, client/tabbar.ts; islands draw): for 1.5 s, while the reader has not
    // scrolled or pressed anything, the place is kept at the top when the page's size changes.
    let done = false;
    const stop = () => { done = true; ro.disconnect(); for (const t of ['wheel', 'touchstart', 'keydown', 'pointerdown']) removeEventListener(t, stop, true); };
    const ro = new ResizeObserver(() => { if (!done) go(); });
    ro.observe(document.body);
    for (const t of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(t, stop, { capture: true, passive: true });
    setTimeout(stop, 1500);
    if (!hash.hasAttribute('tabindex') && !hash.matches('a[href], button, input, select, textarea, summary')) hash.setAttribute('tabindex', '-1');
    hash.focus({ preventScroll: true });
    return;
  }
  document.getElementById('content')?.focus({ preventScroll: true });
  // AC69: any other new page opens at the top. Set again on the next frame, in case a smooth
  // scroll begun on the page just left was still being applied (seen once in three test runs).
  if (lastType !== 'traverse') {
    const top = () => { if (scrollY !== 0) window.scrollTo({ left: 0, top: 0, behavior: 'instant' as ScrollBehavior }); };
    top();
    requestAnimationFrame(top);
  }
}

const w = (typeof window === 'undefined' ? {} : window) as unknown as { __rifqNav?: boolean };
if (typeof document !== 'undefined' && !w.__rifqNav) {
  w.__rifqNav = true;
  document.addEventListener('astro:before-preparation', onPrep);
  document.addEventListener('astro:before-swap', onBeforeSwap);
  document.addEventListener('astro:after-swap', onAfterSwap);
  window.addEventListener('scroll', onScrollPlace, { passive: true });
  // RQ-008 AC50, P-18 (kit v39): the reader's Back goes to the previous RIFQ page in this tab (the
  // router numbers the entries of this tab from 0), and to Home (the link's own address) when there
  // is none. Ordinary link behaviour stays for a new tab or window.
  document.addEventListener('click', (e) => {
    const a = (e.target as Element | null)?.closest?.('a[data-reader-back]');
    if (!a || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const i = (history.state as { index?: number } | null)?.index ?? 0;
    if (i > 0) { e.preventDefault(); history.back(); }
  }, { capture: true });
}

// For islands that move to another page by script (the Tafseer page across a surah edge): in place
// when the router is on this page, otherwise an ordinary replace.
export function goReplace(url: string) {
  if (document.querySelector('meta[name="astro-view-transitions-enabled"]')) {
    // The router needs its own state on the entry it replaces; a script may have cleared it.
    if (!history.state) history.replaceState({ index: lastIndex, scrollX, scrollY }, '');
    void navigate(url, { history: 'replace' });
  }
  else location.replace(url);
}
