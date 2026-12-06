// Kit v57.1: QA v57 FIND-HZ (fonts loaded before measuring), FIND-IA (the hub clamp is CSS from the first
// paint), FIND-IB / D-678 A (the card's reserve) and FIND-IC (the journey tests run against Settings).
// Numbers and refs only; no Quran text here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AH_LINE_HEIGHT, AH_RESERVE, reserveCss, reserveSteps, type AyahHourList } from '../../src/core/ayah-hour.ts';
import { ayahHourProblems } from '../../scripts/ayah-hour-build.ts';

const src = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const list = (): AyahHourList => ({ format: 'rifq-ayah-hour-list', v: 1, source: 'x', seed: 1, settings: { width: 390, textWidth: 324, fontPx: 24, lineHeight: 2.2, fonts: {}, numberCss: '', engines: [{ name: 'chromium', version: '1', heightVsBoxes: 0, faces: 8 }] }, rules: { maxLines: 3, oneWordLeftOut: 28, leftOut11: true }, items: [{ s: 2, a: 1, lines: 1 }], order: [0], reserve: { from: 1.5, to: 38, step: 0.25, sizesPx: [24], steps: [[1.5, 9], [5, 4], [13.5, 3]], rises: 0, sizeSpread: 0, atPoolWidth: [3] } });

test('V571-U01 (D-678 A): reserve steps: a width between two measured ones gets the larger; the room never grows with width; fewest steps', () => {
  assert.deepEqual(reserveSteps([1, 2, 3, 4, 5], [9, 7, 7, 3, 3]), [[1, 9], [2, 7], [4, 3]]);
  // A bump (more lines at a wider width) is covered by the narrower step.
  assert.deepEqual(reserveSteps([1, 2, 3, 4], [5, 4, 6, 2]), [[1, 6], [4, 2]]);
  const st = reserveSteps([1, 2, 3, 4], [5, 4, 6, 2]);
  for (let i = 1; i < st.length; i++) { assert.ok(st[i][0] > st[i - 1][0]); assert.ok(st[i][1] < st[i - 1][1]); }
  assert.ok(st.every(([w, l]) => w !== 2 || l >= 6));
  assert.deepEqual(AH_RESERVE.sizesPx, [20, 24, 28, 32, 40, 48, 56, 64, 80]);
});

