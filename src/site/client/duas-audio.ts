// Kit v56 (RQ-014 v1.3 R2, R3, R7, R8; D-570 A, D-572 A, P-16, P-17, P-20, P-21): the duas audio on
// a page, built only with --duas-audio (astro.config.mjs replaces this module with an empty one
// otherwise). Loaded by the duas island (DuasActions) and the Settings duas section.
//  - Buttons carry ids only (P-17); the id -> URL map is a same-origin JSON loaded on first use.
//  - Playing goes through the tab's one engine (recitation.ts 'dua' mode). A saved file plays from
//    the cache through a blob: URL, so no request goes to the host (AC118).
//  - Offline save (R7): the chapter's files are saved by the duas service worker (it has the chapter
//    pages' connect-src whatever page the tab first loaded); the page saves them itself only when no
//    worker is available. The saved state is read from the cache keys (AC131).
import { t, type Lang } from '../../core/strings.ts';
import { allowedChapterUrl, allowedItemUrl, chapterSaveFiles, mb1, type AudioMap } from '../../core/duas-audio.ts';
import { AUDIO_CACHE, chapterState, deletable, markChapter, markKey, saveFiles, siteReachable, type SaveError, type SaveOutcome, type SaveState } from '../../core/duas-audio-save.ts';
import { getEngine, type DuaKind, type Names } from './recitation.ts';
import { closeModal, openModal } from './modal.ts';

export const MAP_URL = '/duas/audio-map.json';
let mapP: Promise<AudioMap | null> | null = null;
export function loadMap(): Promise<AudioMap | null> {
  mapP ??= fetch(MAP_URL, { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() as Promise<AudioMap> : null)).catch(() => null).then((m) => { if (!m) mapP = null; return m; });
  return mapP;
}
const urlOf = (m: AudioMap, kind: DuaKind, id: number) => (kind === 'item' ? m.items[id]?.[0] : m.chapters[id]?.[0]) ?? '';

// Storage can be missing or blocked (private mode, settings): every call is guarded (R8, AC126).
const hasCaches = () => { try { return typeof caches !== 'undefined' && !!caches; } catch { return false; } };
async function audioCache(create = false): Promise<Cache | null> {
  if (!hasCaches()) return null;
  try { if (!create && !(await caches.has(AUDIO_CACHE))) return null; return await caches.open(AUDIO_CACHE); } catch { return null; }
}
export async function storageUsable(): Promise<boolean> {
  if (!hasCaches()) return false;
  try { await caches.has(AUDIO_CACHE); return true; } catch { return false; }
}
type Index = { cache: Cache | null; files: Set<string>; marked: Map<number, string> };
async function index(): Promise<Index> {
  const cache = await audioCache();
  const files = new Set<string>(), marked = new Map<number, string>();
  if (cache) for (const r of await cache.keys()) { const c = markChapter(r.url); if (c) marked.set(c, r.url); else files.add(r.url); }
  return { cache, files, marked };
}
const needs = (m: AudioMap, c: number) => chapterSaveFiles(m, c).map((f) => f.url);
// D-707 A: the recorded size of each file, in the same order.
const sizesOf = (m: AudioMap, c: number) => chapterSaveFiles(m, c).map((f) => f.bytes);

// The engine hooks (P-16): a saved copy first (also online), else the built URL for that kind and id.
let hooked = false;
function hook() {
  const eng = getEngine();
  if (!eng || hooked) return eng;
  hooked = true;
  eng.setDuaHooks({
    async order(c) { return (await loadMap())?.order[c] ?? []; },
    allowed(kind, id, url) { return kind === 'item' ? allowedItemUrl(id, url) : allowedChapterUrl(url); },
    async source(kind, id) {
      const m = await loadMap();
      const url = m ? urlOf(m, kind, id) : '';
      if (!url) return null;
      try {
        const hit = hasCaches() ? await caches.match(url, { cacheName: AUDIO_CACHE }) : undefined;
        if (hit) { const b = URL.createObjectURL(await hit.blob()); return { url: b, saved: true, revoke: () => URL.revokeObjectURL(b) }; }
      } catch { /* not readable: stream (AC127) */ }
      return { url, saved: false };
    },
  });
  return eng;
}

const titlesOf = (b: HTMLElement): Names => ({ ar: b.dataset.titleAr ?? '', en: b.dataset.titleEn ?? '' });

