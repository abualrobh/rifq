// Kit v51 (RQ-014 v1.1) unit tests: the conversion and its checks (AC1 to AC5), the anomaly list,
// the matcher's classes (AC13, AC80), what pages show (AC17 to AC19), the dua of the day rule (AC52)
// and its copy in the early script, the title matching form (P-11), the share text (AC47), the zip
// reader, and the approval rule (AC8). All data is made up (test/fixtures/hisn-fixture.ts, the
// synthetic Quran): no Arabic text and no Quran text in this file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { anomalies, anomalyKey, classify, convertHisn, dayIndex, DuasCheckError, parseRef, quranWords, shownAs, stripBom, titleFor } from '../../src/core/duas.ts';
import { titleMatchForm } from '../../src/core/duas-match.ts';
import { makeSynthetic, synWord } from '../fixtures/synthetic.ts';
import { makeHisnFixture, makeZip } from '../fixtures/hisn-fixture.ts';
import { loadSource } from '../../src/core/source-adapter.ts';
import { loadHisn, zipEntries, type HisnRecord } from '../../scripts/duas.ts';
import { makeDuasView } from '../../scripts/duas-build.ts';
import { shareText } from '../../src/site/client/duas.ts';
import { bareAyah } from '../../src/core/tafseer-quotes.ts';

const dir = join(process.cwd(), '.synthetic', `kit-v51-${process.pid}`);
mkdirSync(dir, { recursive: true });
const syn = makeSynthetic(join(dir, 'quran'));
const list = loadSource(syn.recordPath).list;
const fx = makeHisnFixture(join(dir, 'hisn'), list);
const rec = JSON.parse(readFileSync(fx.record, 'utf8')) as HisnRecord;
const cp = (...n: number[]) => String.fromCodePoint(...n);

// A tiny made-up download in memory, for the failing fixtures (AC5).
function files(over: { chapters?: Record<number, unknown>; indexAr?: unknown; indexEn?: unknown; bom?: boolean } = {}) {
  const t1 = cp(0x628, 0x62a), t2 = cp(0x62b, 0x62c);
  const idx = (a: string, b: string) => JSON.stringify({ k: [{ ID: 1, TITLE: a, TEXT: 'x/2.json' }, { ID: 2, TITLE: b, TEXT: 'x/1.json' }] });
  const ch: Record<number, unknown> = { 1: { [t1]: [{ ID: 1, ARABIC_TEXT: cp(0x62d, 0x64e), REPEAT: 1 }] }, 2: { [t2]: [{ ID: 2, ARABIC_TEXT: cp(0x62e, 0x64f), REPEAT: 3 }, { ID: 3, ARABIC_TEXT: cp(0x62f, 0x650), REPEAT: 1 }] }, ...over.chapters };
  return {
    indexAr: (over.bom ? cp(0xfeff) : '') + JSON.stringify(over.indexAr ?? JSON.parse(idx(t1, t2))),
    indexEn: JSON.stringify(over.indexEn ?? { k: [{ ID: 1, TITLE: 'One' }, { ID: 2, TITLE: 'Two' }] }),
    chapter: (n: number) => (ch[n] === undefined ? null : cp(0xfeff) + JSON.stringify(ch[n])),
    date: '2026-12-01', sha: {},
  };
}
const expectCheck = (f: () => unknown, check: string, id: number | null = null) => assert.throws(f, (e: unknown) => e instanceof DuasCheckError && e.check === check && e.id === id);

test('V51-U01 (AC1 to AC4): conversion reads chapter N by its id, strips the BOM, keeps only id, titles, text and repeat', () => {
  const d = convertHisn(files({ bom: true }), { chapters: 2, items: 3 });
  assert.deepEqual(d.chapters.map((c) => [c.id, c.items]), [[1, [1]], [2, [2, 3]]]);
  // The index TEXT URLs point to the other chapter (the 86 -> 87 case): never used.
  assert.equal(d.items[1].chapter, 2);
  assert.deepEqual(Object.keys(d.items[0]).sort(), ['ar', 'chapter', 'id', 'repeat']);
  assert.deepEqual(Object.keys(d.chapters[0]).sort(), ['id', 'items', 'titleAr', 'titleEn']);
  assert.equal(stripBom(cp(0xfeff) + 'x'), 'x');
  assert.equal(d.items[1].repeat, 3);
});

