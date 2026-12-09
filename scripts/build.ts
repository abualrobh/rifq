// Build pipeline. Usage:
//   node scripts/build.ts --record <source-record.json> --out <dir> --mode <development|release>
//                         [--gate on|off] [--tafseer on|off] [--fingerprints <file>]
//                         [--tafseer-record <file>] [--audio on|off] [--audio-record <file>]
// --gate turns on the password gate (HTTP Basic auth on every request, src/worker/gate.ts). It is
// on by default in development builds and off by default in release builds, so a release build
// keeps the gate only if it is asked for.
// --tafseer turns on RQ-005 (the Tafseer screen, the per-ayah links and /api/tafseer). It is on by
// default in development builds and off by default in release builds. A release build with
// Tafseer on runs the Tafseer release check first (scripts/tafseer-release-check.ts: AC15 records,
// fingerprint store and API errors; the D-084 quote check and, since D-168 A, D-079 fingerprint
// mismatches are reported but never block) and stops unless it passes. No Tafseer is fetched by any other
// build, and none is ever written into a build (AC14).
// --audio turns on RQ-006 (the reader page player, /api/audio and /api/audio/reciters, and
// media-src for the approved audio host on every page a reader can open, AC39 v1.3). On by default in development builds,
// off by default in release builds (the AC32 release check is not built yet). --audio-record names a
// recorded production check (scripts/audio-check.ts, AC52); without one, production offers no reciter.
// --fingerprints names the D-079 store (private data repository); --tafseer-record the AC15 record.
// Steps: source gate, search index, Astro pages, security headers, byte comparison of every ayah,
// client JavaScript scan, then a local Worker config. Output goes to --out, which must be outside
// this repository unless the record is synthetic test data. Logs show counts and hashes only.
import { audioOrigins, AUDIO_ORIGIN_HISN, buildHisnAudio, type Override } from '../src/core/duas-audio.ts';
import { missingGates } from '../src/core/duas-audio-gates.ts';
import { hisnAudio } from './duas.ts';
import { buildSync } from 'esbuild';
import { gzipSync } from 'node:zlib';
import { ayahHourCheck, writeAyahHourFiles } from './ayah-hour-build.ts';
import { checkDuasBuilt, duasCodeIn, makeDuasView, type DuasOpts } from './duas-build.ts';
import { atlasCodeIn, checkAtlasBuilt, makeAtlas, type AtlasOpts } from './atlas-build.ts';
import { orphanChunks } from './orphan-chunks.ts';
import { checkBasmalaBuilt } from './basmala-check.ts';
import { pagesWithIds, stringsWithIds } from './decision-ids.ts';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDevelopmentFile, loadSource, readRecord, sha256 } from '../src/core/source-adapter.ts';
import { compareTexts } from '../src/core/text-check.ts';
import { gate, type Mode } from '../src/core/source-gate.ts';
import { writeIndex } from './build-index.ts';
import { writeHeaders } from './headers.ts';
import { checkBuilt, checkMushaf, extractAyat, READER_ROUTES, sameBytes, scanClientJs, TAFSEER_ROUTES } from './check-bytes.ts';
import { bareAyah, lettersOnly, packLetters } from '../src/core/tafseer-quotes.ts';
import { encodeWorkerData } from '../src/core/worker-data.ts';
import { stampWorkerData } from '../src/core/worker-data-stamp.ts';
import { checkFingerprints, type FingerprintFile } from '../src/core/tafseer-fingerprints.ts';
import { MARKS_VERSION } from '../src/core/tafseer-marks.ts';
import { checkLettersNotServed } from './letters-scan.ts';
import { TAFSEER_LIMIT_PER_MINUTE } from '../src/worker/tafseer.ts';
import { readJson, runTafseerCheck, type TafseerRecord } from './tafseer-release-check.ts';
import type { QfSecrets } from '../src/worker/qf.ts';
import { AUTH_LIMIT_PER_MINUTE } from '../src/worker/gate.ts';
import { AUDIO_LIMIT_PER_MINUTE, type AudioRecord } from '../src/worker/audio.ts';
import { AUDIO_ORIGIN } from '../src/core/audio.ts';
import { RULES_AWAITING_D012_REVIEWER } from '../src/core/search-config.ts';
import { pagesOf, pageStarts } from '../src/core/mushaf.ts';
import { juzStarts, surahsOf } from '../src/core/source-adapter.ts';
import { enKeys, foldName } from '../src/core/surah-match.ts';
import { checkTables, makeTables } from '../src/core/journey.ts';
import { t } from '../src/core/strings.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Kit v46 (D-353): journey markers that must not be in a build without the journey (scanned in every
// .js and .html file of the site; file names checked for the journey modules).
// Kit v47: the same for the RQ-012 notes and RQ-013 prayer times (built with the journey only), and
// (D-397, QA v46 FIND-EA) the .css files are scanned too, for the journey, notes and prayer classes.
export const JOURNEY_MARKERS = ['rifq.journey', 'journeySwitch', 'journeyTitle', 'khatmaCongrats', 'setPlaceSave', 'data-jn-', 'rifq-jn-',
  'rifq.notes', 'noteAdd', 'notesHeading', 'data-nt-', 'rifq-nt-', 'rifq.prayer', 'prayerFajr', 'nextPrayerLine', 'data-pr-', 'rifq-pr-', 'UmmAlQura',
  // Kit v50 (QA v49 FIND-FD): the prayer widget's list class and the note sheet's page lock class.
  'rifq-pw-', 'rifq-sheet-open'];
export const FEATURE_CSS_MARKERS = ['.jn-', 'rifq-jn-', '.nts-', 'rifq-nt-', '.pry-', 'rifq-pr-', '.pw-', 'rifq-pw-', 'rifq-sheet-open'];
export const FEATURE_HTML_CLASS = /\bclass="(?:[^"]*\s)?((jn|nts|pry|pw)-[\w-]*)/;
export function journeyCodeIn(siteDir: string): { files: string[]; hits: string[] } {
  const files: string[] = [], hits: string[] = [];
  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const f = join(d, e.name);
      if (e.isDirectory()) { walk(f); continue; }
      const rel = relative(siteDir, f).split(sep).join('/');
      if (/(^|\/)(Journey|JourneyParts|HomeJourney|SettingsJourney|journey|journey-dates|NoteSheet|SavedNotes|NotesData|PrayerCard|Daily|PrayerSettings|PrayerPart|PrayerView|HomeDate|notes|prayer|prayer-calc|prayer-fajr|cities|adhan|Adhan)\.[^/]*(js|css)$/.test(rel)) files.push(rel);
      const css = /\.css$/.test(e.name);
      if (!css && !/\.(js|mjs|html)$/.test(e.name)) continue;
      const text = readFileSync(f, 'utf8');
      for (const m of css ? FEATURE_CSS_MARKERS : JOURNEY_MARKERS) if (text.includes(m)) hits.push(`${rel}: ${m}`);
      // Kit v55.1 (QA v55 FIND-GU): a journey, notes or prayer class name in a page, whose rules such a
      // build leaves out (the duas headings once used .jn-head and .jn-title).
      if (/\.html$/.test(e.name)) { const c = FEATURE_HTML_CLASS.exec(text); if (c) hits.push(`${rel}: class ${c[1]}`); }
    }
  };
  walk(siteDir);
  return { files, hits: hits.slice(0, 50) };
}

