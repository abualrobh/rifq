// Kit v52: Home's duas card (D-466 A) and the Saved duas line's separator (V51-H1), in the source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

test('V52-U01 (D-466 A): the Home duas card follows the duas flag, reuses duasHubTitle, sits after the journey card and before the Daily link, and has a kept room', () => {
  const s = src('src/site/islands/HomeJourney.tsx');
  assert.match(s, /const DUAS = typeof __RIFQ_DUAS__ !== 'undefined' && __RIFQ_DUAS__;/);
  // Kit v54 (D-492, D-497): the card is DuasCards: one card (duasHubTitle, duas icon) until the tags exist.
  assert.match(s, /const duasCard = DUAS \? <DuasCards lang=\{lang\} \/> : null;/);
  assert.match(s, /if \(!SPLIT\) return card\(duasPath\(lang\), '', 'duas', 'duasHubTitle'\);/);
  assert.match(s, /data-jn-card=\{kind\}>\{body\}<\/a><\/p>\s*\{duasCard\}\s*\{daily\}/);
  assert.match(s, /\{prayer\}\{duasCard\}\{daily\}/);
  assert.match(s, /\{DUAS && <DuasCards lang=\{lang\} reserve \/>\}\s*<p className="pry-daily">/);
  const css = src('src/site/styles/global.css');
  const a = css.indexOf('/* @duas:start'), b = css.indexOf('/* @duas:end */'), c = css.indexOf('.jn-reserve-home .du-hcard a');
  assert.ok(a >= 0 && a < c && c < b, 'the reserve rule is inside the duas markers');
});

test('V52-U02 (V51-H1): the Saved duas line is one inline box with space, middle dot, space', () => {
  const s = src('src/site/islands/SavedDuas.tsx');
  assert.match(s, /const SEP = ' \\u00b7 ';/);
  assert.match(s, /<span data-du-saved-line><span lang=\{lang === 'ar' \? 'ar' : 'en'\}>\{x\[1\]\}<\/span>\{SEP\}<bdi dir="ltr">/);
  assert.doesNotMatch(s, /<\/span> · <bdi/);
});

// ----- D-468 B: the review page's decisions file and its converter (made-up data only) -----
import { createHash } from 'node:crypto';
import { mkdirSync as mk } from 'node:fs';
import { join } from 'node:path';
import { makeSynthetic } from '../fixtures/synthetic.ts';
import { makeHisnFixture } from '../fixtures/hisn-fixture.ts';
import { loadSource } from '../../src/core/source-adapter.ts';
import { classify, quranWords, refText, shownAs } from '../../src/core/duas.ts';
import { checkDecisions, choicesFor, DECISIONS_FORMAT, type Decisions } from '../../src/core/duas-review.ts';
import { loadHisn, decisionsToSheet, fromReview, type HisnRecord } from '../../scripts/duas.ts';

const dir = join(process.cwd(), '.synthetic', `kit-v52-${process.pid}`);
mk(dir, { recursive: true });
const list = loadSource(makeSynthetic(join(dir, 'quran')).recordPath).list;
const fx = makeHisnFixture(join(dir, 'hisn'), list);
const d = loadHisn(fx.src, JSON.parse(readFileSync(fx.record, 'utf8')) as HisnRecord);
const forms = [quranWords(list, 'uthmani'), quranWords(list, 'emlaey')];
const draft = d.items.map((it) => { const x = classify(it.ar, forms); return { id: it.id, cls: x.cls, refs: x.refs.map(refText), confirmed: false }; });
const sha = createHash('sha256').update(JSON.stringify(d)).digest('hex');
const HELD = [7]; // made up: item 7 (an N item) treated as held under D-157 for this test
const ri = draft.map((e) => ({ id: e.id, cls: e.cls, refs: e.refs, held: HELD.includes(e.id) }));
const chapters = d.chapters.map((c) => c.id);
const cp = (...n: number[]) => String.fromCodePoint(...n);
// The fixture's classes: 1 Q, 2 N, 3 P, 4 M, 5 X, 6 Q (two ayat), 7 N.
function decisions(over: Partial<Decisions> = {}): Decisions {
  return {
    format: DECISIONS_FORMAT, v: 1, commit: 'abc1234', data: sha, created: '2026-12-02T10:00:00.000Z',
    items: [
      { id: 1, choice: 'ok' }, { id: 2, choice: 'ok', note: 'checked' }, { id: 3, choice: 'whole', ref: draft[2].refs[0] },
      { id: 4, choice: 'remove' }, { id: 5, choice: 'printed' }, { id: 6, choice: 'ok' }, { id: 7, choice: 'printed-d157' },
    ],
    titles: [{ chapter: 2, lang: 'ar', text: cp(0x62a, 0x633, 0x62a) }, { chapter: 2, lang: 'en', text: 'Typed English' }],
    ...over,
  };
}

