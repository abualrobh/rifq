// Kit v56 (RQ-014 v1.3 R7, R8; D-563 A, D-570 A, P-20, P-21): the offline save of one chapter's audio
// files, shared by the duas service worker (src/site/sw/duas-sw.ts, where it normally runs, because the
// service worker's own policy allows the host in connect-src whatever page the tab first loaded) and
// the page (the fallback when no service worker is available). URLs and numbers only.
//
// Files are fetched one at a time (P-21) with mode 'cors' (AC117) and stored in AUDIO_CACHE with the
// https URL as key (P-20: a file two chapters share is stored once). A file already stored is not
// fetched again (Try again fetches only the missing files, AC123).
export const AUDIO_CACHE = 'rifq-duas-audio-v1';
// The marker of a chapter whose save was confirmed: a same-origin key in the same cache (AC131: the
// saved-audio index is in the cache only, never in localStorage). Its body lists the chapter's URLs.
export const MARK_PATH = '/duas/saved-chapter/';
export const markKey = (origin: string, c: number) => `${origin}${MARK_PATH}${c}`;
export const markChapter = (key: string): number => { const m = /\/duas\/saved-chapter\/(\d+)$/.exec(key); return m ? Number(m[1]) : 0; };

// Whether RIFQ's own site answers (a same-origin HEAD, never the audio host): tells a CORS refusal from
// a lost connection.
export async function siteReachable(f: typeof fetch, origin: string): Promise<boolean> {
  try { const r = await f(`${origin}/duas/audio-map.json`, { method: 'HEAD', cache: 'no-store', credentials: 'same-origin' }); return r.ok; } catch { return false; }
}
export type SaveError = 'network' | 'quota' | 'failed' | 'cancel';
export type SaveOutcome = { ok: true; stored: string[] } | { ok: false; error: SaveError; stored: string[] };
type CacheLike = { match(k: string): Promise<Response | undefined>; put(k: string, r: Response): Promise<void> };

// Kit v58.1 (D-707 A, security review SEC-06): sizes[i] is the byte size the D-510 check recorded for
// urls[i] (from audio-map.json). A file whose body has another size is refused (not stored; the save
// stops as failed), so a changed or substituted file is never kept. A file with no recorded size
// (null) is stored as before.
export async function saveFiles(o: {
  cache: CacheLike; urls: string[]; sizes?: (number | null)[]; fetch: typeof fetch; online: () => boolean | Promise<boolean>; cancelled: () => boolean;
  progress: (n: number, m: number) => void;
}): Promise<SaveOutcome> {
  const stored: string[] = [];
  const m = o.urls.length;
  for (let i = 0; i < m; i++) {
    if (o.cancelled()) return { ok: false, error: 'cancel', stored };
    const u = o.urls[i];
    if (await o.cache.match(u)) { o.progress(i + 1, m); continue; }
    let res: Response;
    // AC115: one GET per file, no referrer; not from or into the HTTP cache.
    try { res = await o.fetch(u, { mode: 'cors', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' }); }
    // A CORS refusal and a lost connection both reject; with RIFQ's own site reachable it is taken as
    // a refusal (R8: CORS -> duaSaveFailed), otherwise as a network error (-> not complete, Try again).
    catch { return { ok: false, error: (await o.online()) ? 'failed' : 'network', stored }; }
    if (o.cancelled()) return { ok: false, error: 'cancel', stored };
    // AC125: an opaque response cannot be read into a blob: never stored.
    if (res.type === 'opaque' || res.type === 'opaqueredirect') return { ok: false, error: 'failed', stored };
    if (!res.ok) return { ok: false, error: 'network', stored };
    const want = o.sizes?.[i] ?? null;
    if (want !== null) {
      let body: Blob;
      try { body = await res.blob(); } catch { return { ok: false, error: 'network', stored }; }
      if (o.cancelled()) return { ok: false, error: 'cancel', stored };
      if (body.size !== want) return { ok: false, error: 'failed', stored };
      res = new Response(body, { status: 200, headers: { 'content-type': res.headers.get('content-type') ?? 'audio/mpeg', 'content-length': String(body.size) } });
    }
    try { await o.cache.put(u, res); }
    catch (e) { return { ok: false, error: (e as Error)?.name === 'QuotaExceededError' ? 'quota' : 'network', stored }; }
    stored.push(u);
    o.progress(i + 1, m);
  }
  return { ok: true, stored };
}

// The state of a chapter from the cache keys (R7: read from storage, never assumed): no marker ->
// 'none'; a marker and every file -> 'saved'; a marker with a file missing -> 'incomplete'.
export type SaveState = 'none' | 'saved' | 'incomplete';
export function chapterState(marked: boolean, need: string[], have: Set<string>): SaveState {
  if (!marked) return 'none';
  return need.every((u) => have.has(u)) ? 'saved' : 'incomplete';
}
// The files a removal or a failed attempt may delete: those no other marked chapter needs (AC119:
// the file 90 and 91 share is kept while the other is saved).
export function deletable(urls: string[], otherNeeds: string[][]): string[] {
  const keep = new Set(otherNeeds.flat());
  return urls.filter((u) => !keep.has(u));
}
