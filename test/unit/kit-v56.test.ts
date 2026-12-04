// Kit v56 (RQ-014 v1.3): duas audio. The audio file and overrides (AC85 to AC89), the release gates
// (AC90, AC136, D-599, D-582), the D-600 B policy (AC113), the offline save rules (AC117, AC119,
// AC123 to AC125, AC131), the strings (D-582) and the repository rule (AC91). Made-up ids and URLs of
// the allowed forms only; no dua text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { AUDIO_ORIGIN_HISN, buildHisnAudio, chapterSaveFiles, mb1, NO_CHAPTER_PLAY, type AudioLink, type Override } from '../../src/core/duas-audio.ts';
import { AUDIO_GATES, missingGates } from '../../src/core/duas-audio-gates.ts';
import { chapterState, deletable, markChapter, markKey, saveFiles, AUDIO_CACHE } from '../../src/core/duas-audio-save.ts';
import { duasAudioConnect, duasAudioPagePolicy, duasAudioRules, pagePolicy } from '../../scripts/headers.ts';
import { STRINGS } from '../../src/core/strings.ts';

const H = 'https://www.hisnmuslim.com/audio/ar/';
const item = (id: number) => `${H}${id}.mp3`;
const chap = (n: number) => `${H}ar_7esn_AlMoslem_by_Doors_${String(n).padStart(3, '0')}.mp3`;
// Three chapters: 1 (items 1, 2 and the Q item 3), 2 (items 4, 5), 3 (item 6 with an empty file name,
// as item 153). Chapters 2 and 3 share a chapter file (as 90 and 91).
const ITEMS = [
  { id: 1, chapter: 1, shownQuran: false, hidden: false }, { id: 2, chapter: 1, shownQuran: false, hidden: false }, { id: 3, chapter: 1, shownQuran: true, hidden: false },
  { id: 4, chapter: 2, shownQuran: false, hidden: false }, { id: 5, chapter: 2, shownQuran: false, hidden: false }, { id: 153, chapter: 3, shownQuran: false, hidden: false },
];
const links = (): AudioLink[] => [
  ...[1, 2, 3, 4, 5].map((id) => ({ kind: 'item' as const, id, url: item(id), given: item(id).replace('https:', 'http:') })),
  { kind: 'item', id: 153, url: `${H}.mp3` },
  { kind: 'chapter', id: 1, url: chap(2) }, { kind: 'chapter', id: 2, url: chap(3) }, { kind: 'chapter', id: 3, url: chap(3) },
];
const sizes = new Map<string, number>([[item(1), 1_000_000], [item(2), 2_000_000], [item(4), 400_000], [item(5), 500_000], [chap(2), 3_000_000], [chap(3), 1_234_567]]);
const run = (o: { links?: AudioLink[]; overrides?: Override[] } = {}) => buildHisnAudio({ links: o.links ?? links(), data: 'd'.repeat(64), sizes, overrides: o.overrides ?? [], items: ITEMS, chapters: [1, 2, 3] });

test('V56-U01 (AC85, AC86, AC89): the file holds ids, URLs and numbers; 153 left out; shared chapter file kept for both', () => {
  const r = run();
  assert.deepEqual(r.errors, []);
  assert.equal(r.file.format, 'rifq-hisn-audio');
  assert.equal(r.file.v, 2);
  assert.equal(r.file.data, 'd'.repeat(64));
  assert.deepEqual(r.file.items.map((e) => e.id), [1, 2, 4, 5], 'not the Q item, not 153');
  for (const e of [...r.file.items, ...r.file.chapters]) assert.deepEqual(Object.keys(e).sort(), ['bytes', 'given', 'id', 'url']);
  assert.equal(r.file.items[0].given, item(1).replace('https:', 'http:'), 'given: as written');
  assert.deepEqual(r.report.leftOut, ['item:153']);
  assert.deepEqual(r.report.chapterDuplicates, [[2, 3]], 'reported, not refused');
  assert.equal(r.file.chapters.length, 3, 'every chapter kept');
  assert.equal(r.file.chapters.find((c) => c.id === 2)!.url, r.file.chapters.find((c) => c.id === 3)!.url);
});