// AC93, AC95, AC104: the item and chapter Play buttons follow the engine (pressed while playing).
export function paintButtons() {
  const s = getEngine()?.get();
  const d = s?.mode === 'dua' && s.playing ? s.dua : null;
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-du-audio]')) {
    const on = !!d && d.kind === 'item' && d.id === Number(b.dataset.duAudio);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.setAttribute('aria-label', (on ? b.dataset.labelPause : b.dataset.labelPlay) ?? '');
  }
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-du-chapter-play]')) {
    const on = !!d && d.kind === 'chapter' && d.chapter === Number(b.dataset.duChapterPlay);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    const label = (on ? b.dataset.labelPause : b.dataset.labelPlay) ?? '';
    const span = b.querySelector('[data-du-cp-label]');
    if (span) span.textContent = label;
  }
}

// A press on an item or chapter Play (from DuasActions' click handler). True when handled.
export function onPlayClick(b: HTMLElement): boolean {
  const kind: DuaKind | null = b.hasAttribute('data-du-audio') ? 'item' : b.hasAttribute('data-du-chapter-play') ? 'chapter' : null;
  if (!kind) return false;
  const eng = hook();
  if (!eng) return true;
  const s = eng.get();
  const id = Number(kind === 'item' ? b.dataset.duAudio : b.dataset.duChapterPlay);
  const chapter = kind === 'item' ? Number(b.dataset.chapter) : id;
  const same = s.mode === 'dua' && s.dua && s.dua.kind === kind && (kind === 'item' ? s.dua.id === id : s.dua.chapter === id);
  if (same) { eng.pauseOrResume(); return true; }
  eng.playDua(kind, chapter, id, titlesOf(b));
  return true;
}

// ----- offline save (R7) -----
type Ui = {
  box: HTMLElement; c: number; lang: Lang;
  q: <T extends HTMLElement>(sel: string) => T | null;
};
let job = 0;
let running: { c: number; cancel: () => void } | null = null;

function show(ui: Ui, st: SaveState | 'saving' | 'blocked') {
  ui.box.dataset.state = st;
  const parts: [string, boolean][] = [['[data-du-save-btn]', st === 'none' || st === 'blocked'], ['[data-du-save-blocked]', st === 'blocked'], ['[data-du-saving]', st === 'saving'], ['[data-du-saved]', st === 'saved'], ['[data-du-incomplete]', st === 'incomplete']];
  for (const [sel, on] of parts) { const e = ui.q(sel); if (e) e.hidden = !on; }
  const btn = ui.q<HTMLButtonElement>('[data-du-save-btn]');
  if (btn) btn.disabled = st === 'blocked';
}
function announce(ui: Ui, text: string, alert = false) {
  const s = ui.q('[data-du-save-status]'), a = ui.q('[data-du-save-alert]');
  if (s) s.textContent = alert ? '' : text;
  if (a) { a.textContent = alert ? text : ''; a.hidden = !alert; }
}
function progress(ui: Ui, n: number, m: number) {
  const p = ui.q('[data-du-progress]');
  if (!p) return;
  p.setAttribute('aria-valuenow', String(n));
  p.setAttribute('aria-valuemax', String(m));
  p.textContent = t(ui.lang, 'duaSaving', { n, m });
}

async function refresh(ui: Ui): Promise<void> {
  if (running?.c === ui.c) return;
  if (!(await storageUsable())) { show(ui, 'blocked'); return; }
  const ix = await index();
  if (!ix.marked.has(ui.c)) { show(ui, 'none'); return; }
  const m = await loadMap();
  show(ui, m ? chapterState(true, needs(m, ui.c), ix.files) : 'incomplete');
}

// AC128: saved files whose URL is no longer in the built map (an override changed it) are deleted;
// their chapters then show "not complete".
export async function reconcile(): Promise<void> {
  const ix = await index();
  if (!ix.cache || !ix.marked.size) return;
  const m = await loadMap();
  if (!m) return;
  const current = new Set<string>([...Object.values(m.items), ...Object.values(m.chapters)].map((e) => e[0]));
  for (const u of ix.files) if (!current.has(u)) await ix.cache.delete(u);
}

const swScope = (lang: Lang) => (lang === 'ar' ? '/duas/' : '/en/duas/');
async function worker(lang: Lang): Promise<ServiceWorker | null> {
  try {
    if (!('serviceWorker' in navigator)) return null;
    const scope = swScope(lang);
    const reg = (await navigator.serviceWorker.getRegistration(scope)) ?? (await navigator.serviceWorker.register(`${scope}sw.js`, { scope }));
    if (reg.active) return reg.active;
    const w = reg.installing ?? reg.waiting;
    if (!w) return null;
    return await new Promise<ServiceWorker | null>((res) => {
      const tm = window.setTimeout(() => res(null), 10000);
      w.addEventListener('statechange', () => { if (w.state === 'activated') { clearTimeout(tm); res(w); } });
    });
  } catch { return null; }
}

