// Reader page tools (RQ-003): the last reading position, and the check for a saved or linked
// reference that does not exist. Since kit v38 the bookmark control is in the ayah actions panel
// (RQ-008 AC30, islands/AyahPanels.tsx), which also shows the bookmark marks (AC31).
import { useEffect, useRef, useState } from 'react';
import { getStorage, setLast } from '../../core/store.ts';
import { addRecent } from '../../core/recent.ts';
import { t, type Lang } from '../../core/strings.ts';
import { headerBottom, innerScroller, topRow } from '../client/place.ts';
import { revealRow } from '../client/reveal.ts';
// RQ-011 (D-343 A, kit v45): My journey counts in this same check (AC7, AC87: no second loop).
import { record, startRecorder } from '../client/journey.ts';
import { journeyTables } from '../client/meta.ts';
import { posOf } from '../../core/journey.ts';
import { CongratsDialog, congratsDue, markShown } from './JourneyParts.tsx';
import { JOURNEY_BUILT } from '../client/flags.ts';

// Last position (RQ-003 AC4). U-24 is open; this build uses: among the ayat that have stayed
// visible for 3 seconds without a break, the one nearest the top. "Visible" means at least half of
// the ayah, or at least half of the screen for a long ayah.
export const DWELL_MS = 3000;

