// Kit v55: share as image (D-505 to D-509), the basmala above each surah (D-513), the release Home
// duas card (D-483 A) and the v54 QA findings (D-514: FIND-GG, FIND-GH). Made-up texts only; Arabic
// test words are built from code points.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STRINGS } from '../../src/core/strings.ts';
import { balancedSplit, breakLines, checkDrawn, planText, shareFileName, slices, tokens, type Measure } from '../../src/core/share-layout.ts';
import { basmalaHead, hasBasmala, splitAyahNumber } from '../../src/core/ayah-number.ts';
import { BRAND } from '../../src/core/brand.ts';
import { PRAYER_ICONS } from '../../src/core/prayer-icons.ts';

const src = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const cp = (...n: number[]) => String.fromCodePoint(...n);
// A made-up measure: 10 units per code point.
const m10: Measure = (s) => [...s].length * 10;
const word = (n: number) => cp(0x628 + (n % 18), 0x644, 0x628 + (Math.floor(n / 18) % 18));
const words = (k: number, from = 0) => Array.from({ length: k }, (_, i) => word(from + i)).join(' ');
const NBSP = ' ', SIGN = cp(0x6dd, 0x661, 0x662);

test('V55-U01 (D-508): breaking is only at ASCII white space, never at the no-break space before the ayah sign', () => {
  const s = `${words(5)}${NBSP}${SIGN}`;
  assert.equal(tokens(s).length, 5, 'the sign stays with the last word');
  const r = breakLines(s, tokens(s), 0, 5, m10, 70);
  const l = slices(s, r.lines);
  assert.ok(l[l.length - 1].endsWith(`${NBSP}${SIGN}`));
  assert.ok(checkDrawn(s, l));
  // Several spaces, a new line and edge spaces are break points; nothing else is dropped.
  const d = `  ${words(3)}   ${words(2, 9)}\n${words(2, 30)} `;
  const dl = slices(d, breakLines(d, tokens(d), 0, tokens(d).length, m10, 40).lines);
  assert.ok(checkDrawn(d, dl));
});

test('V55-U02 (D-508): the byte check refuses anything but the source minus break white space', () => {
  const s = `${words(6)}${NBSP}${SIGN}`;
  const ok = slices(s, breakLines(s, tokens(s), 0, tokens(s).length, m10, 70).lines);
  assert.ok(checkDrawn(s, ok));
  assert.ok(!checkDrawn(s, ok.slice(1)), 'a line dropped');
  assert.ok(!checkDrawn(s, [...ok].reverse()), 'reordered');
  assert.ok(!checkDrawn(s, [...ok, word(99)]), 'a word added');
  assert.ok(!checkDrawn(s, ok.map((l, i) => (i === 0 ? l.slice(0, -1) : l))), 'a letter dropped');
  assert.ok(!checkDrawn(s, [ok.join(' ').replace(NBSP, ' ')]), 'the no-break space changed');
  const w = tokens(s).map(([a, b]) => s.slice(a, b));
  assert.ok(!checkDrawn(s, [w[0].slice(0, 2), w[0].slice(2), ...w.slice(1)]), 'a cut inside a word');
  assert.ok(!checkDrawn(s, []), 'nothing drawn');
  assert.ok(!checkDrawn(s, [` ${ok[0]}`, ...ok.slice(1)]), 'a line with a space at its edge');
});

test('V55-U03 (D-508): the balanced split avoids a single word on a last line and keeps the counts even', () => {
  const s = words(40);
  const sp = balancedSplit(s, m10, 120, 7, 2)!;
  assert.ok(sp);
  const lines = sp.parts.flatMap((p) => slices(s, p.lines));
  assert.ok(checkDrawn(s, lines));
  for (const p of sp.parts) {
    assert.ok(p.lines.length <= 7);
    const last = slices(s, p.lines).pop()!;
    assert.ok(tokens(last).length > 1, 'no lone word on the last line');
  }
  const len = sp.parts.map((p) => p.range[1] - p.range[0]);
  assert.ok(Math.abs(len[0] - len[1]) <= 12);
  assert.equal(balancedSplit(words(40), m10, 120, 2, 2), null, 'does not fit two images');
});

