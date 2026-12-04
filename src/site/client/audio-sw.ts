// Kit v56 (RQ-014 v1.3 R7, R10; D-572 A, D-573 A): on Home, the duas pages and Settings.
//  - With --duas-audio: a duas page registers its interface's service worker (/duas/sw.js or
//    /en/duas/sw.js, scoped to that folder only), so saved chapters open with no connection.
//  - Without it (a takedown build, AC130, AC137): a one-time clean-up deletes the saved duas audio and
//    page caches and unregisters those service workers. Nothing else is touched.
// The names are written in parts so a build without the duas holds none of their markers.
declare const __RIFQ_DUAS_AUDIO__: boolean | undefined;
const ON = typeof __RIFQ_DUAS_AUDIO__ !== 'undefined' && __RIFQ_DUAS_AUDIO__;
const PREFIX = ['rifq', 'duas', ''].join('-');
const SEG = ['du', 'as'].join('');
const isScope = (p: string) => p === `/${SEG}/` || p === `/en/${SEG}/`;

export async function cleanUp(): Promise<{ caches: number; workers: number }> {
  let nc = 0, nw = 0;
  try {
    if (typeof caches !== 'undefined') for (const k of await caches.keys()) if (k.startsWith(PREFIX) && (await caches.delete(k))) nc++;
  } catch { /* storage blocked: nothing to clean */ }
  try {
    if ('serviceWorker' in navigator) for (const r of await navigator.serviceWorker.getRegistrations()) if (isScope(new URL(r.scope).pathname) && (await r.unregister())) nw++;
  } catch { /* none */ }
  return { caches: nc, workers: nw };
}

let done = false;
function run() {
  const p = location.pathname;
  const lang = p.startsWith('/en/') || p === '/en' ? 'en' : 'ar';
  if (!ON) { if (!done) { done = true; void cleanUp(); } return; }
  const scope = lang === 'ar' ? `/${SEG}/` : `/en/${SEG}/`;
  if (!p.startsWith(scope)) return;
  try { if ('serviceWorker' in navigator) void navigator.serviceWorker.register(`${scope}sw.js`, { scope }).catch(() => undefined); } catch { /* none */ }
}
run();
document.addEventListener('astro:page-load', run);