test('V51-U02 (AC5): every check stops the build with its name and the id only', () => {
  const t2 = cp(0x62b, 0x62c);
  expectCheck(() => convertHisn(files({ chapters: { 2: { [cp(0x630)]: [{ ID: 2, ARABIC_TEXT: 'x', REPEAT: 1 }, { ID: 3, ARABIC_TEXT: 'y', REPEAT: 1 }] } } }), { chapters: 2, items: 3 }), 'chapter-key-title', 2);
  for (const bad of [0, 1.5, '3', null]) expectCheck(() => convertHisn(files({ chapters: { 2: { [t2]: [{ ID: 2, ARABIC_TEXT: 'x', REPEAT: bad }, { ID: 3, ARABIC_TEXT: 'y', REPEAT: 1 }] } } }), { chapters: 2, items: 3 }), 'item-repeat', 2);
  expectCheck(() => convertHisn(files({ chapters: { 2: { [t2]: [{ ID: 2, ARABIC_TEXT: '', REPEAT: 1 }, { ID: 3, ARABIC_TEXT: 'y', REPEAT: 1 }] } } }), { chapters: 2, items: 3 }), 'item-text', 2);
  expectCheck(() => convertHisn(files({ chapters: { 2: { [t2]: [{ ID: 1, ARABIC_TEXT: 'x', REPEAT: 1 }, { ID: 3, ARABIC_TEXT: 'y', REPEAT: 1 }] } } }), { chapters: 2, items: 3 }), 'item-duplicate-id', 1);
  expectCheck(() => convertHisn(files({ chapters: { 2: { [t2]: [{ ID: 3, ARABIC_TEXT: 'x', REPEAT: 1 }, { ID: 4, ARABIC_TEXT: 'y', REPEAT: 1 }] } } }), { chapters: 2, items: 3 }), 'item-order', 3);
  expectCheck(() => convertHisn(files({ chapters: { 2: undefined } }), { chapters: 2, items: 3 }), 'chapter-file-missing', 2);
  expectCheck(() => convertHisn(files({ indexEn: { k: [{ ID: 1, TITLE: 'One' }, { ID: 2, TITLE: '  ' }] } }), { chapters: 2, items: 3 }), 'title-en-empty', 2);
  expectCheck(() => convertHisn(files(), { chapters: 3, items: 3 }), 'chapter-count');
  expectCheck(() => convertHisn(files(), { chapters: 2, items: 4 }), 'item-count');
  // The message names the check and the id, never text.
  try { convertHisn(files({ chapters: { 2: { [t2]: [{ ID: 2, ARABIC_TEXT: '', REPEAT: 1 }] } } }), { chapters: 2, items: 3 }); } catch (e) { assert.equal((e as Error).message, 'duas check failed: item-text (id 2)'); }
});

test('V51-U03 (AC2, AC11): the download is checked against its record and the zip; anomalies are listed by kind, id and code point', () => {
  const d = loadHisn(fx.src, rec);
  assert.equal(d.items.length, 7);
  assert.throws(() => loadHisn(fx.src, { ...rec, files: { ...rec.files, 'husn_ar.json': '0'.repeat(64) } }), /sha256 husn_ar.json/);
  const t = convertHisn(files({ indexAr: { k: [{ ID: 1, TITLE: cp(0xfe97, 0x628) }, { ID: 2, TITLE: cp(0x62b, 0x62c) }] }, chapters: { 1: { [cp(0xfe97, 0x628)]: [{ ID: 1, ARABIC_TEXT: cp(0x62d, 0x20, 0x20, 0x62e, 0x640), REPEAT: 1 }] } } }), { chapters: 2, items: 3 });
  const keys = anomalies(t).map(anomalyKey);
  assert.ok(keys.includes('title-presentation-form|1|0:U+FE97'));
  assert.ok(keys.includes('double-space|1|') && keys.includes('tatweel|1|') && keys.includes('no-vowel-marks|1|'));
  const z = zipEntries(makeZip([['ar\\1.json', Buffer.from('abc')]]));
  assert.equal(z.get('ar\\1.json')?.toString(), 'abc');
});

