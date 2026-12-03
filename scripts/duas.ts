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
import { toHttps, type AudioLink } from '../src/core/duas-audio.ts';
import { anomalies, anomalyKey, classify, convertHisn, stripBom, quranWords, refText, surahsCuts, surahsMatch, type Anomaly, type HisnData, type MapEntry, type Match, type QuranAyah, type SurahsShow } from '../src/core/duas.ts';
import { loadSource } from '../src/core/source-adapter.ts';
import { checkDecisions, sheetDecision, tagsOf, type Decisions, type ReviewItem, type Tag } from '../src/core/duas-review.ts';
import { hitsIn, probesFrom } from './letters-scan.ts';

export type HisnRecord = { files: Record<string, string>; date: string; chapters: number; items: number; anomalies: string[] | null; name: string };
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');

// Kit v54 (D-498, D-502): items decided by Hamzeh in the decision log rather than on the review page,
// keyed by the decision ID. Each is shown as whole surahs from RIFQ's file (SurahsShow), kept out of the
// dua-of-the-day pool (D-501); any choice for it in the decisions file is replaced (no re-export). The
// converter checks each against RIFQ's file (letters only) and cuts its source text before use.
export const DECISION_OVERRIDES: Record<string, { id: number; show: Omit<SurahsShow, 'decision'> }[]> = {
  // D-498 (with D-499, D-500): the last three surahs, then the closing words (item 70: 72-74, item 76: 72-73).
  'D-498': [{ id: 70, show: { surahs: [112, 113, 114], after: 72 } }, { id: 76, show: { surahs: [112, 113, 114], after: 72 } }],
  // D-502: the instruction words 1-7 above, the three surahs, the instruction words 79-98 below.
  'D-502': [{ id: 99, show: { surahs: [112, 113, 114], before: 7, after: 79 } }],
};
export const overriddenIds = () => Object.values(DECISION_OVERRIDES).flat().map((o) => o.id);
export function overrideOf(id: number): SurahsShow | null {
  for (const [decision, list] of Object.entries(DECISION_OVERRIDES)) { const o = list.find((x) => x.id === id); if (o) return { decision, ...o.show }; }
  return null;
}
// Every override checked against the source and RIFQ's file: the cuts and the surah words.
export function checkOverrides(d: HisnData, list: QuranAyah[]): string[] {
  const errs: string[] = [];
  for (const id of overriddenIds()) {
    const it = d.items.find((x) => x.id === id), sh = overrideOf(id)!;
    if (!it) { errs.push(`override ${sh.decision}: id ${id} not in the data`); continue; }
    try { const c = surahsCuts(id, it.ar, sh); for (const e of surahsMatch(it.ar, sh, c.quranWords, list)) errs.push(`override ${sh.decision}: id ${id}: ${e}`); }
    catch { errs.push(`override ${sh.decision}: id ${id}: the text cut does not hold`); }
  }
  return errs;
}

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

