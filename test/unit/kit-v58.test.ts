// Kit v58 (RQ-015, the Quran Atlas): the list parsers, the D-628 A table, the name-form matcher, the
// review decisions (text-free export, D-665 A), the map projection and the English titles (D-671,
// D-673). Made-up data only: Latin placeholder words stand for names and ayah words; no Quran text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseRefs, parsePlacesList, parseProphetsList, placeLinks, ayatCount, toRuns, proposeForms, matchForms, hitAyat, examplesNotFound, decisionsProblems, applyDecisions, hasArabic, project, prophetTitle, DECISIONS_FORMAT, type PlaceTable, type Decisions, type FormRules } from '../../src/core/atlas.ts';
import { atlasCodeIn } from '../../scripts/atlas-build.ts';
import { layer2, exemptLines, ATLAS_NAME_EXEMPTION, NAME_EXEMPTIONS, SURAH_NAME_EXEMPTION, SOURCE_NAME_EXEMPTION, JUMUAH_NAME_EXEMPTION } from '../../scripts/check-no-quran.ts';
import { synthetic } from '../fixtures/load.ts';

const H = 'a'.repeat(64), H2 = 'b'.repeat(64);

test('parseRefs: a surah carries over until the next one; runs with an en dash or a hyphen', () => {
  assert.deepEqual(parseRefs('2:144, 149–150, 191; 5:2'), [{ s: 2, a: 144, b: 144 }, { s: 2, a: 149, b: 150 }, { s: 2, a: 191, b: 191 }, { s: 5, a: 2, b: 2 }]);
  assert.deepEqual(parseRefs('3:96-97'), [{ s: 3, a: 96, b: 97 }]);
  assert.throws(() => parseRefs('12'), /no surah/);
  assert.throws(() => parseRefs('2:9-3'), /reversed/);
  assert.throws(() => parseRefs('2:x'), /not understood/);
});

const PLACES = ['# Places', '', '## Explicit names', 'Alpha | 2:1, 3; 4:5 | city one', 'Beta | 7:1–3 | region two', 'Gamma | 9:9 | far', '', '## Other', 'Delta | 1:1 | not taken'].join('\n');
test('parsePlacesList: the Explicit names section only, ids in his order', () => {
  const l = parsePlacesList(PLACES);
  assert.equal(l.length, 3);
  assert.deepEqual(l.map((p) => [p.id, p.nameAr, p.locationAr]), [[1, 'Alpha', 'city one'], [2, 'Beta', 'region two'], [3, 'Gamma', 'far']]);
  assert.equal(ayatCount(l[1].links), 3);
  assert.throws(() => parsePlacesList('# none'), /Explicit names/);
});

test('placeLinks: the D-628 A table adds naming ayat, moves ayat to context and leaves untouched places as written', () => {
  const l = parsePlacesList(PLACES);
  const t: PlaceTable = { decision: 'D-X', date: '2026-01-01', add: [{ place: 1, s: 2, a: 2 }], context: [{ place: 2, s: 7, a: 2, b: 3 }], exclude: [{ place: 3, s: 9, a: 10 }] };
  const a = placeLinks(l[0], t), b = placeLinks(l[1], t), c = placeLinks(l[2], t);
  assert.deepEqual(a, [{ s: 2, a: 1, b: 3, role: 'names' }, { s: 4, a: 5, b: 5, role: 'names' }]);
  assert.deepEqual(b, [{ s: 7, a: 1, b: 1, role: 'names' }, { s: 7, a: 2, b: 3, role: 'context' }]);
  assert.deepEqual(c, [{ s: 9, a: 9, b: 9, role: 'names' }]);
});

test('parseProphetsList: honorific split by the given list; "and the name X in s:a" adds a form and an example', () => {
  const md = ['1 Foo bar HON | 3:33; 4:163', '2 Baz SIGN | 3:144; and the name Qux in 61:6'].join('\n');
  const l = parseProphetsList(md, ['HON', 'SIGN']);
  assert.deepEqual(l.map((p) => [p.id, p.nameAr, p.honorific, p.extraNames]), [[1, 'Foo bar', 'HON', []], [2, 'Baz', 'SIGN', ['Qux']]]);
  assert.deepEqual(l[1].examples, [{ s: 3, a: 144, b: 144 }, { s: 61, a: 6, b: 6 }]);
  assert.throws(() => parseProphetsList('1 Foo none | 1:1', ['HON']), /honorific/);
});

