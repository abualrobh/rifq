// RQ-006 v1.3 recitation engine: one per tab, shared by the reader page player and the mini-player.
//
// Why a module and not an island (D-126 1A, AC62): pages now change in place (Astro's client
// router, see nav.ts), and every island of the old page is unmounted on each change. The recitation
// must outlive them, so its state, its timers and its listeners live here, in a module that is
// loaded once per tab and stays loaded across in-place changes. The one <audio> element is in the
// layout with transition:persist, so the router carries the same live element into every page
// (Astro never re-creates a persisted media element), and the Media Session handlers set here stay
// bound to it (AC28). Islands only read the state (subscribe) and call the actions below.
//
// Nothing here is stored or sent for continuity (A7): the playing surah, ayah, reciter and position
// are in this tab's memory only, and a full page load ends them (AC66).
//
// One surah file per reciter with per-ayah timings (D-110 B). The browser plays the file directly
// from the approved audio host (D-112 B, AC39 media-src); RIFQ's Worker gives only the address and
// the timings (/api/audio). Nothing is requested before the reader chooses play or opens the
// reciter list (AC3); the audio element never preloads; nothing plays on its own. D-206 A changed
// AC3 for one place: the Settings screen asks for the reciter list (language only) when it opens.
//
// iPhone (AC26 to AC29, D-115 B): iOS lets an element play only from inside a tap. The first tap
// calls play() at once on the element, before the address is fetched, which unlocks it (kit v24 and
// v25 worked this way on Hamzeh's iPhone). Lock screen: previous and next ayah, no 10-second skips
// (confirmed on kit v25); the handlers are set once here and again whenever sound starts, so page
// changes never drop them.
import { approvedAudioUrl, AUDIO_HOST, ayahAt, stallWatch } from '../../core/audio.ts';
import { getStorage, setLast } from '../../core/store.ts';
import { t, type Key, type Lang } from '../../core/strings.ts';
import { readReciter, writeReciter } from '../islands/Settings.tsx';
import { revealRow } from './reveal.ts';

export type Reciter = { id: number; name: string; style: string | null; qirat: string | null };
type Meta = { url: string; duration: number; t: [number, number][] };
export type Mode = 'idle' | 'ayah' | 'surah' | 'dua';
// Kit v56 (RQ-014 v1.3 R3, P-15): the duas audio, a 'dua' mode of this engine with two kinds: an item
// file (auto-next in id order within its chapter, D-559 B) or a whole chapter file. Built only with
// --duas-audio (__RIFQ_DUAS_AUDIO__); elsewhere the code below is removed from the bundle.
declare const __RIFQ_DUAS_AUDIO__: boolean | undefined;
export const DUA_AUDIO = typeof __RIFQ_DUAS_AUDIO__ === 'undefined' || __RIFQ_DUAS_AUDIO__;
export type DuaKind = 'item' | 'chapter';
// prev/next: the playable items before and after in the chapter (0: none); pos/dur in seconds.
export type DuaNow = { kind: DuaKind; chapter: number; id: number; titles: Names; saved: boolean; prev: number; next: number; pos: number; dur: number };
// Given by the duas audio module (client/duas-audio.ts): where a file plays from (a saved copy's
// blob: URL, or the host's https URL, P-16), and the chapter's playable items in id order.
export type DuaSource = { url: string; saved: boolean; revoke?: () => void } | null;
export type DuaHooks = { source(kind: DuaKind, id: number): Promise<DuaSource>; allowed(kind: DuaKind, id: number, url: string): boolean; order(chapter: number): Promise<number[]> };
// none: nothing loaded (no mini-player). active: loading, playing or paused. ended / failed: the
// mini-player shows the ended or not-available state until the next page change or close (D-128).
export type Phase = 'none' | 'active' | 'ended' | 'failed';
export type DeadKind = 'reciters-empty' | 'surah-not-covered';
export type Msg = { key: Key; vars: Record<string, string | number>; code: string; alert: boolean; seq: number; at: number };
export type Names = { ar: string; en: string };
export type Snap = {
  phase: Phase; mode: Mode; s: number; count: number; names: Names; current: number; playing: boolean;
  loading: boolean; follow: boolean; rid: number | null; lists: Partial<Record<Lang, Reciter[]>>;
  dead: { s: number; kind: DeadKind } | null; msg: Msg | null; reason: string; nowSeq: number; ready: boolean;
  // The last ayah marked: where "go to the playing ayah" leads, also after an end or a failure (AC75).
  last: number;
  // The reader page on screen (0 elsewhere), refreshed on every in-place page change.
  page: number;
  // The interface language of the page on screen (the persisted mini-player reads it, AC74).
  lang: Lang;
  // Kit v56: the dua playing, ended or failed (null otherwise).
  dua: DuaNow | null;
};

export const LOADING_MS = 1000; // AC20: loading state after 1 s
export const GIVE_UP_MS = 15000; // P-5: give up after 15 s
export const SCROLL_PAUSE_MS = 5000; // P-2
const CHANNEL = 'rifq-recitation';

const IDLE: Snap = { phase: 'none', mode: 'idle', s: 0, count: 0, names: { ar: '', en: '' }, current: 0, playing: false, loading: false, follow: true, rid: null, lists: {}, dead: null, msg: null, reason: '', nowSeq: 0, ready: false, last: 0, page: 0, lang: 'ar', dua: null };

