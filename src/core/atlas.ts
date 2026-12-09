// RQ-015 (kit v58, D-675): Quran Atlas, phase 1: the places named in the Quran (D-627 to D-629,
// D-642 to D-653) and the prophets named in the Quran (D-655 to D-657, D-660, D-663). Pure functions
// shared by the build scripts, the pages and the tests. No data here: Hamzeh's two lists, the review
// data and the approved lists stay private (D-157, D-434 pattern) and are read from private-data at
// build time. Ayat are handled by reference only; ayah text always comes from the approved file.

export const ATLAS_FORMAT = 'rifq-atlas';

// A run of ayat in one surah (a = b for one ayah). role: 'names' (the ayah names the place or the
// prophet) or 'context' (shown after the naming ayah for context, D-628 A, D-651).
export type Run = { s: number; a: number; b: number };
export type Link = Run & { role: 'names' | 'context' };
export type PlaceKind = 'pin' | 'approx' | 'region' | 'disputed' | 'nopin';
export type ListPlace = { id: number; nameAr: string; links: Run[]; locationAr: string };
export type ListProphet = { id: number; nameAr: string; honorific: string; examples: Run[]; extraNames: string[] };

// ---- Hamzeh's lists (the private markdown files, parsed by program; never edited) ----

// "2:144, 149–150, 191; 5:2" -> runs. A surah applies to the numbers after it until the next "s:".
export function parseRefs(text: string): Run[] {
  const out: Run[] = [];
  for (const part of text.split(';')) {
    let s = 0;
    for (const piece of part.split(',')) {
      const m = /^\s*(?:(\d{1,3}):)?(\d{1,3})(?:\s*[–-]\s*(\d{1,3}))?\s*$/.exec(piece);
      if (!m) { if (piece.trim()) throw new Error(`atlas: reference not understood: ${JSON.stringify(piece.replace(/[^\x20-\x7e]/g, '?'))}`); continue; }
      if (m[1]) s = Number(m[1]);
      if (!s) throw new Error('atlas: a reference has no surah');
      const a = Number(m[2]), b = m[3] ? Number(m[3]) : a;
      if (b < a) throw new Error(`atlas: reversed run ${s}:${a}-${b}`);
      out.push({ s, a, b });
    }
  }
  return out;
}

// The places list: the "Explicit names" section only (D-629 A: the 26 named places now). Each line
// is "name | references | present-day wording", in his order; ids are 1.. in that order.
export function parsePlacesList(md: string): ListPlace[] {
  const start = md.indexOf('\n## Explicit names');
  if (start < 0) throw new Error('atlas: places list has no "Explicit names" section');
  const rest = md.slice(start + 1);
  const end = rest.indexOf('\n## ', 3);
  const block = end < 0 ? rest : rest.slice(0, end);
  const lines = block.split('\n').slice(1).filter((l) => l.includes('|'));
  return lines.map((l, i) => {
    const [name, refs, loc] = l.split('|').map((x) => x.trim());
    if (!name || !refs || loc === undefined) throw new Error(`atlas: places line ${i + 1} has not 3 fields`);
    return { id: i + 1, nameAr: name, links: parseRefs(refs), locationAr: loc };
  });
}

// The prophets list: "n name honorific | references"; a segment "and the name X in s:a" adds the
// name form X (entry 25, D-655) and the reference to the examples. The honorifics are given by the
// private input (as he wrote them); no Arabic is written in this file.
export function parseProphetsList(md: string, honorifics: string[]): ListProphet[] {
  const out: ListProphet[] = [];
  for (const l of md.split('\n')) {
    const m = /^(\d+) (.+) \| (.+)$/.exec(l.trim());
    if (!m) continue;
    const h = honorifics.find((x) => m[2].endsWith(' ' + x));
    if (!h) throw new Error(`atlas: prophets row ${m[1]} has no known honorific`);
    const extraNames: string[] = [];
    const examples: Run[] = [];
    for (const seg of m[3].split(';')) {
      const x = /^\s*and the name (\S+) in (\d{1,3}):(\d{1,3})\s*$/.exec(seg);
      if (x) { extraNames.push(x[1]); examples.push({ s: Number(x[2]), a: Number(x[3]), b: Number(x[3]) }); }
      else examples.push(...parseRefs(seg));
    }
    out.push({ id: Number(m[1]), nameAr: m[2].slice(0, -(h.length + 1)), honorific: h, examples, extraNames });
  }
  out.forEach((p, i) => { if (p.id !== i + 1) throw new Error(`atlas: prophets list ids are not 1..n (row ${i + 1})`); });
  return out;
}

// ---- Places: D-628 A as a recorded table (by place id and reference; private input) ----

