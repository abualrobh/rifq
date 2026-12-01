// RQ-014 v1.1 (kit v51): the duas data script. Reads the private hisnmuslim.com download (D-434),
// checks it against its source record, converts it, classifies every item against RIFQ's approved
// Quran file, and writes the private derived files and the review sheet. Prints counts only: no
// item text, title or Quran text is ever printed (reports carry ids, classes, references, word
// positions and code points in hex).
//   node scripts/duas.ts --src <download dir> --record <source-record-hisn.json> --quran <source-record.json>
//     --out <derived dir> [--review <review dir>] [--record-anomalies]
// Also used by scripts/build.ts (loadDuas) for the --duas option.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { anomalies, anomalyKey, classify, convertHisn, quranWords, refText, type Anomaly, type HisnData, type Match } from '../src/core/duas.ts';
import { loadSource } from '../src/core/source-adapter.ts';

export type HisnRecord = { files: Record<string, string>; date: string; chapters: number; items: number; anomalies: string[] | null; name: string };
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');

// The entries of a zip file by name (stored or deflated), read from its central directory.
export function zipEntries(buf: Buffer): Map<string, Buffer> {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('duas check failed: zip-eocd');
  const n = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const out = new Map<string, Buffer>();
  for (let k = 0; k < n; k++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('duas check failed: zip-central');
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nlen).toString('utf8');
    const lnlen = buf.readUInt16LE(off + 26), lxlen = buf.readUInt16LE(off + 28);
    const data = buf.subarray(off + 30 + lnlen + lxlen, off + 30 + lnlen + lxlen + csize);
    out.set(name, method === 0 ? Buffer.from(data) : method === 8 ? inflateRawSync(data) : Buffer.alloc(0));
    p += 46 + nlen + xlen + clen;
  }
  return out;
}

// AC1 to AC3: only husn_ar.json, husn_en.json, hisn-api.zip (to check against) and api/ar/1..N.json.
export function loadHisn(src: string, rec: HisnRecord): HisnData {
  const read = (f: string) => readFileSync(join(src, f));
  const shaOf: Record<string, string> = {};
  for (const f of ['husn_ar.json', 'husn_en.json', 'hisn-api.zip']) {
    const got = sha(read(f));
    if (got !== rec.files[f]) throw new Error(`duas check failed: sha256 ${f}`);
    shaOf[f] = got;
  }
  const zip = zipEntries(read('hisn-api.zip'));
  const chapter = (n: number) => {
    const f = join(src, 'api', 'ar', `${n}.json`);
    if (!existsSync(f)) return null;
    const b = readFileSync(f);
    const z = zip.get(`ar\\${n}.json`) ?? zip.get(`ar/${n}.json`);
    if (!z || !z.equals(b)) throw new Error(`duas check failed: chapter-file-equals-zip (id ${n})`);
    return b.toString('utf8');
  };
  return convertHisn({ indexAr: read('husn_ar.json').toString('utf8'), indexEn: read('husn_en.json').toString('utf8'), chapter, date: rec.date, sha: shaOf }, { chapters: rec.chapters, items: rec.items });
}

export function classifyAll(d: HisnData, quranRecord: string): Map<number, Match> {
  const src = loadSource(quranRecord);
  const forms = [quranWords(src.list, 'uthmani'), quranWords(src.list, 'emlaey')];
  return new Map(d.items.map((it) => [it.id, classify(it.ar, forms)]));
}

const csv = (rows: (string | number)[][]) => rows.map((r) => r.map((v) => { const s = String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\n') + '\n';

export function writeOutputs(d: HisnData, m: Map<number, Match>, an: Anomaly[], out: string, review: string | null) {
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'hisn-data.json'), JSON.stringify(d));
  const flags = (id: number, title = false) => an.filter((a) => a.id === id && a.kind.startsWith('title') === title).map((a) => (a.detail ? `${a.kind}(${a.detail})` : a.kind)).join(';');
  writeFileSync(join(out, 'match-report.csv'), csv([
    ['id', 'chapter', 'class', 'words', 'candidates', 'runs', 'diff_word', 'diff_item_hex', 'diff_quran_hex'],
    ...d.items.map((it) => { const x = m.get(it.id) as Match; return [it.id, it.chapter, x.cls, x.words, x.refs.map(refText).join(';'), x.runs.map((r) => `${r.from}+${r.len}@${r.form}`).join(';'), x.diff?.word ?? '', x.diff?.item ?? '', x.diff?.quran ?? '']; }),
  ]));
  writeFileSync(join(out, 'mapping.json'), JSON.stringify({ format: 'rifq-hisn-mapping', v: 1, status: 'draft', note: 'Program classes, every entry unconfirmed (D-435 A)', items: d.items.map((it) => { const x = m.get(it.id) as Match; return { id: it.id, cls: x.cls, refs: x.refs.map(refText), confirmed: false }; }) }, null, 1));
  writeFileSync(join(out, 'anomalies.json'), JSON.stringify(an.map(anomalyKey), null, 1));
  if (review) {
    mkdirSync(review, { recursive: true });
    writeFileSync(join(review, 'hisn-review-v1.csv'), csv([
      ['kind', 'id', 'chapter', 'class', 'candidates', 'repeat', 'anomalies', 'hamzeh_decision', 'hamzeh_note', 'hamzeh_en_title', 'hamzeh_typed_title', 'date'],
      ...d.items.map((it) => { const x = m.get(it.id) as Match; return ['item', it.id, it.chapter, x.cls, x.refs.map(refText).join(';'), it.repeat, flags(it.id), '', '', '', '', '']; }),
      ...d.chapters.map((c) => ['title', c.id, c.id, '', '', '', flags(c.id, true), '', '', '', '', '']),
    ]));
  }
}

export function counts(m: Map<number, Match>) {
  const c: Record<string, number[]> = { Q: [], P: [], M: [], X: [], N: [] };
  for (const [id, x] of m) c[x.cls].push(id);
  return c;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
  const src = arg('--src'), recPath = arg('--record'), quran = arg('--quran'), out = arg('--out');
  if (!src || !recPath || !quran || !out) { console.error('usage: --src --record --quran --out [--review] [--record-anomalies]'); process.exit(2); }
  const rec = JSON.parse(readFileSync(recPath, 'utf8')) as HisnRecord;
  const d = loadHisn(src, rec);
  const an = anomalies(d);
  const keys = an.map(anomalyKey);
  if (process.argv.includes('--record-anomalies')) { writeFileSync(recPath, JSON.stringify({ ...rec, anomalies: keys }, null, 2) + '\n'); }
  const same = rec.anomalies ? JSON.stringify([...rec.anomalies].sort()) === JSON.stringify([...keys].sort()) : null;
  const m = classifyAll(d, quran);
  writeOutputs(d, m, an, out, arg('--review') ?? null);
  const c = counts(m);
  const byKind: Record<string, number> = {};
  for (const a of an) byKind[a.kind] = (byKind[a.kind] ?? 0) + 1;
  console.log(JSON.stringify({ chapters: d.chapters.length, items: d.items.length, classes: Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v.length])), ids: c, anomalies: byKind, anomaliesEqualRecord: same }));
}
