// RQ-014 v1.1 (kit v51): the duas parts of the build (scripts/build.ts --duas).
//  - makeDuasView: reads the private download through scripts/duas.ts (checks, conversion,
//    anomalies), takes the mapping (Hamzeh's reviewed mapping, or the program's draft classes when
//    none is given), the title overrides (D-454 A), and writes the view the pages read
//    (RIFQ_DUAS_VIEW, outside site/). A release build gets the duas only with an approval file whose
//    SHA-256 values equal the data, mapping, pool and overrides (AC8, D-440 A); otherwise they are left
//    out and the log says why.
//  - checkDuasBuilt: after the pages are built, every item text and chapter title on the pages equals
//    the source (or the recorded override) code point for code point (AC6), every Quranic block equals
//    RIFQ's file byte for byte (AC17), and the sizes against the budgets (AC74).
//  - duasCodeIn: a build without the duas has no duas page, card, data or code (AC7, AC79).
// Logs give counts, ids, classes and hashes only, never text.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';
import { anomalies, anomalyKey, classify, parseRef, quranWords, refText, shownAs, surahsCuts, surahsMatch, titleFor, type HisnData, type MapEntry, type Match, type Ref, type Run, type Shown, type SurahsShow, type TitleOverride } from '../src/core/duas.ts';
import { TAGS, type Tag } from '../src/core/duas-review.ts';
import { splitAyahNumber } from '../src/core/ayah-number.ts';
import type { Ayah } from '../src/core/source-adapter.ts';
import { t } from '../src/core/strings.ts';
import { hisnAudio, loadHisn, type HisnRecord } from './duas.ts';
import type { AudioLink } from '../src/core/duas-audio.ts';
import { hitsIn, probesFrom } from './letters-scan.ts';

export type DuasOpts = { src: string; record: string; mapping?: string; titles?: string; approval?: string; tags?: string };
// held: why a shown item is held back for now ('d157': its source text holds a whole ayah in bare
// letters, which the D-157 build check forbids in served files; a decision is needed).
// Kit v54 (D-498 to D-502): surahs, for an item shown as whole surahs: the surahs and the source text
// above and below them, cut code point for code point (core/duas.ts surahsCuts); the pages never show
// the item's own text (ar) for such an item.
export type ViewItem = { id: number; chapter: number; ar: string; repeat: number; cls: Match['cls']; refs: Ref[]; shown: Shown; flags: string[]; runs: Run[]; diff: Match['diff']; words: number; confirmed: boolean; held?: 'd157'; wholeRefs?: Ref[]; shortRun?: Match['shortRun']; occurrences?: Match['occurrences']; surahs?: { decision: string; list: number[]; before: string | null; after: string | null } };
export type DuasView = {
  draft: boolean; source: { name: string; date: string; files: Record<string, string> };
  chapters: { id: number; titleAr: string; titleEn: string; items: number[]; shown: number; hidden: number }[];
  items: ViewItem[]; pool: number[]; counts: Record<string, number>; anomalyCounts: Record<string, number>; anomaliesEqualRecord: boolean;
  titleFlags: Record<number, string[]>; fingerprints: Record<string, string>; checkPage: boolean;
  // Kit v54 (D-492): Hamzeh's chapter tags, only with a tags file (--duas-tags) that tags every chapter;
  // with them the Home duas card becomes two cards and the hub two lists. Null: one card, one list.
  tags: Record<number, Tag> | null;
  // D-499: the basmala shown above each surah of a surahs item: 1:1 from RIFQ's file without its number.
  basmala: string;
  // Kit v54 (D-510 A): the audio links for /dev/duas-audio-check/, development builds only (null in a
  // release build). URLs only.
  audio: AudioLink[] | null;
};
const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');

