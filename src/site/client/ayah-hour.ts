// Kit v57 (D-579, D-584, D-587, D-588, D-623): the ayah of the hour card on Home. The early script
// (Layout.astro) marks the root with data-ah when the card is on (Settings switch, D-589); the card's
// room (v57.1, D-678 A: the longest pool ayah at the reader's size and width) is kept by CSS. This module picks order[H mod N] for the
// device's local date and hour, fetches that slot's day file (same origin), and fills the card with
// the ayah as stored, in the reader's markup (its number, D-068), with the reference link under it
// (D-623). A failed fetch hides the card and keeps its room (v57.2, FIND-IJ; was AH14: removed). The ayah changes only on a new load
// or when the page is shown again (D-588), never under the reader's eyes; nothing is announced.
// Nothing is stored or sent; viewing changes no reading data (AH11).
import { slotOf, hourIndexOf, AH_DIR, type DayFile } from '../../core/ayah-hour.ts';
import { splitAyahNumber } from '../../core/ayah-number.ts';
import { juzOfAyah } from '../../core/recent.ts';
import { ayahPath, t, type Lang } from '../../core/strings.ts';
import { META } from './meta.ts';
import { devNow } from './dev-clock.ts';
import { getEngine } from './recitation.ts';

declare const __RIFQ_AH_N__: number | undefined;
const N = typeof __RIFQ_AH_N__ === 'undefined' ? 0 : __RIFQ_AH_N__;
let shownH = -1;

const card = () => document.querySelector<HTMLElement>('[data-ah-card]');
const lang = (): Lang => (document.documentElement.lang === 'en' ? 'en' : 'ar');
// Kit v57.2 (QA v57.1 FIND-IJ): a failed day file (404, bad JSON, offline) no longer removes the card
// after its room was drawn (Home jumped by 0.2 to 0.3): the card keeps its room, hidden (visibility,
// so nothing in it is read or focused), and no text is added.
const failed = (c: HTMLElement) => { c.dataset.ahFailed = '1'; };

export async function fill(force = false): Promise<void> {
  const c = card();
  if (!c || !N || !document.documentElement.hasAttribute('data-ah')) return;
  const h = hourIndexOf(devNow());
  if (!force && h === shownH && c.dataset.ahFilled) return;
  const slot = slotOf(h, N);
  let f: DayFile;
  try {
    const r = await fetch(`/${AH_DIR}/${slot.file}.json`, { credentials: 'same-origin' });
    if (!r.ok) throw new Error(String(r.status));
    f = await r.json() as DayFile;
  } catch { failed(c); return; }
  const it = f.items?.[slot.entry];
  if (!it || card() !== c) { if (!it) failed(c); return; }
  delete c.dataset.ahFailed;
  shownH = h;
  const l = lang();
  const q = c.querySelector<HTMLElement>('[data-ah-q]')!;
  const p = document.createElement('p');
  p.className = 'ayah'; p.lang = 'ar'; p.dir = 'rtl'; p.translate = false;
  p.dataset.r = `${it.s}:${it.a}`;
  // Kit v57.2 (V571-H1): the build-time hash of the stored text (as the reader's data-h), so Share can
  // check that the card shows RIFQ's text unchanged (client/source-check.ts).
  if (it.h) p.dataset.h = it.h;
  const x = splitAyahNumber(it.t);
  if (x) { p.append(x.head); const n = document.createElement('span'); n.className = x.mark ? 'ayah-no ayah-mark' : 'ayah-no'; n.textContent = x.no; p.append(n); }
  else p.append(it.t);
  q.replaceChildren(p);
  const name = (l === 'ar' ? META?.ar : META?.en)?.[it.s] ?? String(it.s);
  const ref = c.querySelector<HTMLAnchorElement>('[data-ah-ref]')!;
  ref.href = ayahPath(l, it.s, it.a);
  ref.textContent = t(l, 'duaRef', { surah: name, a: it.a });
  c.dataset.s = String(it.s); c.dataset.a = String(it.a);
  c.dataset.ahFilled = '1';
  c.querySelector('[data-ah-share]')?.setAttribute('aria-label', t(l, 'shareImageAyahSr', { a: it.a }));
  for (const b of c.querySelectorAll<HTMLElement>('[data-ah-share], [data-ah-play]')) { b.removeAttribute('data-pending'); b.removeAttribute('tabindex'); }
  paintPlay();
}

function paintPlay() {
  const c = card();
  const b = c?.querySelector<HTMLButtonElement>('[data-ah-play]');
  if (!c || !b) return;
  const s = getEngine()?.get();
  const on = !!s && s.mode === 'ayah' && s.playing && s.s === Number(c.dataset.s) && s.current === Number(c.dataset.a);
  b.setAttribute('aria-pressed', on ? 'true' : 'false');
  const l = lang();
  b.setAttribute('aria-label', t(l, on ? 'audioPauseAyah' : 'audioPlayAyah', { a: Number(c.dataset.a) || 0 }));
}

function onClick(e: MouseEvent) {
  const c = card();
  const b = (e.target as Element | null)?.closest<HTMLElement>('[data-ah-share], [data-ah-play]');
  if (!c || !b || !c.contains(b) || b.hasAttribute('data-pending')) return;
  const s = Number(c.dataset.s), a = Number(c.dataset.a), l = lang();
  if (!s || !a) return;
  if (b.hasAttribute('data-ah-play')) {
    const eng = getEngine();
    if (!eng) return;
    if (b.getAttribute('aria-pressed') === 'true') { eng.pauseOrResume(); return; }
    // RQ-006 ayah mode: this one ayah with the reader's reciter, in the mini-player (AH13).
    eng.start('ayah', s, a, { count: META?.c[s] ?? a, names: { ar: META?.ar[s] ?? '', en: META?.en[s] ?? '' } });
    return;
  }
  // D-505 ayah image, as from the ayah panel (AH12): the ayah as shown, the same title lines.
  const el = c.querySelector('[data-ah-q] p.ayah');
  const src = el?.textContent ?? '';
  if (!src) return;
  const name = (l === 'ar' ? META?.ar : META?.en)?.[s] ?? '';
  const j = META ? juzOfAyah(META.js, s, a) : 0;
  const t1 = t(l, 'ayahActionsTitle', { name, a });
  const t2 = j ? t(l, 'ayahActionsSub', { s, a, j }) : `${s}:${a}`;
  void import('./share-sheet.ts').then((m) => m.openShare({
    lang: l, sub: t2, previewRef: t1, primary: 'shareBtn', verify: () => m.verify([el!]),
    cards: [{ lang: l, what: `${s}-${a}`, t1, t2, body: { kind: 'flow', font: 'quran', src }, sources: [t(l, 'shareQuranSource', { quranSource: t(l, 'quranSourceShort') })] }],
  }, b));
}

let wired = false;
export function wire() {
  if (wired) return;
  wired = true;
  document.addEventListener('click', onClick);
  getEngine()?.subscribe(paintPlay);
  // D-588: a new hour shows only when the page is shown again (or on the next load).
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void fill(); });
  document.addEventListener('astro:page-load', () => { shownH = -1; void fill(true); });
}
if (typeof document !== 'undefined') { wire(); void fill(true); }