const RULES: FormRules = { prefixes: ['', 'w', 'ya'], suffixes: ['', 'n'], firstWordVariants: { dhu: ['dhu', 'dha'] }, article: 'al', articleAfter: { w: 'wl' } };
test('proposeForms: particles, the accusative ending, first-word case forms and the joined article', () => {
  assert.deepEqual(proposeForms(['nuh'], RULES).map((f) => f.join(' ')), ['nuh', 'nuhn', 'wnuh', 'wnuhn', 'yanuh', 'yanuhn']);
  assert.deepEqual(proposeForms(['dhu', 'kifl'], RULES).map((f) => f.join(' ')), ['dhu kifl', 'wdhu kifl', 'yadhu kifl', 'dha kifl', 'wdha kifl', 'yadha kifl']);
  assert.ok(proposeForms(['alyasa'], RULES).map((f) => f.join(' ')).includes('wlyasa'));
  assert.deepEqual(proposeForms([], RULES), []);
});

test('matchForms: whole words only, several hits per ayah, Mushaf order; examples not found are flagged', () => {
  const ay = [{ s: 2, a: 5, words: ['x', 'nuh', 'y', 'wnuh'] }, { s: 2, a: 6, words: ['nuhx', 'z'] }, { s: 3, a: 1, words: ['dhu', 'kifl'] }];
  const hits = matchForms(ay, [['nuh'], ['wnuh'], ['dhu', 'kifl']]);
  assert.deepEqual(hits, [{ s: 2, a: 5, form: 'nuh', word: 1 }, { s: 2, a: 5, form: 'wnuh', word: 3 }, { s: 3, a: 1, form: 'dhu kifl', word: 0 }]);
  assert.deepEqual(hitAyat(hits), [{ s: 2, a: 5 }, { s: 3, a: 1 }]);
  assert.deepEqual(examplesNotFound([{ s: 2, a: 5, b: 5 }, { s: 2, a: 6, b: 6 }], hits), [{ s: 2, a: 6, b: 6 }]);
  assert.deepEqual(toRuns([{ s: 2, a: 6 }, { s: 2, a: 5 }, { s: 2, a: 5 }, { s: 3, a: 1 }]), [{ s: 2, a: 5, b: 6 }, { s: 3, a: 1, b: 1 }]);
});

const dec = (x: Partial<Decisions> = {}): Decisions => ({ format: DECISIONS_FORMAT, v: 1, date: '2026-12-06', data: H, forms: [{ id: 1, approved: true, forms: H2 }], ayat: [{ id: 1, s: 2, a: 5, keep: true }, { id: 1, s: 3, a: 1, keep: false }], places: { confirmed: true }, ...x });
test('decisionsProblems: the export is ids, references, choices and fingerprints; Arabic letters are refused', () => {
  assert.deepEqual(decisionsProblems(dec()), []);
  assert.ok(decisionsProblems({ ...dec(), format: 'x' }).includes('format'));
  assert.ok(decisionsProblems({ ...dec(), data: 'short' }).includes('data fingerprint'));
  assert.ok(decisionsProblems({ ...dec(), ayat: [{ id: 1, s: 2, a: 5, keep: 'yes' }] }).includes('ayat'));
  const ar = String.fromCodePoint(0x628, 0x62f, 0x631);
  assert.ok(decisionsProblems({ ...dec(), note: ar }).includes('Arabic letters in the export'));
  assert.equal(hasArabic(ar), true);
  assert.equal(hasArabic('2:5 keep ' + H), false);
});

test('applyDecisions: kept ayat per prophet; undecided hits and unapproved forms are listed as missing', () => {
  const c = [{ id: 1, forms: ['nuh'], formsSha: H2, hits: [{ s: 2, a: 5, form: 'nuh', word: 1 }, { s: 3, a: 1, form: 'nuh', word: 0 }] }];
  const r = applyDecisions(c, dec());
  assert.deepEqual(r.ayat.get(1), [{ s: 2, a: 5 }]);
  assert.deepEqual(r.missing, []);
  const r2 = applyDecisions(c, dec({ forms: [{ id: 1, approved: true, forms: H }], ayat: [{ id: 1, s: 2, a: 5, keep: true }] }));
  assert.deepEqual(r2.missing, ['forms of 1', '1 3:1']);
});

