// RQ-014 v1.1 (kit v51): Hisn al-Muslim duas and adhkar from the hisnmuslim.com files (D-444 B).
// Build-time code only. The files stay private (D-434) and are passed to the build like the city
// list (D-405); nothing here holds or prints any item text or title: checks and reports name ids,
// classes, references, word positions and code points in hex only. Item texts and titles are
// copied byte for byte and never changed (D-454 A: a title fix lives in a separate overrides file).
//
// Conversion (RQ-014 "Conversion"): read husn_ar.json, husn_en.json and api/ar/N.json (chapter N by
// its id, never through the TEXT URL), strip one leading UTF-8 BOM, keep only the chapter id, the
// Arabic and English titles, the item ids, and each item's ID, ARABIC_TEXT and REPEAT; run the
// checks; list the anomalies.
//
// Matching (RQ-014 "Matching Quranic items", D-084/D-085 folding, no AI): every run of 3 or more
// consecutive letters-only words of an item that equals consecutive words of RIFQ's approved Quran
// file (aya_text or aya_text_emlaey). Classes:
//   Q  one run covers every word of the item and spans whole ayat of one surah (a to b);
//   P  one run covers every word, within one surah, but not whole ayat;
//   M  runs plus other words (or several runs);
//   X  a Quran-like run with a difference: a run that breaks off where the item and the Quran
//      continue alike after one differing, missing or extra word, or a passage in ornate
//      parentheses (U+FD3F ... U+FD3E) of 3 or more words not covered by runs;
//   N  no run.
// Short common phrases can match by chance: every class is a draft until Hamzeh confirms it
// (D-435 A); the reader pages show nothing on the program's say-so alone (see duasView).
import { bareAyah, lettersOnlyWords } from './tafseer-quotes.ts';

export type HisnItem = { id: number; chapter: number; ar: string; repeat: number };
export type HisnChapter = { id: number; titleAr: string; titleEn: string; items: number[] };
export type HisnData = { format: 'rifq-hisn'; v: 1; source: { date: string; files: Record<string, string> }; chapters: HisnChapter[]; items: HisnItem[] };
export type Anomaly = { kind: string; id: number; detail: string };

export class DuasCheckError extends Error {
  check: string;
  id: number | null;
  constructor(check: string, id: number | null) { super(`duas check failed: ${check}${id === null ? '' : ` (id ${id})`}`); this.check = check; this.id = id; }
}
const fail = (check: string, id: number | null = null): never => { throw new DuasCheckError(check, id); };

export const stripBom = (s: string) => (s.charCodeAt(0) === 0xfeff ? s.slice(1) : s);
const parse = (text: string, check: string, id: number | null = null): unknown => { try { return JSON.parse(stripBom(text)); } catch { return fail(check, id); } };
// The index files and the chapter files hold one top-level key (a word in the file's language, or
// the chapter title) whose value is the list.
function oneKey(o: unknown, check: string, id: number | null = null): [string, unknown[]] {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return fail(check, id);
  const k = Object.keys(o as object);
  if (k.length !== 1) return fail(check, id);
  const v = (o as Record<string, unknown>)[k[0]];
  if (!Array.isArray(v)) return fail(check, id);
  return [k[0], v];
}
type IndexEntry = { ID: unknown; TITLE: unknown };
type FileItem = { ID: unknown; ARABIC_TEXT: unknown; REPEAT: unknown };