export type PlaceTable = {
  decision: string; date: string;
  add: { place: number; s: number; a: number }[]; // naming ayat added (program check)
  context: { place: number; s: number; a: number; b: number }[]; // moved from naming to context
  exclude: { place: number; s: number; a: number }[]; // program hits not taken (recorded only)
};
const expand = (r: Run) => Array.from({ length: r.b - r.a + 1 }, (_, i) => ({ s: r.s, a: r.a + i }));
// Consecutive ayat of one surah back into runs, in Mushaf order (D-633: a run is one card).
export function toRuns(ayat: { s: number; a: number }[]): Run[] {
  const xs = [...ayat].sort((p, q) => p.s - q.s || p.a - q.a).filter((x, i, all) => i === 0 || x.s !== all[i - 1].s || x.a !== all[i - 1].a);
  const out: Run[] = [];
  for (const x of xs) {
    const last = out[out.length - 1];
    if (last && last.s === x.s && last.b + 1 === x.a) last.b = x.a; else out.push({ s: x.s, a: x.a, b: x.a });
  }
  return out;
}
// Runs as written in his list are kept (D-633: "as written"), except where the table moves ayat to
// context or adds ayat; those are merged by toRuns.
export function placeLinks(p: ListPlace, t: PlaceTable): Link[] {
  const ctx = t.context.filter((c) => c.place === p.id);
  const inCtx = (s: number, a: number) => ctx.some((c) => c.s === s && a >= c.a && a <= c.b);
  const added = t.add.filter((x) => x.place === p.id);
  const touched = ctx.length > 0 || added.length > 0;
  const naming: Run[] = touched
    ? toRuns([...p.links.flatMap(expand).filter((x) => !inCtx(x.s, x.a)), ...added.map((x) => ({ s: x.s, a: x.a }))])
    : p.links.map((r) => ({ ...r }));
  const out: Link[] = naming.map((r) => ({ ...r, role: 'names' as const }));
  for (const c of ctx) out.push({ s: c.s, a: c.a, b: c.b, role: 'context' });
  return out;
}
export const ayatCount = (links: Run[]) => links.reduce((n, r) => n + (r.b - r.a + 1), 0);

// ---- Prophets: name forms and the matcher (D-656 A, D-663 A) ----

// A form is one or more words in letters-only spelling (the existing folding, D-027, D-073), matched
// against whole words of the approved file's plain spelling (aya_text_emlaey).
export type Form = string[];
export const formKey = (f: Form) => f.join(' ');
// The builder's proposal (D-663): the name as written, with the particles a word can carry attached in
// front and the accusative ending after; a two-word name whose first word has case forms also with
// those. The particles, endings and variants are the private input's (formRules); every form is shown
// to Hamzeh and approved by him; nothing is added silently. Takes the letters-only words of the name.
export type FormRules = { prefixes: string[]; suffixes: string[]; firstWordVariants: Record<string, string[]>; article: string; articleAfter: Record<string, string> };
export function proposeForms(nameWords: string[], r: FormRules): Form[] {
  if (!nameWords.length) return [];
  const firsts = nameWords.length > 1 && r.firstWordVariants[nameWords[0]] ? r.firstWordVariants[nameWords[0]] : [nameWords[0]];
  const out = new Map<string, Form>();
  for (const f0 of firsts) for (const p of r.prefixes) for (const x of nameWords.length === 1 ? r.suffixes : ['']) {
    // A name that begins with the article takes some particles in their joined form (articleAfter).
    const joined = f0.startsWith(r.article) && r.articleAfter[p] !== undefined;
    const w0 = joined ? r.articleAfter[p] + f0.slice(r.article.length) + x : p + f0 + x;
    const f = [w0, ...nameWords.slice(1)];
    out.set(formKey(f), f);
  }
  return [...out.values()];
}

export type Hit = { s: number; a: number; form: string; word: number };
// Every whole-word match of any form in each ayah, in Mushaf order; word is the index of the form's
// first word in the ayah's letters-only words. One ayah can hold several hits.
export function matchForms(ayat: { s: number; a: number; words: string[] }[], forms: Form[]): Hit[] {
  const out: Hit[] = [];
  for (const ay of ayat) for (let i = 0; i < ay.words.length; i++) for (const f of forms) {
    if (i + f.length > ay.words.length) continue;
    let ok = true;
    for (let j = 0; j < f.length; j++) if (ay.words[i + j] !== f[j]) { ok = false; break; }
    if (ok) out.push({ s: ay.s, a: ay.a, form: formKey(f), word: i });
  }
  return out;
}
// The ayat (by reference) of a set of hits, once each, in Mushaf order.
export const hitAyat = (hits: { s: number; a: number }[]) => toRuns(hits).flatMap(expand);
// AT5: his examples that are not found among the hits (flagged on the review page).
export function examplesNotFound(examples: Run[], hits: { s: number; a: number }[]): Run[] {
  const has = new Set(hits.map((h) => `${h.s}:${h.a}`));
  return examples.filter((r) => expand(r).some((x) => !has.has(`${x.s}:${x.a}`)));
}