test('V571-U02 (D-678 A, D-679 B, D-680 B): the reserve CSS: the card body keeps room for the ayah and its reference line, capped; container queries in em of the ayah size, ascending', () => {
  const css = reserveCss([[1.5, 9], [5, 4], [13.5, 3]]);
  assert.equal(css, `.ah-body{min-height:min(calc(${Math.round(9 * AH_LINE_HEIGHT * 1000) / 1000}em + 3rem),var(--ah-cap))}@container (min-width:5em){.ah-body{min-height:min(calc(8.8em + 3rem),var(--ah-cap))}}@container (min-width:13.5em){.ah-body{min-height:min(calc(6.6em + 3rem),var(--ah-cap))}}`);
  const g = src('src/site/styles/global.css');
  assert.match(g, /\.ah-card \{ container-type: inline-size; font-size: var\(--ayah-size, 1\.5rem\); \}/);
  assert.match(g, /\.ah-q \{ margin: 0; font-family: "Noto Naskh Arabic", "Scheherazade New", serif; line-height: 2\.2; \}/);
  assert.match(g, /\.ah-ref \{ margin: \.25rem 0 0; font-size: 1rem; \}/);
  assert.match(g, /--ah-cap: calc\(\(100svh - var\(--header-h, 3\.75rem\) - var\(--tabbar-h, var\(--tabbar-fb\)\)\) \/ 2\)/, 'D-679 B: half the space between the header and the tab bar');
  assert.match(g, /grid-template-areas: "h acts" "body body"/, 'D-680 B: buttons in the title row');
  assert.match(g, /\.ah-card \{ display: none; border: 1px solid var\(--line\); border-radius: \.875rem;/, 'D-680 B: border and radius as the other cards');
  const h = src('src/site/components/Home.astro');
  assert.match(h, /reserveCss\(JSON\.parse\(process\.env\.RIFQ_AH_RESERVE/);
  assert.ok(h.indexOf('part="top"') < h.indexOf('data-ah-card') && h.indexOf('data-ah-card') < h.indexOf('part="rest"'), 'D-681 B: the card between the two parts');
  assert.ok(h.indexOf('data-ah-q') < h.indexOf('data-ah-ref') && h.indexOf('data-ah-ref') < h.indexOf('data-ah-share'), 'DOM order: ayah, reference, buttons');
  assert.match(src('scripts/build.ts'), /process\.env\.RIFQ_AH_RESERVE = ah \? JSON\.stringify\(ah\.list\.reserve\.steps\) : '\[\]'/);
});

test('V571-U03 (FIND-HZ, D-678 A): the build refuses a list measured without all fonts loaded or without the reserve', () => {
  const ok = ayahHourProblems(list(), 'x');
  assert.ok(!ok.some((x) => /fonts not all loaded|reserve/.test(x)), ok.join('; '));
  const f = list(); f.settings.engines[0].faces = 2;
  assert.ok(ayahHourProblems(f, 'x').some((x) => x.startsWith('fonts not all loaded')));
  const n = list(); delete (n as Partial<AyahHourList>).reserve;
  assert.ok(ayahHourProblems(n, 'x').includes('no reserve (D-678)'));
  const u = list(); u.reserve.steps = [[1.5, 3], [5, 4]];
  assert.ok(ayahHourProblems(u, 'x').includes('reserve steps not ascending widths with falling lines'));
  const a = list(); a.reserve.atPoolWidth = [4];
  assert.ok(ayahHourProblems(a, 'x').includes('reserve at the pool width is more than the pool rule'));
  const m = src('scripts/ayah-hour-measure.ts');
  assert.match(m, /all\.map\(\(f\) => f\.load\(\)/, 'every face loaded explicitly');
  assert.match(m, /status !== 'loaded'/);
  assert.match(m, /throw new Error\(`fonts not loaded/);
  assert.match(m, /tajawalFaces\(\)/);
});

test('V571-U04 (FIND-IA, UX F-15): the hub clamp is CSS from the first paint, 3 lines of the item\'s own line, fade on the last line only; links start out of the tab order', () => {
  const g = src('src/site/styles/global.css');
  assert.match(g, /\.du-dod \[data-du-kind="quran"\] \[data-du-clamp\] \{ --du-lh: calc\(var\(--ayah-size, 1\.5rem\) \* 2\.2\); \}/);
  assert.match(g, /\.du-dod \[data-du-kind="text"\] \[data-du-clamp\] \{ --du-lh: calc\(var\(--ayah-size, 1\.5rem\) \* \.8 \* 2\); \}/);
  assert.match(g, /\.du-dod \[data-du-clamp\]:not\(\.is-open\) \{ overflow: hidden; max-height: calc\(var\(--du-lh\) \* 3\); \}/);
  assert.match(g, /mask-image: linear-gradient\(to bottom, #000 calc\(100% - var\(--du-lh\)\), transparent\)/);
  assert.doesNotMatch(g, /#000 55%/, 'no fade from the middle');
  assert.match(g, /\.du-more\[data-pending\], \.du-more\[data-du-short\] \{ visibility: hidden; \}/);
  const d = src('src/site/components/DuaItem.astro');
  assert.match(d, /data-du-ref tabindex=\{clamp \? '-1' : undefined\}/);
  assert.match(d, /data-label-less=\{t\(lang, 'duaLess'\)\} data-pending tabindex="-1">/);
  const a = src('src/site/islands/DuasActions.tsx');
  assert.doesNotMatch(a, /box\.style\.maxHeight/, 'no clamp by script');
});

test('V571-U06 (UX F-02 to F-08, F-13, F-14; D-681 B, D-682 B, D-683 B): the review\'s CSS and the bar marker', () => {
  const g = src('src/site/styles/global.css');
  for (const re of [/\.jn-home \.du-hpair \{ margin-block-start: var\(--gap-card\); \}/, /\.home > \.ah-card \{ margin-block: var\(--gap-sec\); \}/, /\.home-continue \{ margin-block: var\(--gutter\) var\(--gap-card\); \}/, /\.settings-screen \.set-group-h \+ \* \{ margin-block-start: var\(--gap-head\); \}/,
    /\.du-chapters > \.du-card \+ \.du-list \{ margin-block-start: var\(--gap-card\); \}/, 
    /\.du-items \{ display: flex; flex-direction: column; gap: var\(--gap-card\); \}/, /\.settings-screen :is\(\.set-group-h, #set-prayer-h, #set-reciter-h\) \{ scroll-margin-top: 0; \}/,
    /\.ah-ref a \{ text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 4px; \}/, /\.mini\.mini-dua \.mini-now \{ white-space: nowrap; overflow: hidden; text-overflow: ellipsis; \}/]) assert.match(g, re);
  assert.doesNotMatch(g, /\.set-jump a\[aria-current="true"\] \{[^}]*font-weight/);
  assert.match(src('src/site/client/set-bar.ts'), /document\.body\.append\(end\)/);
  const m = src('src/site/islands/MiniPlayer.tsx');
  assert.match(m, /<p className="mini-sub" data-mini-sub=\{said \? 'state' : 'credit'\}>\n\s*<span data-mini-dua-sub>\{sub\}<\/span>/);
  // D-682 B: item mode: Play, title, Close, More; Previous, Next and Go to the item in the More sheet.
  assert.match(m, /\{playBtn\}\n\s*\{info\}\n\s*\{!compact && !item && goBtn\}\n\s*\{!compact && closeBtn\}/);
  assert.match(m, /\{sheetSteps\}\n\s*\{\(compact \|\| item\) && <a className="more-act" href=\{href\} data-mini-go/);
});

test('V571-U05 (FIND-IC, FIND-IB): no journey test is skipped; V43-04 and V46-06 run with the card on', () => {
  const j = src('test/e2e/kit-v45-journey.spec.ts');
  assert.doesNotMatch(j, /test\.skip\(true/);
  for (const id of ['J45-04', 'J45-05', 'J45-06', 'J45-08', 'J45-09', 'J45-10']) assert.match(j, new RegExp(`${id} \\(`));
  assert.match(j, /\[data-set-place\]/);
  assert.match(j, /\[data-set-plan\]/);
  assert.match(j, /\[data-set-clear-journey\]/);
  for (const f of ['test/e2e/kit-v43.spec.ts', 'test/e2e/kit-v46.spec.ts']) assert.doesNotMatch(src(f), /dod: false/, `${f}: the card is not turned off`);
});

test('V571-U07 (release check, D-397): no journey or notes class outside the feature blocks of global.css', () => {
  const g = src('src/site/styles/global.css').replace(/\/\* @feature:start[\s\S]*?@feature:end \*\//g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(g, /\.(jn|nts)-/);
});

test('V572-U01 (V571-H1): each day-file entry carries h = textHash(t) (the reader\'s data-h), checked by the build; the card sets data-h', async () => {
  const { mkdtempSync, readFileSync: rf } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { writeAyahHourFiles } = await import('../../scripts/ayah-hour-build.ts');
  const { textHash } = await import('../../src/site/lib/text-hash.ts');
  const dir = mkdtempSync(join(tmpdir(), 'rifq-v572-u01-'));
  const l = list(); l.items = [{ s: 2, a: 1, lines: 1 }, { s: 2, a: 2, lines: 1 }]; l.order = [1, 0];
  // Placeholder texts (not Quran text): the check is on bytes and hashes only.
  const slices = [Buffer.from('placeholder one 1', 'utf8'), Buffer.from('placeholder two 2', 'utf8')];
  const logs: object[] = [];
  const r = writeAyahHourFiles(dir, l, [{ sora: 2, aya_no: 1 }, { sora: 2, aya_no: 2 }], slices, (o) => logs.push(o));
  assert.equal(r.ok, true);
  const f = JSON.parse(rf(join(dir, 'data/ayah-hour/0.json'), 'utf8'));
  assert.deepEqual(f.items.map((x: { s: number; a: number }) => `${x.s}:${x.a}`), ['2:2', '2:1']);
  for (const it of f.items) assert.equal(it.h, textHash(it.t));
  assert.deepEqual(logs.at(-1), { step: 'ayah-hour-files', files: 1, entries: 2, mismatches: 0, hashMismatches: 0, ok: true });
  const c = src('src/site/client/ayah-hour.ts');
  assert.match(c, /if \(it\.h\) p\.dataset\.h = it\.h;/);
  assert.doesNotMatch(c, /removeAttribute\('data-ah'\)/, 'FIND-IJ: a failed day file keeps the card (hidden)');
  assert.match(src('src/site/styles/global.css'), /\.ah-card\[data-ah-failed\] \{ visibility: hidden; \}/);
});

test('V572-U02 (FIND-IH, FIND-II): the item bar keeps Close down to 18 rem; Saved: Continue to the bookmarks heading is the section gap', () => {
  const m = src('src/site/islands/MiniPlayer.tsx');
  assert.match(m, /export const ITEM_FIT_REM = 18;/);
  assert.match(m, /compact=\{snap\.dua\.kind === 'item' \? compactItem : compact\}/);
  assert.match(src('src/site/styles/global.css'), /\.saved > \.continue, \.saved > \.reserve-last > \.continue \{ margin-block-end: var\(--gap-sec\); \}/);
});