// files.chapter(n) returns the text of api/ar/n.json (or null when missing); it is called for
// n = 1 .. chapters only, never for an English file or a URL.
export function convertHisn(files: { indexAr: string; indexEn: string; chapter: (n: number) => string | null; date: string; sha: Record<string, string> }, expect: { chapters: number; items: number }): HisnData {
  const [, idxAr] = oneKey(parse(files.indexAr, 'index-ar-json'), 'index-ar-shape');
  const [, idxEn] = oneKey(parse(files.indexEn, 'index-en-json'), 'index-en-shape');
  const ar = new Map<number, string>(), en = new Map<number, string>();
  for (const [list, into, tag] of [[idxAr, ar, 'ar'], [idxEn, en, 'en']] as const) {
    for (const e of list as IndexEntry[]) {
      const id = e?.ID;
      if (!Number.isInteger(id)) fail(`index-${tag}-id`);
      if (into.has(id as number)) fail(`index-${tag}-duplicate-id`, id as number);
      if (typeof e.TITLE !== 'string') fail(`index-${tag}-title`, id as number);
      into.set(id as number, e.TITLE as string);
    }
  }
  if (ar.size !== expect.chapters) fail('chapter-count');
  for (let n = 1; n <= expect.chapters; n++) {
    if (!ar.has(n)) fail('chapter-ids', n);
    if (!en.has(n)) fail('chapter-ids-en', n);
    if (!(en.get(n) as string).trim()) fail('title-en-empty', n);
  }
  const chapters: HisnChapter[] = [];
  const items: HisnItem[] = [];
  const seen = new Set<number>();
  let next = 1;
  for (let n = 1; n <= expect.chapters; n++) {
    const text = files.chapter(n);
    if (text === null) fail('chapter-file-missing', n);
    const [key, list] = oneKey(parse(text as string, 'chapter-json', n), 'chapter-shape', n);
    if (key !== ar.get(n)) fail('chapter-key-title', n);
    const ids: number[] = [];
    for (const it of list as FileItem[]) {
      const id = it?.ID;
      if (!Number.isInteger(id)) fail('item-id', n);
      if (seen.has(id as number)) fail('item-duplicate-id', id as number);
      if (id !== next) fail('item-order', id as number);
      if (!Number.isInteger(it.REPEAT) || (it.REPEAT as number) < 1) fail('item-repeat', id as number);
      if (typeof it.ARABIC_TEXT !== 'string' || !(it.ARABIC_TEXT as string).length) fail('item-text', id as number);
      seen.add(id as number); next++;
      ids.push(id as number);
      items.push({ id: id as number, chapter: n, ar: it.ARABIC_TEXT as string, repeat: it.REPEAT as number });
    }
    if (!ids.length) fail('chapter-empty', n);
    chapters.push({ id: n, titleAr: ar.get(n) as string, titleEn: en.get(n) as string, items: ids });
  }
  if (items.length !== expect.items) fail('item-count');
  const data: HisnData = { format: 'rifq-hisn', v: 1, source: { date: files.date, files: files.sha }, chapters, items };
  // Every derived value equals its source code point for code point (here, after a JSON round trip,
  // as written to hisn-data.json).
  const back = JSON.parse(JSON.stringify(data)) as HisnData;
  back.items.forEach((x, i) => { if (x.ar !== items[i].ar || x.repeat !== items[i].repeat) fail('derived-equal', x.id); });
  back.chapters.forEach((c, i) => { if (c.titleAr !== chapters[i].titleAr || c.titleEn !== chapters[i].titleEn) fail('derived-equal-title', c.id); });
  return data;
}

