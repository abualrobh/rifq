// Kit v44, unit level (D-285 A, D-294 B): the official King Fahd Complex text (Hafs v3.0).
//   - the ayah ending U+00A0 U+06DD digits: splitAyahNumber, the byte check's ornament form, bareAyah,
//     the D-081 number cut, and "not a word" for search and highlighting;
//   - search folding of the official encodings (open tanween U+08F0 to U+08F2, yeh + hamza above)
//     like the development file's;
//   - the /dev/text-check/ comparison (core/text-check.ts).
// No Arabic characters and no Quran text in this file: every string is built from code points and
// is made up (letters in arbitrary order, not ayat).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitAyahNumber, AYAH_NO_OPEN, AYAH_MARK_OPEN, AYAH_NO_CLOSE, ayahNoOpen } from '../../src/core/ayah-number.ts';
import { ornamented } from '../../scripts/check-bytes.ts';
import { bareAyah, lettersOnly } from '../../src/core/tafseer-quotes.ts';
import { NOT_WORD, foldPlaceholder } from '../../src/core/fold.ts';
import { foldQuery, foldTerm, makeFolds } from '../../src/core/variants.ts';
import { segment } from '../../src/core/highlight.ts';
import { compareTexts, cpLabel, kindOf } from '../../src/core/text-check.ts';

const cp = (...c: number[]) => String.fromCodePoint(...c);
const NBSP = cp(0xa0), END = cp(0x6dd), SP = ' ';
const BA = 0x628, LAM = 0x644, MEEM = 0x645, NOON = 0x646, YEH = 0x64a, FATHA = 0x64e;
const w1 = cp(BA, FATHA, LAM), w2 = cp(MEEM, NOON, 0x8f0, 0x627); // made-up words
const digits = cp(0x661, 0x662);

test('V44-01: splitAyahNumber keeps the official ending as written (U+00A0, U+06DD, digits) and marks it', () => {
  const t = w1 + SP + w2 + NBSP + END + digits;
  const x = splitAyahNumber(t)!;
  assert.equal(x.head + x.no, t, 'head + no is the stored text exactly');
  assert.equal(x.no, END + digits);
  assert.equal(x.mark, true);
  const d = splitAyahNumber(w1 + NBSP + digits)!;
  assert.deepEqual([d.no, d.mark], [digits, false], 'the development form is unchanged');
  for (const bad of [w1 + NBSP + END, w1 + NBSP + END + END + digits, w1 + SP + END + digits, w1 + NBSP + digits + END, w1 + NBSP + END + cp(0x661, 0x662, 0x663, 0x664, 0x665)]) assert.equal(splitAyahNumber(bad), null);
  assert.equal(ayahNoOpen(true), AYAH_MARK_OPEN);
  assert.equal(ayahNoOpen(false), AYAH_NO_OPEN);
});

test('V44-02: the byte check wraps U+06DD + digits in the ayah-mark element, byte for byte', () => {
  const t = Buffer.from(w1 + NBSP + END + digits, 'utf8');
  const o = Buffer.from(ornamented(t));
  assert.equal(o.toString('utf8'), w1 + NBSP + AYAH_MARK_OPEN + END + digits + AYAH_NO_CLOSE);
  assert.equal(o.toString('utf8').replace(/<[^>]*>/g, ''), t.toString('utf8'), 'text content is the stored text');
  const dv = Buffer.from(w1 + NBSP + digits, 'utf8');
  assert.equal(Buffer.from(ornamented(dv)).toString('utf8'), w1 + NBSP + AYAH_NO_OPEN + digits + AYAH_NO_CLOSE);
  const plain = Buffer.from(w1 + NBSP + END, 'utf8');
  assert.equal(ornamented(plain), plain, 'no number: delivered as stored');
});

test('V44-03: bareAyah cuts either ending; the number with U+06DD is not a word; highlighting keeps the text', () => {
  assert.equal(bareAyah(w1 + SP + w2 + NBSP + END + digits), w1 + SP + w2);
  assert.equal(bareAyah(w1 + SP + w2 + NBSP + digits), w1 + SP + w2);
  assert.equal(bareAyah(w1 + END + digits), w1 + END + digits, 'U+06DD without the no-break space is not the D-068 ending');
  assert.ok(NOT_WORD.test(END + digits) && NOT_WORD.test(digits) && !NOT_WORD.test(END + w1));
  const t = w1 + SP + w2 + NBSP + END + digits;
  const seg = segment(t, [1]);
  assert.equal(seg.map((p) => p.text).join(''), t);
  assert.deepEqual(seg.filter((p) => p.hl).map((p) => p.text), [w2], 'word 2 is the second word; the number is not counted');
  assert.equal(lettersOnly(bareAyah(t)), lettersOnly(bareAyah(w1 + SP + cp(MEEM, NOON, 0x657, 0x627) + NBSP + digits)), 'quote matcher: same letters for both files');
});