async function post(path: string, body: unknown): Promise<{ status: number; data: Record<string, unknown> | null }> {
  try {
    const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin', cache: 'no-store', referrerPolicy: 'no-referrer' });
    let data: Record<string, unknown> | null = null;
    try { data = await r.json(); } catch { data = null; }
    return { status: r.status, data };
  } catch { return { status: 0, data: null }; }
}

// The interface language and the reader page on screen (0 when the page is not a reader page).
export const pageLang = (): Lang => (document.documentElement.lang === 'en' ? 'en' : 'ar');
export const pageSurah = (): number => Number(document.querySelector<HTMLElement>('ol.ayat')?.dataset.surah ?? 0) || 0;
// Kit v43 (RQ-009 v0.3): a Mushaf page can hold up to three surahs (one ol.ayat each). "The playing
// surah's own page" (D-117 A, D-127 A, AC35) is a page on screen holding at least one ayah of it.
export const pageHas = (s: number): boolean => s > 0 && !!document.querySelector(`ol.ayat[data-surah="${s}"]`);

type MetaResult = Meta | 'not_covered' | 'not_offered' | 'error';

function create(el: HTMLAudioElement, dev0: boolean) {
  let dev = dev0;
  let snap: Snap = { ...IDLE, ready: true, page: pageSurah(), lang: pageLang() };
  const subs = new Set<() => void>();
  // Mutable working state (read by event handlers).
  const x = {
    mode: 'idle' as Mode, s: 0, count: 0, names: { ar: '', en: '' } as Names, current: 0, stopAt: -1, follow: true,
    // Kit v51 (RQ-014 AC36): in 'ayah' mode, the last ayah of a run of ayat (0: just the one ayah).
    until: 0,
    meta: null as Meta | null, metaKey: '', rid: null as number | null, ridOutage: false,
    lists: {} as Partial<Record<Lang, Reciter[]>>, target: 0, srcSet: '', seekPending: false, begun: false,
    storage: getStorage(window), loadT: 0, giveT: 0, scrollT: 0, job: 0, raf: 0,
    // QA v28 FIND-Q: a paused reciter change is loading (held); `wantPlay` is a play press made
    // during that wait, honoured once the new reciter is ready.
    holding: false, wantPlay: false,
    // QA v29 FIND-V: a held reciter change that could not load because the device was offline. The
    // next play press starts it (at the same ayah, new reciter) instead of doing nothing.
    retry: null as null | { m: 'ayah' | 'surah'; s: number; a: number; info: { count: number; names: Names } },
    // Kit v56: the dua playing and the blob: URL to revoke when it stops (AC118).
    dua: null as DuaNow | null, revoke: null as null | (() => void), tick: 0,
  };
  let duaHooks: DuaHooks | null = null;
  const set = (p: Partial<Snap>) => { snap = { ...snap, ...p }; subs.forEach((f) => f()); };
  let seq = 0;
  // Messages are kept as keys, so they show in the language of the page on screen (AC74). `at` is
  // the reader page the message belongs to: the Play surah row (kit v38) shows it only there.
  const say = (key: Key, alert = false, code = '', vars: Record<string, string | number> = {}, at = x.s) => set({ msg: { key, vars, code: dev ? code : '', alert, seq: ++seq, at } });
  const why = (code: string) => { set({ reason: code }); if (dev && code) console.warn('[RIFQ audio]', code); };
  const own = () => pageHas(x.s);
  const reciterName = (lang: Lang = pageLang()) => (x.lists[lang] ?? x.lists.ar ?? x.lists.en)?.find((r) => r.id === x.rid)?.name ?? '';

  // ----- the page on screen: marks, D-062 hand-over (AC6, AC43, AC50, AC65) -----
  // Kit v38: the per-ayah play buttons (button.ap) are gone (RQ-008 D-187 A); the ayah actions panel
  // shows play or pause from this state itself. The loop below finds none and does nothing.
  function paint() {
    const mine = own();
    const on = !el.paused && x.mode !== 'idle';
    for (const r of document.querySelectorAll<HTMLElement>('li.ayah-row')) r.classList.toggle('ap-current', mine && Number(r.dataset.s) === x.s && Number(r.dataset.a) === x.current && x.current > 0);
    const lang = pageLang();
    for (const b of document.querySelectorAll<HTMLButtonElement>('button.ap')) {
      const a = Number(b.dataset.ap);
      // QA v25 FIND-E: the playing ayah's control shows pause in surah playback too (TOG-1).
      const active = mine && on && x.current === a;
      b.dataset.state = active ? 'playing' : 'idle';
      b.setAttribute('aria-label', t(lang, active ? 'audioPauseAyah' : 'audioPlayAyah', { a }));
    }
    // ReaderTools (D-062) stands down only on the playing surah's own page (D-127 A, AC50).
    document.documentElement.dataset.audioFollow = mine && x.mode === 'surah' ? '1' : '';
  }

  function mark(a: number) {
    if (a === x.current) return;
    x.current = a;
    set({ current: a });
    paint();
    if (!a) return;
    set({ last: a });
    const mine = own();
    if (mine) set({ nowSeq: snap.nowSeq + 1 }); // AC44: announced on the playing surah's page only
    if (x.mode === 'surah' && mine) setLast(x.storage, [x.s, a]); // AC50, D-127 A
    media(a);
    if (x.follow && x.mode === 'surah' && mine && document.visibilityState === 'visible') scrollToAyah(a);
  }

  // Kit v43 (RQ-009 D-280 A): on a Mushaf page that holds the playing surah but not the playing
  // ayah, the page asks to turn to the ayah's page (client/mushaf.ts); the scroll reader always has it.
  function scrollToAyah(a: number) {
    if (!own()) return;
    const row = document.querySelector<HTMLElement>(`li.ayah-row[data-s="${x.s}"][data-a="${a}"]`);
    if (row) revealRow(row, true);
    else if (document.querySelector('[data-mushaf]')) document.dispatchEvent(new CustomEvent('rifq:playing-elsewhere', { detail: { s: x.s, a } }));
  }

  // AC28: the lock-screen title is the playing surah's name and ayah, in the interface language of
  // the page on screen, with the reciter; never the surah of the page on screen (D-126 3A).
  // Kit v56 (AC106): item: hisnNumber · chapter title; chapter: chapter title · miniDuaWhole; the
  // artist is the credit (D-557 A), the album the site name.
  function duaMedia(force = false) {
    const ms = 'mediaSession' in navigator ? navigator.mediaSession : null;
    const d = x.dua;
    if (!DUA_AUDIO || !ms || !d || x.mode !== 'dua') return;
    const lang = pageLang();
    const title = d.kind === 'item' ? `${t(lang, 'hisnNumber', { n: d.id })} · ${d.titles[lang]}` : `${d.titles[lang]} · ${t(lang, 'miniDuaWhole')}`;
    const artist = t(lang, 'duaAudioCredit');
    const cur = ms.metadata;
    if (!force && cur && cur.title === title && cur.artist === artist) return;
    try { ms.metadata = new MediaMetadata({ title, artist, album: t(lang, 'siteName') }); } catch { /* none */ }
    try { ms.playbackState = el.paused ? 'paused' : 'playing'; } catch { /* none */ }
  }
  function media(a: number, force = false) {
    const ms = 'mediaSession' in navigator ? navigator.mediaSession : null;
    if (x.mode === 'dua') { duaMedia(force); return; }
    if (!ms || !a || x.mode === 'idle') return;
    const lang = pageLang();
    const title = t(lang, 'audioMediaTitle', { name: x.names[lang], a }), artist = reciterName(lang);
    const cur = ms.metadata;
    if (!force && cur && cur.title === title && cur.artist === artist) return;
    try { ms.metadata = new MediaMetadata({ title, artist, album: t(lang, 'siteName') }); } catch { return; }
    try {
      if (Number.isFinite(el.duration) && el.duration > 0) ms.setPositionState({ duration: el.duration, position: Math.min(Math.max(el.currentTime, 0), el.duration), playbackRate: el.playbackRate || 1 });
    } catch { /* not supported */ }
    try { ms.playbackState = el.paused ? 'paused' : 'playing'; } catch { /* none */ }
  }
  function clearMedia() {
    if (!('mediaSession' in navigator)) return;
    try { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none'; } catch { /* none */ }
  }

  function clearTimers() { clearTimeout(x.loadT); clearTimeout(x.giveT); set({ loading: false }); }

  function stop(keepMark = false) {
    x.holding = false; x.wantPlay = false; x.retry = null;
    clearTimers();
    stall.stop();
    el.pause();
    x.mode = 'idle'; x.stopAt = -1; x.until = 0;
    // AC118: a saved copy's blob: URL is revoked when it stops or changes.
    if (DUA_AUDIO && x.revoke) { const r = x.revoke; x.revoke = null; x.srcSet = ''; r(); }
    set({ mode: 'idle', playing: false });
    if (!keepMark) mark(0);
    paint();
    if ('mediaSession' in navigator) try { navigator.mediaSession.playbackState = 'paused'; } catch { /* none */ }
  }

  // The end of a single ayah or of the surah (AC9, AC53): stopped, mark removed; the mini-player
  // shows the ended state until the next page change or close (AC75, D-128).
  function ended() {
    // Kit v56 (D-559 B, AC101): an item that ends starts the next playable item of its chapter; the
    // last one, and a chapter file, end with miniDuaEnded. Never into another chapter.
    if (DUA_AUDIO && x.mode === 'dua' && x.dua) {
      const d = x.dua;
      if (d.kind === 'item' && d.next) { playDua('item', d.chapter, d.next, d.titles, false); return; }
      stop(false);
      set({ phase: 'ended', dua: { ...d, pos: d.dur } });
      clearMedia();
      return;
    }
    stop(false);
    if (x.begun) set({ phase: 'ended' });
    clearMedia();
  }

  function fail(key: Key, code: string) {
    // Kit v56 (R8, AC132, D-575 A): a dua that fails says duaAudioUnavailable (polite) and stops; in
    // item mode auto-next stops at the failed item.
    if (DUA_AUDIO && x.dua && (x.mode === 'dua' || snap.dua)) {
      stop(true);
      why(code);
      set({ phase: 'failed' });
      say('duaAudioUnavailable', false, code);
      return;
    }
    const was = x.begun;
    // QA v29 I-2: a play press made during a held reciter change that then passed the 15 s give-up
    // is kept, so the recitation starts if the reciter still arrives (as a plain start does, FIND-R).
    const want = code === 'timeout-loading' && x.wantPlay;
    stop(true); // AC24: the mark stays on the ayah being played
    x.wantPlay = want;
    why(code);
    set({ phase: was ? 'failed' : 'none' });
    say(key, true, code);
  }
  // A surah without audio, or no reciter at all: the disabled play button says why, once (QA FIND-C).
  function dead(kind: DeadKind) {
    stop(true);
    why(kind);
    set({ phase: x.begun ? 'failed' : 'none', dead: { s: x.s, kind }, msg: null });
  }

  // ----- reciters (AC14 to AC18) -----
  const recJob: Partial<Record<Lang, Promise<Reciter[] | null>>> = {};
  let recFail = '';
  function loadReciters(lang: Lang = pageLang()): Promise<Reciter[] | null> {
    if (x.lists[lang] && x.rid !== null && !x.ridOutage) return Promise.resolve(x.lists[lang]!);
    if (!recJob[lang]) recJob[lang] = fetchReciters(lang).finally(() => { delete recJob[lang]; });
    return recJob[lang]!;
  }
  async function fetchReciters(lang: Lang): Promise<Reciter[] | null> {
    const r = await post('/api/audio/reciters', { lang });
    const list = r.status === 200 && Array.isArray(r.data?.reciters) ? (r.data!.reciters as Reciter[]) : null;
    if (!list) { recFail = `reciters-${r.status}-${String(r.data?.status ?? 'none')}`; return null; }
    if (!list.length) { set({ dead: { s: 0, kind: 'reciters-empty' } }); why('reciters-empty'); return list; }
    x.lists = { ...x.lists, [lang]: list };
    set({ lists: x.lists });
    if (x.rid !== null && !x.ridOutage) return list; // already chosen in this tab
    // AC15 to AC18: the stored choice, or the default; a stored reciter no longer offered is said.
    const def = typeof r.data!.default === 'number' ? (r.data!.default as number) : list[0].id;
    const out = Array.isArray(r.data!.unavailable) ? (r.data!.unavailable as unknown[]).filter((v): v is number => Number.isInteger(v)) : [];
    const stored = readReciter();
    x.ridOutage = false;
    let use = stored !== null && list.some((y) => y.id === stored) ? stored : def;
    if (stored !== null && use !== stored) {
      if (out.includes(stored)) {
        // QA v25 FIND-B: the stored reciter could not be checked just now (an outage, not a refusal).
        // Its choice is kept on the device, and nothing else is played instead (AC23).
        use = stored; x.ridOutage = true;
      } else {
        say('audioReciterGone', true, '', { name: list.find((y) => y.id === def)?.name ?? '' });
        writeReciter(def);
        use = def;
      }
    }
    x.rid = use;
    set({ rid: use });
    return list;
  }

  let metaJob: { k: string; p: Promise<MetaResult> } | null = null;
  let metaFail = '';
  function meta(r: number): Promise<MetaResult> {
    const k = `${r}:${x.s}`;
    if (x.meta && x.metaKey === k) return Promise.resolve(x.meta);
    if (metaJob?.k === k) return metaJob.p;
    const p = fetchMeta(r, x.s, x.count, k).finally(() => { if (metaJob?.k === k) metaJob = null; });
    metaJob = { k, p };
    return p;
  }
  async function fetchMeta(r: number, s: number, count: number, k: string): Promise<MetaResult> {
    const res = await post('/api/audio', { r, s });
    if (res.status === 404 && (res.data?.status === 'not_covered' || res.data?.status === 'not_offered')) return res.data.status as 'not_covered' | 'not_offered';
    const url = approvedAudioUrl(res.data?.url); // AC56, checked again in the browser
    const tm = res.data?.t;
    metaFail = res.status !== 200 ? `meta-${res.status}-${String(res.data?.status ?? 'none')}` : !url ? 'meta-address' : !Array.isArray(tm) || tm.length !== count ? 'meta-timings' : '';
    if (metaFail) return 'error';
    const m: Meta = { url: url as string, duration: Number(res.data!.duration), t: tm as [number, number][] };
    // A slower answer for a reciter or surah no longer chosen is not kept as the current one.
    if (x.rid === r && x.s === s) { x.meta = m; x.metaKey = k; }
    return m;
  }

  // ----- actions -----
  // Starts one ayah or the surah from ayah a of surah s, from a tap on a reader page. Stops whatever
  // played before (AC10), on this or any page. Synchronous up to play() when everything is known.
  // `hold` (QA v26 FIND-H): load the recitation at that ayah and stay paused (a reciter change while
  // paused); nothing starts on its own (AC3).
  // Kit v51 (RQ-014 AC36): `until` (ayah mode only) plays ayat a to until and stops after until, for a
  // dua of several ayat played from a duas page; the reader's calls leave it out (one ayah, as before).
  function start(m: 'ayah' | 'surah', s: number, a: number, info: { count: number; names: Names }, gone: number | null = null, hold = false, until = 0) {
    if (!x.srcSet && !hold) void el.play().catch(() => undefined); // iOS: unlock inside the first tap
    stop();
    x.until = m === 'ayah' && until > a ? until : 0;
    const job = ++x.job;
    // FIND-Q: while held, the players show the paused recitation (mode kept), and a play press is
    // remembered (requestPlay) instead of being lost.
    if (hold) { x.holding = true; set({ mode: m }); }
    if (DUA_AUDIO && x.dua) { x.dua = null; set({ dua: null }); }
    if (x.s !== s) { x.meta = null; x.metaKey = ''; }
    x.s = s; x.count = info.count; x.names = info.names; x.begun = false;
    set({ s, count: info.count, names: info.names, phase: 'active', reason: '', msg: null, current: 0, last: a });
    if (!navigator.onLine) {
      // QA v29 FIND-V: a held change is not loading any more, so play presses are not swallowed as
      // "loading"; the next press tries again (the normal offline message if still offline).
      x.holding = false; x.wantPlay = false;
      if (hold) x.retry = { m, s, a, info };
      why('offline'); set({ phase: 'none' }); say('audioOffline', true); return; // AC22
    }
    clearTimers();
    // QA v27 FIND-O: while held paused nothing is meant to play, so no "loading" message is shown.
    if (!hold) x.loadT = window.setTimeout(() => { set({ loading: true }); say('audioLoading'); }, LOADING_MS);
    x.giveT = window.setTimeout(() => fail('audioUnavailable', 'timeout-loading'), GIVE_UP_MS);
    const lang = pageLang();
    if (x.lists[lang]?.length && x.rid !== null && !x.ridOutage && x.meta && x.metaKey === `${x.rid}:${s}`) { begin(m, a, x.meta, hold); return; }
    void (async () => {
      const list = await loadReciters(lang);
      if (job !== x.job) return;
      if (!list) return fail('audioUnavailable', recFail);
      if (!list.length || x.rid === null) { clearTimers(); return dead('reciters-empty'); }
      if (x.ridOutage) return fail('audioUnavailable', 'reciter-outage'); // FIND-B
      // FIND-9: after a refused reciter the list moved to another one; say which (AC18 wording).
      if (gone !== null && x.rid !== gone) say('audioReciterGone', true, '', { name: reciterName(lang) });
      const md = await meta(x.rid);
      if (job !== x.job) return;
      if (md === 'not_covered') { clearTimers(); return dead('surah-not-covered'); }
      // FIND-9: the chosen reciter is no longer offered. Fetch the list again (which says so, AC18,
      // and moves to the default) and try once more; a second refusal is reported.
      if (md === 'not_offered') {
        if (gone !== null) return fail('audioUnavailable', 'meta-not-offered-again');
        const was = x.rid;
        x.lists = {}; x.rid = null; x.meta = null; x.metaKey = '';
        set({ lists: {}, rid: null });
        return start(m, s, a, info, was, hold, x.until);
      }
      if (md === 'error') return fail('audioUnavailable', metaFail);
      begin(m, a, md, hold);
    })();
  }

  function begin(m: 'ayah' | 'surah', a: number, md: Meta, hold = false) {
    // FIND-Q: a play press during the held wait starts the recitation now that it is ready.
    if (hold && x.wantPlay) hold = false;
    x.holding = false; x.wantPlay = false;
    // QA v28 FIND-R: the give-up message of a load that then succeeded late is not left on screen.
    if (snap.reason === 'timeout-loading') set({ msg: null, reason: '' });
    x.mode = m; x.begun = true;
    x.stopAt = m === 'ayah' ? md.t[(x.until || a) - 1][1] : md.t[md.t.length - 1][1];
    x.follow = true;
    clearTimeout(x.scrollT); // a pause from before this start no longer applies
    set({ mode: m, follow: true, phase: 'active', dead: snap.dead?.kind === 'surah-not-covered' && snap.dead.s === x.s ? null : snap.dead });
    // Compared with the address set last, not el.src, which the browser may rewrite (normalized).
    const fresh = x.srcSet !== md.url;
    if (fresh) { el.src = md.url; x.srcSet = md.url; }
    // The first seek waits for the file's metadata; a later choice (next, previous) updates the target.
    // The target is the ayah's own start, which need not be 0 for ayah 1 (recorded pre-live data
    // has a surah file whose first ayah starts a few seconds in); nothing before it is marked (AC13).
    x.target = md.t[a - 1][0];
    const seek = () => { x.seekPending = false; try { el.currentTime = x.target / 1000; } catch { /* set when ready */ } };
    if (!fresh && el.readyState >= 1) seek(); else { x.seekPending = true; el.addEventListener('loadedmetadata', seek, { once: true }); }
    x.current = 0;
    mark(a);
    if (hold) {
      // Paused at the new reciter's start of that ayah: no loading clock (nothing is meant to play),
      // the lock-screen title names the new reciter; play resumes from here (pauseOrResume).
      clearTimers();
      set({ playing: false });
      // QA v27 FIND-O: nothing is loading now, so no "loading" message stays on screen or in the status.
      if (snap.msg?.key === 'audioLoading') set({ msg: null });
      media(a, true);
      if ('mediaSession' in navigator) try { navigator.mediaSession.playbackState = 'paused'; } catch { /* none */ }
      return;
    }
    el.play().catch((e) => {
      const name = (e as Error)?.name ?? 'Error';
      if ((x.mode as Mode) === 'idle' || name === 'AbortError') return;
      if (name === 'NotAllowedError') { clearTimers(); set({ playing: false }); why('play-NotAllowedError'); say('audioTapToPlay', true, 'play-NotAllowedError'); return; }
      fail('audioUnavailable', `play-${name}`);
    });
  }

  // Kit v56 (R3): plays an item or a chapter file. Stops whatever played (AC99). `tap`: from a press,
  // so the element is unlocked at once on iPhone (as start does); auto-next is not a tap (AC107).
  function playDua(kind: DuaKind, chapter: number, id: number, titles: Names, tap = true) {
    if (!DUA_AUDIO || !duaHooks) return;
    const hooks = duaHooks;
    if (tap && !x.srcSet) void el.play().catch(() => undefined);
    stop();
    const job = ++x.job;
    x.s = 0; x.meta = null; x.metaKey = ''; x.begun = true;
    x.dua = { kind, chapter, id, titles, saved: false, prev: 0, next: 0, pos: 0, dur: 0 };
    set({ s: 0, dua: x.dua, phase: 'active', reason: '', msg: null, current: 0, last: 0 });
    clearTimers();
    x.loadT = window.setTimeout(() => { set({ loading: true }); say('audioLoading'); }, LOADING_MS);
    x.giveT = window.setTimeout(() => fail('duaAudioUnavailable', 'timeout-loading'), GIVE_UP_MS);
    void (async () => {
      const order = kind === 'item' ? await hooks.order(chapter).catch(() => [] as number[]) : [];
      const src = await hooks.source(kind, id).catch(() => null);
      if (job !== x.job) { src?.revoke?.(); return; }
      // P-16: only a saved copy (blob:) or the built file's URL for this kind and id.
      if (!src || !(src.saved ? src.url.startsWith('blob:') : hooks.allowed(kind, id, src.url))) { src?.revoke?.(); fail('duaAudioUnavailable', 'address'); return; }
      const i = order.indexOf(id);
      x.dua = { ...x.dua!, saved: src.saved, prev: i > 0 ? order[i - 1] : 0, next: i >= 0 && i < order.length - 1 ? order[i + 1] : 0 };
      x.revoke = src.revoke ?? null;
      x.mode = 'dua';
      set({ mode: 'dua', dua: x.dua });
      el.preload = 'none';
      el.src = src.url; x.srcSet = src.url;
      el.play().catch((e) => {
        const name = (e as Error)?.name ?? 'Error';
        if ((x.mode as Mode) === 'idle' || name === 'AbortError') return;
        if (name === 'NotAllowedError') { clearTimers(); set({ playing: false }); why('play-NotAllowedError'); say('audioTapToPlay', true, 'play-NotAllowedError'); return; }
        fail('duaAudioUnavailable', `play-${name}`);
      });
    })();
  }
  // AC102: previous or next playable item of the chapter (item mode only); nothing at the ends.
  function stepDua(dir: -1 | 1) {
    const d = x.dua;
    if (!DUA_AUDIO || !d || d.kind !== 'item' || x.mode !== 'dua') return;
    const to = dir < 0 ? d.prev : d.next;
    if (to) playDua('item', d.chapter, to, d.titles, true);
  }
  function duaTime() {
    const d = x.dua;
    if (!d) return;
    stall.progress();
    const pos = Math.floor(el.currentTime || 0), dur = Number.isFinite(el.duration) ? Math.round(el.duration) : 0;
    if (pos !== d.pos || dur !== d.dur) { x.dua = { ...d, pos, dur }; set({ dua: x.dua }); }
  }

  function seekAyah(a: number) {
    // Only while an ayah or the surah is playing or paused: after a stop (or from the lock screen
    // when nothing is playing) next and previous do nothing, so no sound starts without a mark.
    if (!x.meta || x.mode === 'idle' || a < 1 || a > x.count) return;
    if (x.mode === 'ayah') x.stopAt = x.meta.t[(x.until >= a ? x.until : a) - 1][1];
    x.target = x.meta.t[a - 1][0];
    if (el.readyState >= 1) el.currentTime = x.target / 1000;
    mark(a);
    if (el.paused) void el.play().catch(() => undefined);
  }

  // FIND-Q: play pressed while a paused reciter change is still loading. The press is kept and the
  // recitation starts as soon as the new reciter is ready; meanwhile the player says it is loading
  // (the reader now wants it to play, so the loading message is true, unlike FIND-O's held wait).
  function requestPlay(): boolean {
    if (!x.holding) return false;
    x.wantPlay = true;
    set({ loading: true, playing: false });
    say('audioLoading');
    return true;
  }

  // FIND-V: play after a held change that failed offline starts that change, playing.
  function retryHeld(): boolean {
    const r = x.retry;
    if (!r) return false;
    x.retry = null;
    start(r.m, r.s, r.a, r.info);
    // Still offline: the offline message again, and the paused player stays as it was for the next press.
    if (!navigator.onLine && x.mode === 'idle') { x.retry = r; set({ mode: r.m }); }
    return true;
  }

  function pauseOrResume() {
    if (requestPlay()) return;
    if (retryHeld()) return;
    if (x.mode === 'idle') return;
    if (el.paused) { set({ msg: null }); void el.play().catch((e) => fail('audioUnavailable', `resume-${(e as Error)?.name ?? 'Error'}`)); } else el.pause();
  }

  // AC19, A5: from any reader page; restarts the playing recitation at its current ayah. If it was
  // paused, the new reciter is loaded at that ayah and stays paused (QA v26 FIND-H, AC3).
  function chooseReciter(id: number) {
    if (id === x.rid && !x.ridOutage) return;
    const at = x.s;
    if (!writeReciter(id)) say('audioNotRemembered', true, '', {}, pageSurah() || x.s); // AC16, said where it was chosen
    x.rid = id; x.ridOutage = false; x.meta = null; x.metaKey = '';
    set({ rid: id });
    if (x.mode === 'ayah' || x.mode === 'surah') start(x.mode, at, x.current || 1, { count: x.count, names: x.names }, null, el.paused);
  }

  // D-128 B: the close control stops the recitation and hides the mini-player.
  function close() {
    stop(false);
    x.begun = false;
    x.dua = null;
    set({ phase: 'none', msg: null, reason: '', dua: null });
    clearMedia();
  }

  function setFollow(on: boolean) {
    x.follow = on; set({ follow: on });
    clearTimeout(x.scrollT);
    if (on && x.current) scrollToAyah(x.current);
  }

  // ----- the element's events -----
  const stall = stallWatch({ ms: GIVE_UP_MS, pos: () => el.currentTime, live: () => x.mode !== 'idle' && !el.paused, giveUp: () => fail('audioUnavailable', 'timeout-stalled') });
  function onTime() {
    if (DUA_AUDIO && x.mode === 'dua') { duaTime(); return; }
    if (!x.meta || x.mode === 'idle' || x.seekPending) return;
    stall.progress(); // any movement restarts the 15 s stall clock (AC24)
    const ms = el.currentTime * 1000;
    if (x.stopAt >= 0 && ms >= x.stopAt) { ended(); return; } // AC9, AC53
    const a = ayahAt(x.meta.t, ms);
    if (a) mark(a);
    if (x.current) media(x.current); // AC28: no-op unless the lock-screen title is out of date
  }
  const loop = () => { onTime(); x.raf = el.paused ? 0 : requestAnimationFrame(loop); };
  // D-129 A, AC76: starting sound here pauses any recitation in another RIFQ tab on this device.
  // Only this message goes between tabs; nothing is stored or sent anywhere.
  let bc: BroadcastChannel | null = null;
  const tab = Math.random().toString(36).slice(2);
  try {
    bc = new BroadcastChannel(CHANNEL);
    bc.onmessage = (e) => { const d = e.data as { t?: string; id?: string }; if (d?.t === 'playing' && d.id !== tab && !el.paused) el.pause(); };
  } catch { bc = null; }
  el.addEventListener('timeupdate', onTime);
  el.addEventListener('playing', () => {
    clearTimers(); stall.watch();
    if (snap.msg && (snap.msg.key === 'audioLoading' || snap.msg.key === 'audioTapToPlay')) set({ msg: null });
    set({ playing: true }); paint();
    if (!x.raf) x.raf = requestAnimationFrame(loop);
    setHandlers();
    if (x.current) media(x.current, true);
    if (DUA_AUDIO && x.mode === 'dua') duaMedia(true);
    if ('mediaSession' in navigator) try { navigator.mediaSession.playbackState = 'playing'; } catch { /* none */ }
    try { bc?.postMessage({ t: 'playing', id: tab }); } catch { /* none */ }
  });
  el.addEventListener('pause', () => { stall.stop(); set({ playing: false }); paint(); if ('mediaSession' in navigator) try { navigator.mediaSession.playbackState = 'paused'; } catch { /* none */ } });
  const onWaiting = () => { if (x.mode !== 'idle') stall.watch(); };
  el.addEventListener('waiting', onWaiting);
  el.addEventListener('stalled', onWaiting);
  // Only an error of the file now set counts; the empty element used to prime iOS on the first tap,
  // or a file being replaced, is not a failure of the recitation.
  el.addEventListener('error', () => { if (x.mode !== 'idle' && x.srcSet && el.currentSrc && el.error) fail('audioUnavailable', `file-error-${el.error.code}`); });
  el.addEventListener('ended', () => ended());
  // A policy that blocks the audio host (for example after a redirect to another host) shows here.
  document.addEventListener('securitypolicyviolation', (e) => {
    if (!/^media-src/.test(e.effectiveDirective || e.violatedDirective)) return;
    // Kit v56 (AC133): a blocked dua file says duaAudioUnavailable and logs the code csp in a
    // development build, also when the element's own error came first and already stopped it.
    if (DUA_AUDIO && (x.mode === 'dua' || (snap.dua && snap.phase !== 'none'))) { if (x.mode === 'dua') fail('duaAudioUnavailable', 'csp'); else why('csp'); return; }
    if (x.mode === 'idle') return;
    let host = 'unknown';
    try { host = new URL(e.blockedURI).host || e.blockedURI.slice(0, 20); } catch { /* not a URL */ }
    fail('audioUnavailable', host === AUDIO_HOST ? 'csp-media-redirect' : `csp-media-${host}`);
  });
  // P-2: the reader's own scrolling pauses automatic scrolling for 5 s (on the playing surah's page).
  // QA v28 FIND-P: focus moving to another ayah's row or controls (Tab, Shift+Tab, a screen
  // reader that moves focus) is the reader moving too. While focus stays there, automatic scrolling
  // stays paused, so the focused control is never scrolled off screen; "go to the playing ayah"
  // (AC64) turns it back on at once, and it resumes 5 s after focus leaves the other ayah.
  const focusElsewhere = () => {
    const f = document.activeElement;
    const row = f instanceof Element ? f.closest<HTMLElement>('ol.ayat li.ayah-row') : null;
    return !!row && (Number(row.dataset.a) !== x.current || Number(row.dataset.s) !== x.s);
  };
  const resume = () => {
    if (focusElsewhere() && x.mode === 'surah' && own()) { x.scrollT = window.setTimeout(resume, SCROLL_PAUSE_MS); return; }
    x.follow = true; set({ follow: true }); if (x.current) scrollToAyah(x.current);
  };
  const pauseFollow = () => {
    x.follow = false; set({ follow: false });
    clearTimeout(x.scrollT);
    x.scrollT = window.setTimeout(resume, SCROLL_PAUSE_MS);
  };
  const onUser = (e: Event) => {
    if (x.mode !== 'surah' || !own()) return;
    if (e instanceof KeyboardEvent && !['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key)) return;
    pauseFollow();
  };
  for (const ev of ['wheel', 'touchmove', 'keydown']) window.addEventListener(ev, onUser, { passive: true });
  // Only while it plays: when paused nothing scrolls, and showing "go to the playing ayah" then would
  // change the player's height under the reader's focus (CN-15).
  document.addEventListener('focusin', (e) => {
    if (x.mode !== 'surah' || !own() || !x.current || el.paused) return;
    const row = e.target instanceof Element ? e.target.closest<HTMLElement>('ol.ayat li.ayah-row') : null;
    if (row && (Number(row.dataset.a) !== x.current || Number(row.dataset.s) !== x.s)) pauseFollow();
  });
  // AC54: after the screen was locked or the tab hidden, catch up at once.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { onTime(); if (x.follow && x.current && x.mode === 'surah') scrollToAyah(x.current); } });

  function setHandlers() {
    const ms = 'mediaSession' in navigator ? navigator.mediaSession : null;
    if (!ms) return;
    const h = (a: MediaSessionAction, f: MediaSessionActionHandler | null) => { try { ms.setActionHandler(a, f); } catch { /* not supported */ } };
    h('play', () => { if (requestPlay() || retryHeld()) return; if (x.mode !== 'idle') void el.play().catch(() => undefined); });
    h('pause', () => el.pause());
    h('stop', () => close());
    // Kit v56 (AC102, AC106): item mode steps through the chapter's items; chapter mode has
    // play/pause only (previous and next set to null).
    if (DUA_AUDIO && x.mode === 'dua' && x.dua) {
      const item = x.dua.kind === 'item';
      h('previoustrack', item ? () => stepDua(-1) : null);
      h('nexttrack', item ? () => stepDua(1) : null);
    } else {
      h('previoustrack', () => seekAyah(x.current - 1));
      h('nexttrack', () => seekAyah(x.current + 1));
    }
    h('seekbackward', null);
    h('seekforward', null);
  }
  setHandlers();

  // ----- in-place page changes (nav.ts, Astro's client router) -----
  let navType = 'push';
  document.addEventListener('astro:before-preparation', (e) => { navType = (e as Event & { navigationType?: string }).navigationType ?? 'push'; });
  document.addEventListener('astro:after-swap', () => {
    // P-2 with AC69: a follow-up timer from the page left behind does not scroll the new one. Coming
    // back to the playing surah's page with Back or Forward keeps the restored position: automatic
    // scrolling stays off until 5 s pass with no scrolling there (as after the reader's own scroll).
    clearTimeout(x.scrollT);
    if (x.mode === 'surah' && own() && navType === 'traverse') {
      x.follow = false; set({ follow: false });
      x.scrollT = window.setTimeout(resume, SCROLL_PAUSE_MS);
    }
    // D-128: an ended or not-available mini-player goes once the reader moves to another page.
    if (snap.phase === 'ended' || snap.phase === 'failed') { x.begun = false; set({ phase: 'none' }); if (DUA_AUDIO && x.mode !== 'dua') { x.dua = null; set({ dua: null }); } }
    set({ page: pageSurah(), lang: pageLang() });
    paint();
    if (x.mode !== 'idle' && x.current) media(x.current, true); // AC74: title in the new language
    if (DUA_AUDIO && x.mode === 'dua') duaMedia(true);
    // AC74: the reciter's name as QF gives it for the new interface language. Kit v38: also when
    // nothing is loaded any more but the list was already asked for in this tab (play or the list
    // opened before), so the reader's reciter button and Settings show the name in both languages.
    // Kit v39 (QA v38 FIND-BV, D-210): through loadReciters, which shares one request per language
    // (recJob), so this path and the Settings screen opening in the new language (D-206 A) never ask
    // for the same list twice; whichever comes first makes the request and the other waits for it.
    const lang = pageLang();
    if ((snap.phase === 'active' || x.rid !== null) && !x.lists[lang]) void loadReciters(lang).catch(() => undefined);
  });

  return {
    get: () => snap,
    subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
    paint, start, seekAyah, pauseOrResume, chooseReciter, close, setFollow, loadReciters,
    // Kit v56: the duas audio (client/duas-audio.ts gives the hooks once).
    setDuaHooks(h: DuaHooks) { duaHooks = h; }, playDua, stepDua,
    setDev() { dev = true; },
    // AC64: "go to the playing ayah" turns automatic scrolling back on.
    goPlaying() { x.follow = true; set({ follow: true }); clearTimeout(x.scrollT); },
    reveal() { if (x.current && own()) scrollToAyah(x.current); },
    // Kit v43 (RQ-009 AC36): a page turned by hand during surah playback pauses the automatic
    // turns for 5 s, as the reader's own scrolling pauses automatic scrolling (P-2).
    pauseFollow() { if (x.mode === 'surah') pauseFollow(); },
    el,
  };
}

export type Engine = ReturnType<typeof create>;
let engine: Engine | null = null;
// The engine of this tab, made on first use from the layout's persisted <audio data-audio>.
// Null where audio is off (no element) and on the server.
export function getEngine(dev = false): Engine | null {
  // Kit v57 (FIND-HS): whichever island asks first, a later request for development logging turns it on.
  if (engine) { if (dev) engine.setDev(); return engine; }
  if (typeof document === 'undefined') return null;
  const el = document.querySelector<HTMLAudioElement>('audio[data-audio]');
  if (!el) return null;
  engine = create(el, dev);
  return engine;
}
export const idleSnap = (): Snap => IDLE;
