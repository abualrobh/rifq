// RQ-015 (kit v58, D-675): the Quran Atlas parts of the build (scripts/build.ts --atlas <config>), and
// a command line for the private derived files and the fingerprints Hamzeh approves:
//
//   node scripts/atlas-build.ts --config <atlas-config.json> --out <dir> [--decisions <file>]
//
// - makeAtlas: reads the private config (Hamzeh's two lists, checked by SHA-256 against the config;
//   the D-628 A table; kinds, pins and English names; the form rules), parses the lists by program,
//   checks every reference against the approved file (AT1), reads the 7 pins from cities15000.zip in
//   place (AT3), finds every whole-word match of each prophet's forms (AT4) and flags examples not found
//   (AT5). With a decisions file (the review page's export, D-665 A) the approved ayat per prophet are
//   the kept hits; without it a development build shows all hits as draft data (atlasDevNote). A
//   release build takes the Atlas only with an approval file whose fingerprints equal what is built
//   and decisions that cover every hit (AT6, RV3); otherwise it is left out and the log says why.
// - checkAtlasBuilt: every ayah on the Atlas pages equals the approved file byte for byte (AT9).
// - atlasCodeIn: a build without the Atlas has no Atlas page, row, section, data or code (AT7).
// Logs give counts, ids, references and hashes only, never text. Nothing here is written to the
// public repository; the derived files go to the build folder (private).
import { ATLAS_ICON } from '../src/core/icons.ts';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { applyDecisions, ATLAS_FORMAT, ayatCount, decisionsProblems, examplesNotFound, formKey, hitAyat, matchForms, parsePlacesList, parseProphetsList, placeLinks, project, proposeForms, type Candidate, type Decisions, type FormRules, type Hit, type Link, type MapBox, type PlaceKind, type PlaceTable, type Run } from '../src/core/atlas.ts';
import { lettersOnlyWords } from '../src/core/tafseer-quotes.ts';
import { splitAyahNumber } from '../src/core/ayah-number.ts';
import type { Ayah } from '../src/core/source-adapter.ts';
import { t } from '../src/core/strings.ts';

const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');
const canon = (x: unknown) => JSON.stringify(x);

export type AtlasConfig = {
  format: 'rifq-atlas-config'; v: 1;
  lists: { places: { path: string; sha256: string }; prophets: { path: string; sha256: string } };
  honorifics: string[];
  placeTable: PlaceTable;
  places: { id: number; nameEn: string; kind: PlaceKind; pin: string | null; outline: 'egypt' | null }[];
  // D-699: a name form added by Hamzeh's decision, taken by program from the approved file (the given
  // words of the given ayah, plain spelling); it must find exactly that ayah (checked at build time).
  prophets: { id: number; nameEn: string; en: 'pbuh' | 'sign'; addedForms?: AddedForm[] }[];
  pins: { id: string; geonameid: number; cityKey: string; approx: boolean; side: 'l' | 'r'; dx: number; dy: number }[];
  geonames: { zip: string; sha256: string };
  map: { svg: string; egypt: string; box: MapBox };
  formRules: FormRules;
};
export type AddedForm = { s: number; a: number; word: number; words: number; decision: string };
export type AtlasOpts = { config: string; decisions?: string; approval?: string };

export type PlaceOut = { id: number; nameAr: string; nameEn: string; locationAr: string; kind: PlaceKind; pin: string | null; outline: 'egypt' | null; links: Link[]; n: number };
export type PinOut = { id: string; geonameid: number; lat: number; lon: number; cityKey: string; approx: boolean; x: number; y: number; side: 'l' | 'r'; dx: number; dy: number };
export type ProphetOut = { id: number; nameAr: string; nameEn: string; honorific: string; en: 'pbuh' | 'sign'; ayat: { s: number; a: number }[] };
// added: the forms added by a decision (D-699), with their hits; kept as decided, outside the review's
// candidates, so a decisions file made before the addition still applies.
export type ReviewProphet = { id: number; forms: string[]; formsSha: string; examples: Run[]; notFound: Run[]; hits: Hit[]; added: { form: string; decision: string; hits: Hit[] }[] };
export type AtlasView = {
  format: typeof ATLAS_FORMAT; v: 1; draft: boolean;
  places: PlaceOut[]; pins: PinOut[]; prophets: ProphetOut[];
  map: { W: number; H: number; land: string; egypt: string };
  fingerprints: Record<string, string>; approval: { decision: string; date: string } | null;
  // Development builds only (null in a release): the data of /dev/atlas-check/ (forms, hits, flags,
  // the D-628 changes). References and forms only; the page takes ayah text from RIFQ's file.
  review: { prophets: ReviewProphet[]; table: PlaceTable; dataSha: string } | null;
};