async function runSave(ui: Ui, urls: string[], sizes: (number | null)[], cancelled: () => boolean, setCancel: (f: () => void) => void): Promise<SaveOutcome> {
  const sw = await worker(ui.lang);
  if (sw) {
    const id = `${Date.now()}-${++job}`;
    return await new Promise<SaveOutcome>((res) => {
      const ch = new MessageChannel();
      ch.port1.onmessage = (e) => {
        const d = e.data as { t: string; n?: number; m?: number; out?: SaveOutcome };
        if (d.t === 'progress') progress(ui, d.n ?? 0, d.m ?? 0);
        else if (d.t === 'result' && d.out) { ch.port1.close(); res(d.out); }
      };
      setCancel(() => sw.postMessage({ t: 'cancel', job: id }));
      sw.postMessage({ t: 'save', job: id, urls, sizes, c: ui.c }, [ch.port2]);
    });
  }
  const cache = await audioCache(true);
  if (!cache) return { ok: false, error: 'failed', stored: [] };
  return saveFiles({ cache, urls, sizes, fetch: (a, b) => fetch(a, b), online: () => siteReachable((x, y) => fetch(x, y), location.origin), cancelled, progress: (n, m) => progress(ui, n, m) });
}

async function save(ui: Ui) {
  const m = await loadMap();
  if (!m) { announce(ui, t(ui.lang, 'duaSaveFailed'), true); return; }
  const urls = needs(m, ui.c);
  const sizes = sizesOf(m, ui.c);
  const cache = await audioCache(true);
  if (!cache) { show(ui, 'blocked'); return; }
  // The marker first: a save cut short by the network then shows "not complete" (AC123).
  try { await cache.put(markKey(location.origin, ui.c), new Response(JSON.stringify(urls), { headers: { 'content-type': 'application/json' } })); }
  catch (e) { announce(ui, t(ui.lang, (e as Error)?.name === 'QuotaExceededError' ? 'duaStorageFull' : 'duaSaveFailed'), true); show(ui, 'none'); return; }
  let stop = false;
  let cancelFn = () => { stop = true; };
  running = { c: ui.c, cancel: () => { stop = true; cancelFn(); } };
  show(ui, 'saving');
  progress(ui, 0, urls.length);
  announce(ui, '');
  const out = await runSave(ui, urls, sizes, () => stop, (f) => { cancelFn = () => { stop = true; f(); }; });
  running = null;
  if (out.ok) {
    show(ui, 'saved');
    announce(ui, t(ui.lang, 'duaSavedOffline'));
    // D-571 A, AC129 (kit v57, FIND-HT): persistent storage asked once, after the first save that
    // completes (also one finished by Try again), silently; not again after Remove saved audio.
    void askPersistOnce();
    return;
  }
  await failed(ui, out.error, out.stored, cache);
}
async function failed(ui: Ui, error: SaveError, stored: string[], cache: Cache) {
  if (error === 'quota' || error === 'failed') {
    // AC124, AC125: this attempt's files are deleted (unless another saved chapter needs them) and the
    // chapter is "not saved"; other chapters are unchanged.
    const ix = await index();
    const m = await loadMap();
    const others = m ? [...ix.marked.keys()].filter((c) => c !== ui.c).map((c) => needs(m, c)) : [];
    for (const u of deletable(stored, others)) await cache.delete(u);
    await cache.delete(markKey(location.origin, ui.c));
    show(ui, 'none');
    announce(ui, t(ui.lang, error === 'quota' ? 'duaStorageFull' : 'duaSaveFailed'), true);
    return;
  }
  // R8: a network error or a cancel keeps what was saved: "not complete", with Try again.
  show(ui, 'incomplete');
  if (error === 'network') announce(ui, t(ui.lang, 'duaSaveIncomplete'));
}
async function remove(ui: Ui) {
  const ix = await index();
  const m = await loadMap();
  if (!ix.cache || !m) return;
  const others = [...ix.marked.keys()].filter((c) => c !== ui.c).map((c) => needs(m, c));
  for (const u of deletable(needs(m, ui.c), others)) await ix.cache.delete(u);
  await ix.cache.delete(markKey(location.origin, ui.c));
  try { (await navigator.serviceWorker?.getRegistration(swScope(ui.lang)))?.active?.postMessage({ t: 'drop', c: ui.c }); } catch { /* none */ }
  show(ui, 'none');
}

