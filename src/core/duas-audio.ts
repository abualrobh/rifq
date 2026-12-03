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