// The 7 pins from cities15000.zip, read in place (D-405; nothing extracted to disk).
export function readPins(c: AtlasConfig): PinOut[] {
  const zipSha = sha(readFileSync(c.geonames.zip));
  if (zipSha !== c.geonames.sha256) throw new Error('atlas check failed: cities15000.zip SHA-256');
  // A small environment: the build's own RIFQ_* variables (the cities list) are larger than one argument may be (E2BIG).
  const txt = execFileSync('unzip', ['-p', c.geonames.zip, 'cities15000.txt'], { maxBuffer: 64 * 1024 * 1024, env: { PATH: process.env.PATH ?? '/usr/bin:/bin' } }).toString('utf8');
  const want = new Map(c.pins.map((p) => [String(p.geonameid), p]));
  const got = new Map<string, { lat: number; lon: number }>();
  for (const line of txt.split('\n')) {
    const tab = line.indexOf('\t');
    if (tab < 0 || !want.has(line.slice(0, tab))) continue;
    const f = line.split('\t');
    got.set(f[0], { lat: Number(f[4]), lon: Number(f[5]) });
  }
  return c.pins.map((p) => {
    const g = got.get(String(p.geonameid));
    if (!g) throw new Error(`atlas check failed: GeoNames id ${p.geonameid} not in cities15000`);
    const xy = project(c.map.box, g.lat, g.lon);
    return { id: p.id, geonameid: p.geonameid, lat: g.lat, lon: g.lon, cityKey: p.cityKey, approx: p.approx, ...xy, side: p.side, dx: p.dx, dy: p.dy };
  });
}

// Every reference is a whole ayah of the approved file (AT1).
function checkRuns(runs: Run[], counts: number[], what: string) {
  for (const r of runs) if (!(r.s >= 1 && r.s <= 114 && r.a >= 1 && r.b >= r.a && r.b <= counts[r.s])) throw new Error(`atlas check failed: ${what} ${r.s}:${r.a}-${r.b} is not in the approved file`);
}

