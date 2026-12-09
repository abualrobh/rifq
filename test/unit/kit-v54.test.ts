// Kit v54: UX review stage 2 (D-474 to D-479), D-487/FIND-FY, D-491, D-492 (tags), D-493 to D-497
// (icons), D-498 to D-502 (items shown as surahs, converter overrides), FIND-GC, D-504 B (tadabbur).
// Made-up data only; Arabic test words are built from code points.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { STRINGS } from '../../src/core/strings.ts';
import { DECISION_ID, withoutDecisionIds } from '../../src/core/decision-ids.ts';
import { ICONS, iconSvg } from '../../src/core/icons.ts';
import { classify, matchWords, quranWords, refText, shownAs, surahsCuts, surahsMatch, type QuranAyah, type SurahsShow } from '../../src/core/duas.ts';
import { checkDecisions, DECISIONS_FORMAT, DECISIONS_V, tagsOf, type Decisions } from '../../src/core/duas-review.ts';
import { DECISION_OVERRIDES, decisionsToSheet, fromReview, loadHisn, overriddenIds, overrideOf, type HisnRecord } from '../../scripts/duas.ts';
import { makeSynthetic } from '../fixtures/synthetic.ts';
import { makeHisnFixture } from '../fixtures/hisn-fixture.ts';
import { loadSource } from '../../src/core/source-adapter.ts';

const src = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const cp = (...n: number[]) => String.fromCodePoint(...n);

test('V54-U01 (D-475 A): theme Automatic, Light, Dark; Automatic (the default) follows prefers-color-scheme before paint and on change', () => {
  const lay = src('src/site/layouts/Layout.astro');
  assert.match(lay, /v\.theme==='auto'\|\|v\.theme==='light'\|\|v\.theme==='dark'/);
  assert.match(lay, /v\.dark===true\?'dark':'auto'/, 'an older stored dark:true stays dark; nothing stored is Automatic');
  assert.match(lay, /th==='auto'&&matchMedia\('\(prefers-color-scheme: dark\)'\)\.matches/);
  const set = src('src/site/islands/Settings.tsx');
  assert.match(set, /const DEFAULT: S = \{ size: 1\.5, theme: 'auto' \}/);
  assert.match(src('src/site/client/tabbar.ts'), /prefers-color-scheme: dark/);
  for (const k of ['themeLabel', 'themeAuto', 'themeLight', 'themeDark', 'themeAutoHelp'] as const) for (const l of ['ar', 'en'] as const) assert.ok(STRINGS[l][k], `${l}.${k}`);
});