test('V55-U04 (D-507, D-508, SP-9, SP-15): the plan: fixed when it fits, else up to 4 images and one tall image up to 4096 px', () => {
  const base = { measureAt: (px: number) => (t: string) => [...t].length * px * 0.5, width: 800, max: 64, min: 44, lineHeight: 2, tallHeight: (n: number, px: number) => 700 + n * px * 2, maxTall: 4096, maxParts: 4 };
  const short = planText({ ...base, src: words(10), boxInner: 600 });
  assert.ok(short.fixed && !short.several && !short.tall);
  assert.equal(short.fixed.size, 64);
  const long = planText({ ...base, src: words(120), boxInner: 600 });
  assert.equal(long.fixed, null);
  assert.ok(long.several && long.several.split.parts.length >= 2 && long.several.split.parts.length <= 4);
  assert.ok(checkDrawn(words(120), long.several!.split.parts.flatMap((p) => slices(words(120), p.lines))));
  assert.ok(long.tall && long.tall.height <= 4096 && long.tall.size === 64);
  const huge = planText({ ...base, src: words(900), boxInner: 600 });
  assert.equal(huge.tall, null, 'over 4096 px: one image is not offered');
  assert.equal(huge.several, null, 'over 4 images: not offered');
});

test('V55-U05 (SP-14): file names are ASCII, from the brand slug, with -sq, -tall and -iofn', () => {
  assert.equal(BRAND.slug, 'rifq');
  assert.equal(shareFileName('rifq', '2-255'), 'rifq-2-255.png');
  assert.equal(shareFileName('rifq', '2-282', { part: [1, 2] }), 'rifq-2-282-1of2.png');
  assert.equal(shareFileName('rifq', '2-282', { tall: true, square: true }), 'rifq-2-282-tall.png');
  assert.equal(shareFileName('rifq', 'hisn-254', { square: true }), 'rifq-hisn-254-sq.png');
  assert.equal(shareFileName('rifq', `prayer-2026-12-03${cp(0x631)}`), 'rifq-prayer-2026-12-03-.png');
  assert.match(src('src/site/layouts/Layout.astro'), /d=\{BRAND\.outer\}[\s\S]*d=\{BRAND\.inner\}[\s\S]*t\(lang, BRAND\.nameKey\)/);
});

test('V55-U06 (D-507, D-509): the share strings, from the approved notes; the four D-509 strings as approved', () => {
  const keys = ['shareImage', 'shareImageAyahSr', 'shareSheetTitle', 'shareSizeLegend', 'shareSizePortrait', 'shareSizeSquare', 'shareBtn', 'shareImageBtn', 'shareTextBtn', 'shareSaveImage', 'shareSaveImages', 'shareCopyImage', 'shareLongLegend', 'shareOneImage', 'shareSeveralImages', 'shareOneTallNote', 'sharePartsN_two', 'sharePartsN_few', 'sharePartsN_other', 'sharePartOf', 'sharePreparing', 'shareFailed', 'shareSaved', 'shareHoldToSave', 'sharePreviewAlt', 'quranSourceShort', 'pvShareImage', 'shareQuranSource'] as const;
  for (const k of keys) for (const l of ['ar', 'en'] as const) assert.ok(STRINGS[l][k], `${l}.${k}`);
  assert.equal(STRINGS.en.shareLongLegend, 'Long text');
  assert.equal(STRINGS.en.shareOneImage, 'One image');
  assert.equal(STRINGS.en.shareSeveralImages, 'Several images');
  assert.equal(STRINGS.en.shareOneTallNote, 'One tall image at the same width; image size does not apply.');
  assert.deepEqual(Object.keys(STRINGS.ar), Object.keys(STRINGS.en));
});