test('project: Mercator into the box; corners and the order north to south', () => {
  const box = { W: 1000, H: 1400, bbox: [25, 12, 49, 41.5] as [number, number, number, number] };
  assert.deepEqual(project(box, 41.5, 25), { x: 0, y: 0 });
  assert.deepEqual(project(box, 12, 49), { x: 100, y: 100 });
  const a = project(box, 31.77, 35.23), b = project(box, 21.42, 39.83);
  assert.ok(a.y < b.y && a.x < b.x);
});

test('prophetTitle: Arabic as in his list; English "(PBUH)" or the sign unchanged (D-671, D-673)', () => {
  const p = { nameAr: 'NameA', nameEn: 'Nuh', honorific: 'HON', en: 'pbuh' as const };
  assert.equal(prophetTitle('ar', p, 'PBUH'), 'NameA HON');
  assert.equal(prophetTitle('en', p, 'PBUH'), 'Nuh (PBUH)');
  assert.equal(prophetTitle('en', { ...p, nameEn: 'Muhammad', honorific: 'SIGN', en: 'sign' }, 'PBUH'), 'Muhammad SIGN');
});

test('atlasCodeIn (AT7): a build without the Atlas has no Atlas folder, class, hook or storage key', () => {
  const d = mkdtempSync(join(tmpdir(), 'rifq-at-'));
  writeFileSync(join(d, 'index.html'), '<p class="home">ok</p>');
  assert.deepEqual(atlasCodeIn(d), { folders: [], hits: [] });
  mkdirSync(join(d, 'atlas'));
  writeFileSync(join(d, 'x.js'), 'localStorage.getItem("rifq.atlasReview")');
  const r = atlasCodeIn(d);
  assert.ok(r.folders.length > 0 && r.hits.length > 0);
});

// D-690 A: its own exemption, done like D-406 A, D-518 A and D-624: the two Atlas keys only, surah 21
// only, strings.ts only. Synthetic surah 1 stands in for 21 (the synthetic record's names).
test('D-690 A: the Atlas exemption covers exactly atlasGroupProphets and atlasProphetsSourceItem for surah 21; nothing else passes', () => {
  assert.deepEqual(ATLAS_NAME_EXEMPTION, { file: 'src/core/strings.ts', keys: ['atlasGroupProphets', 'atlasProphetsSourceItem'], surahs: [21] });
  assert.deepEqual([...NAME_EXEMPTIONS], [SURAH_NAME_EXEMPTION, SOURCE_NAME_EXEMPTION, JUMUAH_NAME_EXEMPTION, ATLAS_NAME_EXEMPTION]);
  // In the real strings file: the lines of the two keys only.
  const text = readFileSync('src/core/strings.ts', 'utf8');
  const lines = [...exemptLines('src/core/strings.ts', text, ATLAS_NAME_EXEMPTION)].map((i) => text.split('\n')[i].trim().split(':')[0]);
  assert.deepEqual(lines.sort(), ['atlasGroupProphets', 'atlasGroupProphets', 'atlasProphetsSourceItem'], 'ar and en of the group title; the ar source item (the en one is double-quoted)');
  const { syn, src } = synthetic('check');
  const n1 = src.list.find((a) => a.sora === 1)!.sora_name_ar, n2 = src.list.find((a) => a.sora === 2)!.sora_name_ar;
  const exs = [{ ...ATLAS_NAME_EXEMPTION, surahs: [1] }];
  const names = (d: string) => layer2(d, syn.recordPath, exs).filter((f) => /surah/.test(f.reason));
  const repo = (name: string, files: Record<string, string>) => { const d = join(process.cwd(), '.synthetic', `check-${process.pid}`, name); mkdirSync(join(d, 'src/core'), { recursive: true }); for (const [f, t] of Object.entries(files)) writeFileSync(join(d, f), t); return d; };
  assert.deepEqual(names(repo('d690-ok', { 'src/core/strings.ts': `const a = {\n  atlasGroupProphets: '${n1}',\n  atlasProphetsSourceItem: 'x ${n1} y',\n};\n` })), [], 'the two keys with their surah');
  assert.ok(names(repo('d690-other-surah', { 'src/core/strings.ts': `const a = {\n  atlasGroupProphets: '${n2}',\n};\n` })).length > 0, 'another surah name in the key still fails');
  assert.ok(names(repo('d690-other-key', { 'src/core/strings.ts': `const a = {\n  atlasGroupPlaces: '${n1}',\n};\n` })).length > 0, 'another key still fails');
  assert.ok(names(repo('d690-other-file', { 'src/core/strings.ts': 'export const s = 1;\n', 'src/core/other.ts': `const a = {\n  atlasGroupProphets: '${n1}',\n};\n` })).length > 0, 'the key in another file is not exempt');
  assert.ok(names(repo('d690-free-text', { 'src/core/strings.ts': `// atlasGroupProphets: '${n1}'\nconst a = {\n  note: 'x ${n1} y',\n};\n` })).length > 0, 'the word outside the key line still fails');
});