function arg(name: string, def?: string): string {
  const i = process.argv.indexOf('--' + name);
  if (i >= 0 && process.argv[i + 1]) return process.argv[i + 1];
  if (def !== undefined) return def;
  throw new Error(`missing --${name}`);
}

// --gate on|off; on by default except in release mode.
export function gateFlag(mode: Mode, value?: string): boolean {
  const v = value ?? (mode === 'release' ? 'off' : 'on');
  if (v !== 'on' && v !== 'off') throw new Error('--gate must be on or off');
  return v === 'on';
}

// Local Worker config. No account id; workers.dev and previews off; logs off. With the gate on,
// the Worker runs before every asset, so nothing can be served without the password, and failed
// sign-ins are counted by AUTH_LIMIT (D-071, M-2).
export function localWranglerConfig(name: string, limit: number, gateOn: boolean, authLimit = AUTH_LIMIT_PER_MINUTE, tafseerLimit: number | null = null, audioLimit: number | null = null) {
  return {
    name, main: 'entry.ts', compatibility_date: '2026-10-01',
    workers_dev: false, preview_urls: false, send_metrics: false,
    observability: { enabled: false, logs: { enabled: false } },
    assets: { directory: './site', binding: 'ASSETS', run_worker_first: gateOn ? true : ['/api/*'], not_found_handling: '404-page', html_handling: 'auto-trailing-slash' },
    rules: [{ type: 'Data', globs: ['**/*.bin'], fallthrough: false }],
    ratelimits: [
      { name: 'SEARCH_LIMIT', namespace_id: '1001', simple: { limit, period: 60 } },
      ...(gateOn ? [{ name: 'AUTH_LIMIT', namespace_id: '1002', simple: { limit: authLimit, period: 60 } }] : []),
      ...(tafseerLimit !== null ? [{ name: 'TAFSEER_LIMIT', namespace_id: '1003', simple: { limit: tafseerLimit, period: 60 } }] : []),
      ...(audioLimit !== null ? [{ name: 'AUDIO_LIMIT', namespace_id: '1004', simple: { limit: audioLimit, period: 60 } }] : []),
    ],
  };
}

// Kit v48 (RQ-013 AC74, D-364 B, D-365 C, D-405 A, D-410 A): the city list, a private file made from
// GeoNames (CC BY 4.0) outside this repository, compiled into the prayer settings page's city chunk
// (client/cities.ts) in builds with prayer times. Every row is checked; a bad row fails the build.
// Rows: [GeoNames ID, name, Arabic name or '', country code, region, latitude, longitude, IANA zone,
// population]; in the chunk the population becomes a rank (bigger first) and coordinates keep 4
// decimals (about 11 m), to keep the chunk small.
export type CityRow = [number, string, string, string, string, number, number, string, number];
export function checkCities(rows: unknown): { ok: CityRow[]; problems: string[] } {
  const problems: string[] = [], ok: CityRow[] = [];
  if (!Array.isArray(rows)) return { ok, problems: ['not a list'] };
  const zones = new Map<string, boolean>();
  const zoneOk = (z: string) => { if (!zones.has(z)) { try { new Intl.DateTimeFormat('en', { timeZone: z }); zones.set(z, true); } catch { zones.set(z, false); } } return zones.get(z)!; };
  rows.forEach((r, i) => {
    const bad = (why: string) => problems.length < 20 && problems.push(`row ${i}: ${why}`);
    if (!Array.isArray(r) || r.length !== 9) return bad('shape');
    const [id, n, na, cc, adm, lat, lon, tz, pop] = r;
    if (!Number.isInteger(id) || typeof n !== 'string' || !n || typeof na !== 'string' || typeof adm !== 'string') return bad('fields');
    if (typeof cc !== 'string' || !/^[A-Z]{2}$/.test(cc)) return bad('country code');
    if (typeof lat !== 'number' || !(lat >= -90 && lat <= 90) || typeof lon !== 'number' || !(lon >= -180 && lon <= 180)) return bad('coordinates');
    if (typeof tz !== 'string' || !zoneOk(tz)) return bad('time zone');
    if (!Number.isInteger(pop) || pop < 0) return bad('population');
    ok.push([id, n, na, cc, adm, lat, lon, tz, pop]);
  });
  return { ok, problems };
}
export function compactCities(rows: CityRow[]): CityRow[] {
  const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
  return [...rows].sort((a, b) => b[8] - a[8]).map((c, i, all) => [c[0], c[1], c[2], c[3], c[4], r4(c[5]), r4(c[6]), c[7], all.length - i]);
}

export type TafseerOpts = { on: boolean; fingerprints?: string; record?: string };
export type AudioOpts = { on: boolean; record?: string };
// Kit v56 (RQ-014 v1.3 R1, R10, D-562 A): --duas-audio (off by default) with its private inputs: the
// overrides (D-554 B: empty at first), the D-510 check export (bytes per file, for the size shown before
// saving) and, for a release, the approving fingerprints of hisn-audio.json and the overrides.
export type DuasAudioOpts = { on: boolean; overrides?: string; sizes?: string; approval?: string };