// Kit v54 (D-510 A): the audio links only (URLs, no text): AUDIO_URL per chapter from husn_ar.json
// and AUDIO per item from api/ar/N.json, read from the same files loadHisn has just checked against
// the record. A missing or empty value is left out. Ids are the files' own.
export function hisnAudio(src: string): AudioLink[] {
  const one = (o: unknown): unknown[] => { const v = o && typeof o === 'object' ? Object.values(o as Record<string, unknown>) : []; return Array.isArray(v[0]) ? v[0] : []; };
  const read = (f: string) => JSON.parse(stripBom(readFileSync(f, 'utf8')));
  const out: AudioLink[] = [];
  for (const c of one(read(join(src, 'husn_ar.json'))) as { ID?: unknown; AUDIO_URL?: unknown }[]) if (typeof c.AUDIO_URL === 'string' && c.AUDIO_URL.trim()) out.push({ kind: 'chapter', id: Number(c.ID), url: c.AUDIO_URL.trim() });
  for (let n = 1; n <= 500; n++) {
    const f = join(src, 'api', 'ar', `${n}.json`);
    if (!existsSync(f)) continue;
    for (const it of one(read(f)) as { ID?: unknown; AUDIO?: unknown }[]) if (typeof it.AUDIO === 'string' && it.AUDIO.trim()) out.push({ kind: 'item', id: Number(it.ID), url: it.AUDIO.trim() });
  }
  // Kit v55.3 (D-528 A): hisnmuslim.com links over https; the link as written is kept in given.
  return out.map((l) => { const u = toHttps(l.url); return u === l.url ? l : { ...l, url: u, given: l.url }; });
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
    ['id', 'chapter', 'class', 'words', 'candidates', 'occurrences', 'short_run', 'runs', 'diff_word', 'diff_item_hex', 'diff_quran_hex'],
    ...d.items.map((it) => { const x = m.get(it.id) as Match; return [it.id, it.chapter, x.cls, x.words, x.refs.map(refText).join(';'), x.occurrences?.length ?? '', x.shortRun ? `${x.shortRun.words}/${x.shortRun.ayahWords}` : '', x.runs.map((r) => `${r.from}+${r.len}@${r.form}`).join(';'), x.diff?.word ?? '', x.diff?.item ?? '', x.diff?.quran ?? '']; }),
  ]));
  writeFileSync(join(out, 'mapping.json'), JSON.stringify({ format: 'rifq-hisn-mapping', v: 1, status: 'draft', note: 'Program classes, every entry unconfirmed (D-435 A)', items: d.items.map((it) => { const x = m.get(it.id) as Match; return { id: it.id, cls: x.cls, refs: x.refs.map(refText), confirmed: false }; }) }, null, 1));
  writeFileSync(join(out, 'anomalies.json'), JSON.stringify(an.map(anomalyKey), null, 1));
  if (review) {
    mkdirSync(review, { recursive: true });
    // Kit v51.1: sheet v2 (v1 kept). New columns: program_flags (FIND-FM: a short P run, and how many
    // places in the Quran hold the same words) and one typed-title column per language (FIND-FN).
    writeFileSync(join(review, REVIEW_FILE), csv([
      ['kind', 'id', 'chapter', 'class', 'candidates', 'program_flags', 'repeat', 'anomalies', 'hamzeh_decision', 'hamzeh_note', 'hamzeh_en_title', 'hamzeh_typed_title_ar', 'hamzeh_typed_title_en', 'date'],
      ...d.items.map((it) => { const x = m.get(it.id) as Match; const f = [x.shortRun ? `short-run(${x.shortRun.words}/${x.shortRun.ayahWords} words)` : '', (x.occurrences?.length ?? 0) > 1 ? `occurs-${x.occurrences!.length}-times` : ''].filter(Boolean).join(';'); return ['item', it.id, it.chapter, x.cls, x.refs.map(refText).join(';'), f, it.repeat, flags(it.id), '', '', '', '', '', '']; }),
      ...d.chapters.map((c) => ['title', c.id, c.id, '', '', '', '', flags(c.id, true), '', '', '', '', '', '']),
    ]));
  }
}

// AC16 (D-435 A): from Hamzeh's completed review sheet, the final mapping (each item's decision),
// the pool (the Q and P items marked OK, id order, D-447 A) and the title overrides (D-454 A: only
// the titles he marked fix, with the text he typed). Stops on a row without a decision. Prints only
// the SHA-256 values for the approving decision.
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; continue; }
    if (c === '"') q = true; else if (c === ',') { row.push(cell); cell = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...rest] = rows.filter((r) => r.some((x) => x.length));
  return rest.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}