// ---- Review decisions (D-665 A): the text-free export of /dev/atlas-check/ ----

export const DECISIONS_FORMAT = 'rifq-atlas-decisions';
export type Decisions = {
  format: typeof DECISIONS_FORMAT; v: 1; date: string; data: string; // data: the candidates fingerprint
  forms: { id: number; approved: boolean; forms: string }[]; // forms: SHA-256 of the forms list shown
  ayat: { id: number; s: number; a: number; keep: boolean }[];
  places: { confirmed: boolean };
};
// Any Arabic-script code point (by number, so this file holds no Arabic).
export const hasArabic = (s: string) => [...s].some((ch) => { const c = ch.codePointAt(0) ?? 0; return (c >= 0x600 && c <= 0x6ff) || (c >= 0x750 && c <= 0x77f) || (c >= 0x8a0 && c <= 0x8ff) || (c >= 0xfb50 && c <= 0xfdff) || (c >= 0xfe70 && c <= 0xfeff); });
// RV2: the export holds ids, references, keep/remove, the forms approval and fingerprints only.
export function decisionsProblems(d: unknown): string[] {
  const p: string[] = [];
  const x = d as Partial<Decisions>;
  if (!x || x.format !== DECISIONS_FORMAT || x.v !== 1) p.push('format');
  if (typeof x?.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x.date)) p.push('date');
  if (typeof x?.data !== 'string' || !/^[0-9a-f]{64}$/.test(x.data)) p.push('data fingerprint');
  if (!Array.isArray(x?.ayat) || x.ayat.some((r) => !Number.isInteger(r.id) || !Number.isInteger(r.s) || !Number.isInteger(r.a) || typeof r.keep !== 'boolean')) p.push('ayat');
  if (!Array.isArray(x?.forms) || x.forms.some((r) => !Number.isInteger(r.id) || typeof r.approved !== 'boolean' || !/^[0-9a-f]{64}$/.test(r.forms))) p.push('forms');
  if (hasArabic(JSON.stringify(d))) p.push('Arabic letters in the export');
  return p;
}
export type Candidate = { id: number; forms: string[]; formsSha: string; hits: Hit[] };
// RV3: candidates x decisions -> the approved ayat per prophet (Mushaf order, D-660). Missing: hits
// with no choice and prophets whose forms are not approved (a release build stops on any).
export function applyDecisions(c: Candidate[], d: Decisions): { ayat: Map<number, { s: number; a: number }[]>; missing: string[] } {
  const missing: string[] = [];
  const choice = new Map(d.ayat.map((r) => [`${r.id}:${r.s}:${r.a}`, r.keep]));
  const ayat = new Map<number, { s: number; a: number }[]>();
  for (const p of c) {
    const f = d.forms.find((x) => x.id === p.id);
    if (!f || !f.approved || f.forms !== p.formsSha) missing.push(`forms of ${p.id}`);
    const keep: { s: number; a: number }[] = [];
    for (const x of hitAyat(p.hits)) {
      const k = choice.get(`${p.id}:${x.s}:${x.a}`);
      if (k === undefined) missing.push(`${p.id} ${x.s}:${x.a}`);
      else if (k) keep.push(x);
    }
    ayat.set(p.id, keep);
  }
  return { ayat, missing };
}

// ---- Map (D-643, D-648): Mercator into the base map's box ----

export type MapBox = { W: number; H: number; bbox: [number, number, number, number] }; // [lonW, latS, lonE, latN]
const merc = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
// The point as a percentage of the map box (x from the west edge, y from the north edge), two places.
export function project(box: MapBox, lat: number, lon: number): { x: number; y: number } {
  const [w, s, e, n] = box.bbox;
  const x = ((lon - w) / (e - w)) * 100;
  const y = ((merc(n) - merc(lat)) / (merc(n) - merc(s))) * 100;
  return { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 };
}

// ---- English display of names (D-671, D-673) ----
// Arabic: the name and honorific exactly as in his list (D-662). English: the approved English name,
// then "(PBUH)", or the honorific sign unchanged after the name; which one is set per prophet in the
// private input (en: 'pbuh' | 'sign').
export function prophetTitle(lang: 'ar' | 'en', p: { nameAr: string; nameEn: string; honorific: string; en: 'pbuh' | 'sign' }, pbuh: string): string {
  if (lang === 'ar') return `${p.nameAr} ${p.honorific}`;
  return p.en === 'sign' ? `${p.nameEn} ${p.honorific}` : `${p.nameEn} (${pbuh})`;
}