// ----- anomalies (listed for Hamzeh, never changed) -----
const hex = (s: string) => [...s].map((c) => (c.codePointAt(0) as number).toString(16).toUpperCase().padStart(4, '0')).join(' ');
// Character classes are built from code point numbers: only src/core/strings.ts may hold
// Arabic-script characters (check-no-quran layer 1).
const cp = (n: number) => String.fromCodePoint(n);
const cls = (r: [number, number][]) => r.map(([a, b]) => `\\u{${a.toString(16)}}-\\u{${b.toString(16)}}`).join('');
const ORN_C = cp(0xfd3e), ORN_O = cp(0xfd3f), TATWEEL = cp(0x640);
const PRES = new RegExp(`[${cls([[0xfb50, 0xfdff], [0xfe70, 0xfeff]])}]`, 'u');
const MARK = /\p{Mn}/u;
const VOWEL = new RegExp(`[${cls([[0x64b, 0x652]])}]`, 'u');
export function anomalies(d: HisnData): Anomaly[] {
  const out: Anomaly[] = [];
  for (const c of d.chapters) {
    const cps = [...c.titleAr];
    const pres = cps.map((ch, i) => (PRES.test(ch) ? i : -1)).filter((i) => i >= 0);
    if (pres.length) out.push({ kind: 'title-presentation-form', id: c.id, detail: pres.map((i) => `${i}:U+${hex(cps[i])}`).join(';') });
    const lead = cps.map((ch, i) => (MARK.test(ch) && (i === 0 || cps[i - 1] === ' ') ? i : -1)).filter((i) => i >= 0);
    if (lead.length) out.push({ kind: 'title-mark-at-word-start', id: c.id, detail: lead.map((i) => `${i}:U+${hex(cps[i])}`).join(';') });
    if (c.titleEn !== c.titleEn.trim()) out.push({ kind: 'title-en-edge-space', id: c.id, detail: '' });
    const odd = [...c.titleEn].filter((ch) => (ch.codePointAt(0) as number) > 0x7e);
    if (odd.length) out.push({ kind: 'title-en-non-ascii', id: c.id, detail: [...new Set(odd)].map((ch) => `U+${hex(ch)}`).join(';') });
  }
  for (const it of d.items) {
    const s = it.ar;
    if (s.includes(ORN_C) || s.includes(ORN_O)) out.push({ kind: 'ornate-parentheses', id: it.id, detail: '' });
    const o = (s.match(/\(/g) ?? []).length, cl = (s.match(/\)/g) ?? []).length;
    if (o !== cl) out.push({ kind: 'unbalanced-round-brackets', id: it.id, detail: `${o}/${cl}` });
    if (/\[|\]/.test(s)) out.push({ kind: 'square-brackets', id: it.id, detail: '' });
    if (/ {2}/.test(s)) out.push({ kind: 'double-space', id: it.id, detail: '' });
    if (s !== s.trim()) out.push({ kind: 'edge-space', id: it.id, detail: '' });
    if (s.includes(TATWEEL)) out.push({ kind: 'tatweel', id: it.id, detail: '' });
    if (!VOWEL.test(s)) out.push({ kind: 'no-vowel-marks', id: it.id, detail: '' });
    const other = [...s].filter((ch) => PRES.test(ch) && ch !== ORN_C && ch !== ORN_O);
    if (other.length) out.push({ kind: 'item-presentation-form', id: it.id, detail: [...new Set(other)].map((ch) => `U+${hex(ch)}`).join(';') });
  }
  return out;
}
export const anomalyKey = (a: Anomaly) => `${a.kind}|${a.id}|${a.detail}`;