test('V56-U02 (AC87): each bad form is refused naming the check and the id', () => {
  const swap = (id: number, url: string) => links().map((l) => (l.kind === 'item' && l.id === id ? { ...l, url } : l));
  assert.deepEqual(run({ links: swap(1, 'https://example.org/audio/ar/1.mp3') }).errors, ['item-form (item 1)'], 'another host');
  assert.deepEqual(run({ links: swap(1, item(1).replace('https:', 'http:')) }).errors, ['item-form (item 1)'], 'http after conversion');
  assert.deepEqual(run({ links: swap(1, item(9)) }).errors, ['item-form (item 1)'], 'path number not the id');
  assert.deepEqual(run({ links: swap(2, `${H}.mp3`) }).errors, ['item-form (item 2)'], 'empty file name (not the known-missing item)');
  const dup = buildHisnAudio({ links: links(), data: 'x', sizes, overrides: [], items: [...ITEMS, { id: 7, chapter: 2, shownQuran: false, hidden: false }], chapters: [1, 2, 3] });
  assert.ok(dup.errors.includes('item-form (item 7)'));
  const chapBad = links().map((l) => (l.kind === 'chapter' && l.id === 1 ? { ...l, url: `${H}door1.mp3` } : l));
  assert.deepEqual(run({ links: chapBad }).errors, ['chapter-form (chapter 1)']);
});

test('V56-U03 (AC88): overrides replace, hide, and are refused without a decision, a date or the allowed form', () => {
  const ok = run({ overrides: [{ kind: 'chapter', id: 2, url: chap(93), decision: 'D-999', date: '2026-12-05' }, { kind: 'item', id: 4, hide: true, decision: 'D-998', date: '2026-12-05' }] });
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.file.chapters.find((c) => c.id === 2)!.url, chap(93));
  assert.ok(!ok.map.items[4], 'a hidden item has no Play');
  assert.deepEqual(ok.map.order[2], [5]);
  assert.deepEqual(ok.report.overridesApplied, ['item:4:hide', 'chapter:2']);
  assert.deepEqual(run({ overrides: [{ kind: 'chapter', id: 2, url: chap(93), decision: '', date: '2026-12-05' }] }).errors, ['override-decision (chapter:2)']);
  assert.deepEqual(run({ overrides: [{ kind: 'chapter', id: 2, url: chap(93), decision: 'D-1', date: '' }] }).errors, ['override-decision (chapter:2)']);
  assert.ok(run({ overrides: [{ kind: 'chapter', id: 2, url: 'https://example.org/x.mp3', decision: 'D-1', date: '2026-12-05' }] }).errors.includes('override-form (chapter:2)'));
  assert.ok(run({ overrides: [{ kind: 'item', id: 153, url: item(153), decision: 'D-1', date: '2026-12-05' }] }).errors.includes('override-known-missing (item:153)'), 'D-560 A: no override for 153');
});

test('V56-U04 (D-568 A, R2, R7): no Chapter Play on 1 and 28; the save size is the items with Play plus the chapter file, each file once', () => {
  assert.deepEqual(NO_CHAPTER_PLAY, [1, 28]);
  const r = run();
  assert.deepEqual(r.map.chapterPlay, [2, 3], 'chapter 1 has none');
  assert.equal(r.report.itemPlays, 4);
  assert.deepEqual(chapterSaveFiles(r.map, 1).map((f) => f.url), [item(1), item(2)], 'chapter 1: items only (no Chapter Play, Q item never)');
  assert.deepEqual(chapterSaveFiles(r.map, 2).map((f) => f.url), [item(4), item(5), chap(3)]);
  assert.deepEqual(chapterSaveFiles(r.map, 3).map((f) => f.url), [chap(3)], 'chapter 52 case: the chapter file only');
  assert.equal(mb1(1_234_567), '1.2');
  assert.equal(mb1(18_449_999), '18.4');
});

test('V56-U05 (AC90, AC136, D-599, D-582): release gates; privacy and strings met by decision; security still missing', () => {
  const byId = Object.fromEntries(AUDIO_GATES.map((g) => [g.id, g.met]));
  assert.equal(byId.privacy, 'D-599');
  assert.equal(byId.strings, 'D-582');
  assert.equal(byId.security, null);
  assert.deepEqual(missingGates({ duasReleased: true, fingerprintsMatch: true }), ['security']);
  assert.deepEqual(missingGates({ duasReleased: false, fingerprintsMatch: false }), ['duas-released', 'fingerprints', 'security']);
  assert.deepEqual(missingGates({ duasReleased: true, fingerprintsMatch: true, gates: AUDIO_GATES.map((g) => (g.id === 'security' ? { ...g, met: 'D-9999' } : g)) }), []);
});