export function makeAtlas(o: AtlasOpts, quran: Ayah[], mode: 'release' | 'development', outDir: string, log: (x: object) => void): { view: AtlasView; path: string } | null {
  const c = JSON.parse(readFileSync(o.config, 'utf8')) as AtlasConfig;
  if (c.format !== 'rifq-atlas-config' || c.v !== 1) throw new Error('atlas check failed: config format');
  const counts = [0, ...Array.from({ length: 114 }, (_, i) => quran.filter((a) => a.sora === i + 1).length)];
  // AT1: both of Hamzeh's lists against the recorded SHA-256.
  const listP = readFileSync(c.lists.places.path), listQ = readFileSync(c.lists.prophets.path);
  if (sha(listP) !== c.lists.places.sha256) throw new Error('atlas check failed: places list SHA-256');
  if (sha(listQ) !== c.lists.prophets.sha256) throw new Error('atlas check failed: prophets list SHA-256');
  const listPlaces = parsePlacesList(listP.toString('utf8'));
  const listProphets = parseProphetsList(listQ.toString('utf8'), c.honorifics);
  if (listPlaces.length !== c.places.length || listProphets.length !== c.prophets.length) throw new Error('atlas check failed: list rows vs config');
  const places: PlaceOut[] = listPlaces.map((p) => {
    const k = c.places.find((x) => x.id === p.id)!;
    const links = placeLinks(p, c.placeTable);
    checkRuns(links, counts, `place ${p.id}`);
    return { id: p.id, nameAr: p.nameAr, nameEn: k.nameEn, locationAr: p.locationAr, kind: k.kind, pin: k.pin, outline: k.outline, links, n: ayatCount(links.filter((l) => l.role === 'names')) };
  });
  const pins = readPins(c);
  for (const p of places) if (p.pin && !pins.some((x) => x.id === p.pin)) throw new Error(`atlas check failed: place ${p.id} pin ${p.pin}`);
  // AT4: the matcher over the approved file's plain spelling, whole words, letters-only (D-027, D-073).
  const words = quran.map((a) => ({ s: a.sora, a: a.aya_no, words: lettersOnlyWords(a.aya_text_emlaey ?? '') }));
  const review: ReviewProphet[] = listProphets.map((p) => {
    checkRuns(p.examples, counts, `prophet ${p.id} example`);
    const forms = [p.nameAr, ...p.extraNames].flatMap((n) => proposeForms(lettersOnlyWords(n), c.formRules));
    const keys = [...new Set(forms.map(formKey))];
    const hits = matchForms(words, forms);
    const added = (c.prophets.find((x) => x.id === p.id)?.addedForms ?? []).map((f) => {
      const ay = words.find((x) => x.s === f.s && x.a === f.a);
      const form = ay ? ay.words.slice(f.word, f.word + f.words) : [];
      if (form.length !== f.words) throw new Error(`atlas check failed: prophet ${p.id} ${f.decision}: no such words in ${f.s}:${f.a}`);
      const h = matchForms(words, [form]);
      const at = hitAyat(h).map((x) => `${x.s}:${x.a}`);
      if (at.length !== 1 || at[0] !== `${f.s}:${f.a}`) throw new Error(`atlas check failed: prophet ${p.id} ${f.decision}: the form finds ${at.join(', ')}, not only ${f.s}:${f.a}`);
      return { form: formKey(form), decision: f.decision, hits: h };
    });
    const allHits = [...hits, ...added.flatMap((x) => x.hits)];
    return { id: p.id, forms: keys, formsSha: sha(canon(keys)), examples: p.examples, notFound: examplesNotFound(p.examples, allHits), hits, added };
  });
  const candidates: Candidate[] = review.map((r) => ({ id: r.id, forms: r.forms, formsSha: r.formsSha, hits: r.hits }));
  const candSha = sha(canon(candidates));
  // The approved ayat: the review's decisions, or (development, no decisions) every hit as draft data.
  let draft = true;
  let decisions: Decisions | null = null;
  let kept = new Map<number, { s: number; a: number }[]>(review.map((r) => [r.id, hitAyat(r.hits)]));
  // D-699: the ayat of the added forms are kept by that decision, in Mushaf order with the rest.
  const withAdded = (m: Map<number, { s: number; a: number }[]>) => new Map([...m].map(([id, ay]) => { const r = review.find((x) => x.id === id)!; return [id, hitAyat([...ay, ...r.added.flatMap((x) => x.hits)])]; }));
  if (o.decisions) {
    const raw = readFileSync(o.decisions, 'utf8');
    decisions = JSON.parse(raw) as Decisions;
    const dp = decisionsProblems(decisions);
    if (dp.length) throw new Error(`atlas check failed: decisions file: ${dp.join('; ')}`);
    if (decisions.data !== candSha) log({ step: 'atlas-decisions', stale: true, decisionsData: decisions.data, candidates: candSha });
    const a = applyDecisions(candidates, decisions);
    if (a.missing.length) log({ step: 'atlas-decisions', missing: a.missing.length, first: a.missing.slice(0, 20) });
    if (!a.missing.length && decisions.data === candSha && decisions.places?.confirmed) draft = false;
    kept = a.ayat;
  }
  kept = withAdded(kept);
  const prophets: ProphetOut[] = listProphets.map((p) => {
    const k = c.prophets.find((x) => x.id === p.id)!;
    return { id: p.id, nameAr: p.nameAr, nameEn: k.nameEn, honorific: p.honorific, en: k.en, ayat: kept.get(p.id) ?? [] };
  });
  const land = /<path class="land" d="([^"]+)"/.exec(readFileSync(c.map.svg, 'utf8'))?.[1] ?? '';
  const egypt = readFileSync(c.map.egypt, 'utf8').trim();
  if (!land || !/^[MLZ0-9,.\- ]+$/.test(land) || !/^[MLZ0-9,.\- ]+$/.test(egypt)) throw new Error('atlas check failed: map paths');
  // The private derived files (RQ-015 §3) and their fingerprints, for Hamzeh's approving decision.
  const dir = join(outDir, 'atlas-derived');
  mkdirSync(dir, { recursive: true });
  const files: Record<string, string> = {
    'places.json': canon({ format: ATLAS_FORMAT, v: 1, list: c.lists.places.sha256, places }),
    'pins.json': canon({ format: ATLAS_FORMAT, v: 1, geonames: c.geonames.sha256, pins }),
    'prophets-candidates.json': canon({ format: ATLAS_FORMAT, v: 1, list: c.lists.prophets.sha256, candidates: review }),
    'prophets.json': canon({ format: ATLAS_FORMAT, v: 1, prophets }),
  };
  for (const [f, body] of Object.entries(files)) writeFileSync(join(dir, f), body);
  const fingerprints: Record<string, string> = Object.fromEntries(Object.entries(files).map(([f, b]) => [f, sha(b)]));
  fingerprints['map-base.svg'] = sha(readFileSync(c.map.svg));
  fingerprints['egypt-path.txt'] = sha(readFileSync(c.map.egypt));
  fingerprints['candidates-data'] = candSha;
  const addedList = review.flatMap((r) => r.added.map((x) => ({ id: r.id, decision: x.decision, form: x.form, ayat: hitAyat(x.hits) })));
  if (addedList.length) fingerprints['added-forms'] = sha(canon(addedList));
  if (o.decisions) fingerprints['prophets-decisions.json'] = sha(readFileSync(o.decisions));
  // AT6 / RV3 / RL1: a release takes the Atlas only with an approval that equals what is built.
  let approval: AtlasView['approval'] = null;
  if (o.approval) {
    const ap = JSON.parse(readFileSync(o.approval, 'utf8')) as { decision: string; date: string; fingerprints: Record<string, string> };
    const need = ['places.json', 'pins.json', 'prophets.json', 'prophets-decisions.json', 'map-base.svg', 'egypt-path.txt'];
    const bad = need.filter((f) => !ap.fingerprints?.[f] || ap.fingerprints[f] !== fingerprints[f]);
    if (bad.length || draft) log({ step: 'atlas-approval', ok: false, mismatched: bad, draft });
    else approval = { decision: ap.decision, date: ap.date };
  }
  const pl = places.reduce((n, p) => n + p.n, 0), ctx = places.reduce((n, p) => n + ayatCount(p.links.filter((l) => l.role === 'context')), 0);
  log({ step: 'atlas', places: places.length, namingAyat: pl, contextAyat: ctx, pins: pins.length, prophets: prophets.length, hits: review.reduce((n, r) => n + r.hits.length, 0), hitAyat: review.reduce((n, r) => n + hitAyat(r.hits).length, 0), shownAyat: prophets.reduce((n, p) => n + p.ayat.length, 0), notFound: review.filter((r) => r.notFound.length).map((r) => ({ id: r.id, refs: r.notFound.map((x) => `${x.s}:${x.a}`) })), added: review.flatMap((r) => r.added.map((x) => ({ id: r.id, decision: x.decision, ayat: hitAyat(x.hits).map((y) => `${y.s}:${y.a}`) }))), draft, decisions: !!decisions, approval: approval?.decision ?? null, fingerprints });
  if (mode === 'release' && !approval) { log({ step: 'atlas', left: 'out', reason: o.approval ? 'approval does not match (or draft data)' : 'no approval file' }); return null; }
  const view: AtlasView = {
    format: ATLAS_FORMAT, v: 1, draft, places, pins, prophets, map: { W: c.map.box.W, H: c.map.box.H, land, egypt }, fingerprints, approval,
    review: mode === 'release' ? null : { prophets: review, table: c.placeTable, dataSha: candSha },
  };
  const path = join(outDir, 'atlas-view.json');
  writeFileSync(path, canon(view));
  return { view, path };
}