test('V44-04: search reads the official open tanween like the development file, in every rule mode', () => {
  const pairs: [number, number][] = [[0x8f0, 0x657], [0x8f1, 0x65e], [0x8f2, 0x656]];
  // 'off' mode keeps every pending rule's code points, old and new alike, so it is not compared.
  for (const mode of ['interim-placeholder', 'draft'] as const) {
    const f = makeFolds(mode);
    for (const [n, o] of pairs) {
      assert.equal(f.term(cp(MEEM, NOON, n)), f.term(cp(MEEM, NOON, o)), `${mode} ${n.toString(16)}`);
      assert.equal(f.query(cp(MEEM, NOON, n)), f.query(cp(MEEM, NOON, o)), `${mode} query ${n.toString(16)}`);
    }
  }
  assert.equal(foldTerm(cp(MEEM, NOON, 0x8f0)), cp(MEEM, NOON), 'interim mode removes them, as the old code points');
  assert.equal(foldPlaceholder(cp(MEEM, 0x8f1, NOON)), cp(MEEM, NOON), 'check-no-quran wider net');
});

test('V44-05: E-01: yeh + hamza above reads as yeh with hamza above, before any mark is removed', () => {
  for (const mode of ['interim-placeholder', 'draft', 'off'] as const) {
    const f = makeFolds(mode);
    assert.equal(f.term(cp(LAM, YEH, 0x654, MEEM)), f.term(cp(LAM, 0x626, MEEM)), mode);
    assert.equal(f.query(cp(LAM, YEH, 0x654, MEEM)), f.query(cp(LAM, 0x626, MEEM)), mode);
  }
  assert.equal(foldQuery(cp(LAM, YEH, 0x654)), cp(LAM, 0x626));
  assert.equal(foldTerm(cp(0x640, 0x654)), '', 'tatweel + hamza above: unchanged (interim mode removes both)');
  // The other official code points in the 38 ayat were already removed like their old ones.
  for (const [a, b] of [[0x65c, 0x6ea], [0x6e3, 0x6dc]]) assert.equal(foldTerm(cp(MEEM, a, NOON)), foldTerm(cp(MEEM, b, NOON)));
});

test('V44-06: /dev/text-check/ classification: identical, open tanween only, other with named code points', () => {
  const A = (s: number, a: number, t: string, page = 1) => ({ sora: s, aya_no: a, aya_text: t, page });
  const off = [
    A(1, 1, w1 + NBSP + END + cp(0x661)),
    A(1, 2, cp(MEEM, NOON, 0x8f0) + NBSP + END + cp(0x662)),
    A(1, 3, cp(MEEM, 0x627) + SP + cp(LAM, YEH) + NBSP + END + cp(0x663), 2),
    A(1, 4, cp(LAM, YEH, 0x654, 0x8f2) + NBSP + END + cp(0x664), 2),
  ];
  const dev = [
    A(1, 1, w1 + NBSP + cp(0x661)),
    A(1, 2, cp(MEEM, NOON, 0x657) + NBSP + cp(0x662)),
    A(1, 3, cp(MEEM, 0x627, LAM, YEH) + NBSP + cp(0x663), 2),
    A(1, 4, cp(LAM, 0x626, 0x656) + NBSP + cp(0x664), 3),
  ];
  const r = compareTexts(off, dev);
  assert.deepEqual([r.ayat, r.identical, r.tanween, r.other.length, r.pages, r.pageDiffs, r.endingsOfficial, r.endingsDevelopment], [4, 1, 1, 2, 2, 1, 4, 4]);
  assert.equal(r.other[0].ref, '1:3');
  assert.equal(r.other[0].kind, 'extra space in the official file');
  assert.equal(r.other[1].kind, 'different code points');
  assert.equal(r.other[1].tanweenDiffs, 1);
  assert.deepEqual(r.other[1].diffs.map((d) => d.name), ['U+0626 ARABIC LETTER YEH WITH HAMZA ABOVE', 'U+064A ARABIC LETTER YEH', 'U+0654 ARABIC HAMZA ABOVE']);
  assert.equal(kindOf([{ cp: 0x640, name: '', official: 0, development: 1 }]), 'extra tatweel in the development file');
  assert.equal(cpLabel(0x8f1), 'U+08F1 ARABIC OPEN DAMMATAN');
  assert.equal(cpLabel(0x10ffff), 'U+10FFFF');
  assert.throws(() => compareTexts(off, dev.slice(1)));
});