test('V51-U04 (AC13, AC80): the matcher gives Q, P, M, X and N on made-up items, and no match for a 2-word run', () => {
  const forms = [quranWords(list, 'uthmani'), quranWords(list, 'emlaey')];
  const d = loadHisn(fx.src, rec);
  const cls = Object.fromEntries(d.items.map((it) => [it.id, classify(it.ar, forms).cls]));
  assert.deepEqual(cls, { 1: 'Q', 2: 'N', 3: 'P', 4: 'M', 5: 'X', 6: 'Q', 7: 'N' });
  const q2 = classify(d.items[5].ar, forms);
  assert.equal(q2.refs.length, 1);
  assert.ok(q2.refs[0].b === q2.refs[0].a + 1, 'two consecutive ayat');
  const x = classify(d.items[4].ar, forms);
  assert.equal(x.diff?.word, 3);
  assert.match(x.diff?.item ?? '', /^[0-9A-F]{4}( [0-9A-F]{4})*$/);
  // A word written as two (a space inside it) does not break a run (letters only, spaces ignored).
  const w = bareAyah(list.find((a) => bareAyah(a.aya_text).split(' ').some((z) => [...z].length >= 6) && bareAyah(a.aya_text).split(' ').length >= 5)!.aya_text).split(' ');
  const k = w.findIndex((z) => [...z].length >= 6);
  const split = [...w.slice(0, k), [...w[k]].slice(0, 2).join('') + ' ' + [...w[k]].slice(2).join(''), ...w.slice(k + 1)].join(' ');
  assert.notEqual(classify(split, forms).cls, 'N');
  assert.equal(classify(synWord(() => 0.5) + ' ' + synWord(() => 0.25), forms).cls, 'N');
});

test('V51-U05 (AC17 to AC19, D-433, D-446): what pages show', () => {
  assert.equal(shownAs({ id: 1, cls: 'Q', refs: [], confirmed: false }), 'hidden');
  assert.equal(shownAs({ id: 1, cls: 'P', refs: [], confirmed: true }), 'quran');
  assert.equal(shownAs({ id: 1, cls: 'P', refs: [], confirmed: true, decision: 'leave-out' }), 'hidden');
  assert.equal(shownAs({ id: 1, cls: 'X', refs: [], confirmed: false }), 'hidden');
  assert.equal(shownAs({ id: 1, cls: 'X', refs: [], confirmed: false, decision: 'as-n' }), 'text');
  assert.equal(shownAs({ id: 1, cls: 'M', refs: [], confirmed: false }), 'text');
  assert.equal(shownAs({ id: 1, cls: 'N', refs: [], confirmed: false }), 'text');
  assert.deepEqual(parseRef('2:5-7'), { s: 2, a: 5, b: 7 });
  assert.equal(parseRef('2:7-5'), null);
  const c = { id: 3, titleAr: 'a', titleEn: 'b', items: [] };
  assert.equal(titleFor(c, 'ar', []), 'a');
  assert.equal(titleFor(c, 'ar', [{ chapter: 3, lang: 'ar', text: 'fix', decision: 'D-x', date: '2026-12-01' }]), 'fix');
  assert.equal(titleFor(c, 'en', [{ chapter: 3, lang: 'ar', text: 'fix', decision: 'D-x', date: '2026-12-01' }]), 'b');
});