export function makeDuasView(o: DuasOpts, quran: Ayah[], mode: 'release' | 'development', outDir: string, log: (x: object) => void): { view: DuasView; path: string } | null {
  const rec = JSON.parse(readFileSync(o.record, 'utf8')) as HisnRecord;
  const data: HisnData = loadHisn(o.src, rec);
  const an = anomalies(data);
  const keys = an.map(anomalyKey);
  const equal = !!rec.anomalies && JSON.stringify([...rec.anomalies].sort()) === JSON.stringify([...keys].sort());
  const byKind: Record<string, number> = {};
  for (const a of an) byKind[a.kind] = (byKind[a.kind] ?? 0) + 1;
  // The mapping: Hamzeh's reviewed file, or the program's draft (every entry unconfirmed).
  let entries: MapEntry[];
  let matches = new Map<number, Match>();
  let mapRaw: string;
  if (o.mapping) {
    mapRaw = readFileSync(o.mapping, 'utf8');
    entries = (JSON.parse(mapRaw) as { items: MapEntry[] }).items;
  } else {
    const forms = [quranWords(quran, 'uthmani'), quranWords(quran, 'emlaey')];
    matches = new Map(data.items.map((it) => [it.id, classify(it.ar, forms)]));
    entries = data.items.map((it) => { const x = matches.get(it.id) as Match; return { id: it.id, cls: x.cls, refs: x.refs.map(refText), confirmed: false }; });
    mapRaw = JSON.stringify({ format: 'rifq-hisn-mapping', v: 1, status: 'draft', items: entries });
  }
  if (entries.length !== data.items.length || entries.some((e, i) => e.id !== data.items[i].id)) throw new Error('duas check failed: mapping-ids');
  const titlesRaw = o.titles ? readFileSync(o.titles, 'utf8') : '[]';
  const overrides: TitleOverride[] = JSON.parse(titlesRaw);
  // AC8 (D-440 A): a release build only with an approval whose hashes equal what is built.
  const items: ViewItem[] = data.items.map((it, i) => {
    const e = entries[i];
    const x = matches.get(it.id);
    const refs = e.refs.map(parseRef).filter((r): r is Ref => r !== null);
    return { id: it.id, chapter: it.chapter, ar: it.ar, repeat: it.repeat, cls: e.cls, refs, shown: shownAs(e), ...(e.surahs ? { surahs: surahsView(it.id, it.ar, e.surahs, quran) } : {}), flags: an.filter((a) => a.id === it.id && !a.kind.startsWith('title')).map((a) => a.kind), runs: x?.runs ?? [], diff: x?.diff ?? null, words: x?.words ?? 0, confirmed: e.confirmed, shortRun: x?.shortRun ?? null, occurrences: x?.occurrences };
  });
  // Kit v55.1 (D-521): the «ayat in this text» line of a text item (M, confirmed refs) names only the
  // refs the item holds whole: a run of the item that spans whole ayat (or a whole surah) of one surah
  // and covers the ref. A partial run (items 92, 93) gets no line. The item text is not changed.
  let forms: ReturnType<typeof quranWords>[] | null = null;
  for (const x of items) {
    if (x.shown !== 'text' || x.cls !== 'M' || !x.confirmed || !x.refs.length) continue;
    const m = matches.get(x.id) ?? classify(x.ar, forms ??= [quranWords(quran, 'uthmani'), quranWords(quran, 'emlaey')]);
    const whole = m.runs.filter((r) => r.whole && r.s1 === r.s2);
    x.wholeRefs = x.refs.filter((r) => whole.some((w) => w.s1 === r.s && w.a1 <= r.a && w.a2 >= r.b));
  }
  // D-157: the static site may not hold the letters-only form of any ayah (scripts/letters-scan.ts).
  // A source text written in bare letters can hold one whole; such an item is held back (not shown)
  // until Hamzeh decides, and listed by id. The text is never changed.
  const probes = probesFrom(quran);
  const held: number[] = [];
  // Kit v51.1 (FIND-FK): every item, shown or not, since the check page lists hidden items too.
  // Kit v54 (D-498, D-502): an item shown as surahs serves only its cut text and RIFQ's ayat; the cut
  // text itself must not hold a whole ayah in bare letters (else the build stops).
  for (const x of items) {
    if (x.surahs) { if (hitsIn(`${x.surahs.before ?? ''} ${x.surahs.after ?? ''}`, probes) > 0) throw new Error(`duas check failed: surahs-cut-d157 (id ${x.id})`); continue; }
    if (hitsIn(x.ar, probes) > 0) { x.shown = 'hidden'; x.held = 'd157'; held.push(x.id); }
  }
  // D-447 A: the pool is the shown Quranic items (Q and P), in id order.
  const pool = items.filter((x) => x.shown === 'quran').map((x) => x.id);
  const dataRaw = JSON.stringify(data);
  // The mapping and title files are hashed by their bytes, as scripts/duas.ts --from-review prints them.
  // D-492: the tags file, when given, must tag every chapter dua or dhikr; it is hashed like the others.
  const tagsRaw = o.tags ? readFileSync(o.tags, 'utf8') : null;
  let tags: Record<number, Tag> | null = null;
  if (tagsRaw !== null) {
    const tl = JSON.parse(tagsRaw) as { chapter: number; tag: Tag }[];
    tags = Object.fromEntries(tl.map((g) => [g.chapter, g.tag]));
    if (!Array.isArray(tl) || tl.length !== data.chapters.length || data.chapters.some((c) => !TAGS.includes(tags![c.id]))) throw new Error('duas check failed: tags');
  }
  const fingerprints: Record<string, string> = { data: sha(dataRaw), mapping: sha(mapRaw), pool: sha(JSON.stringify(pool)), titles: sha(titlesRaw), ...(tagsRaw !== null ? { tags: sha(tagsRaw) } : {}) };
  // Approved data (D-435 A): an approval file whose hashes equal these, every item decided, and the
  // anomaly list equal to the recorded one. Anything else is draft data.
  let why = '';
  if (!o.approval) why = 'no approval file (D-440 A: no release without an approved list)';
  else {
    const ap = JSON.parse(readFileSync(o.approval, 'utf8')) as Record<string, string>;
    if (ap.data !== fingerprints.data || ap.mapping !== fingerprints.mapping || ap.pool !== fingerprints.pool || ap.titles !== fingerprints.titles || ap.tags !== fingerprints.tags) why = 'approval hashes differ';
    else if (entries.some((e) => !e.decision)) why = 'an item has no decision';
    else if (!equal) why = 'the anomaly list differs from the recorded one';
  }
  const draft = why !== '';
  if (mode === 'release' && why) { log({ step: 'duas', mode, left: 'out', reason: why }); return null; }
  const chapters = data.chapters.map((c) => {
    const its = items.filter((x) => x.chapter === c.id);
    return { id: c.id, titleAr: titleFor(c, 'ar', overrides), titleEn: titleFor(c, 'en', overrides), items: c.items, shown: its.filter((x) => x.shown !== 'hidden').length, hidden: its.filter((x) => x.shown === 'hidden').length };
  });
  const titleFlags: Record<number, string[]> = {};
  for (const a of an) if (a.kind.startsWith('title')) (titleFlags[a.id] ??= []).push(a.detail ? `${a.kind}(${a.detail})` : a.kind);
  const counts: Record<string, number> = { Q: 0, P: 0, M: 0, X: 0, N: 0, shown: 0, quran: 0, hidden: 0 };
  for (const x of items) { counts[x.cls]++; counts[x.shown === 'hidden' ? 'hidden' : 'shown']++; if (x.shown === 'quran') counts.quran++; }
  const b1 = quran.find((a) => a.sora === 1 && a.aya_no === 1);
  const basmala = b1 ? (splitAyahNumber(b1.aya_text)?.head ?? b1.aya_text) : '';
  // D-437 (kit v54): the pages get the dua-of-the-day pool only with approved data; a reviewed mapping
  // that is not yet approved (D-435) has a pool (hashed above) but no card on Home.
  const view: DuasView = { draft, source: { name: rec.name, date: data.source.date, files: data.source.files }, chapters, items, pool: draft ? [] : pool, counts, anomalyCounts: byKind, anomaliesEqualRecord: equal, titleFlags, fingerprints, checkPage: mode !== 'release', tags, basmala, audio: mode !== 'release' ? hisnAudio(o.src) : null };
  const path = join(outDir, 'duas-view.json');
  writeFileSync(path, JSON.stringify(view));
  log({ step: 'duas', mode, draft, chapters: chapters.length, items: items.length, classes: { Q: counts.Q, P: counts.P, M: counts.M, X: counts.X, N: counts.N }, shown: counts.shown, quran: counts.quran, hidden: counts.hidden, pool: pool.length, heldD157: held, surahs: items.filter((x) => x.surahs).map((x) => x.id), split: tags !== null, anomalies: byKind, anomaliesEqualRecord: equal, overrides: overrides.length, fingerprints });
  if (mode === 'release' && !equal) throw new Error('duas check failed: anomalies differ from the record');
  return { view, path };
}

