// Kit v57 (D-579, D-583, D-587, D-592): the build's part of the ayah of the hour. The list (private,
// made by scripts/ayah-hour-measure.ts) must be for this Quran file and today's fonts and number style;
// the day files are written from the approved file's bytes and checked back byte for byte (AH5).
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AH_DIR, AH_FONT_PX, AH_FORMAT, AH_LINE_HEIGHT, AH_PER_FILE, AH_TEXT_WIDTH, fileCount, type AyahHourList, type DayFile } from '../src/core/ayah-hour.ts';
import { FONT_FILES, numberCss } from './ayah-hour-measure.ts';
import { textHash } from '../src/site/lib/text-hash.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');

export function ayahHourProblems(list: AyahHourList, sourceSha: string): string[] {
  const p: string[] = [];
  if (list.format !== AH_FORMAT || list.v !== 1) p.push('format');
  if (list.source !== sourceSha) p.push('source (another Quran file)');
  const st = list.settings;
  if (st.textWidth !== AH_TEXT_WIDTH || st.fontPx !== AH_FONT_PX || st.lineHeight !== AH_LINE_HEIGHT) p.push('card box (width, size or line height changed)');
  for (const f of FONT_FILES) if (st.fonts[f] !== sha(readFileSync(join(ROOT, f)))) p.push(`font ${f}`);
  if (st.numberCss !== sha(numberCss())) p.push('ayah number style');
  if (!list.items.length || list.items.some((x) => x.lines < 1 || x.lines > 3)) p.push('items');
  if (list.items.some((x) => x.s === 1 && x.a === 1)) p.push('1:1 is in the list (D-586)');
  // Kit v57.1 (FIND-HZ, D-678 A): a list from the v57.1 script: every face loaded, and the reserve.
  if (!st.engines.length || st.engines.some((e) => !((e.faces ?? 0) >= 8))) p.push('fonts not all loaded when measured (measure again with the v57.1 script)');
  const rs = list.reserve;
  if (!rs || !Array.isArray(rs.steps) || !rs.steps.length) p.push('no reserve (D-678)');
  else {
    if (rs.steps.some(([w, l], i) => !(w > 0) || !(l >= 1) || (i > 0 && (w <= rs.steps[i - 1][0] || l >= rs.steps[i - 1][1])))) p.push('reserve steps not ascending widths with falling lines');
    if (rs.atPoolWidth.some((l) => l > list.rules.maxLines)) p.push('reserve at the pool width is more than the pool rule');
  }
  const o = [...list.order].sort((a, b) => a - b);
  if (o.length !== list.items.length || o.some((v, i) => v !== i)) p.push('order is not a permutation');
  return p;
}

export function ayahHourCheck(path: string, sourceSha: string, log: (o: object) => void) {
  const raw = readFileSync(path);
  const list = JSON.parse(raw.toString('utf8')) as AyahHourList;
  const problems = ayahHourProblems(list, sourceSha);
  const perLines = [1, 2, 3].map((k) => list.items.filter((x) => x.lines === k).length);
  const out = { list, sha: sha(raw), perLines };
  log({ step: 'ayah-hour', n: list.items.length, perLines, reserve: list.reserve?.steps, reserveCheck: list.reserve ? { rises: list.reserve.rises, sizeSpread: list.reserve.sizeSpread, atPoolWidth: list.reserve.atPoolWidth } : null, seed: list.seed, listSha256: out.sha, engines: list.settings.engines, fonts: list.settings.fonts, oneWordLeftOut: list.rules.oneWordLeftOut, problems });
  if (problems.length) { process.exitCode = 2; throw new Error(`ayah of the hour list does not fit this build (measure again): ${problems.join('; ')}`); }
  return out;
}

export function writeAyahHourFiles(site: string, list: AyahHourList, quran: { sora: number; aya_no: number }[], slices: Buffer[], log: (o: object) => void) {
  const at = new Map(quran.map((q, i) => [`${q.sora}:${q.aya_no}`, i]));
  const dir = join(site, AH_DIR);
  mkdirSync(dir, { recursive: true });
  const n = fileCount(list.items.length);
  let mismatches = 0, hashMismatches = 0, entries = 0;
  for (let k = 0; k < n; k++) {
    const ids = list.order.slice(k * AH_PER_FILE, (k + 1) * AH_PER_FILE);
    // Kit v57.2 (V571-H1): each entry carries h = textHash(t), as the reader pages' data-h.
    const f: DayFile = { v: 1, k, items: ids.map((i) => { const it = list.items[i]; const t = slices[at.get(`${it.s}:${it.a}`)!].toString('utf8'); return { s: it.s, a: it.a, t, h: textHash(t) }; }) };
    writeFileSync(join(dir, `${k}.json`), JSON.stringify(f));
    // AH5: read back; each text equals the approved file's bytes.
    const back = JSON.parse(readFileSync(join(dir, `${k}.json`), 'utf8')) as DayFile;
    for (const it of back.items) {
      entries++;
      const want = slices[at.get(`${it.s}:${it.a}`)!];
      if (!Buffer.from(it.t, 'utf8').equals(want)) mismatches++;
      // V571-H1: the hash is of the approved file's bytes (the text the card shows and shares).
      if (it.h !== createHash('sha256').update(want).digest('hex') || it.h !== textHash(want.toString('utf8'))) hashMismatches++;
    }
  }
  const ok = mismatches === 0 && hashMismatches === 0 && entries === list.items.length;
  log({ step: 'ayah-hour-files', files: n, entries, mismatches, hashMismatches, ok });
  if (!ok) { process.exitCode = 2; throw new Error(`ayah of the hour day files: ${mismatches} text and ${hashMismatches} hash mismatches`); }
  return { files: n, ok };
}