export function fromReview(csvText: string, d: HisnData, draft: MapEntry[], decision: string) {
  const rows = parseCsv(csvText);
  const items: MapEntry[] = [];
  const titles: { chapter: number; lang: 'ar' | 'en'; text: string; decision: string; date: string }[] = [];
  for (const it of d.items) {
    const r = rows.find((x) => x.kind === 'item' && Number(x.id) === it.id);
    const e = draft.find((x) => x.id === it.id);
    if (!r || !e) throw new Error(`duas review: item row missing (id ${it.id})`);
    const v = r.hamzeh_decision.trim().toLowerCase();
    const ref = /^reference is (\d{1,3}:\d{1,3}(?:-\d{1,3})?)$/.exec(v);
    const ov = /^override (d-\d{3,4})$/.exec(v);
    if (v === 'ok' && (e.cls === 'Q' || e.cls === 'P') && e.refs.length > 1) throw new Error(`duas review: several candidates, write "reference is S:A-B" (id ${it.id})`);
    if (ov) {
      const sh = overrideOf(it.id);
      if (!sh || sh.decision.toLowerCase() !== ov[1]) throw new Error(`duas review: override not known for this id (id ${it.id})`);
      const rr = sh.surahs.map((s) => `${s}:1-${s === 112 ? 4 : s === 113 ? 5 : 6}`);
      items.push({ ...e, refs: rr, confirmed: true, decision: 'ok', surahs: sh });
    } else if (v === 'ok') items.push({ ...e, confirmed: true, decision: 'ok' });
    else if (v === 'leave out') items.push({ ...e, confirmed: false, decision: 'leave-out' });
    else if (v === 'show as n') items.push({ ...e, cls: e.cls, confirmed: false, decision: 'as-n' });
    else if (v === 'show as printed, d-157 exception') items.push({ ...e, confirmed: false, decision: 'as-n', exception: 'd157' });
    else if (ref) items.push({ ...e, refs: [ref[1]], confirmed: true, decision: 'ok' });
    else throw new Error(`duas review: no decision (id ${it.id})`);
  }
  for (const c of d.chapters) {
    const r = rows.find((x) => x.kind === 'title' && Number(x.id) === c.id);
    if (!r) throw new Error(`duas review: title row missing (id ${c.id})`);
    const ar = r.hamzeh_decision.trim().toLowerCase(), en = r.hamzeh_en_title.trim().toLowerCase();
    if (ar !== 'ok' && ar !== 'fix') throw new Error(`duas review: no title decision (id ${c.id})`);
    if (en !== 'ok' && en !== 'fix') throw new Error(`duas review: no English title decision (id ${c.id})`);
    // FIND-FN: each language's fix has its own typed column; a fix without its typed text stops.
    for (const [lang, fix, typed] of [['ar', ar, r.hamzeh_typed_title_ar], ['en', en, r.hamzeh_typed_title_en]] as const) {
      if (fix !== 'fix') continue;
      if (!(typed ?? '').trim()) throw new Error(`duas review: ${lang} title fix without typed title (id ${c.id})`);
      titles.push({ chapter: c.id, lang, text: typed, decision, date: r.date });
    }
  }
  // D-501: items shown as surahs are not in the pool.
  const pool = items.filter((e) => (e.cls === 'Q' || e.cls === 'P') && e.confirmed && e.decision === 'ok' && !e.surahs).map((e) => e.id);
  return { mapping: { format: 'rifq-hisn-mapping', v: 1, status: 'reviewed', decision, items }, pool, titles };
}