export async function build(recordPath: string, outDir: string, mode: Mode, gateOn: boolean = mode !== 'release', tf: TafseerOpts = { on: mode !== 'release' }, au: AudioOpts = { on: mode !== 'release' }, cities: string | null = null, duasOpts: DuasOpts | null = null, da: DuasAudioOpts = { on: false }, ahList: string | null = null, atlasOpts: AtlasOpts | null = null) {
  const t0 = performance.now();
  recordPath = resolve(recordPath); outDir = resolve(outDir);
  const log = (o: object) => console.log(JSON.stringify(o));

  // 1. Source gate. Release mode stops here unless the record is approved and the hash matches.
  const l = readRecord(recordPath);
  const g = gate(mode, l.record, l.sha256, l.packageSha256);
  log({ step: 'gate', mode, ok: g.ok, reasons: g.reasons, sha256: l.sha256 });
  if (!g.ok) { process.exitCode = 2; throw new Error('source gate failed'); }

  // 1b. RQ-005 inputs. The fingerprint store and the Tafseer record hold no Tafseer text.
  let fingerprints: FingerprintFile | null = null;
  let tRecord: TafseerRecord | null = null;
  // RQ-007 AC18 (release builds only): which Tafseer parts passed their own release check.
  let tafseerParts: { ar: boolean; en: boolean } | null = null;
  if (tf.on) {
    const srcCounts = [0];
    for (const a of loadSource(recordPath).list) srcCounts[a.sora] = a.aya_no;
    if (tf.fingerprints) {
      fingerprints = readJson<FingerprintFile>(tf.fingerprints);
      const p = checkFingerprints(fingerprints, srcCounts);
      log({ step: 'tafseer-fingerprints', entries: fingerprints?.entries?.length ?? 0, problems: p });
      if (p.length) { process.exitCode = 2; throw new Error('fingerprint store is not valid'); }
    }
    if (tf.record) tRecord = readJson<TafseerRecord>(tf.record);
    if (mode === 'release') {
      const rep = await runTafseerCheck({ recordPath, record: tRecord, fingerprints, env: process.env as QfSecrets, mode: 'release' });
      // Counts only in the log; the reviewer list (Tafseer phrases) is never written by the build.
      const { reviewerList, ...short } = rep;
      log({ step: 'tafseer-release-check', ...short, reviewerList: reviewerList.length });
      // RQ-007 AC18: a failing part is held back and does not block the other part. With no part
      // passing, the build fails (an Arabic-only record behaves exactly as before kit v34).
      if (!rep.ok && !rep.english.ok) { process.exitCode = 2; throw new Error('Tafseer release check failed'); }
      tafseerParts = { ar: rep.ok, en: rep.english.ok };
    }
  }
  log({ step: 'tafseer-flag', tafseer: tf.on });
  log({ step: 'audio-flag', audio: au.on, record: !!au.record });

  // Astro empties its output folder before a build. Rule 2 forbids deleting anything, so each
  // build must go to a new or empty folder.
  if (existsSync(outDir) && readdirSync(outDir).length) throw new Error('output folder is not empty; use a new --out folder (nothing is deleted)');
  const inRepo = !relative(ROOT, outDir).startsWith('..');
  if (inRepo && !/synthetic/i.test(l.record.name)) throw new Error('output for real source data must be outside the public repository');

  // 2. Source bytes and search index (format unchanged from the prototype).
  const src = loadSource(recordPath);
  const idx = writeIndex(src, join(outDir, 'search-index.bin'));
  const textSection = Buffer.concat(src.slices);
  const after = readRecord(recordPath).sha256;
  log({ step: 'index', ...idx.stats, sha256: sha256(idx.buf), sourceUnchanged: after === l.sha256, textSectionSha256: sha256(textSection) });
  if (after !== l.sha256) throw new Error('source file changed during build');

  // 3. Astro static pages.
  process.env.RIFQ_RECORD = recordPath;
  process.env.RIFQ_MODE = mode;
  process.env.RIFQ_SITE_OUT = join(outDir, 'site');
  process.env.RIFQ_TAFSEER = tf.on ? 'on' : 'off';
  process.env.RIFQ_AUDIO = au.on ? 'on' : 'off';
  // RQ-009 v0.3 (D-286): page mode in development builds only (AC50, AC124). The page boundaries are
  // checked here first (AC7, AC49: the build stops naming the page or ayah), and the browser gets
  // the first ayah of each page only.
  const pagesOn = mode !== 'release';
  process.env.RIFQ_PAGES = pagesOn ? 'on' : 'off';
  let mushaf: ReturnType<typeof pagesOf> = [];
  if (pagesOn) {
    mushaf = pagesOf(src.list);
    process.env.RIFQ_PAGE_STARTS = JSON.stringify(pageStarts(mushaf));
  } else process.env.RIFQ_PAGE_STARTS = 'null';
  log({ step: 'pages-flag', pages: pagesOn, ...(pagesOn ? { pages604: mushaf.length - 1, ayat: mushaf.reduce((n, p) => n + p.length, 0) } : {}) });
  // Kit v45 (D-339 A context, RQ-009 AC50, RQ-011 AC6): the page numbers come from the development
  // copy unless the record is approved and names `page` among the fields from the official file.
  const pagesDev = !(l.record.status === 'approved' && (l.record.fields?.fromOfficial ?? []).includes('page'));
  process.env.RIFQ_PAGES_DEV = pagesDev ? 'on' : 'off';
  // Kit v45 (D-342 A; change note AC134, AC144, P-31): the surah list data for the reader header's
  // surah list (number, names, ayah count, first juz; the search forms used for matching only), from
  // the approved file, compiled into the shared client module (src/site/client/meta.ts): no request.
  // RQ-011 (D-343 A, AC6, AC73): My journey only in builds with page mode (development builds; a
  // release build waits for the official page field and the privacy wording). AC90, AC91: the
  // journey's tables (position, page, surah, juz of each ayah) must equal the file's.
  const sl = surahsOf(src.list);
  const journeyOn = pagesOn;
  const meta = {
    c: [0, ...sl.map((x) => x.items.length)], ar: ['', ...sl.map((x) => x.ar)], en: ['', ...sl.map((x) => x.en)],
    f: ['', ...sl.map((x) => foldName(x.ar))], k: [['', ''], ...sl.map((x) => enKeys(x.en))], j: [0, ...sl.map((x) => x.items[0]?.jozz ?? 0)],
    js: juzStarts(src.list),
  };
  process.env.RIFQ_META = JSON.stringify(meta);
  process.env.RIFQ_FLAGS = JSON.stringify({ pd: pagesDev, jn: journeyOn });
  process.env.RIFQ_JOURNEY = journeyOn ? 'on' : 'off';
  let journeyBad = false;
  if (journeyOn) {
    const tb = makeTables(meta.c, pageStarts(mushaf), meta.js);
    const problems = checkTables(tb, src.list);
    journeyBad = problems.length > 0;
    log({ step: 'journey-tables', ayat: tb.n, pages: 604, surahs: meta.c.length - 1, juz: new Set(Array.from(tb.juzOf)).size, problems });
  }
  log({ step: 'client-meta', bytes: Buffer.byteLength(process.env.RIFQ_META), pagesDev, journey: journeyOn });
  // Kit v48: the city list (with prayer times only).
  let citiesBad = false;
  process.env.RIFQ_CITIES = 'null';
  if (journeyOn && cities) {
    const raw = readFileSync(resolve(cities));
    const c = checkCities(JSON.parse(raw.toString('utf8')));
    citiesBad = c.problems.length > 0;
    const list = compactCities(c.ok);
    process.env.RIFQ_CITIES = JSON.stringify(list);
    const per = (cc: string) => list.filter((x) => x[3] === cc).length;
    log({ step: 'cities', file: sha256(raw), rows: list.length, arabicNames: list.filter((x) => x[2]).length, problems: c.problems, bytes: Buffer.byteLength(process.env.RIFQ_CITIES), gulf: { SA: per('SA'), AE: per('AE'), KW: per('KW'), QA: per('QA'), BH: per('BH'), OM: per('OM') } });
  } else log({ step: 'cities', rows: 0, note: journeyOn ? 'no --cities file: empty list' : 'no prayer times in this build' });
  // Kit v51 (RQ-014): the duas and adhkar, only with --duas (the private hisnmuslim.com files,
  // D-434), in a release only with Hamzeh's approval file (AC8, D-440 A). Without them, no duas page,
  // card, data or code is built (AC7, AC79: the takedown path is a build without --duas).
  const duas = duasOpts ? makeDuasView(duasOpts, src.list, mode, outDir, log) : null;
  if (!duasOpts) log({ step: 'duas', left: 'out', reason: 'no --duas' });
  process.env.RIFQ_DUAS = duas ? 'on' : 'off';
  process.env.RIFQ_DUAS_VIEW = duas ? duas.path : '';
  // Kit v58 (RQ-015, D-667): the Quran Atlas, only with --atlas <private config>; in a release only with
  // Hamzeh's approval whose fingerprints equal what is built (AT6). Without it, no Atlas page, Home row,
  // Sources section, data or code (AT7: the takedown path is a build without --atlas).
  const atlas = atlasOpts ? makeAtlas(atlasOpts, src.list, mode, outDir, log) : null;
  if (!atlasOpts) log({ step: 'atlas', left: 'out', reason: 'no --atlas' });
  process.env.RIFQ_ATLAS = atlas ? 'on' : 'off';
  process.env.RIFQ_ATLAS_VIEW = atlas ? atlas.path : '';
  // Kit v57 (D-579, D-583, D-592): the ayah of the hour, only with --ayah-hour <list> (made by
  // scripts/ayah-hour-measure.ts for this Quran file and these fonts; refused otherwise).
  const ah = ahList ? ayahHourCheck(resolve(ahList), l.sha256 ?? '', log) : null;
  process.env.RIFQ_AH_N = ah ? String(ah.list.items.length) : '0';
  // Kit v57.1 (D-678 A): the card's reserve steps from the list (Home.astro writes them as CSS).
  process.env.RIFQ_AH_RESERVE = ah ? JSON.stringify(ah.list.reserve.steps) : '[]';
  const dAudio = duasAudioPart(da, duasOpts, duas, au.on, mode, outDir, log);
  process.env.RIFQ_DUAS_AUDIO = dAudio ? 'on' : 'off';
  process.env.RIFQ_DUAS_AUDIO_MAP = dAudio ? dAudio.mapPath : '';
  // Kit v54 (D-492): the two Home duas cards and hub lists only with a tags file that tags every chapter.
  process.env.RIFQ_DUAS_SPLIT = duas?.view.tags ? 'on' : 'off';
  // Kit v52 (D-468 B): the commit the build is made from, for the review page's decisions file (git
  // gets a small environment: this process's holds the build data, too large for a child).
  try { process.env.RIFQ_COMMIT = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: dirname(fileURLToPath(import.meta.url)), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '' } }).trim(); }
  catch (e) { process.env.RIFQ_COMMIT = ''; log({ step: 'commit', error: String((e as Error).message).slice(0, 200) }); }
  process.env.ASTRO_TELEMETRY_DISABLED = '1';
  const { build: astroBuild } = await import('astro');
  // Astro puts its temporary prerender bundle inside outDir only when outDir "starts with" the
  // working folder, compared as plain strings. A sibling such as /x/rifq-app/... starts with /x/rifq
  // but is outside it, so the bundle lands where node_modules cannot be found. In that case the
  // build runs from node_modules, whose .astro folder is then used for the temporary bundle.
  const cwd = process.cwd();
  const siteOut = join(outDir, 'site');
  const prefixClash = siteOut.startsWith(cwd) && !siteOut.startsWith(cwd.endsWith(sep) ? cwd : cwd + sep);
  if (prefixClash) process.chdir(join(ROOT, 'node_modules'));
  try { await astroBuild({ root: ROOT, logLevel: 'warn' }); } finally { process.chdir(cwd); }

  // 4. Security headers with hashes for every inline script and style.
  // Kit v47 (RQ-013 AC12, D-376 A): geolocation=(self) only in builds with prayer times (the journey's).
  // Kit v54 (D-510 A): the duas audio link check page (development builds with the duas) may load
  // the links' hosts; no other page changes.
  const devMedia = mode !== 'release' && duas?.view.audio?.length ? { path: '/dev/duas-audio-check/', origins: audioOrigins(duas.view.audio) } : null;
  // Kit v56 (D-572 A, P-17): the id -> URL map the pages load on first use, and the duas service worker
  // (one static file per interface, named after this build's files), only with --duas-audio.
  const ahFiles = ah ? writeAyahHourFiles(join(outDir, 'site'), ah.list, src.list, src.slices, log) : null;
  const swInfo = dAudio ? writeDuasAudioFiles(join(outDir, 'site'), dAudio.mapPath, log) : null;
  // Kit v56 (D-600 B): with --duas-audio, media-src adds the host and blob: on every page, connect-src
  // the host on the duas pages only (scripts/headers.ts, the one switch point).
  const hdr = writeHeaders(join(outDir, 'site'), { ...(au.on ? { audioOrigin: AUDIO_ORIGIN } : {}), geolocationSelf: journeyOn, ...(devMedia ? { devMedia } : {}), ...(dAudio ? { duasAudio: { origin: AUDIO_ORIGIN_HISN } } : {}) });
  log({ step: 'headers', inlineScripts: hdr.scripts, inlineStyles: hdr.styles });

  // 5. Byte comparison of every ayah in both routes, and the client JavaScript scan.
  const reports = checkBuilt(src, join(outDir, 'site'), tf.on ? [...READER_ROUTES, ...TAFSEER_ROUTES] : READER_ROUTES);
  const js = scanClientJs(src, join(outDir, 'site'));
  // Kit v39 (P-23, AC107): reader routes also say how many ayat got the ornament and list (by
  // reference only) those that did not.
  for (const r of reports) log({ step: 'bytes', route: r.route, pages: r.pages, ayat: r.ayat, equal: r.equal, mismatches: r.mismatches.length, refErrors: r.refErrors.length, ...(r.ornament !== undefined ? { ornament: r.ornament, noOrnament: r.plain } : {}) });
  log({ step: 'client-js', files: js.files, ayatFound: js.hits });
  // Kit v43 (RQ-009 AC108 to AC110, AC124): the Mushaf pages in development builds; none in release.
  const mush = pagesOn ? checkMushaf(src, join(outDir, 'site')) : [];
  for (const r of mush) log({ step: 'mushaf-bytes', route: r.route, pages: r.pages, ayat: r.ayat, equal: r.equal, mismatches: r.mismatches.length, refErrors: r.refErrors.length, flowErrors: r.flowErrors.length, firstProblems: [...r.refErrors, ...r.mismatches, ...r.flowErrors].slice(0, 5) });
  const mushafLeak = !pagesOn && (existsSync(join(outDir, 'site', 'page')) || existsSync(join(outDir, 'site', 'en', 'page')));
  if (!pagesOn) log({ step: 'mushaf-release', pageFolders: mushafLeak });
  const mushBad = mushafLeak || mush.some((r) => r.pages !== 604 || r.ayat !== src.list.length || r.equal !== src.list.length || r.refErrors.length || r.mismatches.length || r.flowErrors.length);
  // AC46: the number of static files (free plan: 20,000 per Worker version).
  let nFiles = 0;
  const countFiles = (d: string) => { for (const n of readdirSync(d, { withFileTypes: true })) { if (n.isDirectory()) countFiles(join(d, n.name)); else nFiles++; } };
  countFiles(join(outDir, 'site'));
  log({ step: 'static-files', files: nFiles, limit: 20000 });
  // Development pages: the font check shows a fixed set of ayat, which must be the source bytes.
  let devBad = false;
  if (mode !== 'release') {
    const fc = join(outDir, 'site', 'dev', 'font-check', 'index.html');
    const got = existsSync(fc) ? extractAyat(readFileSync(fc)) : [];
    const byRef = new Map<string, Buffer>(src.list.map((a, n) => [`${a.sora}:${a.aya_no}`, src.slices[n]]));
    const bad = got.filter((g) => !byRef.has(g.ref) || !sameBytes(g.bytes, byRef.get(g.ref)!)).length;
    devBad = !got.length || bad > 0;
    log({ step: 'bytes-font-check', ayat: got.length, mismatches: bad });
    // Kit v44 (D-285 A): /dev/text-check/ shows, for the ayat that differ in more than the open
    // tanween encoding, the development file's text (data-d) and the official text (data-o). Each must
    // be the bytes of that file, and the page must list exactly the ayat the comparison finds.
    const devFile = loadDevelopmentFile(l);
    const tcf = join(outDir, 'site', 'dev', 'text-check', 'index.html');
    if (devFile) {
      const tc = compareTexts(src.list, devFile.list);
      const html = existsSync(tcf) ? readFileSync(tcf) : Buffer.alloc(0);
      const o = extractAyat(html, 'data-o'), d = extractAyat(html, 'data-d');
      const idx = new Map<string, number>(src.list.map((a, n) => [`${a.sora}:${a.aya_no}`, n]));
      const want = tc.other.map((r) => r.ref).join(',');
      const badO = o.filter((g) => !idx.has(g.ref) || !sameBytes(g.bytes, src.slices[idx.get(g.ref)!])).length;
      const badD = d.filter((g) => !idx.has(g.ref) || !sameBytes(g.bytes, devFile.slices[idx.get(g.ref)!])).length;
      const listOk = o.map((g) => g.ref).join(',') === want && d.map((g) => g.ref).join(',') === want;
      log({ step: 'bytes-text-check', ayat: tc.ayat, identical: tc.identical, tanweenOnly: tc.tanween, other: tc.other.length, pages: tc.pages, pageDiffs: tc.pageDiffs, shownOfficial: o.length, shownDevelopment: d.length, mismatches: badO + badD, listOk });
      if (badO + badD > 0 || !listOk || !o.length) devBad = true;
    } else log({ step: 'bytes-text-check', page: existsSync(tcf), note: 'the record names no development file' });
  } else {
    // Kit v44: no development page in a release build (the text-check page above all).
    const leak = existsSync(join(outDir, 'site', 'dev'));
    log({ step: 'dev-pages-release', devFolder: leak });
    if (leak) devBad = true;
  }
  // D-157: no letters-only ayah (either form) in any static file the site serves.
  const lettersScan = tf.on ? checkLettersNotServed(src.list, join(outDir, 'site')) : null;
  if (lettersScan) log({ step: 'letters-not-served', files: lettersScan.files, probes: lettersScan.probes, hits: lettersScan.hits.length });
  // Kit v53 (D-477 A): no decision IDs in reader-facing strings or pages (development pages excluded).
  const idStrings = stringsWithIds();
  const idPages = pagesWithIds(join(outDir, 'site'));
  log({ step: 'decision-ids', strings: idStrings, pages: idPages.files, hits: idPages.hits.slice(0, 20), hitCount: idPages.hits.length });
  // Kit v48 (RQ-013 AC74): the GeoNames credit on both prayer settings pages, in builds with prayer times.
  let creditBad = false;
  if (journeyOn) {
    const credit = (l: 'ar' | 'en', f: string) => existsSync(f) && readFileSync(f, 'utf8').includes(t(l, 'geonamesCredit'));
    const okAr = credit('ar', join(outDir, 'site', 'settings', 'prayer', 'index.html')), okEn = credit('en', join(outDir, 'site', 'en', 'settings', 'prayer', 'index.html'));
    creditBad = !okAr || !okEn;
    log({ step: 'geonames-credit', ar: okAr, en: okEn });
  }
  const journeyLeak = !journeyOn && (existsSync(join(outDir, 'site', 'journey')) || existsSync(join(outDir, 'site', 'en', 'journey')));
  // Kit v46 (D-353, RQ-011 AC6 "not in the build", QA v45 FIND-DP): no journey code in the JavaScript
  // or pages of a build without the journey: no file named after a journey module, and none of the
  // journey's storage key, string keys or markup markers in any .js or .html file.
  const journeyCode = journeyOn ? null : journeyCodeIn(join(outDir, 'site'));
  if (!journeyOn) log({ step: 'journey-release', journeyFolders: journeyLeak, journeyFiles: journeyCode!.files, journeyHits: journeyCode!.hits });
  // Kit v51 (RQ-014 AC6, AC7, AC17): the duas pages equal their sources; a build without them has none.
  const duasBad = duas ? !checkDuasBuilt(duas.view, src.list, src.slices, join(outDir, 'site'), log) : false;
  // Kit v55 (D-512, D-513): the basmala line above each surah equals the head of 1:1, in the right places.
  const bas = checkBasmalaBuilt(join(outDir, 'site'), src.list, pagesOn);
  log({ step: 'basmala', ...bas });
  const duasLeft = duas ? null : duasCodeIn(join(outDir, 'site'));
  if (duasLeft) log({ step: 'duas-left-out', folders: duasLeft.folders, hits: duasLeft.hits });
  // Kit v56 (AC92, AC137): without --duas-audio no audio file is served; with it, no page holds a URL
  // of the host's files (P-17: ids only; the map JSON is the one file with them). AC139: sizes.
  const audioBad = checkDuasAudioBuilt(join(outDir, 'site'), !!dAudio, log);
  // Kit v58 (AT7, AT9): the Atlas pages' ayat equal RIFQ's file; a build without the Atlas has none of it.
  const atlasBad = atlas ? !checkAtlasBuilt(atlas.view, src.list, src.slices, join(outDir, 'site'), log) : false;
  const atlasLeft = atlas ? null : atlasCodeIn(join(outDir, 'site'));
  if (atlasLeft) log({ step: 'atlas-left-out', folders: atlasLeft.folders, hits: atlasLeft.hits });
  // Kit v58.1 (D-706 A, SEC-05): scripts in _astro/ that no page reaches. Reported here; not yet a
  // failure, because a release still has the chunks of features it leaves out (the Mushaf page
  // script and tools, the Tafseer view, the duas audio module): those follow in the next kit, and then
  // any orphan fails the build.
  const orphans = orphanChunks(join(outDir, 'site'));
  log({ step: 'orphan-chunks', scripts: orphans.scripts, reached: orphans.reached, orphans: orphans.orphans });
  const bad0 = !bas.ok || audioBad || atlasBad || (atlasLeft !== null && (atlasLeft.folders.length > 0 || atlasLeft.hits.length > 0)) || (ahFiles !== null && !ahFiles.ok) || idStrings.length > 0 || idPages.hits.length > 0 || duasBad || (duasLeft !== null && (duasLeft.folders.length > 0 || duasLeft.hits.length > 0)) || citiesBad || creditBad || journeyBad || journeyLeak || (journeyCode !== null && (journeyCode.files.length > 0 || journeyCode.hits.length > 0)) || mushBad || nFiles >= 20000 || (lettersScan?.hits.length ?? 0) > 0 || reports.some((r) => r.mismatches.length || r.refErrors.length || r.equal !== src.list.length) || js.hits > 0;

  // 6. Local Worker entry and configs.
  // Kit v32 (Cloudflare CPU): the letters-only matching data (D-157, Worker bundle only) and the
  // D-081 hashes as one binary Data module next to search-index.bin (src/core/worker-data.ts), so the
  // Worker's startup no longer parses them as a 6.9 MB object literal. Never written into site/.
  // Kit v33 (D-169 A): the module gets a build ID (SHA-256 of its content) in its header, and the
  // same ID, its size and its section table go into the Worker config (workerData), so the Worker
  // refuses to start with a module from another build (src/core/worker-data-stamp.ts).
  const data0 = encodeWorkerData({
    letters: tf.on ? packLetters([0, ...surahCounts(src.list)], { uthmani: src.list.map((a) => lettersOnly(bareAyah(a.aya_text))), emlaey: src.list.map((a) => lettersOnly(a.aya_text_emlaey ?? '')) }).forms : null,
    hashes: mode !== 'release' ? { full: src.slices.map((b) => sha256(b)), bare: src.list.map((a) => sha256(Buffer.from(bareAyah(a.aya_text), 'utf8'))) } : null,
  });
  const { bin: data, stamp: workerData } = stampWorkerData(data0, sha256(Buffer.from(data0)));
  // With the gate on, the Worker runs first for every path and sets the asset headers itself.
  const cfg = {
    dev: mode !== 'release', gate: gateOn,
    ...(devMedia && gateOn ? { devMedia } : {}),
    ...(dAudio && gateOn ? { duasAudio: { origin: AUDIO_ORIGIN_HISN } } : {}),
    record: { name: l.record.name, edition: l.record.edition, status: l.record.status },
    // The Worker gets the base policy and adds media-src itself to every page but /dev/ (AC39 v1.3).
    ...(gateOn ? { assetHeaders: { ...hdr.headers, 'Content-Security-Policy': hdr.basePolicy } } : {}),
    tafseer: tf.on,
    // RQ-006: ayah counts for the timing check, and the recorded production check if given.
    ...(au.on ? { audio: true, counts: [0, ...surahCounts(src.list)], audioRecord: au.record ? readJson<AudioRecord>(au.record) : null } : {}),
    // D-081 (development builds only): two SHA-256 hashes per ayah of the approved file's bytes, as
    // stored and with the D-068 ending cut. Hashes only; no text goes to the Worker.
    // D-084 quote check page and (D-156 A) the D-149 display marks, in every build with Tafseer on:
    // the approved text in letters-only form, one string per ayah, from aya_text and (D-085)
    // aya_text_emlaey. Never displayed and never served: D-157 counts this Worker bundle as private
    // storage. The approved file's SHA-256 and the matching code's version go into the cache key.
    // checkLettersNotServed (below) proves none of it is in the static files.
    // Packed at build time (packLetters), so a cold Worker joins and maps nothing (D-156 A timing).
    // Kit v32: the packed data itself goes into worker-data.bin (below), not into this config.
    ...(tf.on ? { lettersQuran: { counts: [0, ...surahCounts(src.list)], sha256: l.sha256, checkVersion: checkVersion() } } : {}),
    ...(mode !== 'release' ? { verifyHashes: { counts: [0, ...surahCounts(src.list)] } } : {}),
    ...(tf.on ? {
      counts: [0, ...surahCounts(src.list)],
      fingerprints: fingerprints ?? { format: 'rifq-tafseer-fingerprints/1', entries: [] },
      // AC7: edition and publisher come only from the record approved by Hamzeh, never from an agent.
      tafseerSource: tRecord ? { title: tRecord.title ?? undefined, author: tRecord.author ?? undefined, edition: tRecord.edition ?? undefined, publisher: tRecord.publisher ?? undefined } : null,
      // RQ-007 AC14 (D-140 C): the English work's fields from Hamzeh's record only.
      ...(tRecord?.english ? { tafseerEnSource: Object.fromEntries((['edition', 'publisher', 'translator', 'abridgement', 'original'] as const).filter((k) => typeof tRecord!.english![k] === 'string').map((k) => [k, tRecord!.english![k]])) } : {}),
      ...(tafseerParts ? { tafseerParts } : {}),
    } : {}),
    workerData,
  };
  log({ step: 'gate-flag', gate: gateOn });
  writeFileSync(join(outDir, 'worker-config.json'), JSON.stringify(cfg, null, 2));
  writeFileSync(join(outDir, 'worker-data.bin'), data);
  log({ step: 'worker-data', bytes: data.length, sha256: sha256(Buffer.from(data)), buildId: workerData.id, sections: Object.keys(workerData.sections).length });
  writeFileSync(join(outDir, 'entry.ts'), `// Generated by scripts/build.ts. Local use only.
import idx from './search-index.bin';
import data from './worker-data.bin';
import cfg from './worker-config.json';
import { makeWorker } from ${JSON.stringify(join(ROOT, 'src/worker/app.ts'))};
import { withWorkerData } from ${JSON.stringify(join(ROOT, 'src/worker/bundle-data.ts'))};
export default makeWorker(idx as ArrayBuffer, withWorkerData(cfg, data as ArrayBuffer));
`);
  // The e2e config has high limits so tests that send many refused requests are not locked out;
  // wrangler.jsonc has the real limits (120 searches, 10 failed sign-ins per minute).
  for (const [file, limit, name, auth, tl] of [['wrangler.jsonc', 120, 'rifq-local', AUTH_LIMIT_PER_MINUTE, TAFSEER_LIMIT_PER_MINUTE], ['wrangler.e2e.jsonc', 1000, 'rifq-local-e2e', 1000, 1000]] as const) {
    writeFileSync(join(outDir, file), JSON.stringify(localWranglerConfig(name, limit, gateOn, auth, tf.on ? tl : null, au.on ? (name === 'rifq-local' ? AUDIO_LIMIT_PER_MINUTE : 1000) : null), null, 2));
  }

  const summary = {
    mode, gate: gateOn, tafseer: tf.on, fingerprintEntries: fingerprints?.entries.length ?? 0, record: cfg.record, sourceSha256: l.sha256, indexSha256: sha256(idx.buf), index: idx.stats,
    rulesAwaitingD012Reviewer: RULES_AWAITING_D012_REVIEWER,
    bytes: reports.map((r) => ({ route: r.route, pages: r.pages, ayat: r.ayat, equal: r.equal, mismatches: r.mismatches, refErrors: r.refErrors })),
    clientJs: js, csp: hdr.csp, ayahHour: ah ? { n: ah.list.items.length, listSha256: ah.sha, perLines: ah.perLines, seed: ah.list.seed, engines: ah.list.settings.engines, fonts: ah.list.settings.fonts, files: ahFiles?.files ?? 0, reserve: ah.list.reserve.steps } : null, duasAudio: dAudio ? { report: dAudio.report, hisnAudioSha256: dAudio.sha, overridesSha256: dAudio.overridesSha, serviceWorker: swInfo } : null, atlas: atlas ? { draft: atlas.view.draft, approval: atlas.view.approval, fingerprints: atlas.view.fingerprints, places: atlas.view.places.length, prophets: atlas.view.prophets.length, ayat: atlas.view.prophets.reduce((n, p) => n + p.ayat.length, 0) } : null, seconds: Math.round((performance.now() - t0) / 10) / 100,
  };
  mkdirSync(join(outDir, 'reports'), { recursive: true });
  writeFileSync(join(outDir, 'reports', 'build-summary.json'), JSON.stringify(summary, null, 2));
  const bad = bad0 || devBad;
  log({ step: 'done', ok: !bad, seconds: summary.seconds });
  if (bad) { process.exitCode = 3; throw new Error('byte comparison or client JavaScript scan failed'); }
  return summary;
}

