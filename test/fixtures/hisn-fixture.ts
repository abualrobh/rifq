// Made-up Hisn al-Muslim style test data for kit v51 (RQ-014 AC9: fixtures use made-up structures with
// placeholder text). Generated at run time, never committed: no Arabic text is in this file. The
// "Quranic" items are copied by code, word for word, from the Quran list the test passes in (the
// synthetic list in unit tests); every other word is a made-up placeholder from synthetic.ts. The
// output has the layout of the hisnmuslim.com download (husn_ar.json, husn_en.json, api/ar/N.json with
// a BOM, hisn-api.zip with backslash names), a source record, a reviewed mapping and an approval file,
// so the build's checks, the pages and the approval path can be tested. It is test data only.
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { synWord } from './synthetic.ts';
import { anomalies, anomalyKey, classify, convertHisn, quranWords, refText, type QuranAyah } from '../../src/core/duas.ts';
import { bareAyah } from '../../src/core/tafseer-quotes.ts';

const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');
function rng(seed: number) { let x = seed >>> 0; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; }
const BOM = String.fromCodePoint(0xfeff);

// A zip with deflated entries (names as given).
export function makeZip(entries: [string, Buffer][]): Buffer {
  const parts: Buffer[] = [], central: Buffer[] = [];
  let off = 0;
  for (const [name, data] of entries) {
    const n = Buffer.from(name, 'utf8'), comp = deflateRawSync(data);
    const crc = crc32(data);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(n.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(n.length, 28); ch.writeUInt32LE(off, 42);
    parts.push(lh, n, comp); central.push(ch, n);
    off += 30 + n.length + comp.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cd, end]);
}
function crc32(b: Buffer): number {
  let c = ~0;
  for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
  return ~c >>> 0;
}

export type HisnFixture = { dir: string; src: string; record: string; mapping: string; titles: string; approval: string; ids: Record<'Q' | 'Q2' | 'P' | 'M' | 'X' | 'N' | 'N2', number>; refs: Record<string, string> };

