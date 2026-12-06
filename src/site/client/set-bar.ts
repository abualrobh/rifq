// Kit v57 (D-581, D-596 to D-598): the Settings group bar. One IntersectionObserver watches the group
// headings crossing a line 8 px under the sticky bar (D-597) and a sentinel at the end of the page;
// the current group's link gets aria-current="true" (not announced) and is scrolled into view inside
// the bar. A tap selects its link at once and keeps it until the reader scrolls again. If the
// bar is taller than 20% of the screen (large text), it stops being sticky there (D-598 C).
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let cleanup: (() => void) | null = null;

export function mount(): void {
  cleanup?.();
  const bar = document.querySelector<HTMLElement>('[data-set-jump]');
  if (!bar) return;
  const links = [...bar.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')];
  const heads = links.map((a) => document.getElementById(a.hash.slice(1))).filter((h): h is HTMLElement => !!h);
  const root = document.documentElement;
  let hold = 0;
  const lineY = () => (parseFloat(getComputedStyle(root).getPropertyValue('--header-h')) || 60) + bar.offsetHeight + 8;
  const select = (i: number) => {
    links.forEach((a, k) => { if (k === i) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    const a = links[i];
    if (a) { const l = a.offsetLeft, r = l + a.offsetWidth; if (l < bar.scrollLeft || r > bar.scrollLeft + bar.clientWidth) bar.scrollLeft = l - (bar.clientWidth - a.offsetWidth) / 2; }
  };
  let atEnd = false;
  const update = () => {
    if (hold) return;
    if (atEnd) { select(links.length - 1); return; }
    const y = lineY();
    // Kit v58.1 (D-698 A made the Data group shorter): groups whose heading can never reach the line
    // (the page ends first) share the last part of the scroll range evenly, so each is still marked
    // in turn while scrolling down (SG2), instead of being skipped for the last one.
    const sy = scrollY, max = root.scrollHeight - innerHeight;
    const at = heads.map((h) => sy + h.getBoundingClientRect().top - y);
    const k = at.findIndex((v) => v > max);
    if (k >= 0) {
      const from = Math.max(k > 0 ? at[k - 1] : 0, max - 40 * (at.length - k + 1));
      for (let j = k; j < at.length; j++) at[j] = from + ((max - from) * (j - k + 1)) / (at.length - k + 1);
    }
    let cur = 0;
    at.forEach((v, i) => { if (sy >= v - 2) cur = i; });
    select(cur);
  };
  let raf = 0;
  const onScroll = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; update(); }); };
  const size = () => {
    root.style.setProperty('--set-bar-h', `${bar.offsetHeight}px`);
    bar.classList.toggle('set-jump-flat', bar.offsetHeight > innerHeight * 0.2);
  };
  size();
  const end = document.createElement('div');
  end.setAttribute('aria-hidden', 'true');
  end.style.height = '1px';
  // Outside the React island (its DOM is React's). Kit v57.1 (UX F-07, refines QA FIND-IF): at the true
  // end of the page (after the footer), not the end of main, which is about 157 px higher, so the
  // bottom rule (D-597) no longer fires before the last groups reach the line.
  document.body.append(end);
  const io = new IntersectionObserver((es) => {
    for (const e of es) if (e.target === end) atEnd = e.isIntersecting;
    update();
  }, { rootMargin: `-${Math.round(lineY())}px 0px 0px 0px`, threshold: [0, 1] });
  heads.forEach((h) => io.observe(h));
  io.observe(end);
  const settle = () => { clearTimeout(hold); hold = 0; update(); };
  const onClick = (e: MouseEvent) => {
    const a = (e.target as Element | null)?.closest<HTMLAnchorElement>('a[href^="#"]');
    if (!a || !bar.contains(a) || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const h = document.getElementById(a.hash.slice(1));
    if (!h) return;
    e.preventDefault();
    select(links.indexOf(a));
    // The tapped link stays selected until the reader scrolls again (so a group too near the end to
    // reach the line is not replaced by the last one, SG4).
    clearTimeout(hold);
    hold = -1;
    h.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
    history.replaceState(history.state, '', a.hash);
    if (!h.hasAttribute('tabindex')) h.setAttribute('tabindex', '-1');
    h.focus({ preventScroll: true });
  };
  const onUser = (e: Event) => { if (hold && (!(e instanceof KeyboardEvent) || ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key))) settle(); };
  bar.addEventListener('click', onClick);
  for (const ev of ['wheel', 'touchmove', 'keydown']) addEventListener(ev, onUser, { passive: true });
  addEventListener('resize', size);
  addEventListener('scroll', onScroll, { passive: true });
  // A page opened at a group (a link such as jnSettingsLink, D-605): its heading gets focus, and its
  // link is selected (JS8).
  const fromHash = location.hash ? document.getElementById(location.hash.slice(1)) : null;
  if (fromHash && (heads.includes(fromHash) || fromHash.id === 'set-reciter-h')) {
    const i = heads.indexOf(fromHash);
    requestAnimationFrame(() => {
      fromHash.scrollIntoView({ block: 'start' });
      if (!fromHash.hasAttribute('tabindex')) fromHash.setAttribute('tabindex', '-1');
      fromHash.focus({ preventScroll: true });
      if (i >= 0) { select(i); clearTimeout(hold); hold = -1; }
    });
  } else update();
  cleanup = () => { io.disconnect(); end.remove(); bar.removeEventListener('click', onClick); for (const ev of ['wheel', 'touchmove', 'keydown']) removeEventListener(ev, onUser); removeEventListener('resize', size); removeEventListener('scroll', onScroll); cleanup = null; };
}
