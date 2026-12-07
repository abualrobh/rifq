// Kit v56 (RQ-014 v1.3 D-572 A): the duas service worker, one file per interface at /duas/sw.js and
// /en/duas/sw.js, each scoped to its own folder (the default scope: no Service-Worker-Allowed header).
// Bundled by scripts/build.ts (esbuild) into a static file, only with --duas-audio. No other route is
// controlled by it.
//  - Saves chapters' audio (message 'save'): here, not in the page, because the page keeps the policy
//    of the page the tab first loaded (D-561 B), while this file has the chapter pages' connect-src.
//  - Keeps the pages of saved chapters, and what they load, in a cache named after the build
//    (PAGES), so a saved chapter opens with no connection. Pages are served network first; the cache
//    is used only when the network fails. A new build's worker deletes every older page cache when
//    it takes over and fills its own again from the network, so old and new files are never mixed.
//  - Chapters 1 and 28 (RIFQ's Quran text, D-555 A) are not kept until the D-430 terms check
//    (CACHE_QURAN_CHAPTERS, off).
//  - Audio is never served from here: the page plays a saved file through a blob: URL (D-570 A), so
//    no range requests reach this worker (Open question 5).
import { AUDIO_CACHE, markChapter, saveFiles, siteReachable } from '../../core/duas-audio-save.ts';

declare const __SW_VERSION__: string;
declare const __SW_QURAN__: boolean;
// The worker types this file uses (the project's TypeScript setup has the page's DOM types only).
type ExtEvent = Event & { waitUntil(p: Promise<unknown>): void };
type FetchEv = ExtEvent & { request: Request; respondWith(r: Promise<Response> | Response): void };
type MsgEv = ExtEvent & { data: unknown; ports: readonly MessagePort[] };
type On = { (t: 'install' | 'activate', f: (e: ExtEvent) => void): void; (t: 'fetch', f: (e: FetchEv) => void): void; (t: 'message', f: (e: MsgEv) => void): void };
declare const self: { registration: { scope: string }; skipWaiting(): Promise<void>; clients: { claim(): Promise<void> }; navigator: Navigator; addEventListener: On };

const PAGES_PREFIX = 'rifq-duas-pages-';
const PAGES = PAGES_PREFIX + __SW_VERSION__;
export const QURAN_CHAPTERS = [1, 28];
const CACHE_QURAN_CHAPTERS = __SW_QURAN__;
const MAP = '/duas/audio-map.json';
const scopePath = () => new URL(self.registration.scope).pathname; // '/duas/' or '/en/duas/'
const cancelled = new Set<string>();

const keepPage = (c: number) => c > 0 && (CACHE_QURAN_CHAPTERS || !QURAN_CHAPTERS.includes(c));

async function savedChapters(): Promise<number[]> {
  if (!(await caches.has(AUDIO_CACHE))) return [];
  const cache = await caches.open(AUDIO_CACHE);
  return (await cache.keys()).map((r) => markChapter(r.url)).filter((c) => c > 0);
}