// ----- matching -----
// Kit v51.1 (QA v51 FIND-FL): canonical equivalence for matching only. U+0622 (alef with madda above)
// is canonically U+0627 U+0653; the folding removes the combining madda but kept the precomposed
// letter, so equal words failed. Both sides are decomposed here before the letters-only form. The
// hamza seats (U+0623 to U+0626) already match: the folding composes their decomposed forms. Never
// applied to displayed text, which stays as stored.
const MADDA = String.fromCodePoint(0x622), MADDA_DEC = String.fromCodePoint(0x627, 0x653);
export const matchWords = (s: string): string[] => lettersOnlyWords(s.split(MADDA).join(MADDA_DEC));
export type QuranAyah = { sora: number; aya_no: number; aya_text: string; aya_text_emlaey?: string };
type QWord = { w: string; s: number; a: number; k: number; first: boolean; last: boolean };
export type QuranWords = { form: 'uthmani' | 'emlaey'; words: QWord[]; tri: Map<string, number[]> };
export function quranWords(list: QuranAyah[], form: 'uthmani' | 'emlaey'): QuranWords {
  const words: QWord[] = [];
  for (const x of list) {
    const text = form === 'uthmani' ? bareAyah(x.aya_text) : x.aya_text_emlaey;
    if (typeof text !== 'string') continue;
    const ws = matchWords(text);
    ws.forEach((w, i) => words.push({ w, s: x.sora, a: x.aya_no, k: i, first: i === 0, last: i === ws.length - 1 }));
  }
  const tri = new Map<string, number[]>();
  for (let i = 0; i + 2 < words.length; i++) {
    const k = `${words[i].w} ${words[i + 1].w} ${words[i + 2].w}`;
    const l = tri.get(k);
    if (l) l.push(i); else tri.set(k, [i]);
  }
  return { form, words, tri };
}
// k1: the run's first Quran word, by its place in ayah s1:a1 (letters-only words of that form).
export type Run = { from: number; len: number; qlen: number; form: 'uthmani' | 'emlaey'; s1: number; a1: number; k1: number; s2: number; a2: number; whole: boolean };
export type Ref = { s: number; a: number; b: number };
// diff: the first differing item word (its index and code points in hex) and, for a broken run,
// the Quran word there (ayah and place, code points in hex; empty for an ornate passage).
// occurrences (single-run items, Q and P): every place in the Quran where the item's words occur whole
// (QA FIND-FM); shortRun: a P item of 5 words or fewer, or under half of its ayah's words.
export type Match = { cls: 'Q' | 'P' | 'M' | 'X' | 'N'; words: number; runs: Run[]; refs: Ref[]; occurrences?: (Ref & { whole: boolean; form: 'uthmani' | 'emlaey' })[]; shortRun?: { words: number; ayahWords: number } | null; diff: { word: number; item: string; quran: string; s?: number; a?: number; k?: number; form?: 'uthmani' | 'emlaey' } | null };

// A run starts with 3 equal words and goes on while the words are equal. Letters-only means spaces
// do not count (RQ-014 Definitions), so a run also goes on across one word written as two in either
// text (item words x y = Quran word xy, or item word xy = Quran words x y).
function extend(W: string[], i: number, Q: QWord[], p: number): { len: number; qlen: number } {
  let len = 3, qlen = 3;
  for (;;) {
    const w = W[i + len], q = Q[p + qlen];
    if (w === undefined || q === undefined) break;
    if (w === q.w) { len++; qlen++; continue; }
    if (W[i + len + 1] !== undefined && w + W[i + len + 1] === q.w) { len += 2; qlen++; continue; }
    if (Q[p + qlen + 1] !== undefined && w === q.w + Q[p + qlen + 1].w) { len++; qlen += 2; continue; }
    break;
  }
  return { len, qlen };
}
function runsIn(W: string[], q: QuranWords): { runs: (Run & { p: number })[]; covered: number } {
  const runs: (Run & { p: number })[] = [];
  let covered = 0;
  let i = 0;
  while (i + 2 < W.length) {
    let best: { p: number; len: number; qlen: number } | null = null;
    for (const p of q.tri.get(`${W[i]} ${W[i + 1]} ${W[i + 2]}`) ?? []) {
      const r = extend(W, i, q.words, p);
      if (!best || r.len > best.len) best = { p, ...r };
    }
    if (!best) { i++; continue; }
    const a = q.words[best.p], b = q.words[best.p + best.qlen - 1];
    runs.push({ from: i, len: best.len, qlen: best.qlen, form: q.form, s1: a.s, a1: a.a, k1: a.k, s2: b.s, a2: b.a, whole: a.first && b.last, p: best.p });
    covered += best.len;
    i += best.len;
  }
  return { runs, covered };
}
const eq = (W: string[], i: number, Q: QWord[], p: number, n: number) => { for (let k = 0; k < n; k++) if (i + k >= W.length || p + k >= Q.length || p + k < 0 || W[i + k] !== Q[p + k].w) return false; return true; };
const cpHex = (s: string) => hex(s);

