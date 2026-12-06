// Kit v58 (RQ-015): the Atlas pages' behaviour, one listener set per tab (document-level), so in-place
// page changes need no new wiring. Nothing is stored or sent; reading data does not change (CD2).
// - Map / List toggle (D-649): two buttons with aria-pressed; not saved, so a reload shows Map.
// - Pins (D-650, PL4): a chip opens its card (a modal dialog) with its title focused; Esc or Close
//   returns focus to the chip.
// - Show more (D-634, PR2): the hidden cards (past the first 10) show, the status line says how many,
//   and focus goes to the first new card's reference link.
// - Ayah cards (CD1, D-633): Play plays the ayah or the run with the reader's reciter in the mini-player
//   and stops at its end; Share opens the share sheet for the card's ayat, which checks each ayah's
//   text against its build-time hash before drawing (FIND-GS).
import { closeModal, openModal } from './modal.ts';
import { getEngine } from './recitation.ts';
import { t, type Lang } from '../../core/strings.ts';

const lang = (): Lang => (document.documentElement.lang === 'en' ? 'en' : 'ar');
let opener: HTMLElement | null = null;

function ready() {
  const eng = getEngine();
  for (const b of document.querySelectorAll<HTMLElement>('[data-at-share][data-pending]')) { b.removeAttribute('data-pending'); b.removeAttribute('tabindex'); }
  if (eng) for (const b of document.querySelectorAll<HTMLElement>('[data-at-play][data-pending]')) { b.removeAttribute('data-pending'); b.removeAttribute('tabindex'); }
  paint();
}

function paint() {
  const s = getEngine()?.get();
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-at-play]')) {
    const on = !!s && s.mode === 'ayah' && s.playing && s.s === Number(b.dataset.s) && s.current >= Number(b.dataset.a) && s.current <= Number(b.dataset.b);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
}

function onClick(e: MouseEvent) {
  const el = e.target as Element | null;
  const view = el?.closest<HTMLButtonElement>('[data-at-view]');
  if (view) {
    const box = view.closest<HTMLElement>('[data-at-places]');
    if (!box) return;
    box.dataset.view = view.dataset.atView;
    for (const b of box.querySelectorAll<HTMLButtonElement>('[data-at-view]')) b.setAttribute('aria-pressed', b === view ? 'true' : 'false');
    // Kit v58.1 (FIND-IR): the map's chips are fitted again once the map is shown (it had no size).
    (window as unknown as { __rifqAtFit?: () => void }).__rifqAtFit?.();
    return;
  }
  const pin = el?.closest<HTMLButtonElement>('[data-at-pin]');
  if (pin) {
    const d = document.getElementById(`at-pin-${pin.dataset.atPin}`) as HTMLDialogElement | null;
    opener = pin;
    pin.setAttribute('aria-expanded', 'true');
    openModal(d, '[data-at-pin-h]');
    return;
  }
  const close = el?.closest<HTMLButtonElement>('[data-at-pin-close]');
  if (close) { closePin(close.closest('dialog')); return; }
  if (el instanceof HTMLDialogElement && el.matches('[data-at-pin-card]')) { closePin(el); return; } // a tap on the backdrop
  const more = el?.closest<HTMLButtonElement>('[data-at-more-btn]');
  if (more) { showMore(more); return; }
  const play = el?.closest<HTMLButtonElement>('[data-at-play]');
  if (play && !play.hasAttribute('data-pending')) { onPlay(play); return; }
  const share = el?.closest<HTMLButtonElement>('[data-at-share]');
  if (share && !share.hasAttribute('data-pending')) onShare(share);
}

function closePin(d: HTMLDialogElement | null) {
  if (!d) return;
  closeModal(d);
  const back = opener ?? document.querySelector<HTMLElement>(`[data-at-pin="${d.dataset.atPinCard}"]`);
  back?.setAttribute('aria-expanded', 'false');
  back?.focus({ preventScroll: true });
  opener = null;
}

function showMore(btn: HTMLButtonElement) {
  const list = document.querySelector<HTMLElement>('[data-at-cards]');
  const first = Number(list?.dataset.first ?? 10);
  document.documentElement.removeAttribute('data-at-more');
  const cards = list ? [...list.querySelectorAll<HTMLElement>(':scope > [data-at-card]')] : [];
  const n = cards.reduce((k, c) => k + Number(c.dataset.b) - Number(c.dataset.a) + 1, 0);
  const st = document.querySelector<HTMLElement>('[data-at-shown]');
  if (st) st.textContent = t(lang(), 'atlasShownOf', { k: n, n });
  btn.hidden = true;
  cards[first]?.querySelector<HTMLElement>('[data-at-ref]')?.focus();
}

function onPlay(b: HTMLButtonElement) {
  const eng = getEngine();
  if (!eng) return;
  if (b.getAttribute('aria-pressed') === 'true') { eng.pauseOrResume(); return; }
  const s = Number(b.dataset.s), a = Number(b.dataset.a), z = Number(b.dataset.b);
  // RQ-006 ayah mode, from a to b, stopping at b (as the duas' Quranic items).
  eng.start('ayah', s, a, { count: Number(b.dataset.count), names: { ar: b.dataset.nameAr ?? '', en: b.dataset.nameEn ?? '' } }, null, false, z);
}

function onShare(b: HTMLButtonElement) {
  const card = b.closest<HTMLElement>('[data-at-card]');
  const els = card ? [...card.querySelectorAll<HTMLElement>('[data-at-q] p.ayah')] : [];
  if (!els.length) return;
  const l = lang();
  const s = Number(b.dataset.s), a = Number(b.dataset.a), z = Number(b.dataset.b);
  const ab = a === z ? String(a) : `${a}–${z}`;
  const name = b.dataset.name ?? '';
  const t1 = t(l, 'ayahActionsTitle', { name, a: ab });
  const t2 = `${s}:${ab}`;
  void import('./share-sheet.ts').then((m) => m.openShare({
    lang: l, sub: t2, previewRef: t1, primary: 'shareBtn', verify: () => m.verify(els),
    cards: [{ lang: l, what: a === z ? `${s}-${a}` : `${s}-${a}-${z}`, t1, t2, body: { kind: 'flow', font: 'quran', src: els.map((e) => e.textContent ?? '').join(' ') }, sources: [t(l, 'shareQuranSource', { quranSource: t(l, 'quranSourceShort') })] }],
  }, b));
}

let wired = false;
function wire() {
  if (wired) return;
  wired = true;
  document.addEventListener('click', onClick);
  // Esc on a pin card (the dialog's cancel) returns focus to its chip.
  document.addEventListener('cancel', (e) => { const d = e.target as Element | null; if (d instanceof HTMLDialogElement && d.matches('[data-at-pin-card]')) { e.preventDefault(); closePin(d); } }, true);
  getEngine()?.subscribe(paint);
  document.addEventListener('astro:page-load', ready);
}
if (typeof document !== 'undefined') { wire(); ready(); }