test('V56-U06 (D-600 B, AC113): media-src adds the host and blob: on every page; connect-src the host on the duas pages only; no http', () => {
  const base = "default-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self'";
  const page0 = pagePolicy(base, 'https://download.quranicaudio.com');
  const page = duasAudioPagePolicy(page0, { origin: AUDIO_ORIGIN_HISN });
  assert.match(page, /media-src [^;]*https:\/\/download\.quranicaudio\.com https:\/\/www\.hisnmuslim\.com blob:/);
  assert.match(page, /connect-src 'self';/, 'every page: connect-src unchanged');
  assert.match(page, /worker-src 'self'/);
  assert.doesNotMatch(page, /http:\/\//);
  const rules = duasAudioRules(page, { origin: AUDIO_ORIGIN_HISN });
  assert.deepEqual([...rules.matchAll(/^(\S+)$/gm)].map((m) => m[1]), ['/duas/*', '/en/duas/*']);
  assert.match(rules, /connect-src 'self' https:\/\/www\.hisnmuslim\.com/);
  assert.equal(duasAudioConnect(page, { origin: AUDIO_ORIGIN_HISN }).replace(" https://www.hisnmuslim.com", ''), page, 'only connect-src differs');
});

test('V56-U07 (AC117, AC123 to AC125): one file at a time with mode cors; network, quota, opaque and cancel', async () => {
  const mem = () => { const m = new Map<string, Response>(); return { m, match: async (k: string) => m.get(k), put: async (k: string, r: Response) => { m.set(k, r); } }; };
  const calls: [string, RequestInit | undefined][] = [];
  const okFetch = (async (u: string, i?: RequestInit) => { calls.push([u, i]); return new Response('x'); }) as unknown as typeof fetch;
  const c1 = mem();
  const prog: string[] = [];
  const a = await saveFiles({ cache: c1, urls: [item(1), item(2)], fetch: okFetch, online: () => true, cancelled: () => false, progress: (n, m) => prog.push(`${n}/${m}`) });
  assert.deepEqual(a, { ok: true, stored: [item(1), item(2)] });
  assert.deepEqual(prog, ['1/2', '2/2']);
  assert.equal(calls[0][1]?.mode, 'cors');
  assert.equal(calls[0][1]?.referrerPolicy, 'no-referrer');
  calls.length = 0;
  const again = await saveFiles({ cache: c1, urls: [item(1), item(2), item(4)], fetch: okFetch, online: () => true, cancelled: () => false, progress: () => undefined });
  assert.deepEqual(calls.map((c) => c[0]), [item(4)], 'Try again fetches only the missing files');
  assert.ok(again.ok);
  const netFail = (async () => { throw new TypeError('Failed to fetch'); }) as unknown as typeof fetch;
  assert.deepEqual(await saveFiles({ cache: mem(), urls: [item(1)], fetch: netFail, online: () => false, cancelled: () => false, progress: () => undefined }), { ok: false, error: 'network', stored: [] });
  assert.deepEqual(await saveFiles({ cache: mem(), urls: [item(1)], fetch: netFail, online: () => true, cancelled: () => false, progress: () => undefined }), { ok: false, error: 'failed', stored: [] }, 'online: a CORS refusal');
  const opaque = (async () => ({ type: 'opaque', ok: false, status: 0 }) as Response) as unknown as typeof fetch;
  assert.equal((await saveFiles({ cache: mem(), urls: [item(1)], fetch: opaque, online: () => true, cancelled: () => false, progress: () => undefined }) as { error: string }).error, 'failed');
  const full = { match: async () => undefined, put: async () => { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; } };
  assert.equal((await saveFiles({ cache: full, urls: [item(1)], fetch: okFetch, online: () => true, cancelled: () => false, progress: () => undefined }) as { error: string }).error, 'quota');
  let done = 0;
  const cut = await saveFiles({ cache: mem(), urls: [item(1), item(2)], fetch: okFetch, online: () => true, cancelled: () => done > 0, progress: (k) => { done = k; } });
  assert.deepEqual(cut, { ok: false, error: 'cancel', stored: [item(1)] });
});

test('V56-U08 (AC119, AC128, AC131, P-20): state from the cache keys; a shared file is kept while another chapter needs it', () => {
  assert.equal(AUDIO_CACHE, 'rifq-duas-audio-v1');
  assert.equal(markChapter(markKey('https://x.test', 27)), 27);
  assert.equal(markChapter(item(1)), 0);
  const have = new Set([item(4), item(5), chap(3)]);
  assert.equal(chapterState(false, [chap(3)], have), 'none', 'no marker: not saved, even when its file is there');
  assert.equal(chapterState(true, [item(4), item(5), chap(3)], have), 'saved');
  assert.equal(chapterState(true, [item(4), item(9)], have), 'incomplete');
  assert.deepEqual(deletable([item(4), item(5), chap(3)], [[chap(3)]]), [item(4), item(5)]);
  const client = readFileSync(new URL('../../src/site/client/duas-audio.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(client, /localStorage|sessionStorage|indexedDB/, 'AC131: the index is the cache only');
});

test('V56-U09 (D-582): the 39 strings, in both interfaces, without the masculine mark', () => {
  const keys = ['hisnPlay', 'hisnPause', 'duaPlayChapter', 'duaPauseChapter', 'miniDuaPlay', 'miniDuaPause', 'miniDuaPrev', 'miniDuaNext', 'miniDuaGo', 'miniDuaGoChapter', 'miniDuaWhole', 'miniDuaTime', 'miniDuaEnded', 'miniDuaSaved', 'duaAudioUnavailable', 'duaAudioCredit', 'duasAudioSourceItem', 'duaSaveOffline', 'duaSaveConfirmTitle', 'duaSaveConfirmBody', 'duaSaveConfirmYes', 'duaSaveCancel', 'duaSaving', 'duaSavedOffline', 'duaRemoveChapter', 'duaSaveIncomplete', 'duaSaveRetry', 'duaStorageFull', 'duaSaveFailed', 'duaSaveBlocked', 'duaAudioSettingsTitle', 'duaAudioSettingsCount', 'duaAudioClear', 'duaAudioClearTitle', 'duaAudioClearBody', 'duaAudioCleared', 'pvDuasAudioL', 'pvDuasAudio', 'pvDuasAudioOffline'];
  assert.equal(new Set(keys).size, 39);
  for (const l of ['ar', 'en'] as const) for (const k of keys) {
    const v = (STRINGS[l] as Record<string, string>)[k];
    assert.ok(typeof v === 'string' && v.length > 0, `${l}.${k}`);
    assert.ok(!v.includes(String.fromCodePoint(0x26a5)), `${l}.${k} has no mark`);
  }
  assert.match(STRINGS.en.duaSaveConfirmBody, /\{size\}/);
  assert.match(STRINGS.en.miniDuaTime, /\{elapsed\}.*\{total\}/);
});

test('V56-U10 (AC91, D-157, D-434): no audio file, override or URL list in the repository', () => {
  const root = new URL('../../', import.meta.url).pathname;
  const hits: string[] = [];
  const walk = (d: string) => {
    for (const n of readdirSync(d)) {
      if (['node_modules', '.git', '.astro', '.out', '.synthetic', 'test-results', 'playwright-report'].includes(n)) continue;
      const f = join(d, n);
      if (statSync(f).isDirectory()) { walk(f); continue; }
      if (/^(hisn-audio|audio-overrides|duas-audio-map|audio-map)\.json$/.test(n)) hits.push(f);
      if (/\.(json|csv|txt)$/.test(n) && /hisnmuslim\.com\/audio\/ar\/\d+\.mp3[\s\S]*hisnmuslim\.com\/audio\/ar\/\d+\.mp3[\s\S]*hisnmuslim\.com\/audio\/ar\/\d+\.mp3/.test(readFileSync(f, 'utf8'))) hits.push(f);
    }
  };
  walk(root);
  assert.deepEqual(hits, []);
});

test('V56-U11 (D-572 A, D-573 A): the service worker caches only its scope pages; 1 and 28 off; the clean-up has no duas markers', () => {
  const sw = readFileSync(new URL('../../src/site/sw/duas-sw.ts', import.meta.url), 'utf8');
  assert.match(sw, /QURAN_CHAPTERS = \[1, 28\]/);
  assert.match(sw, /k\.startsWith\(PAGES_PREFIX\) && k !== PAGES/, 'older page caches are deleted on activate');
  assert.match(sw, /if \(u\.origin !== location\.origin\) return;/, 'the host is never handled');
  const cu = readFileSync(new URL('../../src/site/client/audio-sw.ts', import.meta.url), 'utf8');
  for (const m of ['rifq.duas', 'data-du-', 'rifq-du-', 'hisnmuslim', 'rifq-duas']) assert.ok(!cu.includes(m), m);
});