// Kit v56 (RQ-014 v1.3 R1, R10): the audio part. Null (no audio part, no CSP change, no
// hisn-audio.json; the pages get the D-573 clean-up) without --duas-audio, without the duas, or in a
// release whose R10 gates are not all recorded (AC136: the log names the missing gates).
export function duasAudioPart(da: DuasAudioOpts, duasOpts: DuasOpts | null, duas: ReturnType<typeof makeDuasView>, audio: boolean, mode: Mode, outDir: string, log: (o: object) => void) {
  if (!da.on) { log({ step: 'duas-audio', on: false, reason: 'no --duas-audio' }); return null; }
  // R10: it needs --duas and the audio flag; without them there is no audio part (logged).
  if (!duasOpts) { log({ step: 'duas-audio', on: false, reason: 'no --duas' }); return null; }
  if (!audio) { log({ step: 'duas-audio', on: false, reason: 'no --audio on' }); return null; }
  if (!duas) { log({ step: 'duas-audio', on: false, reason: 'no duas in this build' }); return null; }
  const view = duas.view;
  // AC85, R1.4: data equals the D-533 data SHA-256 (the approval file, when given).
  if (duasOpts.approval) {
    const ap = JSON.parse(readFileSync(duasOpts.approval, 'utf8')) as Record<string, string>;
    if (ap.data !== view.fingerprints.data) { process.exitCode = 2; throw new Error('duas audio check failed: data (the approval data SHA-256 differs)'); }
  }
  const sizes = new Map<string, number>();
  if (da.sizes) {
    const ex = JSON.parse(readFileSync(da.sizes, 'utf8')) as { links?: { url: string; result?: { size?: unknown } | null }[] };
    for (const l of ex.links ?? []) { const n = l.result?.size; if (typeof n === 'number' && n > 0) { sizes.set(l.url, n); sizes.set(l.url.replace(/^http:/, 'https:'), n); } }
  }
  const ovRaw = da.overrides ? readFileSync(da.overrides) : Buffer.from('[]\n');
  const overrides = JSON.parse(ovRaw.toString('utf8')) as Override[];
  if (!Array.isArray(overrides)) throw new Error('duas audio check failed: override-form (the overrides file is not a list)');
  const r = buildHisnAudio({
    links: hisnAudio(duasOpts.src), data: view.fingerprints.data, sizes, overrides,
    items: view.items.map((i) => ({ id: i.id, chapter: i.chapter, shownQuran: i.shown === 'quran', hidden: i.shown === 'hidden' })), chapters: view.chapters.map((c) => c.id),
  });
  const fileBuf = Buffer.from(JSON.stringify(r.file, null, 1) + '\n');
  const sha = sha256(fileBuf), overridesSha = sha256(ovRaw);
  const noBytes = [...r.file.items, ...r.file.chapters].filter((e) => e.bytes === null).length;
  log({ step: 'duas-audio-check', errors: r.errors, ...r.report, sizesFrom: da.sizes ? 'check export' : 'none', withoutBytes: noBytes, hisnAudioSha256: sha, overridesSha256: overridesSha, overrides: overrides.length });
  if (r.errors.length) { process.exitCode = 2; throw new Error(`duas audio check failed: ${r.errors.slice(0, 8).join('; ')}`); }
  if (mode === 'release') {
    let fingerprintsMatch = false;
    if (da.approval) { const ap = JSON.parse(readFileSync(da.approval, 'utf8')) as Record<string, string>; fingerprintsMatch = ap.hisnAudio === sha && ap.overrides === overridesSha; }
    const missing = missingGates({ duasReleased: true, fingerprintsMatch });
    if (missing.length) { log({ step: 'duas-audio', on: false, mode, missingGates: missing }); return null; }
  }
  // R1.6: private, next to the site (never inside it, never in the repository).
  writeFileSync(join(outDir, 'hisn-audio.json'), fileBuf);
  const mapPath = join(outDir, 'duas-audio-map.json');
  writeFileSync(mapPath, JSON.stringify(r.map));
  log({ step: 'duas-audio', on: true, mode, file: 'hisn-audio.json', itemPlays: r.report.itemPlays, chapterPlays: r.report.chapterPlays });
  return { mapPath, sha, overridesSha, report: r.report };
}