// Kit v43 (RQ-009 AC31, AC32, AC114): on a Mushaf page (`mushaf`) the same rule runs over the page's
// ayat, which may belong to two or three surahs: the top-most ayah (in Quran order) seen for 3 s is
// recorded with its own surah, in the same stored format (surah and ayah; no page number).
export default function ReaderTools({ lang, s, count, mushaf = false }: { lang: Lang; s: number; count: number; mushaf?: boolean }) {
  const [msg, setMsg] = useState('');
  const [congrats, setCongrats] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    const say = (text: string) => {
      const n = ++seq.current;
      setMsg('');
      requestAnimationFrame(() => { if (n === seq.current) setMsg(text); });
    };
    const st = getStorage(window);

    // A link to an ayah that is not in this surah shows a message and opens nothing else (AC10).
    // RQ-008 P-6 (kit v38): "#aN;tafseer" is the reader with the Tafseer panel open on ayah N.
    const checkHash = () => {
      const h = location.hash;
      if (!h || mushaf) return;
      const m = /^#a(\d{1,5})(?:;tafseer)?$/.exec(h);
      const a = m ? Number(m[1]) : 0;
      if (!m || a < 1 || a > count) {
        say(t(lang, 'badRef', { s, a: m ? a : '?' }));
        window.scrollTo({ top: 0 });
      }
    };
    checkHash();
    window.addEventListener('hashchange', checkHash);

    // Keep the language switch on the same ayah.
    const sw = document.getElementById('lang-switch') as HTMLAnchorElement | null;
    const rows = [...document.querySelectorAll<HTMLElement>('li.ayah-row')];
    const headerH = () => headerBottom(); // kit v39: 0 when the header is not sticky (large text)
    const onSwitch = () => {
      const top = topRow()?.el;
      if (sw && top) sw.hash = top.id;
    };
    sw?.addEventListener('click', onSwitch);

    // P-6: the panel's ayah is shown in the reader behind it before the reading place is taken
    // (the browser does not scroll to a hash that names no element).
    const tf = /^#a(\d{1,4});tafseer$/.exec(location.hash) ?? /^#(m\d{1,3}-\d{1,3});tafseer$/.exec(location.hash);
    const tfRow = tf ? document.getElementById(tf[1].startsWith('m') ? tf[1] : `a${tf[1]}`) : null;
    if (tfRow) revealRow(tfRow);

    // Design review M-2: when the Quran font arrives, the text reflows. Until the reader moves the
    // page, keep the ayah that was at the top (or the linked ayah) in place, and start counting the
    // 3-second dwell (D-062) only once the font is ready, so the reflow cannot pick the wrong ayah.
    const anchor = topRow();
    let moved = false;
    const onMove = () => { moved = true; };
    const moveEvents = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const;
    for (const ev of moveEvents) window.addEventListener(ev, onMove, { passive: true, once: true });
    let stopped = false;
    const fontsReady = Promise.race([
      (document as Document & { fonts?: FontFaceSet }).fonts?.ready ?? Promise.resolve(),
      new Promise((r) => setTimeout(r, 5000)),
    ]);

    const since = new Map<HTMLElement, number>();
    // RQ-011 AC7 to AC10: the journey's own copy of the same 3-second timers. It is cleared with the
    // D-062 ones (page hidden, a panel or the surah list open, font not ready), but not while a
    // recitation drives the position (AC10: ayat on screen still count while it plays).
    const jsince = new Map<HTMLElement, number>();
    const counted = new Set<HTMLElement>();
    const tb = JOURNEY_BUILT ? journeyTables() : null;
    const journey = JOURNEY_BUILT && !!tb && startRecorder();
    let due = false; // AC94 a: the congratulation waits for a moment with nothing open and no recitation
    // An ayah counts as visible when at least half of it is on screen, or when it fills at least
    // half of the screen (a long ayah). A sliver at the edge does not count.
    const seen = (e: IntersectionObserverEntry) => e.isIntersecting &&
      (e.intersectionRatio >= 0.5 || e.intersectionRect.height >= 0.5 * (e.rootBounds?.height ?? innerHeight));
    const io = new IntersectionObserver((entries) => {
      const now = performance.now();
      for (const e of entries) {
        const el = e.target as HTMLElement;
        if (seen(e)) { if (!since.has(el)) since.set(el, now); if (!jsince.has(el)) jsince.set(el, now); } else { since.delete(el); jsince.delete(el); }
      }
    }, { threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1], rootMargin: `-${Math.ceil(headerH())}px 0px 0px 0px` });
    let iv = 0;
    let panelWas = false;
    let dlgWas = false;
    const tick = () => {
      if (document.visibilityState !== 'visible') { since.clear(); jsince.clear(); return; }
      // RQ-008 AC35, P-7 (kit v38): while the ayah actions panel or the Tafseer panel is open the
      // last position does not change; the rule starts again from zero when it closes. Kit v45: the
      // surah list (D-342 A) sets the same mark, so it counts as a panel too (change note AC143).
      if (document.documentElement.dataset.panel === '1') { since.clear(); jsince.clear(); panelWas = true; return; }
      // RQ-011 AC9, AC94: no journey counting under any other open dialog (tips, mini-player sheet,
      // the congratulation); the last position rule is unchanged there (AC5).
      if (document.querySelector('dialog[open]')) { jsince.clear(); dlgWas = true; } else if (dlgWas) { dlgWas = false; reseed(true); }
      if (panelWas) { panelWas = false; reseed(); return; }
      const now = performance.now();
      if (journey) {
        const got: number[] = [];
        for (const [el, t0] of jsince) {
          if (now - t0 < DWELL_MS || counted.has(el)) continue;
          counted.add(el);
          got.push(posOf(tb!, Number(el.dataset.s) || s, Number(el.dataset.a)));
        }
        if (record(got)) due = true;
        if (due && !document.querySelector('dialog[open]') && congratsDue()) {
          const audio = document.querySelector<HTMLAudioElement>('audio[data-audio]');
          if (!audio || audio.paused) { due = false; if (markShown()) setCongrats(true); }
        }
      }
      // RQ-006 AC50 (D-117 A): while a surah plays, the player saves the playing ayah instead, and
      // the 3-second rule starts again from zero once playback stops.
      if (document.documentElement.dataset.audioFollow === '1') { since.clear(); return; }
      let best = 0, bs = 0;
      for (const [el, t0] of since) {
        if (now - t0 < DWELL_MS) continue;
        const a = Number(el.dataset.a), rs = Number(el.dataset.s) || s;
        if (!best || rs * 1000 + a < bs * 1000 + best) { best = a; bs = rs; }
      }
      // RQ-008 AC20 (D-182 A, kit v37): the surah joins recently read only when this rule records
      // an ayah in it (addRecent does nothing when it is already first).
      if (best && setLast(st, [bs, best])) addRecent(st, bs);
    };
    void fontsReady.then(() => {
      if (stopped) return;
      if (!moved && anchor) {
        const d = anchor.el.getBoundingClientRect().top - anchor.top;
        if (Math.abs(d) > 1) window.scrollBy({ top: d, behavior: 'instant' as ScrollBehavior });
      }
      rows.forEach((r) => io.observe(r));
      iv = window.setInterval(tick, 500);
    });
    // The ayat on screen now start their 3 seconds again (after the tab was hidden, or a panel closed).
    function reseed(journeyOnly = false) {
      const now = performance.now();
      // Kit v54 (QA v53.1 FIND-GC): start from empty, so a row seen before the pause (an observer entry
      // that came after the last clearing tick) cannot keep an older start time and be saved early.
      if (!journeyOnly) since.clear();
      jsince.clear();
      // Kit v43: on a Mushaf page whose card scrolls inside itself, only the card's part on screen.
      const sc = innerScroller()?.getBoundingClientRect();
      const top = Math.max(headerH(), sc?.top ?? 0), bottom = Math.min(innerHeight, sc?.bottom ?? innerHeight);
      for (const r of rows) {
        const b = r.getBoundingClientRect();
        const vis = Math.min(b.bottom, bottom) - Math.max(b.top, top);
        if (vis > 0 && (vis >= 0.5 * b.height || vis >= 0.5 * (bottom - top))) { if (!journeyOnly) since.set(r, now); jsince.set(r, now); }
      }
    }
    const onVis = () => { if (document.visibilityState === 'visible') reseed(); };
    document.addEventListener('visibilitychange', onVis);
    // Kit v55 (D-514, QA v54 FIND-GH): a panel opened and closed (or closed and opened again) between
    // two 500 ms ticks was not seen by the tick, so a start time from before the panel survived it and
    // the place could be saved less than 3 s after the close. The panel mark is now watched itself:
    // opening clears the timers at once, closing starts them again from that moment.
    const root = document.documentElement;
    let wasOpen = root.dataset.panel === '1';
    const panelObs = new MutationObserver(() => {
      const isOpen = root.dataset.panel === '1';
      if (isOpen === wasOpen) return;
      wasOpen = isOpen;
      if (isOpen) { since.clear(); jsince.clear(); panelWas = true; }
      else { panelWas = false; reseed(); }
    });
    panelObs.observe(root, { attributes: true, attributeFilter: ['data-panel'] });

    return () => {
      window.removeEventListener('hashchange', checkHash);
      sw?.removeEventListener('click', onSwitch);
      document.removeEventListener('visibilitychange', onVis);
      panelObs.disconnect();
      stopped = true;
      for (const ev of moveEvents) window.removeEventListener(ev, onMove);
      io.disconnect();
      clearInterval(iv);
    };
  }, [lang, s, count, mushaf]);

  return <>
    <p className="toast" role="status" aria-live="polite" data-reader-status>{msg}</p>
    {JOURNEY_BUILT && congrats && <CongratsDialog lang={lang} onClose={() => setCongrats(false)} />}
  </>;
}
