// Build-time reader for the source file named by the source record. Node only.
// The file is read as bytes. Ayah text is taken as exact byte slices, and the parsed JSON is
// checked against those bytes, so nothing downstream can depend on a changed string.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { SourceRecord } from './source-gate.ts';

// aya_text_emlaey: the plain-spelling text in the same file, used only by the D-085 quote check.
// page (RQ-009 v0.3, D-286): the Madinah Mushaf page of the ayah in the file (D-045 development copy; not yet
// approved, D-192); used only by page mode in development builds.
export type Ayah = { sora: number; aya_no: number; sora_name_ar: string; sora_name_en: string; aya_text: string; aya_text_emlaey?: string; jozz?: number; page?: number };
// packageSha256 (kit v44): SHA-256 of the official package zip the record names (record.package.zip,
// relative to the record), null when the record names one that is missing, undefined when it names none.
export type Loaded = { record: SourceRecord; recordPath: string; filePath: string; sha256: string | null; raw: Buffer | null; packageSha256?: string | null };
export type Source = Loaded & { raw: Buffer; list: Ayah[]; slices: Buffer[] };

export const sha256 = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

export function readRecord(recordPath: string): Loaded {
  const record = JSON.parse(readFileSync(recordPath, 'utf8')) as SourceRecord;
  const filePath = resolve(dirname(recordPath), String(record?.file ?? ''));
  const zip = typeof record?.package?.zip === 'string' ? resolve(dirname(recordPath), record.package.zip) : null;
  const packageSha256 = zip === null ? undefined : existsSync(zip) ? sha256(readFileSync(zip)) : null;
  if (!record?.file || !existsSync(filePath)) return { record, recordPath, filePath, sha256: null, raw: null, packageSha256 };
  const raw = readFileSync(filePath);
  return { record, recordPath, filePath, sha256: sha256(raw), raw, packageSha256 };
}

const KEY = Buffer.from('"aya_text" : "');

// Exact byte slices of every aya_text, taken from the raw file without JSON parsing.
// Valid only when the file has no backslash escapes, which is checked.
export function rawAyahSlices(raw: Buffer): Buffer[] {
  if (raw.includes(0x5c)) throw new Error('source has escapes; raw slicing is not valid');
  const out: Buffer[] = [];
  let i = 0;
  for (;;) {
    const k = raw.indexOf(KEY, i);
    if (k < 0) break;
    const start = k + KEY.length;
    const end = raw.indexOf(0x22, start);
    out.push(raw.subarray(start, end));
    i = end + 1;
  }
  return out;
}

export function loadSource(recordPath: string): Source {
  const l = readRecord(recordPath);
  if (!l.raw) throw new Error('source file missing');
  if (l.sha256 !== l.record.sha256) throw new Error('source SHA-256 does not match the record');
  const { list, slices } = parseChecked(l.raw);
  return { ...l, raw: l.raw, list, slices };
}

// Kit v44 (D-285 A): the D-045 development file that an official record names
// (record.developmentFile, relative to the record), for the development page /dev/text-check/ only.
// Its SHA-256 must be the one in the record. Null when the record names none.
export function loadDevelopmentFile(l: Loaded): { list: Ayah[]; slices: Buffer[]; sha256: string } | null {
  const d = l.record.developmentFile;
  if (!d || typeof d.file !== 'string') return null;
  const p = resolve(dirname(l.recordPath), d.file);
  if (!existsSync(p)) throw new Error('development file named by the record is missing');
  const raw = readFileSync(p);
  const h = sha256(raw);
  if (h !== d.sha256) throw new Error('development file SHA-256 does not match the record');
  return { ...parseChecked(raw), sha256: h };
}

function parseChecked(raw: Buffer): { list: Ayah[]; slices: Buffer[] } {
  const list = JSON.parse(raw.toString('utf8')) as Ayah[];
  const slices = rawAyahSlices(raw);
  if (slices.length !== list.length) throw new Error('slice count mismatch');
  list.forEach((a, n) => {
    if (!Buffer.from(a.aya_text, 'utf8').equals(slices[n])) throw new Error('parse changed bytes at index ' + n);
  });
  // Order check: surah numbers never go down, ayah numbers run 1..n inside each surah.
  let ps = 0, pa = 0;
  for (const a of list) {
    if (a.sora === ps) { if (a.aya_no !== pa + 1) throw new Error(`ayah order break at ${a.sora}:${a.aya_no}`); }
    else { if (a.sora !== ps + 1 || a.aya_no !== 1) throw new Error(`surah order break at ${a.sora}:${a.aya_no}`); }
    ps = a.sora; pa = a.aya_no;
  }
  return { list, slices };
}

export type Surah = { n: number; ar: string; en: string; items: Ayah[] };
// RQ-004 (D-090 D): where each juz starts, from the file: juz N starts at the first record (in
// source order) whose jozz is N. Records without a valid jozz are skipped. Sorted by juz number.
export function juzStarts(list: Ayah[]): { juz: number; s: number; a: number }[] {
  const seen = new Map<number, { juz: number; s: number; a: number }>();
  for (const x of list) {
    const j = x.jozz;
    if (Number.isInteger(j) && (j as number) >= 1 && !seen.has(j as number)) seen.set(j as number, { juz: j as number, s: x.sora, a: x.aya_no });
  }
  return [...seen.values()].sort((p, q) => p.juz - q.juz);
}

export function surahsOf(list: Ayah[]): Surah[] {
  const out: Surah[] = [];
  for (const a of list) {
    let s = out[a.sora - 1];
    if (!s) s = out[a.sora - 1] = { n: a.sora, ar: a.sora_name_ar, en: a.sora_name_en, items: [] };
    s.items.push(a);
  }
  return out;
}
