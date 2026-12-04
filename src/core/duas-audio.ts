// Kit v54 (D-510 A, D-125 C): the duas and adhkar audio link check on /dev/duas-audio-check/
// (development builds with the duas only). The links are URLs from the private hisnmuslim.com files:
// AUDIO_URL per chapter (husn_ar.json) and AUDIO per item (api/ar/N.json). No dua text is used here.
// Shared by the build (scripts/duas.ts hisnAudio), the page's island and the unit tests.

// given: the link as written in the files, when the build changed it (D-528 A: http to https).
export type AudioLink = { kind: 'chapter' | 'item'; id: number; url: string; given?: string };
export type ParsedUrl = { scheme: 'http' | 'https'; host: string; path: string; https: string };
// A link as given, split into scheme, host and path (with its query), and the same path over https.
// Null for anything that is not an absolute http or https URL with a host.
export function parseAudioUrl(u: string): ParsedUrl | null {
  const m = /^(https?):\/\/([^/?#\s]+)([^#\s]*)$/i.exec(u.trim());
  if (!m) return null;
  const scheme = m[1].toLowerCase() as 'http' | 'https';
  const host = m[2].toLowerCase();
  const path = m[3] || '/';
  return { scheme, host, path, https: `https://${host}${path}` };
}
// Kit v55.3 (D-528 A): the hisnmuslim.com links are used over https (398 of 399 played over https on
// the iPhone, audio check of 2026-12-03); any other host is left as written.
export const HTTPS_HOSTS = ['www.hisnmuslim.com'];
export function toHttps(u: string): string {
  const p = parseAudioUrl(u);
  return p && p.scheme === 'http' && HTTPS_HOSTS.includes(p.host) ? p.https : u;
}
// Kit v55.3 (D-529 A): a link whose file name is empty (for example ".../audio/ar/.mp3") names no file:
// it gets no play button and is left out of "Test all".
export function noFileName(u: string): boolean {
  const p = parseAudioUrl(u);
  if (!p) return false;
  const last = p.path.split(/[?#]/)[0].split('/').pop() ?? '';
  return last.replace(/\.[A-Za-z0-9]+$/, '') === '';
}
// The same file named twice: links whose host and path are equal (the scheme is ignored, http and
// https of one path are one file). Each group lists the links by kind and id, in the given order.
export const fileKey = (u: string) => { const p = parseAudioUrl(u); return p ? `${p.host}${p.path}` : `?${u}`; };
export function duplicates(links: AudioLink[]): AudioLink[][] {
  const by = new Map<string, AudioLink[]>();
  for (const l of links) { const k = fileKey(l.url); by.set(k, [...(by.get(k) ?? []), l]); }
  return [...by.values()].filter((g) => g.length > 1);
}
// The origins the page's media-src (and connect-src, for the size check) must allow: each host over
// https (the check also tries https for an http link), and over http only for a host that still has
// an http link (kit v55.3, D-528 A: none for hisnmuslim.com). Sorted, no duplicates.
export function audioOrigins(links: AudioLink[]): string[] {
  const hosts = new Map<string, boolean>(); // host -> has an http link
  for (const l of links) { const p = parseAudioUrl(l.url); if (p) hosts.set(p.host, (hosts.get(p.host) ?? false) || p.scheme === 'http'); }
  return [...hosts.keys()].sort().flatMap((h) => (hosts.get(h) ? [`http://${h}`, `https://${h}`] : [`https://${h}`]));
}

// One link's result. play: the link as given; https: the same path over https; each 'ok' after
// loadedmetadata, or the media error code (1 aborted, 2 network, 3 decode, 4 not supported), or
// 'timeout'. duration in seconds from the media element. type and size from a HEAD request when CORS
// allows reading them, else 'not readable'.
export type PlayResult = 'ok' | 'error-1' | 'error-2' | 'error-3' | 'error-4' | 'timeout' | 'blocked' | 'not-tried';
export type LinkResult = { play: PlayResult; https: PlayResult; duration: number | null; type: string | 'not readable'; size: number | 'not readable'; at: string };
export const AUDIO_CHECK_FORMAT = 'rifq-duas-audio-check';
export type AudioCheckExport = {
  format: typeof AUDIO_CHECK_FORMAT; v: 1; commit: string; data: string; created: string; userAgent: string;
  links: (AudioLink & { scheme: string; host: string; path: string; duplicateOf: string | null; result: LinkResult | null })[];
};
export const linkKey = (l: Pick<AudioLink, 'kind' | 'id'>) => `${l.kind === 'chapter' ? 'c' : 'i'}${l.id}`;
export function summary(links: AudioLink[], results: Record<string, LinkResult | undefined>) {
  const dups = duplicates(links);
  let playOk = 0, failed = 0, httpsOk = 0, tried = 0;
  for (const l of links) {
    const r = results[linkKey(l)];
    if (!r || r.play === 'not-tried') continue;
    tried++;
    if (r.play === 'ok') playOk++; else failed++;
    if (r.https === 'ok') httpsOk++;
  }
  return { links: links.length, tried, playOk, failed, httpsOk, duplicates: dups.reduce((n, g) => n + g.length - 1, 0), duplicateGroups: dups.length };
}
// The export: ids, URLs and results only (no text), like the duas review export.
export function buildExport(links: AudioLink[], results: Record<string, LinkResult | undefined>, o: { commit: string; data: string; created: string; userAgent: string }): AudioCheckExport {
  const first = new Map<string, string>();
  return {
    format: AUDIO_CHECK_FORMAT, v: 1, ...o,
    links: links.map((l) => {
      const p = parseAudioUrl(l.url);
      const k = fileKey(l.url);
      const dup = first.get(k) ?? null;
      if (!dup) first.set(k, linkKey(l));
      return { ...l, scheme: p?.scheme ?? '?', host: p?.host ?? '?', path: p?.path ?? '?', duplicateOf: dup, result: results[linkKey(l)] ?? null };
    }),
  };
}

// ---------------------------------------------------------------------------------------------------
// Kit v56 (RQ-014 v1.3 R1, D-554 B, D-564 A, D-560 A, D-568 A): the duas audio data the build makes
// from the hisnmuslim.com links (D-528 A: https), the D-510 check's sizes and the private overrides.
// Ids, URLs and numbers only. The result is private (hisn-audio.json, outside the site and the repo,
// D-157); the pages get only the id -> URL map they play from (P-17).
export const AUDIO_ITEM_RE = /^https:\/\/www\.hisnmuslim\.com\/audio\/ar\/(\d+)\.mp3$/;
export const AUDIO_CHAPTER_RE = /^https:\/\/www\.hisnmuslim\.com\/audio\/ar\/ar_7esn_AlMoslem_by_Doors_(\d{3})\.mp3$/;
export const AUDIO_ORIGIN_HISN = 'https://www.hisnmuslim.com';
// D-560 A: the item whose source link has no file name; no Play and no override.
export const KNOWN_MISSING = [153];
// D-568 A: no Chapter Play on the chapters whose chapter files hold the Q items' recordings (D-555 A).
export const NO_CHAPTER_PLAY = [1, 28];
export type AudioEntry = { id: number; url: string; given: string; bytes: number | null };
export type HisnAudio = { format: 'rifq-hisn-audio'; v: 2; data: string; items: AudioEntry[]; chapters: AudioEntry[] };
export type Override = { kind: 'item' | 'chapter'; id: number; url?: string; hide?: true; decision: string; date: string };
export type AudioMap = { v: 1; items: Record<number, [string, number | null]>; chapters: Record<number, [string, number | null]>; order: Record<number, number[]>; chapterPlay: number[] };
export const allowedItemUrl = (id: number, u: string) => { const m = AUDIO_ITEM_RE.exec(u); return !!m && Number(m[1]) === id; };
export const allowedChapterUrl = (u: string) => AUDIO_CHAPTER_RE.test(u);

// R1.4: each problem names the check and the id; the build stops on any. A duplicate chapter URL is
// reported in `report`, not refused (90/91 today).
export function buildHisnAudio(o: {
  links: AudioLink[]; data: string; sizes: Map<string, number>; overrides: Override[];
  items: { id: number; chapter: number; shownQuran: boolean; hidden: boolean }[]; chapters: number[];
}): { file: HisnAudio; map: AudioMap; errors: string[]; report: { leftOut: string[]; chapterDuplicates: number[][]; overridesApplied: string[]; hidden: number[]; itemPlays: number; chapterPlays: number } } {
  const errors: string[] = [], leftOut: string[] = [], applied: string[] = [], hidden: number[] = [];
  const ov = new Map<string, Override>();
  for (const x of o.overrides) {
    const k = `${x.kind}:${x.id}`;
    if (!x.decision || !/^D-\d+/.test(x.decision) || !x.date || !/^\d{4}-\d{2}-\d{2}$/.test(x.date)) errors.push(`override-decision (${k})`);
    if (x.kind === 'item' && KNOWN_MISSING.includes(x.id)) errors.push(`override-known-missing (${k})`);
    if (!x.hide && (typeof x.url !== 'string' || !(x.kind === 'item' ? allowedItemUrl(x.id, x.url) : allowedChapterUrl(x.url)))) errors.push(`override-form (${k})`);
    if (ov.has(k)) errors.push(`override-duplicate (${k})`);
    ov.set(k, x);
  }
  const size = (u: string) => o.sizes.get(u) ?? null;
  const given = new Map(o.links.map((l) => [`${l.kind}:${l.id}`, l]));
  const items: AudioEntry[] = [], chapters: AudioEntry[] = [];
  for (const it of o.items) {
    if (it.shownQuran || it.hidden) continue; // D-555 A: Q items keep RIFQ recitation
    const l = given.get(`item:${it.id}`);
    const v = ov.get(`item:${it.id}`);
    if (v?.hide) { hidden.push(it.id); applied.push(`item:${it.id}:hide`); continue; }
    const url = v?.url ?? l?.url ?? '';
    if (v?.url) applied.push(`item:${it.id}`);
    if (!allowedItemUrl(it.id, url)) {
      if (KNOWN_MISSING.includes(it.id)) { leftOut.push(`item:${it.id}`); continue; }
      errors.push(`item-form (item ${it.id})`); continue;
    }
    items.push({ id: it.id, url, given: l?.given ?? l?.url ?? '', bytes: size(url) ?? size(l?.url ?? '') });
  }
  for (const c of o.chapters) {
    const l = given.get(`chapter:${c}`);
    const v = ov.get(`chapter:${c}`);
    if (v?.hide) { applied.push(`chapter:${c}:hide`); continue; }
    const url = v?.url ?? l?.url ?? '';
    if (v?.url) applied.push(`chapter:${c}`);
    if (!allowedChapterUrl(url)) { errors.push(`chapter-form (chapter ${c})`); continue; }
    chapters.push({ id: c, url, given: l?.given ?? l?.url ?? '', bytes: size(url) ?? size(l?.url ?? '') });
  }
  const seen = new Map<string, number>();
  for (const e of items) { const p = seen.get(e.url); if (p !== undefined) errors.push(`item-duplicate (items ${p} and ${e.id})`); else seen.set(e.url, e.id); }
  const byUrl = new Map<string, number[]>();
  for (const e of chapters) byUrl.set(e.url, [...(byUrl.get(e.url) ?? []), e.id]);
  const chapterDuplicates = [...byUrl.values()].filter((g) => g.length > 1);
  const file: HisnAudio = { format: 'rifq-hisn-audio', v: 2, data: o.data, items, chapters };
  const order: Record<number, number[]> = {};
  const has = new Set(items.map((e) => e.id));
  for (const it of [...o.items].sort((a, b) => a.id - b.id)) if (has.has(it.id)) (order[it.chapter] ??= []).push(it.id);
  const chapterPlay = chapters.map((e) => e.id).filter((c) => !NO_CHAPTER_PLAY.includes(c));
  const map: AudioMap = { v: 1, items: Object.fromEntries(items.map((e) => [e.id, [e.url, e.bytes]])), chapters: Object.fromEntries(chapters.filter((e) => chapterPlay.includes(e.id)).map((e) => [e.id, [e.url, e.bytes]])), order, chapterPlay };
  return { file, map, errors, report: { leftOut, chapterDuplicates, overridesApplied: applied, hidden, itemPlays: items.length, chapterPlays: chapterPlay.length } };
}
// The size of a chapter's offline save (R7): its items with Play plus its chapter file, in bytes.
export function chapterSaveFiles(map: AudioMap, chapter: number): { url: string; bytes: number | null }[] {
  const out: { url: string; bytes: number | null }[] = [];
  for (const id of map.order[chapter] ?? []) { const e = map.items[id]; if (e) out.push({ url: e[0], bytes: e[1] }); }
  const c = map.chapters[chapter];
  if (c) out.push({ url: c[0], bytes: c[1] });
  const seen = new Set<string>();
  return out.filter((f) => (seen.has(f.url) ? false : (seen.add(f.url), true)));
}
export const mb1 = (bytes: number) => (Math.round(bytes / 1e5) / 10).toFixed(1);