// D-707 A (SEC-06): a saved duas audio file must have the size the D-510 check recorded; another size
// is refused and nothing is stored. Made-up URLs and bodies.
test('D-707 A: saveFiles stores a file only when its size equals the recorded size; null keeps the old behaviour', async () => {
  const { saveFiles } = await import('../../src/core/duas-audio-save.ts');
  const mem = () => { const m = new Map<string, Response>(); return { m, match: async (k: string) => m.get(k), put: async (k: string, r: Response) => { m.set(k, r); } }; };
  const body = new Uint8Array(10);
  const f = (async () => new Response(body, { headers: { 'content-type': 'audio/mpeg' } })) as unknown as typeof fetch;
  const base = { fetch: f, online: () => true, cancelled: () => false, progress: () => undefined };
  const ok = mem();
  assert.deepEqual(await saveFiles({ ...base, cache: ok, urls: ['https://a.test/1.mp3'], sizes: [10] }), { ok: true, stored: ['https://a.test/1.mp3'] });
  const r = ok.m.get('https://a.test/1.mp3')!;
  assert.equal(r.headers.get('content-length'), '10');
  assert.equal(r.headers.get('content-type'), 'audio/mpeg');
  assert.equal((await r.arrayBuffer()).byteLength, 10);
  const bad = mem();
  assert.deepEqual(await saveFiles({ ...base, cache: bad, urls: ['https://a.test/1.mp3', 'https://a.test/2.mp3'], sizes: [11, 10] }), { ok: false, error: 'failed', stored: [] });
  assert.equal(bad.m.size, 0, 'nothing stored');
  const none = mem();
  assert.ok((await saveFiles({ ...base, cache: none, urls: ['https://a.test/1.mp3'], sizes: [null] })).ok, 'no recorded size: stored as before');
  assert.ok((await saveFiles({ ...base, cache: mem(), urls: ['https://a.test/1.mp3'] })).ok, 'no sizes given: stored as before');
});

test('D-706 A: orphanChunks follows HTML references, static and dynamic imports and preload lists; the rest are orphans', async () => {
  const { orphanChunks } = await import('../../scripts/orphan-chunks.ts');
  const d = mkdtempSync(join(tmpdir(), 'rifq-orph-'));
  mkdirSync(join(d, '_astro')); mkdirSync(join(d, 'x'));
  writeFileSync(join(d, 'x', 'index.html'), '<script type="module" src="/_astro/page.A.js"></script><astro-island component-url="/_astro/Island.B.js"></astro-island>');
  writeFileSync(join(d, '_astro', 'page.A.js'), 'import{a}from"./dep.C.js";const m=["_astro/lazy.D.js"];import("./dyn.E.js")');
  for (const f of ['Island.B.js', 'dep.C.js', 'lazy.D.js', 'dyn.E.js', 'Dev.F.js']) writeFileSync(join(d, '_astro', f), 'export{}');
  assert.deepEqual(orphanChunks(d), { scripts: 6, reached: 5, orphans: ['_astro/Dev.F.js'] });
});