// The served audio files: site/duas/audio-map.json and the two service workers. The worker's version
// is a hash of every other file of the site, so any change to the site gives a new worker and a new
// page cache (no mixed old and new files).
export function writeDuasAudioFiles(site: string, mapPath: string, log: (o: object) => void) {
  const map = readFileSync(mapPath);
  writeFileSync(join(site, 'duas', 'audio-map.json'), map);
  const files: string[] = [];
  const walk = (d: string) => { for (const n of readdirSync(d, { withFileTypes: true })) { const f = join(d, n.name); if (n.isDirectory()) walk(f); else if (n.name !== 'sw.js') files.push(f); } };
  walk(site);
  files.sort();
  const version = sha256(Buffer.from(files.map((f) => `${relative(site, f)}\n${sha256(readFileSync(f))}`).join('\n'))).slice(0, 16);
  // esbuild runs as a child process, which gets this process's environment: the large build data in
  // it (RIFQ_META, RIFQ_CITIES, ...) is set aside for the call (E2BIG otherwise), then put back.
  const big = Object.entries(process.env).filter(([, v]) => (v?.length ?? 0) > 4096);
  for (const [k] of big) delete process.env[k];
  let out: ReturnType<typeof buildSync>;
  try { out = buildSync({ entryPoints: [join(ROOT, 'src/site/sw/duas-sw.ts')], bundle: true, format: 'iife', minify: true, write: false, target: 'es2020', define: { __SW_VERSION__: JSON.stringify(version), __SW_QURAN__: 'false' }, legalComments: 'none' }); }
  finally { for (const [k, v] of big) process.env[k] = v; }
  const code = Buffer.from(out.outputFiles![0].text);
  for (const d of [join(site, 'duas'), join(site, 'en', 'duas')]) writeFileSync(join(d, 'sw.js'), code);
  const info = { version, bytes: code.length, sha256: sha256(code), mapBytes: map.length, quranChaptersCached: false };
  log({ step: 'duas-audio-files', ...info });
  return info;
}

