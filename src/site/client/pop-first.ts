// Kit v46 (D-352, QA v45 FIND-DO): a popstate listener that runs before Astro's client router.
// The surah list (client/surah-switch.ts, D-345) adds one history entry on the same address and
// leaves it with Back. That step must not reach the router: the router would fetch and swap in the
// same page again, and its page-load focus (client/nav.ts) would move focus off the header button
// (AC141). Listeners on window run in the order they were added, also when one is a capture
// listener (seen in Chromium in kit v45), so surah-switch's own listener, added after the router's,
// came too late. This module has no imports and is loaded in the head before <ClientRouter />, so
// its listener is added first. A hook returns true when it handled the event; the router and every
// later listener then do not see it. Nothing is stored or sent.
type Hook = (e: PopStateEvent) => boolean;
const w = (typeof window === 'undefined' ? {} : window) as unknown as { __rifqPopFirst?: Hook[] };

export function popFirst(hook: Hook): boolean {
  if (!w.__rifqPopFirst) return false;
  if (!w.__rifqPopFirst.includes(hook)) w.__rifqPopFirst.push(hook);
  return true;
}

if (typeof window !== 'undefined' && !w.__rifqPopFirst) {
  const hooks: Hook[] = [];
  w.__rifqPopFirst = hooks;
  window.addEventListener('popstate', (e) => {
    for (const f of hooks) if (f(e)) { e.stopImmediatePropagation(); return; }
  }, { capture: true });
}