test('V52-U03 (D-468 B): the fixture has the classes the choices are tested on', () => {
  assert.deepEqual(draft.map((e) => e.cls), ['Q', 'N', 'P', 'M', 'X', 'Q', 'N']);
  assert.deepEqual(choicesFor('N', false), ['ok', 'remove']);
  assert.deepEqual(choicesFor('M', false), ['ok', 'remove']);
  assert.deepEqual(choicesFor('Q', false), ['ok', 'remove']);
  assert.deepEqual(choicesFor('P', false), ['whole', 'printed', 'remove']);
  assert.deepEqual(choicesFor('X', false), ['printed', 'remove']);
  assert.deepEqual(choicesFor('M', true), ['printed-d157', 'remove']);
});

test('V52-U04 (D-468 B): checkDecisions accepts a complete file and names every problem by ids', () => {
  assert.deepEqual(checkDecisions(decisions(), ri, chapters, sha), []);
  const e = (o: Partial<Decisions>) => checkDecisions(decisions(o), ri, chapters, sha).join(' | ');
  const items = decisions().items;
  assert.match(e({ items: items.filter((x) => x.id !== 4 && x.id !== 6) }), /undecided: 4, 6/);
  assert.match(e({ items: items.map((x) => (x.id === 5 ? { ...x, choice: 'ok' as const } : x)) }), /choice not allowed for the class: 5/);
  assert.match(e({ items: items.map((x) => (x.id === 7 ? { ...x, choice: 'ok' as const } : x)) }), /choice not allowed for the class: 7/);
  assert.match(e({ items: items.map((x) => (x.id === 2 ? { ...x, choice: 'printed-d157' as const } : x)) }), /choice not allowed for the class: 2/);
  assert.match(e({ items: items.map((x) => (x.id === 3 ? { ...x, ref: '9:9' } : x)) }), /reference not a candidate: 3/);
  assert.match(e({ items: [...items, { id: 2, choice: 'remove' }] }), /twice: 2/);
  assert.match(e({ items: [...items, { id: 999, choice: 'remove' }] }), /unknown id: 999/);
  assert.match(e({ titles: [{ chapter: 2, lang: 'en', text: ' ' }] }), /title fix not valid .*: 2/);
  assert.match(e({ data: 'f'.repeat(64) }), /data SHA-256 differs/);
  assert.deepEqual(checkDecisions({ format: 'x' }, ri, chapters, sha), ['not a decisions file (format, v)']);
  // Several candidates and no reference chosen (made-up candidates for item 3).
  const ri2 = ri.map((x) => (x.id === 3 ? { ...x, refs: ['1:1', '2:2'] } : x));
  assert.match(checkDecisions(decisions({ items: items.map((x) => (x.id === 3 ? { id: 3, choice: 'whole' as const } : x)) }), ri2, chapters, sha).join(' '), /reference missing \(several candidates\): 3/);
});

test('V52-U05 (D-468 B): --from-decisions: the file becomes the review sheet, then the mapping, pool and title overrides', () => {
  const sheet = decisionsToSheet(JSON.stringify(decisions()), d, draft, HELD).sheet;
  // Ids, choices, references, notes and typed titles only: no item text in the sheet.
  for (const it of d.items) assert.ok(!sheet.includes(it.ar));
  const r = fromReview(sheet, d, draft, 'D-test');
  const m = (id: number) => r.mapping.items.find((x: { id: number }) => x.id === id)!;
  assert.deepEqual(r.pool, [1, 3, 6], 'the confirmed Q items and the whole-ayah P item');
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map((id) => shownAs(m(id))), ['quran', 'text', 'quran', 'hidden', 'text', 'quran', 'text']);
  assert.equal(m(7).exception, 'd157', 'held: as printed with a D-157 exception (the build still holds it)');
  assert.equal(m(4).decision, 'leave-out');
  assert.deepEqual(r.titles.map((x: { chapter: number; lang: string; date: string }) => [x.chapter, x.lang, x.date]), [[2, 'ar', '2026-12-02'], [2, 'en', '2026-12-02']]);
  // P as printed: shown as its text (before kit v52 a P item "show as N" stayed hidden).
  const r2 = fromReview(decisionsToSheet(JSON.stringify(decisions({ items: decisions().items.map((x) => (x.id === 3 ? { id: 3, choice: 'printed' as const } : x)) })), d, draft, HELD).sheet, d, draft, 'D-test');
  assert.equal(shownAs(r2.mapping.items.find((x: { id: number }) => x.id === 3)!), 'text');
  assert.deepEqual(r2.pool, [1, 6]);
  // A problem stops with its ids.
  assert.throws(() => decisionsToSheet(JSON.stringify(decisions({ items: decisions().items.slice(1) })), d, draft, HELD), /duas decisions: undecided: 1/);
  assert.throws(() => decisionsToSheet('{', d, draft, HELD), /not JSON/);
});