// Kit v54 (D-498, D-502): the view of an item shown as surahs, after the checks: the cuts hold the
// item's words exactly, and the words between are, surah by surah, the basmala and every ayah.
function surahsView(id: number, ar: string, sh: SurahsShow, quran: Ayah[]) {
  const c = surahsCuts(id, ar, sh);
  const errs = surahsMatch(ar, sh, c.quranWords, quran);
  if (errs.length) throw new Error(`duas check failed: surahs (id ${id}): ${errs.join('; ')}`);
  return { decision: sh.decision, list: sh.surahs, before: c.before, after: c.after };
}

// HTML text of an element: entities decoded (the pages escape & < > " ' only).
const decode = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#x27;/g, "'").replace(/&amp;/g, '&');
export function checkDuasBuilt(view: DuasView, quran: Ayah[], slices: Buffer[], site: string, log: (x: object) => void): boolean {
  const byId = new Map(view.items.map((x) => [x.id, x]));
  const idx = new Map(quran.map((a, n) => [`${a.sora}:${a.aya_no}`, n]));
  let textOk = 0, textBad: number[] = [], titleBad: string[] = [], ayahOk = 0, ayahBad: string[] = [], pages = 0, cutOk = 0, basmOk = 0;
  const cutBad: string[] = [];
  const sizes: { chapterMax: number; hub: number; quran: number } = { chapterMax: 0, hub: 0, quran: 0 };
  for (const lang of ['ar', 'en'] as const) {
    const base = join(site, ...(lang === 'en' ? ['en'] : []), 'duas');
    for (const c of view.chapters) {
      const f = join(base, String(c.id), 'index.html');
      if (!existsSync(f)) { if (c.shown) titleBad.push(`${lang}:${c.id}:missing`); continue; }
      pages++;
      const html = readFileSync(f, 'utf8');
      sizes.chapterMax = Math.max(sizes.chapterMax, gzipSync(html).length);
      const h1 = /<h1[^>]*data-du-title[^>]*>([\s\S]*?)<\/h1>/.exec(html);
      if (!h1 || decode(h1[1]) !== (lang === 'ar' ? c.titleAr : c.titleEn)) titleBad.push(`${lang}:${c.id}`);
      for (const m of html.matchAll(/<p[^>]*data-du-text="(\d+)"[^>]*>([\s\S]*?)<\/p>/g)) {
        const it = byId.get(Number(m[1]));
        if (it && decode(m[2]) === it.ar) textOk++; else textBad.push(Number(m[1]));
      }
      // Kit v54 (D-499, D-500, D-502): the cut text equals the view's cut (itself checked against the
      // source); each basmala equals 1:1 of RIFQ's file without its number, byte for byte.
      for (const m of html.matchAll(/<p[^>]*data-du-cut="(\d+):(before|after)"[^>]*>([\s\S]*?)<\/p>/g)) {
        const sx = byId.get(Number(m[1]))?.surahs;
        if (sx && decode(m[3]) === sx[m[2] as 'before' | 'after']) cutOk++; else cutBad.push(`${m[1]}:${m[2]}`);
      }
      for (const m of html.matchAll(/<p[^>]*data-du-basmala[^>]*>([\s\S]*?)<\/p>/g)) { if (Buffer.from(decode(m[1]), 'utf8').equals(Buffer.from(view.basmala, 'utf8'))) basmOk++; else cutBad.push('basmala'); }
      for (const m of html.matchAll(/<p class="ayah"[^>]*data-r="(\d+):(\d+)"[^>]*>([\s\S]*?)<\/p>/g)) {
        const n = idx.get(`${m[1]}:${m[2]}`);
        const got = decode(m[3].replace(/<span class="ayah-no(?: ayah-mark)?">([^<]*)<\/span>/, '$1'));
        if (n !== undefined && Buffer.from(got, 'utf8').equals(slices[n])) ayahOk++; else ayahBad.push(`${m[1]}:${m[2]}`);
      }
    }
    for (const [k, p] of [['hub', join(base, 'index.html')], ['quran', join(base, 'quran', 'index.html')]] as const) {
      if (existsSync(p)) sizes[k] = Math.max(sizes[k], gzipSync(readFileSync(p)).length);
    }
  }
  const want = view.items.filter((x) => x.shown === 'text').length * 2;
  const sv = view.items.filter((x) => x.shown === 'surahs' && x.surahs);
  const cutWant = sv.reduce((n, x) => n + (x.surahs!.before !== null ? 1 : 0) + (x.surahs!.after !== null ? 1 : 0), 0) * 2;
  const basmWant = sv.reduce((n, x) => n + x.surahs!.list.length, 0) * 2;
  const ok = !textBad.length && !titleBad.length && !ayahBad.length && textOk === want && !cutBad.length && cutOk === cutWant && basmOk === basmWant;
  log({ step: 'duas-built', chapterPages: pages, itemTexts: textOk, itemTextsExpected: want, itemTextMismatches: textBad.slice(0, 20), titleMismatches: titleBad.slice(0, 20), quranBlocksEqual: ayahOk, surahsItems: sv.map((x) => x.id), cutTexts: cutOk, cutTextsExpected: cutWant, basmalas: basmOk, basmalasExpected: basmWant, cutMismatches: cutBad.slice(0, 20), quranMismatches: ayahBad.slice(0, 20), gzip: sizes, budgets: { chapter: 40960, hub: 25600 }, overBudget: sizes.chapterMax > 40960 || sizes.hub > 25600 });
  return ok;
}