// Ornate-parenthesis passages (U+FD3F opens, U+FD3E closes, as printed in Arabic; either order
// accepted), as word index ranges of the item's letters-only words.
function ornateRanges(text: string): [number, number][] {
  const out: [number, number][] = [];
  const re = new RegExp(`[${ORN_C}${ORN_O}]([^${ORN_C}${ORN_O}]*)[${ORN_C}${ORN_O}]`, 'gu');
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const before = matchWords(text.slice(0, m.index)).length;
    const n = matchWords(m[1]).length;
    if (n >= 3) out.push([before, before + n]);
  }
  return out;
}

export function classify(text: string, forms: QuranWords[]): Match {
  const W = matchWords(text);
  let pick = { runs: [] as (Run & { p: number })[], covered: 0, q: forms[0] };
  for (const q of forms) { const r = runsIn(W, q); if (r.covered > pick.covered) pick = { ...r, q }; }
  const { runs, q } = pick;
  // X: a run that breaks off where both continue alike after one differing, missing or extra word.
  let diff: Match['diff'] = null;
  for (const r of runs) {
    const e = r.from + r.len, p = r.p + r.qlen;
    if (e >= W.length || p >= q.words.length) continue;
    if (eq(W, e + 1, q.words, p + 1, 2) || eq(W, e, q.words, p + 1, 2) || eq(W, e + 1, q.words, p, 2)) {
      diff = { word: e, item: cpHex(W[e]), quran: cpHex(q.words[p].w), s: q.words[p].s, a: q.words[p].a, k: q.words[p].k, form: q.form };
      break;
    }
  }
  if (!diff) {
    const cover = new Set<number>();
    for (const r of runs) for (let k = 0; k < r.len; k++) cover.add(r.from + k);
    for (const [a, b] of ornateRanges(text)) {
      for (let k = a; k < b; k++) if (!cover.has(k)) { diff = { word: k, item: cpHex(W[k] ?? ''), quran: '' }; break; }
      if (diff) break;
    }
  }
  const plain = runs.map(({ p: _p, ...r }) => r);
  const refOf = (r: Run): Ref[] => (r.s1 === r.s2 ? [{ s: r.s1, a: r.a1, b: r.a2 }] : [{ s: r.s1, a: r.a1, b: r.a1 }, { s: r.s2, a: r.a2, b: r.a2 }]);
  const refs = plain.flatMap(refOf);
  if (diff) return { cls: 'X', words: W.length, runs: plain, refs, diff };
  if (!plain.length) return { cls: 'N', words: W.length, runs: [], refs: [], diff: null };
  if (plain.length === 1 && plain[0].len === W.length && plain[0].s1 === plain[0].s2) {
    const cls = plain[0].whole ? 'Q' : 'P';
    // Every whole occurrence of the item's words, in either form (FIND-FM).
    const seen = new Set<string>();
    const occurrences: NonNullable<Match['occurrences']> = [];
    for (const qq of forms) for (const p of qq.tri.get(`${W[0]} ${W[1]} ${W[2]}`) ?? []) {
      const r = extend(W, 0, qq.words, p);
      if (r.len !== W.length) continue;
      const a = qq.words[p], b = qq.words[p + r.qlen - 1];
      if (a.s !== b.s) continue;
      const k = `${a.s}:${a.a}-${b.a}`;
      if (seen.has(k)) continue;
      seen.add(k);
      occurrences.push({ s: a.s, a: a.a, b: b.a, whole: a.first && b.last, form: qq.form });
    }
    occurrences.sort((x, y) => x.s - y.s || x.a - y.a);
    const ayahWords = cls === 'P' ? q.words.filter((w) => w.s === plain[0].s1 && w.a >= plain[0].a1 && w.a <= plain[0].a2).length : 0;
    const shortRun = cls === 'P' && (W.length <= 5 || W.length * 2 < ayahWords) ? { words: W.length, ayahWords } : null;
    return { cls, words: W.length, runs: plain, refs: occurrences.map(({ s, a, b }) => ({ s, a, b })), occurrences, shortRun, diff: null };
  }
  return { cls: 'M', words: W.length, runs: plain, refs, diff: null };
}
export const refText = (r: Ref) => (r.a === r.b ? `${r.s}:${r.a}` : `${r.s}:${r.a}-${r.b}`);