// Focus is never left on a control that was hidden (the box changes state under it).
function focusState(ui: Ui) {
  const f = document.activeElement;
  if (f instanceof HTMLElement && ui.box.contains(f) && !f.closest('[hidden]')) return;
  for (const sel of ['[data-du-remove]', '[data-du-retry]', '[data-du-save-btn]']) {
    const e = ui.q<HTMLElement>(sel);
    if (e && !e.closest('[hidden]')) { e.focus({ preventScroll: true }); return; }
  }
}
// The "asked" mark is kept in its own small cache, which Remove saved audio does not delete (the D-573
// takedown clean-up does). Nothing about saved chapters is in it.
export const META_CACHE = 'rifq-duas-meta-v1';
async function askPersistOnce(): Promise<void> {
  try {
    if (!hasCaches()) return;
    const meta = await caches.open(META_CACHE);
    const k = `${location.origin}/duas/persist-asked`;
    if (await meta.match(k)) return;
    await meta.put(k, new Response('1'));
    await navigator.storage?.persist?.();
  } catch { /* none */ }
}
// The chapter page's save box (DuasChapter.astro), wired once per page.
export function mountSave(lang: Lang): () => void {
  const box = document.querySelector<HTMLElement>('[data-du-save-box]');
  if (!box) return () => undefined;
  const ui: Ui = { box, c: Number(box.dataset.duSaveBox), lang, q: (sel) => box.querySelector(sel) };
  const dlg = document.querySelector<HTMLDialogElement>('[data-du-save-confirm]');
  let back: HTMLElement | null = null;
  const closeDlg = () => { closeModal(dlg); back?.focus({ preventScroll: true }); };
  const onClick = (e: MouseEvent) => {
    const el = (e.target as Element | null)?.closest<HTMLElement>('[data-du-save-btn], [data-du-save-yes], [data-du-save-no], [data-du-save-cancel], [data-du-remove], [data-du-retry]');
    if (!el) return;
    if (el.hasAttribute('data-du-save-btn')) { back = el; openModal(dlg, '[data-du-save-yes]'); return; }
    if (el.hasAttribute('data-du-save-no')) { closeDlg(); return; }
    if (el.hasAttribute('data-du-save-yes')) { closeModal(dlg); void save(ui).then(() => focusState(ui)); ui.q<HTMLElement>('[data-du-save-cancel]')?.focus({ preventScroll: true }); return; }
    if (el.hasAttribute('data-du-save-cancel')) { running?.cancel(); return; }
    if (el.hasAttribute('data-du-remove')) { void remove(ui).then(() => ui.q<HTMLElement>('[data-du-save-btn]')?.focus({ preventScroll: true })); return; }
    if (el.hasAttribute('data-du-retry')) { void save(ui).then(() => focusState(ui)); ui.q<HTMLElement>('[data-du-save-cancel]')?.focus({ preventScroll: true }); }
  };
  document.addEventListener('click', onClick);
  dlg?.addEventListener('cancel', (e) => { e.preventDefault(); closeDlg(); });
  box.hidden = false;
  show(ui, 'none');
  void reconcile().then(() => refresh(ui));
  return () => document.removeEventListener('click', onClick);
}

// ----- Settings: "Saved audio" (AC120) -----
export async function savedSummary(): Promise<{ chapters: number; bytes: number; usage: number | null; quota: number | null; blocked: boolean }> {
  if (!(await storageUsable())) return { chapters: 0, bytes: 0, usage: null, quota: null, blocked: true };
  const ix = await index();
  let bytes = 0;
  if (ix.cache) for (const u of ix.files) {
    try {
      const r = await ix.cache.match(u);
      const n = Number(r?.headers.get('content-length'));
      bytes += Number.isFinite(n) && n > 0 ? n : (await r?.blob())?.size ?? 0;
    } catch { /* not readable */ }
  }
  let usage: number | null = null, quota: number | null = null;
  try { const e = await navigator.storage?.estimate?.(); usage = e?.usage ?? null; quota = e?.quota ?? null; } catch { /* none */ }
  return { chapters: ix.marked.size, bytes, usage, quota, blocked: false };
}
// Deletes the saved duas audio only (never bookmarks or other data), and the saved pages.
export async function clearSaved(): Promise<void> {
  try { if (hasCaches()) for (const k of await caches.keys()) if (k === AUDIO_CACHE || k.startsWith('rifq-duas-pages-')) await caches.delete(k); } catch { /* none */ }
}
export const mbText = mb1;