// AC92, AC137, AC139 and P-17.
export function checkDuasAudioBuilt(site: string, on: boolean, log: (o: object) => void): boolean {
  const served = [join(site, 'duas', 'audio-map.json'), join(site, 'duas', 'sw.js'), join(site, 'en', 'duas', 'sw.js')].filter(existsSync).map((f) => relative(site, f));
  const urlHits: string[] = [];
  let chunk = { file: '', gzip: 0 };
  const pages: Record<string, number> = {};
  const walk = (d: string) => {
    for (const n of readdirSync(d, { withFileTypes: true })) {
      const f = join(d, n.name);
      if (n.isDirectory()) { walk(f); continue; }
      if (!/\.(html|js|css|json)$/.test(n.name) || n.name === 'audio-map.json' || relative(site, f).startsWith(`dev${sep}`)) continue;
      const b = readFileSync(f);
      if (/hisnmuslim\.com\/audio\//.test(b.toString('utf8'))) urlHits.push(relative(site, f));
      if (on && n.name.endsWith('.js') && b.includes('audio-map.json') && !n.name.startsWith('sw')) { const g = gzipSync(b).length; if (g > chunk.gzip) chunk = { file: relative(site, f), gzip: g }; }
    }
  };
  walk(site);
  for (const c of [27, 28, 1]) for (const l of ['', 'en/']) { const f = join(site, l, 'duas', String(c), 'index.html'); if (existsSync(f)) pages[`${l}duas/${c}`] = gzipSync(readFileSync(f)).length; }
  const bad = on ? urlHits.length > 0 || served.length !== 3 : served.length > 0;
  log({ step: 'duas-audio-built', on, served, pagesWithUrls: urlHits.slice(0, 10), urlHitCount: urlHits.length, audioChunk: chunk, chapterPagesGzip: pages, ok: !bad });
  return bad;
}

// D-156 A: the version of the matching code. Any change to these files gives new marks a new cache
// key, so marks made by older code are never read (AC31).
export const MATCHING_FILES = ['src/core/tafseer-quotes.ts', 'src/core/tafseer-marks.ts', 'src/core/tafseer-html.ts', 'src/core/variants.ts', 'src/core/presentation-forms.ts', 'src/core/search-config.ts', 'src/core/worker-data.ts'];
export function checkVersion(): string {
  const all = Buffer.concat(MATCHING_FILES.map((f) => readFileSync(join(ROOT, f))));
  return `m${MARKS_VERSION}-${sha256(all).slice(0, 16)}`;
}

function surahCounts(list: { sora: number; aya_no: number }[]): number[] {
  const c: number[] = [];
  for (const a of list) c[a.sora - 1] = a.aya_no;
  return c;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const mode = arg('mode', 'development') as Mode;
  const i = process.argv.indexOf('--gate');
  const ti = process.argv.indexOf('--tafseer');
  const tv = ti >= 0 ? process.argv[ti + 1] : (mode === 'release' ? 'off' : 'on');
  if (tv !== 'on' && tv !== 'off') throw new Error('--tafseer must be on or off');
  const fi = process.argv.indexOf('--fingerprints'), ri = process.argv.indexOf('--tafseer-record');
  const tf: TafseerOpts = { on: tv === 'on', fingerprints: fi >= 0 ? process.argv[fi + 1] : undefined, record: ri >= 0 ? process.argv[ri + 1] : undefined };
  const ai = process.argv.indexOf('--audio'), ari = process.argv.indexOf('--audio-record');
  const av = ai >= 0 ? process.argv[ai + 1] : (mode === 'release' ? 'off' : 'on');
  if (av !== 'on' && av !== 'off') throw new Error('--audio must be on or off');
  const au: AudioOpts = { on: av === 'on', record: ari >= 0 ? process.argv[ari + 1] : undefined };
  const ci = process.argv.indexOf('--cities');
  // Kit v51 (RQ-014 AC1): --duas <download folder> --duas-record <record> [--duas-mapping <file>]
  // [--duas-titles <file>] [--duas-approval <file>].
  const opt = (k: string) => { const j = process.argv.indexOf(k); return j >= 0 ? process.argv[j + 1] : undefined; };
  const du: DuasOpts | null = opt('--duas') ? { src: opt('--duas') as string, record: opt('--duas-record') ?? '', mapping: opt('--duas-mapping'), titles: opt('--duas-titles'), approval: opt('--duas-approval'), tags: opt('--duas-tags') } : null;
  if (du && !du.record) throw new Error('--duas needs --duas-record');
  // Kit v56 (D-562 A): --duas-audio on|off (off by default) [--duas-audio-overrides <file>]
  // [--duas-audio-sizes <D-510 check export>] [--duas-audio-approval <file>].
  const dav = opt('--duas-audio') ?? 'off';
  if (dav !== 'on' && dav !== 'off') throw new Error('--duas-audio must be on or off');
  const da: DuasAudioOpts = { on: dav === 'on', overrides: opt('--duas-audio-overrides'), sizes: opt('--duas-audio-sizes'), approval: opt('--duas-audio-approval') };
  // Kit v58 (RQ-015): --atlas <atlas-config.json> [--atlas-decisions <review export>] [--atlas-approval <file>].
  const at: AtlasOpts | null = opt('--atlas') ? { config: opt('--atlas') as string, decisions: opt('--atlas-decisions'), approval: opt('--atlas-approval') } : null;
  build(arg('record'), arg('out'), mode, gateFlag(mode, i >= 0 ? process.argv[i + 1] : undefined), tf, au, ci >= 0 ? process.argv[ci + 1] : null, du, da, opt('--ayah-hour') ?? null, at).catch((e) => {
    console.error(JSON.stringify({ error: (e as Error).message }));
    if (!process.exitCode) process.exitCode = 1;
  });
}