// AT9: every ayah on the Atlas pages (and the check page) equals the approved file byte for byte,
// with its number (D-068). Sizes against the PF1 budgets.
const decode = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#x27;/g, "'").replace(/&amp;/g, '&');
function htmlUnder(d: string): string[] {
  if (!existsSync(d)) return [];
  const out: string[] = [];
  for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) out.push(...htmlUnder(p)); else if (e.name.endsWith('.html')) out.push(p); }
  return out;
}
export function checkAtlasBuilt(view: AtlasView, quran: Ayah[], slices: Buffer[], site: string, log: (x: object) => void): boolean {
  const idx = new Map(quran.map((a, n) => [`${a.sora}:${a.aya_no}`, n]));
  let ok = 0;
  const bad: string[] = [];
  const pages = [...htmlUnder(join(site, 'atlas')), ...htmlUnder(join(site, 'en', 'atlas')), ...htmlUnder(join(site, 'dev', 'atlas-check'))];
  const gz: Record<string, number> = {};
  let placeMax = 0, prophetMax = 0;
  for (const f of pages) {
    const html = readFileSync(f, 'utf8');
    const r = relative(site, f);
    const size = gzipSync(html).length;
    gz[r] = size;
    if (/atlas[\\/]places[\\/]\d+[\\/]/.test(r)) placeMax = Math.max(placeMax, size);
    if (/atlas[\\/]prophets[\\/]\d+[\\/]/.test(r)) prophetMax = Math.max(prophetMax, size);
    for (const m of html.matchAll(/<p class="ayah"[^>]*data-r="(\d+):(\d+)"[^>]*>([\s\S]*?)<\/p>/g)) {
      const n = idx.get(`${m[1]}:${m[2]}`);
      // The check page underlines a matched word (markup around a whole word, characters unchanged).
      const got = decode(m[3].replace(/<span class="ayah-no(?: ayah-mark)?">([^<]*)<\/span>/, '$1').replace(/<\/?u[^>]*>/g, ''));
      if (n !== undefined && Buffer.from(got, 'utf8').equals(slices[n])) ok++; else bad.push(`${r} ${m[1]}:${m[2]}`);
    }
  }
  const placesPage = Math.max(gz[join('atlas', 'places', 'index.html')] ?? 0, gz[join('en', 'atlas', 'places', 'index.html')] ?? 0);
  const readerPages = pages.filter((p) => !p.includes(`${join('dev', 'atlas-check')}`)).length;
  const budgets = { placesPage: 30720, topicPage: 40960 };
  log({ step: 'atlas-built', pages: readerPages, checkPage: pages.length - readerPages, ayatEqual: ok, mismatches: bad.slice(0, 20), gzip: { placesPage, placeMax, prophetMax }, budgets, overBudget: placesPage > budgets.placesPage || placeMax > budgets.topicPage || prophetMax > budgets.topicPage, files: gz });
  return bad.length === 0 && ok > 0;
}