// Kit v52 (D-468 B): the decisions file exported by /dev/duas-check/ as a filled review sheet (the
// same columns), for fromReview. Stops, with every problem and its ids, unless every item is decided
// with a choice allowed for its class (held items: as printed with a D-157 exception, or remove) and
// a valid reference where one is needed. Titles: OK unless Hamzeh typed a fix.
export function decisionsToSheet(json: string, d: HisnData, draft: MapEntry[], held: number[], split = false): { sheet: string; tags: Map<number, Tag> } {
  let x: unknown;
  try { x = JSON.parse(json); } catch { throw new Error('duas decisions: not JSON'); }
  const ri: ReviewItem[] = draft.map((e) => ({ id: e.id, cls: e.cls, refs: e.refs, held: held.includes(e.id) }));
  const errs = checkDecisions(x, ri, d.chapters.map((c) => c.id), createHash('sha256').update(JSON.stringify(d)).digest('hex'), { overridden: overriddenIds(), split });
  if (errs.length) throw new Error(`duas decisions: ${errs.join('; ')}`);
  const dc = x as Decisions;
  const date = dc.created.slice(0, 10);
  const rows: (string | number)[][] = [['kind', 'id', 'chapter', 'class', 'candidates', 'program_flags', 'repeat', 'anomalies', 'hamzeh_decision', 'hamzeh_note', 'hamzeh_en_title', 'hamzeh_typed_title_ar', 'hamzeh_typed_title_en', 'date']];
  for (const it of d.items) {
    const r = ri.find((y) => y.id === it.id)!, e = dc.items.find((y) => y.id === it.id);
    const sh = overrideOf(it.id);
    rows.push(['item', it.id, it.chapter, r.cls, r.refs.join(';'), '', it.repeat, '', sh ? `override ${sh.decision}` : sheetDecision(r, e!), e?.note ?? '', '', '', '', date]);
  }
  for (const c of d.chapters) {
    const fa = dc.titles.find((t) => t.chapter === c.id && t.lang === 'ar'), fe = dc.titles.find((t) => t.chapter === c.id && t.lang === 'en');
    rows.push(['title', c.id, c.id, '', '', '', '', '', fa ? 'fix' : 'ok', '', fe ? 'fix' : 'ok', fa?.text ?? '', fe?.text ?? '', date]);
  }
  return { sheet: csv(rows), tags: tagsOf(dc) };
}

export const REVIEW_FILE = 'hisn-review-v2.csv';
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
  const fr = arg('--from-review'), fd = arg('--from-decisions');
  if (fr || fd) {
    const draft: MapEntry[] = d.items.map((it) => { const x = m.get(it.id) as Match; return { id: it.id, cls: x.cls, refs: x.refs.map(refText), confirmed: false }; });
    let sheet: string;
    if (fd) {
      // Kit v52 (D-468 B): the page's decisions file, through the review sheet; the sheet is kept beside
      // the outputs. Held items: the D-157 check of scripts/duas-build.ts, on the same Quran file.
      const probes = probesFrom(loadSource(quran).list);
      const held = d.items.filter((it) => hitsIn(it.ar, probes) > 0).map((it) => it.id);
      const split = process.argv.includes('--split');
      const ds = decisionsToSheet(readFileSync(fd, 'utf8'), d, draft, held, split);
      sheet = ds.sheet;
      mkdirSync(out, { recursive: true });
      writeFileSync(join(out, 'hisn-review-from-decisions.csv'), sheet);
      // D-492: the tags file (chapter ids and tags only) only when building the split: every chapter tagged.
      if (split) writeFileSync(join(out, 'chapter-tags.json'), JSON.stringify(d.chapters.map((c) => ({ chapter: c.id, tag: ds.tags.get(c.id) }))));
    } else sheet = readFileSync(fr!, 'utf8');
    const oe = checkOverrides(d, loadSource(quran).list);
    if (oe.length) { console.error(JSON.stringify({ overrides: oe })); process.exit(1); }
    const r = fromReview(sheet, d, draft, arg('--decision') ?? '');
    const mp = JSON.stringify(r.mapping), pl = JSON.stringify(r.pool), tt = JSON.stringify(r.titles);
    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, 'mapping.json'), mp); writeFileSync(join(out, 'pool.json'), pl); writeFileSync(join(out, 'title-overrides.json'), tt);
    console.log(JSON.stringify({ reviewed: true, pool: r.pool.length, titleFixes: r.titles.length, sha256: { data: createHash('sha256').update(JSON.stringify(d)).digest('hex'), mapping: createHash('sha256').update(mp).digest('hex'), pool: createHash('sha256').update(pl).digest('hex'), titles: createHash('sha256').update(tt).digest('hex'), sheet: createHash('sha256').update(sheet).digest('hex') }, overrides: overriddenIds() }));
    process.exit(0);
  }
  writeOutputs(d, m, an, out, arg('--review') ?? null);
  const c = counts(m);
  const byKind: Record<string, number> = {};
  for (const a of an) byKind[a.kind] = (byKind[a.kind] ?? 0) + 1;
  console.log(JSON.stringify({ chapters: d.chapters.length, items: d.items.length, classes: Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v.length])), ids: c, anomalies: byKind, anomaliesEqualRecord: same }));
}