test('V51-U06 (AC52, D-448 A): the dua of the day index is pool[d mod N] from 2026-01-01, and the early script uses the same rule', () => {
  assert.equal(dayIndex(2026, 1, 1, 7), 0);
  assert.equal(dayIndex(2026, 1, 8, 7), 0);
  assert.equal(dayIndex(2025, 12, 31, 7), 6, 'a date before 2026-01-01: non-negative modulo');
  assert.equal(dayIndex(2026, 3, 1, 1), 0, 'N = 1');
  assert.equal(dayIndex(2026, 3, 29, 5), dayIndex(2026, 3, 30, 5) === 0 ? 4 : dayIndex(2026, 3, 30, 5) - 1, 'consecutive local days (a DST change day in many zones)');
  assert.equal(dayIndex(2026, 3, 1, 0), -1, 'empty pool');
  const layout = readFileSync(new URL('../../src/site/layouts/Layout.astro', import.meta.url), 'utf8');
  // Kit v57 (D-591): the hub's dua of the day has no switch, so the early script always picks it.
  const snip = /\$\{dodN \? `(try\{\{[^`]*)` : ''\}/.exec(layout);
  assert.ok(snip, 'the early script part');
  // Run the script's rule for some dates and pool sizes and compare with dayIndex.
  for (const [y, m, d, n] of [[2026, 1, 1, 3], [2027, 6, 15, 11], [2025, 2, 28, 4], [2026, 12, 31, 1]]) {
    const code = snip![1].split('${dodN}').join(String(n));
    let got = '';
    const fakeDoc = { documentElement: { setAttribute: (_k: string, v: string) => { got = v; } } };
    const RealDate = Date;
    class D extends RealDate { constructor() { super(y, m - 1, d, 12); } }
    new Function('v', 'document', 'Date', code)(undefined, fakeDoc, D);
    assert.equal(got, String(dayIndex(y, m, d, n)), `${y}-${m}-${d} N=${n}`);
  }
  // Kit v57 (D-591, D-589): the switch now belongs to the ayah of the hour; the hub's dua of the day is set anyway.
  let set = false;
  new Function('v', 'document', 'Date', snip![1].split('${dodN}').join('3'))({ dod: false }, { documentElement: { setAttribute: () => { set = true; } } }, Date);
  assert.equal(set, true);
});

test('V51-U07 (P-11, AC47): the title matching form and the share text', () => {
  assert.equal(titleMatchForm(cp(0xfe97, 0x64f, 0x628, 0x640)), cp(0x62a, 0x628));
  assert.equal(titleMatchForm(cp(0xfd3f, 0x628)), cp(0xfd3f, 0x628), 'ornate parentheses kept');
  assert.equal(shareText(['a  b ', 'c', 'd']), 'a  b \nc\nd', 'stored spaces kept (P-10)');
});

test('V51-U08 (AC8, D-440 A): a release build shows the duas only with a matching approval file', () => {
  const out = join(dir, 'view');
  mkdirSync(out, { recursive: true });
  const logs: object[] = [];
  const base = { src: fx.src, record: fx.record, mapping: fx.mapping, titles: fx.titles };
  assert.equal(makeDuasView(base, list, 'release', out, (x) => logs.push(x)), null);
  assert.match(JSON.stringify(logs.at(-1)), /no approval file/);
  const dev = makeDuasView(base, list, 'development', out, () => undefined)!;
  writeFileSync(fx.approval, JSON.stringify({ ...dev.view.fingerprints, decision: 'test' }));
  const rel = makeDuasView({ ...base, approval: fx.approval }, list, 'release', out, () => undefined);
  assert.ok(rel, 'approved: built');
  assert.deepEqual(rel!.view.pool, [1, 3, 6], 'the pool is the shown Q and P items, in id order (D-447 A)');
  writeFileSync(fx.approval, JSON.stringify({ ...dev.view.fingerprints, pool: '0'.repeat(64) }));
  assert.equal(makeDuasView({ ...base, approval: fx.approval }, list, 'release', out, (x) => logs.push(x)), null);
  assert.match(JSON.stringify(logs.at(-1)), /approval hashes differ/);
  // The draft (no mapping): nothing Quranic is shown, X is hidden.
  const draft = makeDuasView({ src: fx.src, record: fx.record }, list, 'development', out, () => undefined)!;
  assert.deepEqual(draft.view.items.map((x) => x.shown), ['hidden', 'text', 'hidden', 'text', 'hidden', 'hidden', 'text']);
  assert.deepEqual(draft.view.pool, []);
});

test('V51-U09 (AC15, AC16, D-435 A, D-454 A): the review sheet has every row and no text; a completed sheet gives the final mapping, pool and title overrides, and their hashes approve a release', async () => {
  const { writeOutputs, fromReview, parseCsv, REVIEW_FILE } = await import('../../scripts/duas.ts');
  const d = loadHisn(fx.src, rec);
  const forms = [quranWords(list, 'uthmani'), quranWords(list, 'emlaey')];
  const m = new Map(d.items.map((it) => [it.id, classify(it.ar, forms)]));
  const out = join(dir, 'review');
  writeOutputs(d, m, anomalies(d), join(out, 'derived'), out);
  assert.equal(REVIEW_FILE, 'hisn-review-v2.csv');
  const sheet = readFileSync(join(out, REVIEW_FILE), 'utf8');
  const rows = parseCsv(sheet);
  assert.equal(rows.filter((r) => r.kind === 'item').length, 7);
  assert.equal(rows.filter((r) => r.kind === 'title').length, 4);
  assert.ok(![...sheet].some((c) => { const n = c.codePointAt(0) as number; return n >= 0x600 && n <= 0x6ff; }), 'no text in the sheet');
  const draft = d.items.map((it) => ({ id: it.id, cls: m.get(it.id)!.cls, refs: m.get(it.id)!.refs.map((r) => (r.a === r.b ? `${r.s}:${r.a}` : `${r.s}:${r.a}-${r.b}`)), confirmed: false }));
  // An incomplete sheet stops.
  assert.throws(() => fromReview(sheet, d, draft, 'D-test'), /no decision \(id 1\)/);
  // Hamzeh's decisions: OK for 1, 3 and 6; leave out 5; show 2, 4, 7 as they are; one title fix.
  const typed = cp(0x62a, 0x633, 0x62a);
  const filled = sheet.split('\n').map((line, i) => {
    if (i === 0 || !line) return line;
    const c = line.split(',');
    if (c[0] === 'item') c[8] = c[1] === '5' ? 'leave out' : 'OK';
    // Columns: 8 decision, 10 English title decision, 11 typed Arabic title, 12 typed English title.
    if (c[0] === 'title') { c[8] = c[1] === '2' ? 'fix' : 'OK'; c[10] = c[1] === '2' ? 'fix' : 'OK'; if (c[1] === '2') { c[11] = typed; c[12] = 'Typed English'; } c[13] = '2026-12-02'; }
    return c.join(',');
  }).join('\n');
  const r = fromReview(filled, d, draft, 'D-test');
  assert.deepEqual(r.pool, [1, 3, 6]);
  assert.equal(r.mapping.items.find((x: { id: number }) => x.id === 5)!.decision, 'leave-out');
  // FIND-FN: an Arabic and an English fix of the same title are both kept.
  assert.deepEqual(r.titles, [{ chapter: 2, lang: 'ar', text: typed, decision: 'D-test', date: '2026-12-02' }, { chapter: 2, lang: 'en', text: 'Typed English', decision: 'D-test', date: '2026-12-02' }]);
  // A fix without its typed text stops.
  assert.throws(() => fromReview(filled.replace(',Typed English,', ',,'), d, draft, 'D-test'), /en title fix without typed title \(id 2\)/);
  const mp = join(out, 'mapping.json'), tt = join(out, 'titles.json');
  writeFileSync(mp, JSON.stringify(r.mapping)); writeFileSync(tt, JSON.stringify(r.titles));
  mkdirSync(join(out, 'v'), { recursive: true });
  const v = makeDuasView({ src: fx.src, record: fx.record, mapping: mp, titles: tt }, list, 'development', join(out, 'v'), () => undefined)!;
  assert.equal(v.view.draft, true, 'no approval file yet');
  assert.equal(v.view.chapters[1].titleAr, typed, 'the recorded override is shown');
  assert.equal(v.view.chapters[1].titleEn, 'Typed English');
  writeFileSync(join(out, 'approval.json'), JSON.stringify(v.view.fingerprints));
  const rel = makeDuasView({ src: fx.src, record: fx.record, mapping: mp, titles: tt, approval: join(out, 'approval.json') }, list, 'release', join(out, 'v'), () => undefined);
  assert.ok(rel && !rel.view.draft);
  assert.deepEqual(rel!.view.pool, [1, 3, 6]);
  assert.equal(rel!.view.items.find((x) => x.id === 5)!.shown, 'hidden');
});

test('V51-U10 (QA v51 FIND-FL, FIND-FM): U+0622 matches U+0627 U+0653 (matching only); every occurrence of a single run is listed and short runs are flagged', () => {
  // A made-up Quran list: placeholder words from code points, one word written with U+0627 U+0653.
  const w = (...n: number[]) => cp(...n);
  const a1 = [w(0x628, 0x627, 0x653, 0x628), w(0x62a, 0x62b), w(0x62c, 0x62d), w(0x62e, 0x62f), w(0x631, 0x632)].join(' ');
  const a2 = [w(0x633, 0x634), w(0x635, 0x636), w(0x637, 0x638), w(0x639, 0x63a), w(0x641, 0x642), w(0x643, 0x644), w(0x645, 0x646), w(0x647, 0x648), w(0x649, 0x64a), w(0x62a, 0x62b), w(0x62c, 0x62d), w(0x62e, 0x62f)].join(' ');
  const qlist = [{ sora: 1, aya_no: 1, aya_text: a1 }, { sora: 2, aya_no: 1, aya_text: a2 }, { sora: 3, aya_no: 1, aya_text: [w(0x641, 0x642), w(0x62a, 0x62b), w(0x62c, 0x62d), w(0x62e, 0x62f), w(0x631, 0x632)].join(' ') }];
  const forms = [quranWords(qlist, 'uthmani')];
  // The item writes that word with the precomposed U+0622: still the whole ayah (Q).
  const item = [w(0x628, 0x622, 0x628), w(0x62a, 0x62b), w(0x62c, 0x62d), w(0x62e, 0x62f), w(0x631, 0x632)].join(' ');
  assert.equal(classify(item, forms).cls, 'Q');
  // Three words that occur in 1:1, 2:1 and 3:1: P, every occurrence listed, a short run flagged.
  const run = [w(0x62a, 0x62b), w(0x62c, 0x62d), w(0x62e, 0x62f)].join(' ');
  const m = classify(run, forms);
  assert.equal(m.cls, 'P');
  assert.deepEqual(m.refs.map((r) => `${r.s}:${r.a}`), ['1:1', '2:1', '3:1']);
  assert.ok(m.shortRun && m.shortRun.words === 3);
});

test('V51-U11 (QA v51 FIND-FK, D-157): the letters scan also reads a page as rendered, so words split by tags are found', async () => {
  const { probesFrom, hitsIn, renderedText } = await import('../../scripts/letters-scan.ts');
  const probes = probesFrom(list);
  const bare = list.map((a) => bareAyah(a.aya_text_emlaey ?? '')).find((x) => x.split(' ').length >= 5)!;
  const html = `<p>${bare.split(' ').map((x) => `<u>${x}</u>`).join(' ')}</p>`;
  assert.equal(hitsIn(html, probes), 0, 'the raw file holds no continuous run');
  assert.ok(hitsIn(renderedText(html), probes) > 0, 'the rendered text does');
  assert.equal(renderedText('<p>a</p><p>b</p>'), ' a  b ', 'block tags become spaces');
});