// The hub filter's matching-only form (P-11) lives in duas-match.ts (small, for the hub island).
export { titleMatchForm } from './duas-match.ts';

// ----- the dua of the day rule (D-447, D-448): pool[d mod N], d = days from 2026-01-01 to the
// device's local date. Also written into the early inline script (Layout.astro); unit tests check
// both give the same index.
export function dayIndex(y: number, m: number, d: number, n: number): number {
  const days = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(2026, 0, 1)) / 86400000);
  return n > 0 ? ((days % n) + n) % n : -1;
}

// ----- what a page shows (RQ-014 AC17 to AC19, D-433, D-446, D-454) -----
// The mapping entry of an item: the program's class and references, Hamzeh's confirmation and his
// decision from the review sheet (none in the draft mapping).
// Kit v52 (D-468 B): exception 'd157' records Hamzeh's choice to show a held item as printed; the
// build still holds it (D-157) until that exception is decided and built.
// Kit v54 (D-498 to D-502): surahs, an item shown as whole surahs from RIFQ's file (each under its
// surah title, the basmala above each, D-499), recorded by a converter override keyed by its decision
// ID (scripts/duas.ts DECISION_OVERRIDES). before: the last item word of the source text shown above
// the surahs; after: the first item word of the source text shown below them (D-500, D-502). Word
// numbers count matchWords() words from 1.
export type SurahsShow = { decision: string; surahs: number[]; before?: number; after?: number };
export type MapEntry = { id: number; cls: Match['cls']; refs: string[]; confirmed: boolean; decision?: 'ok' | 'leave-out' | 'as-n'; exception?: 'd157'; surahs?: SurahsShow };
export type Shown = 'quran' | 'text' | 'hidden' | 'surahs';
// quran: the ayat from RIFQ's file (confirmed Q or P). text: the source text unchanged in the
// interface font (N; M, with links only to confirmed ayat; X shown as N by decision). hidden: left
// out, an unconfirmed Q or P, or an undecided X (AC18).
export function shownAs(e: MapEntry): Shown {
  if (e.decision === 'leave-out') return 'hidden';
  if (e.surahs) return 'surahs'; // D-498, D-502

  // Kit v52 (D-468 B): "as printed in the book" shows the source text for any class (P and X; Q is
  // never offered it). Before, a P item marked "show as N" stayed hidden.
  if (e.decision === 'as-n') return 'text';
  if (e.cls === 'N' || e.cls === 'M') return 'text';
  if (e.cls === 'X') return 'hidden';
  return e.confirmed ? 'quran' : 'hidden';
}
export function parseRef(r: string): Ref | null {
  const m = /^(\d{1,3}):(\d{1,3})(?:-(\d{1,3}))?$/.exec(r);
  if (!m) return null;
  const s = Number(m[1]), a = Number(m[2]), b = m[3] ? Number(m[3]) : a;
  return b >= a ? { s, a, b } : null;
}
// Title overrides (D-454 A): Hamzeh's typed fix for one chapter title in one language, with its
// decision and date. Without an entry the source title is shown unchanged.
export type TitleOverride = { chapter: number; lang: 'ar' | 'en'; text: string; decision: string; date: string };
export function titleFor(c: HisnChapter, lang: 'ar' | 'en', o: TitleOverride[]): string {
  const x = o.find((t) => t.chapter === c.id && t.lang === lang);
  return x ? x.text : lang === 'ar' ? c.titleAr : c.titleEn;
}