// A build without the duas: no duas folder and none of their markers in any page, script or style.
export function duasMarkers(): string[] {
  return ['rifq.duas', 'data-du-', 'data-dod', 'rifq-du-', '.du-', 'hisnmuslim', 'data-da-', 'duas-audio-check', '.da-', t('ar', 'duasHubTitle'), t('en', 'duasHubTitle'), t('ar', 'duaOfDayTitle'), t('en', 'duaOfDayTitle')];
}
export function duasCodeIn(site: string): { folders: string[]; hits: string[] } {
  const folders = [join(site, 'duas'), join(site, 'en', 'duas'), join(site, 'dev', 'duas-check'), join(site, 'dev', 'duas-audio-check')].filter(existsSync).map((f) => relative(site, f));
  const hits: string[] = [];
  const marks = duasMarkers();
  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (/duas|hisn/i.test(e.name)) hits.push(`${relative(site, p)}: file name`);
      if (!/\.(js|html|css)$/.test(e.name) || statSync(p).size > 50_000_000) continue;
      const text = readFileSync(p, 'utf8');
      for (const m of marks) if (text.includes(m)) hits.push(`${relative(site, p)}: ${m === t('ar', 'duasHubTitle') || m === t('ar', 'duaOfDayTitle') ? 'ar-title' : m}`);
    }
  };
  walk(site);
  return { folders, hits: hits.slice(0, 50) };
}