// Builds the fixture from a Quran list. The ayat used are found by fixed rules (the first ayat with
// enough words), not chosen by hand.
// unaltered: for a build with RIFQ's real Quran file (e2e), only items that never mix or change Quran
// words: whole ayat (Q), an unchanged run of words (P) and placeholder-only items (N). The M and X
// items (Quran words mixed with placeholders) are made only from the synthetic list (unit tests).
export function makeHisnFixture(dir: string, list: QuranAyah[], unaltered = false): HisnFixture {
  const r = rng(20261201);
  const ph = (n: number) => Array.from({ length: n }, () => synWord(r, 4, 6));
  const words = (a: QuranAyah) => bareAyah(a.aya_text).split(' ');
  // The first ayah with 4 to 8 words whose next ayah is in the same surah (Q and the 2-ayah Q).
  const qi = list.findIndex((a, i) => words(a).length >= 4 && words(a).length <= 8 && list[i + 1]?.sora === a.sora && words(list[i + 1]).length >= 3);
  // The first ayah with 10 or more words, after it (P, M and X use parts of it).
  const li = list.findIndex((a, i) => i > qi + 1 && words(a).length >= 10);
  const q = list[qi], q2 = list[qi + 1], L = list[li];
  const lw = words(L);
  const items: { ar: string; repeat: number }[] = [
    { ar: bareAyah(q.aya_text), repeat: 1 },                                             // 1 Q
    { ar: ph(6).join(' '), repeat: 3 },                                                  // 2 N, repeat 3
    { ar: lw.slice(2, 8).join(' '), repeat: 1 },                                         // 3 P
    { ar: [...ph(3), ...lw.slice(1, 6), ...ph(3)].join(' '), repeat: 1 },                // 4 M
    { ar: [...lw.slice(0, 3), ph(1)[0], ...lw.slice(4, 8)].join(' '), repeat: 1 },       // 5 X
    { ar: `${bareAyah(q.aya_text)} ${bareAyah(q2.aya_text)}`, repeat: 1 },               // 6 Q, two ayat
    { ar: [...ph(4), ...lw.slice(0, 2), ...ph(4)].join(' '), repeat: 1 },                // 7 N (a 2-word run only)
  ];
  if (unaltered) { items[3] = { ar: ph(7).join(' '), repeat: 1 }; items[4] = { ar: ph(5).join(' '), repeat: 10 }; items[6] = { ar: ph(9).join(' '), repeat: 1 }; }
  const chapters = [[1, 2], [3, 4], [5, 6], [7]];
  const titleAr = chapters.map(() => ph(3).join(' '));
  const titleEn = chapters.map((_, i) => `Test chapter ${i + 1}`);
  const src = join(dir, 'download');
  mkdirSync(join(src, 'api', 'ar'), { recursive: true });
  const index = (titles: string[], key: string) => JSON.stringify({ [key]: titles.map((t, i) => ({ ID: i + 1, TITLE: t, AUDIO_URL: 'http://example.invalid/a.mp3', TEXT: `http://example.invalid/api/ar/${i + 1}.json` })) });
  const indexAr = Buffer.from(index(titleAr, ph(1)[0]), 'utf8'), indexEn = Buffer.from(index(titleEn, 'Test'), 'utf8');
  writeFileSync(join(src, 'husn_ar.json'), indexAr);
  writeFileSync(join(src, 'husn_en.json'), indexEn);
  const zipEntries: [string, Buffer][] = [];
  let id = 1;
  chapters.forEach((ids, c) => {
    const body = Buffer.from(BOM + JSON.stringify({ [titleAr[c]]: ids.map((k) => ({ ID: id++, ARABIC_TEXT: items[k - 1].ar, LANGUAGE_ARABIC_TRANSLATED_TEXT: '', TRANSLATED_TEXT: '', REPEAT: items[k - 1].repeat, AUDIO: 'http://example.invalid/i.mp3' })) }), 'utf8');
    writeFileSync(join(src, 'api', 'ar', `${c + 1}.json`), body);
    zipEntries.push([`ar\\${c + 1}.json`, body]);
  });
  const zip = makeZip(zipEntries);
  writeFileSync(join(src, 'hisn-api.zip'), zip);
  const files = { 'husn_ar.json': sha(indexAr), 'husn_en.json': sha(indexEn), 'hisn-api.zip': sha(zip) };
  const data = convertHisn({ indexAr: indexAr.toString('utf8'), indexEn: indexEn.toString('utf8'), chapter: (n) => (n <= chapters.length ? (zipEntries[n - 1][1].toString('utf8')) : null), date: '2026-12-01', sha: files }, { chapters: chapters.length, items: items.length });
  const rec = { format: 'rifq-hisn-record', v: 1, name: 'RIFQ made-up Hisn test data', downloadedBy: 'test', date: '2026-12-01', files, chapters: chapters.length, items: items.length, anomalies: anomalies(data).map(anomalyKey), status: 'test' };
  const record = join(dir, 'record.json');
  writeFileSync(record, JSON.stringify(rec, null, 1));
  const forms = [quranWords(list, 'uthmani'), quranWords(list, 'emlaey')];
  const m = data.items.map((it) => { const x = classify(it.ar, forms); return { id: it.id, cls: x.cls, refs: x.refs.map(refText), confirmed: x.cls === 'Q' || x.cls === 'P', decision: 'ok' as const }; });
  const mapping = join(dir, 'mapping.json');
  writeFileSync(mapping, JSON.stringify({ format: 'rifq-hisn-mapping', v: 1, status: 'approved', items: m }));
  const titles = join(dir, 'title-overrides.json');
  writeFileSync(titles, '[]');
  const approval = join(dir, 'approval.json');
  writeFileSync(approval, '{}');
  return { dir, src, record, mapping, titles, approval, ids: { Q: 1, N: 2, P: 3, M: 4, X: 5, Q2: 6, N2: 7 }, refs: Object.fromEntries(m.map((x) => [String(x.id), x.refs.join(';')])) };
}
