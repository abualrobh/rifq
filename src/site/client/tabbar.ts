// RQ-008 AC3 (D-180 A, kit v37): the Read tab opens the last reading position (RQ-003) when one is
// saved on this device and is in this build's source; otherwise it keeps its static target, the
// surah index. Nothing is sent anywhere: the position is read from the device on each page and the
// link's address is changed in the page only. Runs on the first load and after every in-place page
// change (astro:page-load), and again when another tab changes the saves (storage event).
import { getStorage, load, refExists } from '../../core/store.ts';
import { ayahPath, indexPath, type Lang } from '../../core/strings.ts';
// Kit v43 (RQ-009 AC5): loaded on every page with the tab bar: the reading view and its link rules.
import { asPageHref, currentView, pagesOn } from './view.ts';
declare const __RIFQ_JOURNEY__: boolean;

function update() {
  const navs = document.querySelectorAll<HTMLElement>('nav[data-tabbar]');
  if (!navs.length) return;
  const counts = [0, ...(navs[0].dataset.counts ?? '').split(',').map(Number)];
  const lang: Lang = navs[0].dataset.lang === 'en' ? 'en' : 'ar';
  const last = load(getStorage(window)).saves.l;
  let href = last && refExists(counts, last) ? ayahPath(lang, last[0], last[1]) : indexPath(lang);
  // RQ-009 AC5: with Mushaf pages as the stored view, the Read tab opens the page holding it.
  if (last && pagesOn() && currentView() === 'pages') href = asPageHref(href) ?? href;
  for (const a of document.querySelectorAll<HTMLAnchorElement>('nav[data-tabbar] a[data-tab="read"]')) a.setAttribute('href', href);
}

// AC6, AC7: the phone bar's height (it grows with text zoom and the safe area) as --tabbar-h, so the
// page, the mini-player and the reader's player keep room for it; 0 where it is hidden (52rem up).
let ro: ResizeObserver | null = null;
function measure() {
  ro?.disconnect();
  const bar = document.querySelector<HTMLElement>('nav[data-tabbar="bottom"]');
  const root = document.documentElement;
  if (!bar) { root.style.removeProperty('--tabbar-h'); return; }
  // Kit v39: a change of the text zoom resizes the bar too, so the large-text class is checked again.
  const set = () => { tallText(); root.style.setProperty('--tabbar-h', Math.ceil(bar.getBoundingClientRect().height) + 'px'); };
  set();
  ro = new ResizeObserver(set);
  ro.observe(bar);
}

// Kit v39 (QA v38 FIND-CB, D-205): html.rifq-tall-text when the screen is less than 40 lines of
// text tall (innerHeight in rem). Safari's aA page zoom and browser text zoom at 200% both give about
// 26 on an 844 px phone; at 100% it is about 53. The CSS then makes the fixed bottom area smaller.
// A class on the page only; nothing is stored or sent.
// Kit v43 (FIND-CJ): the early inline script in layouts/Layout.astro sets the same class with the
// same rule before the first paint; keep the two numbers equal (test/unit/kit-v43.test.ts checks).
export const TALL_TEXT_REM = 40;
function tallText() {
  const root = document.documentElement;
  const rem = parseFloat(getComputedStyle(root).fontSize) || 16;
  const tall = window.innerHeight / rem < TALL_TEXT_REM;
  root.classList.toggle('rifq-tall-text', tall);
  // Kit v45 (D-291 A): where the mini-player is one row (MiniPlayer.tsx compactNow(): narrower than
  // ONE_ROW_REM, or large text on a phone-width page); the early script uses the same numbers.
  root.classList.toggle('rifq-one-row', root.clientWidth < ONE_ROW_REM * rem || (tall && matchMedia('(max-width: 51.99rem)').matches));
  // Kit v49 (D-418 A): Home's prayer widget is a list, not the grid, on screens narrower than
  // PW_LIST_REM or at large text; the early script uses the same number.
  // Kit v50 (QA v49 FIND-FD): only in builds with prayer times (a define literal: left out of release).
  // Kit v51.1 (V50-H1): large text for the widget is the root font size (PW_LIST_FONT_PX), not `tall`,
  // which follows the screen's height and read wrong during an iPhone pull-to-refresh.
  // Kit v53 (D-480 A): large text (root font 150% or more), for Home's Continue card (global.css).
  root.classList.toggle('rifq-big', rem >= PW_LIST_FONT_PX);
  if (typeof __RIFQ_JOURNEY__ !== 'undefined' && __RIFQ_JOURNEY__) root.classList.toggle('rifq-pw-list', root.clientWidth < PW_LIST_REM * rem || rem >= PW_LIST_FONT_PX);
}
export const PW_LIST_REM = 20;
export const PW_LIST_FONT_PX = 24;
export const ONE_ROW_REM = 22;

const w = (typeof window === 'undefined' ? {} : window) as unknown as { __rifqTabs?: boolean };
if (typeof document !== 'undefined' && !w.__rifqTabs) {
  w.__rifqTabs = true;
  document.addEventListener('astro:page-load', () => { tallText(); update(); measure(); });
  window.addEventListener('resize', tallText);
  // Kit v51.1 (V50-H1): a page restored from the back/forward cache runs no script and gets no
  // astro:page-load, so the classes are measured again here.
  window.addEventListener('pageshow', tallText);
  // Kit v54 (D-475 A): with the automatic colours, follow the phone when it changes light or dark.
  try {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', () => { const r = document.documentElement; if ((r.getAttribute('data-theme') ?? 'auto') === 'auto') r.classList.toggle('dark', mq.matches); });
  } catch { /* an old browser: the theme is set on the next page */ }
  // Kit v53 (D-482 A): which input was used last, for the focus ring on headings focused by script
  // (global.css): html[data-kbd] after a key press, none after a pointer press. Nothing is stored.
  document.addEventListener('keydown', (e) => { if (!e.metaKey && !e.ctrlKey && !e.altKey) document.documentElement.setAttribute('data-kbd', ''); }, true);
  document.addEventListener('pointerdown', () => document.documentElement.removeAttribute('data-kbd'), true);
  // The router replaces the html element's classes on each in-place change: set it again at once.
  document.addEventListener('astro:after-swap', tallText);
  window.addEventListener('storage', update);
  // The D-062 rule saves the position while the reader reads; refresh the link just before it is
  // followed, so it never points at an older place.
  // QA v37 FIND-BP (kit v38): also on the click itself, which some assistive technology and switch
  // access send without a pointer or key event (capture phase: before the router reads the address),
  // and when the link gets focus or its menu is asked for (long press, "open in new tab").
  const onRead = (e: Event) => { if ((e.target as Element | null)?.closest?.('a[data-tab="read"]')) update(); };
  for (const ev of ['pointerdown', 'click', 'focusin', 'contextmenu']) document.addEventListener(ev, onRead, { capture: true });
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.target as Element | null)?.closest?.('a[data-tab="read"]')) update(); }, { capture: true });
  // Kit v38: a page shown again from the browser's back-forward cache, or a tab shown again, reads the
  // device again (another tab or page may have saved a newer position meanwhile).
  window.addEventListener('pageshow', (e) => { if ((e as PageTransitionEvent).persisted) update(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') update(); });
  tallText();
  update();
  measure();
}