test('V54-U02 (D-487 A, FIND-FY): a decision ID with any hyphen kind or Arabic-Indic digits is caught; the record notes are shown without IDs', () => {
  for (const s of ['D-123', 'D‑123', 'D–123', 'D−123', `D-${cp(0x661, 0x662, 0x663)}`, `D-${cp(0x6f1, 0x6f2, 0x6f3, 0x6f4)}`, 'see D-4567.']) assert.match(s, DECISION_ID, s);
  for (const s of ['D-12', 'AD-123', 'D-12345', 'D123', 'ID-123']) assert.doesNotMatch(s, DECISION_ID, s);
  assert.equal(withoutDecisionIds('Official file (D-285 A), approved'), 'Official file, approved');
  assert.equal(withoutDecisionIds('From the D-045 file'), 'From the file');
  assert.equal(withoutDecisionIds('No ID here (v3.0)'), 'No ID here (v3.0)');
  const sp = src('src/site/components/SourcesPage.astro');
  assert.match(sp, /withoutDecisionIds\(/);
  assert.match(sp, /<details class="src-tech" data-src-tech>/, 'D-476: the technical details are closed by default');
});

test('V54-U03 (D-491 A): no dev banner string or element on any page; the duas notice stays only for unapproved data', () => {
  for (const l of ['ar', 'en'] as const) for (const k of ['devBanner', 'devBannerOfficial']) assert.ok(!(k in STRINGS[l]), `${l}.${k}`);
  assert.doesNotMatch(src('src/site/layouts/Layout.astro'), /data-dev-banner/);
  assert.doesNotMatch(src('src/worker/page.ts'), /bannerKey/);
  // Kit v57: the dua of the day left Home (D-579); the hub keeps the duas notice.
  assert.match(src('src/site/components/DuasHub.astro'), /\{duas\?\.draft && <p class="banner du-dev-note"/);
});

test('V54-U04 (FIND-GC): reseed() clears the since set (and the journey one) before it reseeds', () => {
  const s = src('src/site/islands/ReaderTools.tsx');
  const i = s.indexOf('reseed');
  assert.ok(i >= 0);
  assert.match(s.slice(i), /if \(!journeyOnly\) since\.clear\(\);\s*jsince\.clear\(\);/);
});

test('V54-U05 (D-504 B): every notes string says tadabbur / reflection; keys, storage key and export format unchanged', () => {
  const root = cp(0x645, 0x644, 0x627, 0x62d, 0x638); // the Arabic root of the old word, by code points
  for (const [k, v] of Object.entries(STRINGS.ar)) assert.ok(!String(v).includes(root), `ar.${k}`);
  for (const [k, v] of Object.entries(STRINGS.en)) assert.doesNotMatch(String(v), /\b[Nn]otes?\b/, `en.${k}`);
  const tadabbur = cp(0x62a, 0x62f, 0x628, 0x631);
  assert.equal(STRINGS.ar.noteAdd, tadabbur);
  assert.equal(STRINGS.ar.notesHeadingPlain, tadabbur);
  assert.equal(STRINGS.en.noteAdd, 'Reflect');
  assert.equal(STRINGS.en.notesHeadingPlain, 'Reflections');
  assert.equal(STRINGS.ar.noteSave, `${cp(0x62d, 0x641, 0x638)} ${cp(0x627, 0x644)}${tadabbur}`);
  // Kit v55.3 (D-523 A): the singular collective «at-tadabbur» replaces the plural.
  assert.equal(STRINGS.ar.notesClear, `${cp(0x645, 0x633, 0x62d)} ${cp(0x643, 0x644)} ${cp(0x627, 0x644)}${tadabbur}`);
  assert.match(src('src/core/notes.ts'), /NOTES_KEY = 'rifq\.notes'/);
  assert.deepEqual(Object.keys(STRINGS.ar), Object.keys(STRINGS.en));
});

test('V54-U06 (D-493 to D-497): seven line icons, 24 viewBox, currentColor, kept from screen readers; where they are used', () => {
  assert.deepEqual(Object.keys(ICONS), ['continue', 'recent', 'journey', 'duas', 'adhkar', 'surahs', 'juz']); // kit v58.1 (FIND-IV): the Atlas icon is ATLAS_ICON, outside ICONS
  const svg = iconSvg('juz');
  for (const a of ['viewBox="0 0 24 24"', 'stroke="currentColor"', 'aria-hidden="true"', 'focusable="false"', 'fill="none"']) assert.ok(svg.includes(a), a);
  for (const v of Object.values(ICONS)) assert.doesNotMatch(v, /<text|<image|href=|fill="#/, 'drawings only, no text, image or fixed colour');
  const home = src('src/site/components/Home.astro');
  // Kit v57: the dua of the day is on the hub.
  assert.match(src('src/site/components/DuasHub.astro'), /<h2 id="du-dod-h"><Fragment set:html=\{iconSvg\('duas'\)\} \/>/, 'D-497: the dua of the day uses the duas icon');
  assert.match(home, /iconSvg\('surahs'\)/);
  assert.match(home, /iconSvg\('juz'\)/);
  const hs = src('src/site/islands/HomeSaved.tsx');
  assert.equal((hs.match(/<Icon name="continue" \/>/g) ?? []).length, 3, 'start, continue and the kept room');
  assert.doesNotMatch(hs, /<Icon name="(saved|bookmark)"/, 'D-495: no icon on the Saved heading');
  assert.match(src('src/site/islands/HomeRecent.tsx'), /<h2 id="recent-h"><Icon name="recent" \/>/);
  assert.match(src('src/site/islands/HomeJourney.tsx'), /<Icon name="journey" \/>\{t\(lang, 'journeyTitle'\)\}/);
  const css = src('src/site/styles/global.css');
  assert.match(css, /\.hi \{[^}]*width: 1\.5rem; height: 1\.5rem;/);
  assert.match(css, /\.du-hpair \{ display: grid; grid-template-columns: 1fr 1fr;/, 'D-494: side by side');
  assert.match(css, /@media \(max-width: 20rem\) \{ \.du-hpair \{ grid-template-columns: 1fr; \} \}/);
  assert.match(css, /:root\.rifq-big \.du-hpair \{ grid-template-columns: 1fr; \}/);
});

// ----- D-498 to D-502: items shown as surahs (made-up words and surahs) -----
const word = (n: number) => cp(0x628 + (n % 18), 0x644, 0x628 + (Math.floor(n / 18) % 18));
let wn = 0;
const words = (k: number) => Array.from({ length: k }, () => word(wn++)).join(' ');
const ay = (sora: number, aya_no: number, text: string): QuranAyah => ({ sora, aya_no, aya_text: text, aya_text_emlaey: text });
const basm = words(4);
const list: QuranAyah[] = [ay(1, 1, basm)];
for (const [s, n] of [[112, 4], [113, 5], [114, 6]] as const) for (let a = 1; a <= n; a++) list.push(ay(s, a, words(2)));
const O = cp(0xfd3f), C = cp(0xfd3e);
const body = (s: number) => `${basm} ${O}${list.filter((x) => x.sora === s).map((x) => x.aya_text).join(' * ')}${C}`;
const instr = `${words(2)} ${word(500)}:${''}`;
const item = `${instr}${body(112)}. ${body(113)}. ${body(114)} ${words(3)}.`;
const sh: SurahsShow = { decision: 'D-502', surahs: [112, 113, 114], before: 3, after: 46 };

test('V54-U07 (D-502): the text above and below the surahs is cut code point for code point and holds exactly its words', () => {
  const W = matchWords(item);
  assert.equal(W.length, 3 + 12 + 30 + 3);
  const c = surahsCuts(99, item, sh);
  assert.equal(c.before, instr, 'words 1-3 with the colon that joins them to the basmala');
  assert.ok(item.startsWith(c.before!));
  assert.ok(item.endsWith(c.after!));
  assert.deepEqual(matchWords(c.after!), W.slice(45));
  assert.deepEqual(c.quranWords, [4, 45]);
  assert.deepEqual(surahsMatch(item, sh, c.quranWords, list), []);
  // A cut in the wrong place stops; a surah out of place is named.
  assert.throws(() => surahsCuts(99, item, { ...sh, after: 200 }));
  assert.deepEqual(surahsMatch(item, { ...sh, surahs: [112, 114, 113] }, c.quranWords, list), ['114:1 not at its place']);
  assert.deepEqual(surahsMatch(item, { ...sh, surahs: [112, 113] }, c.quranWords, list), ['words left over between the cuts']);
  // D-498: no text above, the closing words below.
  const it70 = `${body(112)}. ${body(113)}. ${body(114)} ${words(3)}.`;
  const c70 = surahsCuts(70, it70, { decision: 'D-498', surahs: [112, 113, 114], after: 43 });
  assert.equal(c70.before, null);
  assert.equal(matchWords(c70.after!).length, 3);
});

test('V54-U08 (D-498, D-501, D-502): DECISION_OVERRIDES by decision ID; an overridden item needs no choice, is shown as surahs and is not in the pool', () => {
  assert.deepEqual(Object.keys(DECISION_OVERRIDES), ['D-498', 'D-502']);
  assert.deepEqual(DECISION_OVERRIDES['D-498'].map((x) => x.id), [70, 76]);
  assert.deepEqual(DECISION_OVERRIDES['D-502'].map((x) => x.id), [99]);
  assert.deepEqual(overriddenIds(), [70, 76, 99]);
  assert.deepEqual(overrideOf(99), { decision: 'D-502', surahs: [112, 113, 114], before: 7, after: 79 });
  assert.deepEqual(overrideOf(70), { decision: 'D-498', surahs: [112, 113, 114], after: 72 });
  assert.equal(overrideOf(1), null);
  assert.equal(shownAs({ id: 70, cls: 'M', refs: [], confirmed: true, decision: 'ok', surahs: overrideOf(70)! }), 'surahs');
  assert.equal(shownAs({ id: 70, cls: 'M', refs: [], confirmed: true, decision: 'leave-out', surahs: overrideOf(70)! }), 'hidden');
  // On the fixture: item 1 (a Q item) renumbered 70; the file leaves it out (as Hamzeh's does).
  const dir = join(process.cwd(), '.synthetic', `kit-v54-${process.pid}`);
  mkdirSync(dir, { recursive: true });
  const ql = loadSource(makeSynthetic(join(dir, 'quran')).recordPath).list;
  const fx = makeHisnFixture(join(dir, 'hisn'), ql);
  const d0 = loadHisn(fx.src, JSON.parse(readFileSync(fx.record, 'utf8')) as HisnRecord);
  const d = { ...d0, items: d0.items.map((it) => (it.id === 1 ? { ...it, id: 70 } : it)) };
  const forms = [quranWords(ql, 'uthmani'), quranWords(ql, 'emlaey')];
  const draft = d.items.map((it) => { const x = classify(it.ar, forms); return { id: it.id, cls: x.cls, refs: x.refs.map(refText), confirmed: false }; });
  const sha = createHash('sha256').update(JSON.stringify(d)).digest('hex');
  const dec: Decisions = { format: DECISIONS_FORMAT, v: 1, commit: 'abc1234', data: sha, created: '2026-12-02T10:00:00.000Z', items: [{ id: 2, choice: 'ok' }, { id: 3, choice: 'whole', ref: draft[2].refs[0] }, { id: 4, choice: 'remove' }, { id: 5, choice: 'printed' }, { id: 6, choice: 'ok' }, { id: 7, choice: 'ok' }], titles: [] };
  const ri = draft.map((e) => ({ id: e.id, cls: e.cls, refs: e.refs, held: false }));
  const chapters = d.chapters.map((c) => c.id);
  assert.match(checkDecisions(dec, ri, chapters, sha).join(' '), /undecided: 70/, 'without the override it is undecided');
  assert.deepEqual(checkDecisions(dec, ri, chapters, sha, { overridden: [70] }), []);
  const { sheet } = decisionsToSheet(JSON.stringify(dec), d, draft, []);
  assert.match(sheet, /\nitem,70,[^\n]*,override D-498,/);
  const r = fromReview(sheet, d, draft, 'D-test');
  const e70 = r.mapping.items.find((x: { id: number }) => x.id === 70)!;
  assert.deepEqual(e70.surahs, { decision: 'D-498', surahs: [112, 113, 114], after: 72 });
  assert.deepEqual(e70.refs, ['112:1-4', '113:1-5', '114:1-6']);
  assert.ok(!r.pool.includes(70), 'D-501');
  assert.deepEqual(r.pool, [3, 6]);
  // A choice in the file for an overridden id is replaced by the override (no re-export, D-502).
  const dec2 = { ...dec, items: [...dec.items, { id: 70, choice: 'remove' as const }] };
  assert.match(decisionsToSheet(JSON.stringify(dec2), d, draft, []).sheet, /\nitem,70,[^\n]*,override D-498,/);
  // An override row for an id with no override stops.
  assert.throws(() => fromReview(sheet.replace(/\nitem,2,([^\n]*?),ok,/, '\nitem,2,$1,override D-498,'), d, draft, 'D-test'), /override not known/);
});

test('V54-U09 (D-492 A): tags in format v2 (chapter ids and tags only); v1 still read; untagged chapters stop only the split', () => {
  assert.equal(DECISIONS_V, 2);
  const items = [{ id: 1, cls: 'N' as const, refs: [], held: false }];
  const base = { format: DECISIONS_FORMAT, commit: 'x', data: 's', created: '2026-12-03T00:00:00.000Z', items: [{ id: 1, choice: 'ok' as const }], titles: [] };
  assert.deepEqual(checkDecisions({ ...base, v: 1 }, items, [1, 2], 's'), [], 'v1 without tags');
  assert.deepEqual(checkDecisions({ ...base, v: 2, tags: [{ chapter: 1, tag: 'dua' }] }, items, [1, 2], 's'), [], 'v2 with some chapters tagged');
  assert.deepEqual(checkDecisions({ ...base, v: 2, tags: [{ chapter: 1, tag: 'dua' }] }, items, [1, 2], 's', { split: true }), ['chapter not tagged: 2']);
  assert.deepEqual(checkDecisions({ ...base, v: 2, tags: [{ chapter: 1, tag: 'dua' }, { chapter: 2, tag: 'dhikr' }] }, items, [1, 2], 's', { split: true }), []);
  assert.deepEqual(checkDecisions({ ...base, v: 2, tags: [{ chapter: 1, tag: 'other' }, { chapter: 9, tag: 'dua' }, { chapter: 2, tag: 'dua' }, { chapter: 2, tag: 'dhikr' }] }, items, [1, 2], 's'), ['tag not valid (chapter, tag or twice): 1, 2, 9']);
  assert.deepEqual(checkDecisions({ ...base, v: 1, tags: [] }, items, [1, 2], 's'), ['tags not valid (v2 list only)']);
  assert.deepEqual([...tagsOf({ ...base, v: 2, tags: [{ chapter: 2, tag: 'dhikr' }] } as Decisions)], [[2, 'dhikr']]);
  // The review page exports v2 with tags and keeps them in the review state.
  const rv = src('src/site/islands/DuasReview.tsx');
  assert.match(rv, /v: DECISIONS_V/);
  assert.match(rv, /tags: chapters\.filter\(\(c\) => TAGS\.includes\(tags\[c\]\)\)\.map\(\(c\) => \(\{ chapter: c, tag: tags\[c\] \}\)\)/);
  assert.match(rv, /JSON\.stringify\(\{ v: 1, data, items: entries, titles, tags \} satisfies Saved\)/);
  assert.match(rv, /data-rv-tag=\{g\}/);
});

test('V54-U10 (D-492 A): the two Home cards and the two hub lists are built only with a tags file (flag off until it exists)', () => {
  assert.match(src('astro.config.mjs'), /__RIFQ_DUAS_SPLIT__: process\.env\.RIFQ_DUAS === 'on' && process\.env\.RIFQ_DUAS_SPLIT === 'on' \? 'true' : 'false'/);
  assert.match(src('scripts/build.ts'), /process\.env\.RIFQ_DUAS_SPLIT = duas\?\.view\.tags \? 'on' : 'off';/);
  const db = src('scripts/duas-build.ts');
  assert.match(db, /tl\.length !== data\.chapters\.length \|\| data\.chapters\.some\(\(c\) => !TAGS\.includes\(tags!\[c\.id\]\)\)\) throw new Error\('duas check failed: tags'\)/);
  assert.match(db, /ap\.tags !== fingerprints\.tags/, 'an approval must cover the tags file too');
  const hj = src('src/site/islands/HomeJourney.tsx');
  assert.match(hj, /const SPLIT = DUAS && typeof __RIFQ_DUAS_SPLIT__ !== 'undefined' && __RIFQ_DUAS_SPLIT__;/);
  assert.match(hj, /<div className="du-hpair" data-du-home-pair>\{card\(`\$\{duasPath\(lang\)\}#du-duas-h`, 'dua', 'duas', 'duasCardDuas'\)\}\{card\(`\$\{duasPath\(lang\)\}#du-adhkar-h`, 'dhikr', 'adhkar', 'duasCardAdhkar'\)\}<\/div>/);
  const hub = src('src/site/components/DuasHub.astro');
  assert.match(hub, /\{tags\n\s+\? <>/);
  assert.match(hub, /g === 'dua' && quranCount > 0/, 'the Quranic duas page sits under the duas');
  for (const l of ['ar', 'en'] as const) for (const k of ['duasCardDuas', 'duasCardAdhkar'] as const) assert.ok(STRINGS[l][k]);
});

// ----- D-510 A: the duas audio link check (made-up URLs on a made-up host) -----
import { parseAudioUrl, duplicates, audioOrigins, summary, buildExport, linkKey, fileKey, type AudioLink } from '../../src/core/duas-audio.ts';
import { devMediaPolicy, devMediaRule } from '../../scripts/headers.ts';

test('V54-U11 (D-510 A): audio URLs are split into scheme, host and path, with the https form of the same path', () => {
  assert.deepEqual(parseAudioUrl('http://www.Example.test/audio/ar/1.mp3'), { scheme: 'http', host: 'www.example.test', path: '/audio/ar/1.mp3', https: 'https://www.example.test/audio/ar/1.mp3' });
  assert.deepEqual(parseAudioUrl(' https://a.test/x.mp3?v=2 ')?.path, '/x.mp3?v=2');
  assert.equal(parseAudioUrl('https://a.test')?.path, '/');
  for (const bad of ['', 'ftp://a.test/x.mp3', '/x.mp3', 'http://', 'javascript:alert(1)', 'http://a b/x']) assert.equal(parseAudioUrl(bad), null, bad);
});

test('V54-U12 (D-510 A): duplicates are the same host and path (scheme ignored); counts, origins and the text-free export', () => {
  const L: AudioLink[] = [
    { kind: 'chapter', id: 90, url: 'http://h.test/a/90.mp3' },
    { kind: 'chapter', id: 91, url: 'http://h.test/a/90.mp3' }, // a made-up repeat, like the known 091 case
    { kind: 'chapter', id: 92, url: 'https://h.test/a/90.mp3' },
    { kind: 'item', id: 1, url: 'http://h.test/i/1.mp3' },
    { kind: 'item', id: 2, url: 'http://g.test/i/2.mp3' },
  ];
  assert.deepEqual(duplicates(L).map((g) => g.map(linkKey)), [['c90', 'c91', 'c92']]);
  assert.equal(fileKey(L[0].url), fileKey(L[2].url));
  assert.deepEqual(audioOrigins(L), ['http://g.test', 'https://g.test', 'http://h.test', 'https://h.test']);
  const R = { c90: { play: 'ok' as const, https: 'ok' as const, duration: 12.5, type: 'audio/mpeg', size: 1000, at: 'x' }, i1: { play: 'error-4' as const, https: 'error-2' as const, duration: null, type: 'not readable', size: 'not readable' as const, at: 'x' } };
  assert.deepEqual(summary(L, R), { links: 5, tried: 2, playOk: 1, failed: 1, httpsOk: 1, duplicates: 2, duplicateGroups: 1 });
  const e = buildExport(L, R, { commit: 'c', data: 'd', created: 't', userAgent: 'u' });
  assert.equal(e.format, 'rifq-duas-audio-check');
  assert.deepEqual(e.links.map((x) => x.duplicateOf), [null, 'c90', 'c90', null, null]);
  assert.deepEqual(Object.keys(e.links[0]).sort(), ['duplicateOf', 'host', 'id', 'kind', 'path', 'result', 'scheme', 'url']);
});

test('V54-U13 (D-510 A): only the audio check page gets the hosts in media-src and connect-src; the page and route are development only', () => {
  const base = "default-src 'none'; connect-src 'self'; img-src 'self'";
  const m = { path: '/dev/duas-audio-check/', origins: ['http://h.test', 'https://h.test'] };
  assert.equal(devMediaPolicy(base, m), "default-src 'none'; connect-src 'self' http://h.test https://h.test; img-src 'self'; media-src http://h.test https://h.test");
  assert.match(devMediaRule(base, m), /^\/dev\/duas-audio-check\/\*\n  ! Content-Security-Policy\n  Content-Security-Policy: /);
  assert.match(src('astro.config.mjs'), /if \(process\.env\.RIFQ_MODE !== 'release'\) injectRoute\(\{ pattern: '\/dev\/duas-audio-check'/);
  assert.match(src('scripts/build.ts'), /const devMedia = mode !== 'release' && duas\?\.view\.audio\?\.length/);
  assert.match(src('src/worker/app.ts'), /const dm = cfg\.dev \? cfg\.devMedia : undefined;/);
  assert.match(src('scripts/duas-build.ts'), /join\(site, 'dev', 'duas-audio-check'\)/);
  assert.match(src('scripts/duas-build.ts'), /audio: mode !== 'release' \? hisnAudio\(o\.src\) : null/);
});

test('V54-U14 (D-478 A leftover): the journey invite line has no on-device clause', () => {
  assert.equal(STRINGS.en.inviteLine, 'Follow your khatma and your reading progress.');
  assert.ok(!STRINGS.ar.inviteLine.includes(cp(0x60c)), 'one clause, no Arabic comma');
  for (const l of ['ar', 'en'] as const) assert.ok(!STRINGS[l].inviteLine.includes(STRINGS[l].bookmarksNote));
});