// AT7: a build without the Atlas: no Atlas folder and none of its markers in any page, script or style.
// Kit v58.1 (QA v58 FIND-IV): the Atlas icon's path and the map fitting hook count too.
export function atlasMarkers(): string[] {
  return ['data-at-', 'rifq.atlas', '.at-', 'atlas-check', '__rifqAtFit', ATLAS_ICON.slice(0, 40), t('ar', 'atlasTitle'), t('en', 'atlasTitle'), t('ar', 'placesTitle'), t('ar', 'prophetsTitle')];
}
export function atlasCodeIn(site: string): { folders: string[]; hits: string[] } {
  const folders = [join(site, 'atlas'), join(site, 'en', 'atlas'), join(site, 'dev', 'atlas-check')].filter(existsSync).map((f) => relative(site, f));
  const hits: string[] = [];
  const marks = atlasMarkers();
  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (/atlas/i.test(e.name)) hits.push(`${relative(site, p)}: file name`);
      if (!/\.(js|html|css)$/.test(e.name) || statSync(p).size > 50_000_000) continue;
      const text = readFileSync(p, 'utf8');
      for (const m of marks) if (text.includes(m)) hits.push(`${relative(site, p)}: ${/[^\x20-\x7e]/.test(m) ? 'title' : m}`);
    }
  };
  walk(site);
  return { folders, hits: hits.slice(0, 50) };
}

// Ayat a to b of surah s with their numbers split for the reader's markup (as DuaItem).
export function ayahParts(quran: Ayah[], s: number, a: number) {
  const x = quran.find((q) => q.sora === s && q.aya_no === a);
  if (!x) return null;
  return { ayah: x, split: splitAyahNumber(x.aya_text) };
}

// The command line: derived files and fingerprints for the approving decision (RV3).
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (k: string) => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? process.argv[i + 1] : undefined; };
  const { loadSource } = await import('../src/core/source-adapter.ts');
  const record = resolve(arg('record') ?? '/home/claude/rifq-app/private-data/v45/rifq-data-approved/source-record-kfgqpc-hafs-3.0.json');
  const out = resolve(arg('out') ?? '');
  if (!arg('config') || !arg('out')) throw new Error('usage: --config <atlas-config.json> --out <dir> [--decisions <file>] [--record <source-record.json>]');
  const src = loadSource(record);
  const r = makeAtlas({ config: resolve(arg('config')!), decisions: arg('decisions') ? resolve(arg('decisions')!) : undefined }, src.list, 'development', out, (x) => console.log(JSON.stringify(x)));
  console.log(JSON.stringify({ out, view: r?.path ?? null }));
}