// The same-origin files a page loads: scripts, styles, islands' modules, fonts, icons, the map. Then
// the modules those scripts import (by relative path), once each.
const ASSET_RE = /(?:src|href|component-url|renderer-url|before-hydration-url)="(\/[^"#?]+)"/g;
// Relative imports in any quote (the bundler writes dynamic imports with backticks), and the
// bundler's preload list, which names files from the site root without the first slash.
const IMPORT_RE = /["'`](\.\.?\/[^"'`\s]+?\.(?:js|mjs|css))["'`]/g;
const DEPS_RE = /["'`](_astro\/[^"'`\s]+?\.(?:js|mjs|css))["'`]/g;
async function cachePage(path: string, cache: Cache): Promise<void> {
  const res = await fetch(path, { cache: 'no-store', credentials: 'same-origin' });
  if (!res.ok || res.redirected) return;
  const html = await res.clone().text();
  await cache.put(path, res);
  const todo = [MAP, ...[...html.matchAll(ASSET_RE)].map((m) => m[1]).filter((p) => !/\/$/.test(p) && !p.startsWith(scopePath()) && !/^\/(en\/)?[0-9]/.test(p))];
  const seen = new Set<string>();
  while (todo.length) {
    const p = todo.shift()!;
    if (seen.has(p) || seen.size > 200) continue;
    seen.add(p);
    if (await cache.match(p)) continue;
    let r: Response;
    try { r = await fetch(p, { credentials: 'same-origin' }); } catch { continue; }
    if (!r.ok) continue;
    if (/\.m?js$/.test(p)) {
      const js = await r.clone().text();
      for (const m of js.matchAll(IMPORT_RE)) todo.push(new URL(m[1], location.origin + p).pathname);
      for (const m of js.matchAll(DEPS_RE)) todo.push(`/${m[1]}`);
    } else if (/\.css$/.test(p)) {
      const css = await r.clone().text();
      for (const m of css.matchAll(/url\(["']?([^"')]+)["']?\)/g)) if (!m[1].startsWith('data:')) todo.push(new URL(m[1], location.origin + p).pathname);
    }
    await cache.put(p, r);
  }
}
async function keepPages(chapters: number[]): Promise<void> {
  if (!chapters.some(keepPage)) return;
  const cache = await caches.open(PAGES);
  hasPages = true;
  for (const c of chapters) if (keepPage(c)) { try { await cachePage(`${scopePath()}${c}/`, cache); } catch { /* kept on the next save or update */ } }
}
async function dropPage(c: number): Promise<void> {
  if (!(await caches.has(PAGES))) return;
  const cache = await caches.open(PAGES);
  await cache.delete(`${scopePath()}${c}/`);
  // With no saved chapter left, the page cache goes too (requests then pass straight through).
  if ((await savedChapters()).filter(keepPage).length === 0) { await caches.delete(PAGES); hasPages = false; }
}

self.addEventListener('install', () => { void self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith(PAGES_PREFIX) && k !== PAGES) await caches.delete(k);
    await self.clients.claim();
    await keepPages(await savedChapters());
    await knowPages();
  })());
});

// Requests pass straight through (no respondWith) until a saved chapter's pages are kept; null: not
// known yet after the worker starts (then the cache is tried, so a saved chapter opens offline).
let hasPages: boolean | null = null;
const knowPages = () => caches.has(PAGES).then((v) => { hasPages = v; }, () => { hasPages = null; });
void knowPages();
self.addEventListener('fetch', (e) => {
  const r = e.request;
  // Before that is known (right after the worker starts), every request is taken, so a saved chapter
  // and its files open offline; the network is still tried first.
  if (r.method !== 'GET' || hasPages === false) return;
  const u = new URL(r.url);
  if (u.origin !== location.origin) return; // the audio host's files are never handled here
  e.respondWith(fetch(r).catch(async () => {
    const hit = (await caches.has(PAGES)) ? await (await caches.open(PAGES)).match(r.mode === 'navigate' ? u.pathname : r, { ignoreSearch: true }) : undefined;
    return hit ?? Response.error();
  }));
});

type Msg = { t: 'save'; job: string; urls: string[]; sizes?: (number | null)[]; c: number } | { t: 'cancel'; job: string } | { t: 'pages'; c: number } | { t: 'drop'; c: number };
self.addEventListener('message', (e) => {
  const d = e.data as Msg;
  const port = e.ports[0];
  if (!d || typeof d !== 'object') return;
  if (d.t === 'cancel') { cancelled.add(d.job); return; }
  if (d.t === 'drop') { e.waitUntil(dropPage(d.c)); return; }
  if (d.t === 'pages') { e.waitUntil(keepPages([d.c]).finally(() => port?.postMessage({ t: 'pages-done' }))); return; }
  if (d.t === 'save' && port && Array.isArray(d.urls)) {
    e.waitUntil((async () => {
      const cache = await caches.open(AUDIO_CACHE);
      const out = await saveFiles({
        cache, urls: d.urls, sizes: Array.isArray(d.sizes) && d.sizes.length === d.urls.length ? d.sizes : undefined, fetch: (a, b) => fetch(a, b), online: () => siteReachable((x, y) => fetch(x, y), location.origin), cancelled: () => cancelled.has(d.job),
        progress: (n, m) => port.postMessage({ t: 'progress', n, m }),
      });
      cancelled.delete(d.job);
      port.postMessage({ t: 'result', out });
      if (out.ok) await keepPages([d.c]);
    })());
  }
});