test('V55-U07 (D-512, D-513): the basmala is the head of 1:1 without its sign and number; none on 1 and 9', () => {
  const a11 = `${words(4)}${NBSP}${cp(0x6dd, 0x661)}`;
  assert.equal(basmalaHead(a11), `${words(4)}${NBSP}`);
  assert.equal(basmalaHead(a11), splitAyahNumber(a11)!.head);
  assert.deepEqual([1, 2, 8, 9, 10, 114].map(hasBasmala), [false, true, true, false, true, true]);
  const r = src('src/site/components/Reader.astro');
  assert.match(r, /\{hasBasmala\(surah\.n\) && <p class="basmala" lang="ar" dir="rtl" data-basmala>\{basmala\}<\/p>\}\n  <ol class="ayat"/);
  assert.match(src('src/site/components/MushafPage.astro'), /\{part\.starts && hasBasmala\(part\.s\) && <p class="basmala mp-basmala"/);
  assert.match(src('scripts/build.ts'), /const bad0 = !bas\.ok \|\|/);
  // Not an ayah: no row, no number, no actions button, not p.ayah (what every ayah rule selects).
  assert.doesNotMatch(r, /<p class="basmala[^>]*class="ayah/);
});

test('V55-U08 (D-483 A, FIND-GG): the static release Home duas card; the Sources link has its own class', () => {
  const h = src('src/site/components/Home.astro');
  assert.match(h, /\{duas && duasOn && !journeyOn && <section class="home-sec home-duas"/);
  assert.match(h, /iconSvg\('duas'\)\}\s*\/>\{t\(lang, 'duasHubTitle'\)\}/);
  const css = src('src/site/styles/global.css');
  const d0 = css.indexOf('/* @duas:start'), d1 = css.indexOf('/* @duas:end */');
  assert.ok(css.indexOf('.du-hcard-static a {') > d0 && css.indexOf('.du-hcard-static a {') < d1);
  assert.match(src('src/site/islands/SettingsScreen.tsx'), /<a className="set-src-link" href=\{sourcesPath\(lang\)\} data-set-sources-link>/);
  const i = css.indexOf('.set-src-link {');
  const before = css.slice(0, i);
  assert.ok(i > 0 && before.lastIndexOf('@feature:end') >= before.lastIndexOf('@feature:start'), 'not inside a feature-only part of the stylesheet');
  assert.match(css.slice(i, css.indexOf('}', i)), /min-height: 2\.75rem/);
});

test('V55-U09 (FIND-GH): the reader watches the panel mark: opening clears the timers at once, closing starts them again', () => {
  const s = src('src/site/islands/ReaderTools.tsx');
  assert.match(s, /if \(isOpen\) \{ since\.clear\(\); jsince\.clear\(\); panelWas = true; \}\n\s*else \{ panelWas = false; reseed\(\); \}/);
  assert.match(s, /panelObs\.observe\(root, \{ attributes: true, attributeFilter: \['data-panel'\] \}\)/);
  assert.match(s, /panelObs\.disconnect\(\)/);
});

test('V55-U10 (SP-6, D-415): the share image draws the widget\'s own icon shapes', () => {
  const pc = src('src/site/islands/PrayerCard.tsx');
  for (const [k, paths] of Object.entries(PRAYER_ICONS)) for (const p of paths) {
    if (/^M[\d.]+ [\d.]+a[\d.]+ [\d.]+ 0 1 0/.test(p.d)) continue; // the widget's circles, drawn here as two arcs
    assert.ok(pc.includes(`d="${p.d}"`), `${k}: ${p.d}`);
  }
  assert.match(pc, /<circle cx="12" cy="9" r="3.5" \/>/);
  assert.match(pc, /<circle cx="16.5" cy="11.5" r="3" \/>/);
  assert.match(src('src/site/client/share-image.ts'), /if \(!checkDrawn\(b\.src, parts\.flat\(\)\)\) throw new ShareError\('check'\);/);
  assert.doesNotMatch(src('src/site/client/share-image.ts'), /fetch\(|XMLHttpRequest|sendBeacon/);
});

test('V55-U11 (D-505): the page policy allows images only from the site and from blob: (the share preview); no new connect-src or media host', async () => {
  const { buildPolicy } = await import('../../scripts/headers.ts');
  const p = buildPolicy([], []);
  assert.match(p, /(^|; )img-src 'self' blob:(;|$)/);
  assert.match(p, /(^|; )connect-src 'self'(;|$)/);
  assert.doesNotMatch(src('src/site/client/share-sheet.ts'), /style: '/, 'no inline style attribute');
});
