// Kit v58 (RQ-015, the Quran Atlas): the list parsers, the D-628 A table, the name-form matcher, the
// review decisions (text-free export, D-665 A), the map projection and the English titles (D-671,
// D-673). Made-up data only: Latin placeholder words stand for names and ayah words; no Quran text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseRefs, parsePlacesList, parseProphetsList, placeLinks, ayatCount, toRuns, proposeForms, matchForms, hitAyat, examplesNotFound, decisionsProblems, applyDecisions, hasArabic, project, prophetTitle, DECISIONS_FORMAT, type PlaceTable, type Decisions, type FormRules } from '../../src/core/atlas.ts';
import { atlasCodeIn } from '../../scripts/atlas-build.ts';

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
