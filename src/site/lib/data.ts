// Build-time data. It reads the source named by RIFQ_RECORD and runs the source gate again, so a
// release build cannot skip it. This module runs only at build time; nothing here ships to browsers
// except what the pages render.
import { juzStarts, loadDevelopmentFile, loadSource, surahsOf } from '../../core/source-adapter.ts';
import { basmalaHead } from '../../core/ayah-number.ts';
import { compareTexts } from '../../core/text-check.ts';
import { gate, type Mode } from '../../core/source-gate.ts';
import { juzOfAyah } from '../../core/recent.ts';
import { enKeys, foldName } from '../../core/surah-match.ts';

const recordPath = process.env.RIFQ_RECORD;
if (!recordPath) throw new Error('RIFQ_RECORD is not set. Run the build through scripts/build.ts.');
export const mode: Mode = process.env.RIFQ_MODE === 'release' ? 'release' : 'development';
const src = loadSource(recordPath);
const g = gate(mode, src.record, src.sha256, src.packageSha256);
if (!g.ok) throw new Error('Source gate failed: ' + g.reasons.join('; '));

export const dev = mode !== 'release';
// RQ-005: the Tafseer screen and the per-ayah Tafseer links exist only when the build flag is on.
export const tafseerOn = process.env.RIFQ_TAFSEER === 'on';
// RQ-006: the reader page player exists only when the build flag audio is on.
export const audioOn = process.env.RIFQ_AUDIO === 'on';
export const record = { name: src.record.name, edition: src.record.edition, status: src.record.status, sha256: src.sha256 as string };
export const surahs = surahsOf(src.list);
// Kit v55 (D-513): the basmala line above each surah but 1 and 9, from 1:1 (core/ayah-number.ts).
export const basmala = basmalaHead(surahs[0]?.items[0]?.aya_text ?? '');
export const counts: number[] = [0, ...surahs.map((s) => s.items.length)];
export const names: [string, string][] = surahs.map((s) => [s.ar, s.en]);
// RQ-004 (D-090 D): the first ayah of each juz in the file, by juz number.
export const juz = juzStarts(src.list);
// RQ-008 AC11 (kit v37): the home continue card shows the juz of the saved ayah. Browsers get only
// the 30 juz starts above and work the juz out from them (src/core/recent.ts juzOfAyah). This is
// checked here against every ayah's own `jozz` in the file; if any differs, the card shows no juz.
export const juzByStartsOk = src.list.every((x) => !Number.isInteger(x.jozz) || juzOfAyah(juz, x.sora, x.aya_no) === x.jozz);
// RQ-008 Go to (kit v39): the search form of each Arabic name and the English match keys, as the
// surah index filter builds them (index 0 unused). Used for matching only, never displayed.
export const gotoFolded: string[] = ['', ...surahs.map((s) => foldName(s.ar))];
export const gotoEn: [string, string][] = [['', ''], ...surahs.map((s) => enKeys(s.en))];
// RQ-009 v0.3 (D-286, kit v43): page reading mode, development builds only (AC50, AC124: a release
// build has no Mushaf pages and no page-mode controls until the official file's page field is
// confirmed, D-048, D-192). pagesOf checks the boundaries and stops the build (AC7, AC49).
import { pagesOf, pageStarts as starts0 } from '../../core/mushaf.ts';
export const pagesOn = dev && process.env.RIFQ_PAGES !== 'off';
export const mushafPages = pagesOn ? pagesOf(src.list) : [];
export const pageStarts: number[] = pagesOn ? starts0(mushafPages) : [];
// Kit v44 (D-285 A): the development page /dev/text-check/ (development builds only) compares the
// official file with the D-045 development file the record names. Null in release builds and for a
// record that names no development file. The texts are passed to the page exactly as in the files.
const devFile = dev ? loadDevelopmentFile(src) : null;
export const textCheck = devFile ? { ...compareTexts(src.list, devFile.list), devList: devFile.list, officialList: src.list, devSha256: devFile.sha256 } : null;
// Kit v45: page numbers from the development copy unless the record is approved and takes `page`
// from the official file (RQ-009 AC50, RQ-011 AC6); and My journey (RQ-011, D-343 A) only in builds
// with page mode (AC6: none in a release build until the official page field and the privacy
// wording are approved, AC73). scripts/build.ts makes the same choices for the browser data.
export const pagesDev = !(src.record.status === 'approved' && (src.record.fields?.fromOfficial ?? []).includes('page'));
export const journeyOn = pagesOn;
