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
import { FEATURE_HTML_CLASS, journeyCodeIn } from '../../scripts/build.ts';
import { textHash } from '../../src/site/lib/text-hash.ts';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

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
  assert.match(r, /\{hasBasmala\(surah\.n\) && <p class="basmala" lang="ar" dir="rtl" translate="no" data-basmala>\{basmala\}<\/p>\}\n  <ol class="ayat"/);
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

// ---------- Kit v55.1 ----------
test('V55-U12 (QA v55 FIND-GR): the split may give the last image fewer lines (repeat count, ayat line) than the others', () => {
  const t = words(40);
  // 10 words of 3 letters = 1 line at width 400 per 10 words: 4 images of 10 words each need 1 line.
  const w = 10 * 30 + 9 * 10;
  assert.equal(balancedSplit(t, m10, w, 1, 3), null);
  const s = balancedSplit(t, m10, w, (k, n) => (k === n - 1 ? 1 : 2), 3);
  assert.ok(s);
  const last = s!.parts[s!.parts.length - 1];
  assert.equal(last.lines.length, 1);
  assert.ok(checkDrawn(t, s!.parts.flatMap((p) => slices(t, p.lines))));
  // A number still works as before.
  assert.deepEqual(balancedSplit(t, m10, w, 2, 3), balancedSplit(t, m10, w, () => 2, 3));
  assert.match(src('src/site/client/share-image.ts'), /innerLast = boxInner\(card, size, partLine\), innerOther = boxInner\(\{ \.\.\.card, pill: undefined, refs: undefined \}/);
});

test('V55-U13 (QA v55 FIND-GS): pages carry the build-time SHA-256 of each shared text and translate="no"; the sheet draws only after the check', () => {
  assert.equal(textHash('abc'), createHash('sha256').update('abc').digest('hex'));
  assert.equal(textHash(cp(0x628, 0xa0, 0x661)), createHash('sha256').update(Buffer.from(cp(0x628, 0xa0, 0x661), 'utf8')).digest('hex'));
  for (const f of ['Reader', 'MushafPage', 'DuaItem']) {
    const a = src(`src/site/components/${f}.astro`);
    const tags = a.match(/<p class="ayah"[^>]*>/g) ?? [];
    assert.ok(tags.length >= 2, f);
    for (const x of tags) { assert.match(x, /translate="no"/, f); assert.match(x, /data-h=\{textHash\(a\.aya_text\)\}/, f); }
  }
  for (const f of ['Reader', 'MushafPage']) assert.match(src(`src/site/components/${f}.astro`), /translate="no" data-basmala/);
  const d = src('src/site/components/DuaItem.astro');
  for (const k of ['data-du-text={item.id} data-h={textHash(item.ar)}', 'data-du-basmala data-h=', 'data-du-surah-title data-h={textHash(n2)}', ':before`} data-h={textHash(sx.before)}', ':after`} data-h={textHash(sx.after)}']) assert.ok(d.includes(k), k);
  const sh = src('src/site/client/share-sheet.ts');
  assert.ok(sh.indexOf("fail('source')") < sh.indexOf('options(req.cards[0], size)'));
  assert.ok(src('src/site/client/source-check.ts').includes("crypto.subtle.digest('SHA-256'"));
  assert.ok(src('src/site/islands/AyahPanels.tsx').includes('verify: () => m.verify([el])'));
  assert.ok(src('src/site/islands/DuasActions.tsx').includes('verify: () => m.verify(used)'));
});

test('V55-U14 (QA v55 FIND-GT): fonts are loaded and checked before the plan is measured (make and the sheet)', () => {
  const im = src('src/site/client/share-image.ts');
  const mk = im.slice(im.indexOf('export async function make('));
  assert.ok(mk.indexOf('await cardFonts(card);') >= 0 && mk.indexOf('await cardFonts(card);') < mk.indexOf('options(card, size)'));
  const sh = src('src/site/client/share-sheet.ts');
  assert.ok(sh.indexOf('await cardFonts(c)') < sh.indexOf('options(req.cards[0], size)'));
});

test('V55-U15 (QA v55 FIND-GU): duas headings have their own classes; a journey, notes or prayer class in a page is a leftover', () => {
  for (const f of ['DuasHub', 'DuasChapter', 'DuasQuran']) { const a = src(`src/site/components/${f}.astro`); assert.ok(!/jn-/.test(a), f); assert.ok(a.includes('class="du-head"'), f); }
  const css = src('src/site/styles/global.css');
  const duas = css.slice(css.indexOf('/* @duas:start'), css.indexOf('/* @duas:end */'));
  assert.ok(duas.includes('.du-head { display: flex;'));
  assert.match('<div class="jn-head">', FEATURE_HTML_CLASS);
  assert.match('<h1 class="home-title jn-title">', FEATURE_HTML_CLASS);
  assert.match('<li class="a pw-row">', FEATURE_HTML_CLASS);
  assert.doesNotMatch('<div class="du-head"><a class="njn-x">', FEATURE_HTML_CLASS);
  const d = mkdtempSync(join(tmpdir(), 'v551-'));
  mkdirSync(join(d, 'duas'));
  writeFileSync(join(d, 'duas', 'index.html'), '<div class="du-head"><h1 class="home-title du-title">x</h1></div>');
  assert.deepEqual(journeyCodeIn(d), { files: [], hits: [] });
  writeFileSync(join(d, 'duas', 'index.html'), '<div class="jn-head"><h1 class="home-title jn-title">x</h1></div>');
  assert.deepEqual(journeyCodeIn(d).hits, ['duas/index.html: class jn-head']);
});

test('V55-U16 (FIND-GW, D-520, D-521, V54-H1): page-mode basmala smaller at large text; surah blocks centred; ayat line from whole refs; tadabbur row separator', () => {
  const css = src('src/site/styles/global.css');
  assert.ok(css.includes(':root.rifq-big .mp-basmala { font-size: calc(var(--ayah-size, 1.5rem) * .75); }'));
  assert.ok(css.includes('.du-surah .du-q { text-align: center; }'));
  // Kit v55.2 (D-524 A): the line is gone from every item.
  assert.ok(!src('src/site/components/DuaItem.astro').includes('du-ayat'));
  assert.ok(src('scripts/duas-build.ts').includes('x.wholeRefs = x.refs.filter((r) => whole.some((w) => w.s1 === r.s && w.a1 <= r.a && w.a2 >= r.b));'));
  const sn = src('src/site/islands/SavedNotes.tsx');
  assert.ok(sn.includes("const SEP = ' \\u00b7 ';"));
  assert.ok(sn.includes('<span data-nt-ref-line><bdi lang={nameLang}>{name(n.s)}</bdi>{SEP}<bdi dir="ltr">{n.a}</bdi></span>'));
});

test('V55-U17 (D-516 points 1 and 2, QA FIND-GJ): noteMarkSr; the counted messages show a label and a number', () => {
  const tadabbur = cp(0x62a, 0x62f, 0x628, 0x631);
  assert.equal(STRINGS.ar.noteMarkSr, `${cp(0x644, 0x647, 0x627)} ${tadabbur}`);
  assert.equal(STRINGS.en.noteMarkSr, 'Has a reflection');
  assert.ok(STRINGS.ar.notesHeadingPlain === tadabbur && STRINGS.ar.noteAdd === tadabbur, 'the singular stays');
  const counted = (v: string, ph: string) => new RegExp(`\\{${ph}\\} ${tadabbur}|\\{${ph}\\} reflections?`).test(v);
  for (const l of ['ar', 'en'] as const) {
    for (const [k, ph] of [['importLimit', 'n'], ['importLimit', 'max'], ['notesLimit', 'max'], ['notesSomeUnreadable', 'n']] as const) {
      const v = STRINGS[l][k];
      assert.ok(!counted(v, ph), `${l}.${k}: no counted noun after {${ph}}`);
      assert.ok(v.includes(`: {${ph}}`), `${l}.${k}: a label, then the number`);
    }
  }
  assert.equal(STRINGS.en.importLimit, 'Not added: {n} · Limit: {max}');
});

test('V55-U18 (D-515, QA FIND-GY): the image copied and images saved messages, and where they show', () => {
  for (const l of ['ar', 'en'] as const) for (const k of ['shareSavedMany', 'shareImageCopied'] as const) assert.ok(STRINGS[l][k], `${l}.${k}`);
  assert.equal(STRINGS.ar.shareSavedMany, `${cp(0x62d, 0x64f, 0x641, 0x638, 0x62a)} ${cp(0x627, 0x644, 0x635, 0x648, 0x631)}.`);
  assert.equal(STRINGS.ar.shareImageCopied, `${cp(0x646, 0x64f, 0x633, 0x62e, 0x62a)} ${cp(0x627, 0x644, 0x635, 0x648, 0x631, 0x629)}.`);
  assert.equal(STRINGS.en.shareSavedMany, 'Images saved.');
  assert.equal(STRINGS.en.shareImageCopied, 'Image copied.');
  const sh = src('src/site/client/share-sheet.ts');
  assert.ok(sh.includes("T(files().length > 1 ? 'shareSavedMany' : 'shareSaved')"));
  assert.ok(sh.includes("then(() => { status.textContent = T('shareImageCopied'); }"));
});

test('V55-U19 (D-524 A, D-525 A, D-527 A): no ayat line; no tadabbur data buttons on Saved; Clear all bookmarks in Settings', () => {
  assert.ok(!src('src/site/components/DuaItem.astro').includes("t(lang, 'ayatInItem')"));
  assert.ok(STRINGS.ar.ayatInItem && STRINGS.en.ayatInItem, 'the key stays until B-09');
  const sn = src('src/site/islands/SavedNotes.tsx');
  assert.ok(!sn.includes('<NotesData'), 'Saved: no export, import or clear');
  assert.match(src('src/site/islands/PrayerPart.tsx'), /<NotesData lang=\{lang\} st=\{st\} counts=\{counts\} where="settings"/);
  const sv = src('src/site/islands/Saved.tsx');
  assert.ok(!sv.includes('clearBookmarks') && !sv.includes('data-clear '), 'Saved: no clear all');
  const ss = src('src/site/islands/SettingsScreen.tsx');
  for (const k of ['data-set-clear-all', 'data-set-clear-all-confirm', 'data-set-clear-all-cancel', "t(lang, 'clearAll')", "t(lang, 'clearConfirm')", 'clearBookmarks(st)', "'clearedJourneyKept'", "'clearedNotesKept'", "'clearedDuasKept'"]) assert.ok(ss.includes(k), k);
});

test('V55-U20 (D-528 A, D-529 A): hisnmuslim.com audio over https, https-only origins; a link with no file name is not played', async () => {
  const { toHttps, noFileName, audioOrigins } = await import('../../src/core/duas-audio.ts');
  assert.equal(toHttps('http://www.hisnmuslim.com/audio/ar/x_001.mp3'), 'https://www.hisnmuslim.com/audio/ar/x_001.mp3');
  assert.equal(toHttps('http://other.test/a.mp3'), 'http://other.test/a.mp3', 'other hosts as written');
  assert.equal(toHttps('https://www.hisnmuslim.com/a.mp3'), 'https://www.hisnmuslim.com/a.mp3');
  assert.deepEqual(audioOrigins([{ kind: 'item', id: 1, url: toHttps('http://www.hisnmuslim.com/a/1.mp3') }]), ['https://www.hisnmuslim.com']);
  assert.equal(noFileName('https://www.hisnmuslim.com/audio/ar/.mp3'), true);
  assert.equal(noFileName('https://www.hisnmuslim.com/audio/ar/'), true);
  assert.equal(noFileName('https://www.hisnmuslim.com/audio/ar/x_153.mp3'), false);
  assert.match(src('scripts/duas.ts'), /return out\.map\(\(l\) => \{ const u = toHttps\(l\.url\)/);
  const isl = src('src/site/islands/DuasAudioCheck.tsx');
  assert.ok(isl.includes('const playable = shown.filter((l) => !noFileName(l.url));') && isl.includes('test(playable)'));
});

test('V55-U21 (D-523 A, FIND-HF, D-526 A): no tadabbur plural in Arabic; masculine agreement where changed; Saved message and link; no clear-position on Saved', () => {
  const tad = cp(0x62a, 0x62f, 0x628, 0x631), plural = tad + cp(0x627, 0x62a);
  for (const [k, v] of Object.entries(STRINGS.ar)) assert.ok(!String(v).includes(plural), `ar.${k}`);
  assert.ok(STRINGS.ar.notesNone.startsWith(`${cp(0x644, 0x627)} ${cp(0x64a, 0x648, 0x62c, 0x62f)} ${tad} `), 'masculine verb');
  assert.ok(STRINGS.ar.notesUnreadableSaved.endsWith(` ${STRINGS.ar.tabSettings}.`));
  assert.ok(STRINGS.en.notesUnreadableSaved.endsWith(' in Settings.'));
  const sn = src('src/site/islands/SavedNotes.tsx');
  assert.ok(sn.includes("t(lang, 'notesUnreadableSaved')") && sn.includes('#set-notes') && sn.includes('data-nt-settings-link'));
  const sv = src('src/site/islands/Saved.tsx');
  assert.ok(!sv.includes('data-clear-last') && !sv.includes('clearLast(') && !sv.includes('data-saved-manage'));
  assert.ok(src('src/site/islands/SettingsScreen.tsx').includes('data-set-clear-last-note'));
});

test('V55-U22 (V553-H1): the early script sets the device-data root marks through window.__rifqRoot, and the router runs it again after each swap', () => {
  const layout = src('src/site/layouts/Layout.astro');
  const early = /const early = String\.raw`(\(function\(\)\{[\s\S]*?\}\)\(\);)`;/.exec(layout)![1];
  const r = early.indexOf('var R=function(){'), set = early.indexOf('window.__rifqRoot=R;R();');
  assert.ok(r > 0 && set > r, 'one function, set on window and run at once');
  const body = early.slice(r, set);
  for (const k of ["'rifq-last'", "'rifq-bm'", "'data-bmn'", "'rifq-rc'", "'data-dod'", "'rifq-jn-'", "'rifq-pr-'"]) assert.ok(body.includes(k), k);
  for (const k of ["'data-theme'", 'location.replace', "'rifq-tall-text'"]) assert.ok(!body.includes(k), `${k} not re-run`);
  const nav = src('src/site/client/nav.ts');
  const sw = nav.slice(nav.indexOf('function onBeforeSwap'), nav.indexOf('function stillHydrating'));
  assert.ok(sw.indexOf('__rifqRoot?.()') > sw.indexOf('swap();'), 'run after the swap');
});