// ----- Kit v54 (D-498 to D-502): the source text around the surahs, cut code point for code point -----
// The words of the item (matchWords) give the cut: the text above the surahs is the source from its
// first character to the first letter of word before+1, without the spaces and ornate brackets
// (U+FD3E, U+FD3F) that end it; the text below is the source from the first character after word
// after-1 that is not a space or an ornate bracket, to the end. Either cut must hold exactly the item's
// words 1..before (or after..last), and the source must start (or end) with it; otherwise the build
// stops (DuasCheckError 'surahs-cut'). Nothing is ever added or changed.
const isOrn = (c: string) => c === ORN_C || c === ORN_O;
function wordStart(ar: string, k: number): number {
  for (let c = 1; c <= ar.length; c++) if (matchWords(ar.slice(0, c)).length >= k) return c - 1;
  return -1;
}
function wordEnd(ar: string, W: string[], k: number): number {
  for (let c = 1; c <= ar.length; c++) { const w = matchWords(ar.slice(0, c)); if (w.length >= k && w[k - 1] === W[k - 1]) { while (c < ar.length && MARK.test(ar[c])) c++; return c; } }
  return -1;
}
export function surahsCuts(id: number, ar: string, sh: SurahsShow): { before: string | null; after: string | null; quranWords: [number, number] } {
  const W = matchWords(ar);
  let before: string | null = null, after: string | null = null;
  if (sh.before) {
    let x = wordStart(ar, sh.before + 1);
    if (x < 0) fail('surahs-cut', id);
    while (x > 0 && (/\s/.test(ar[x - 1]) || isOrn(ar[x - 1]))) x--;
    before = ar.slice(0, x);
    if (!ar.startsWith(before) || JSON.stringify(matchWords(before)) !== JSON.stringify(W.slice(0, sh.before))) fail('surahs-cut', id);
  }
  if (sh.after) {
    let y = wordEnd(ar, W, sh.after - 1);
    if (y < 0) fail('surahs-cut', id);
    while (y < ar.length && (/\s/.test(ar[y]) || isOrn(ar[y]))) y++;
    after = ar.slice(y);
    if (!ar.endsWith(after) || JSON.stringify(matchWords(after)) !== JSON.stringify(W.slice(sh.after - 1))) fail('surahs-cut', id);
  }
  return { before, after, quranWords: [(sh.before ?? 0) + 1, sh.after ? sh.after - 1 : W.length] };
}
// The words between the cuts must be, letters only with spaces removed (the classifier's tolerance),
// for each surah in order: the letters of 1:1 (the basmala) when the item has it there, then each of
// its ayat, in either spelling of RIFQ's file. Returns the problems (refs and word numbers only).
export function surahsMatch(ar: string, sh: SurahsShow, cut: [number, number], list: QuranAyah[]): string[] {
  const W = matchWords(ar).slice(cut[0] - 1, cut[1]);
  const I = W.join('');
  const at = (s: number, a: number) => list.find((y) => y.sora === s && y.aya_no === a);
  const forms = (x: QuranAyah | undefined) => (x ? [lettersOnlyWords(x.aya_text).join(''), lettersOnlyWords(x.aya_text_emlaey ?? '').join('')].filter(Boolean) : []);
  const basm = forms(at(1, 1));
  const errs: string[] = [];
  let p = 0;
  for (const s of sh.surahs) {
    const b = basm.find((f) => I.startsWith(f, p));
    if (b) p += b.length;
    for (let a = 1; at(s, a); a++) {
      const f = forms(at(s, a)).find((x) => I.startsWith(x, p));
      if (!f) { errs.push(`${s}:${a} not at its place`); return errs; }
      p += f.length;
    }
  }
  if (p !== I.length) errs.push('words left over between the cuts');
  return errs;
}
