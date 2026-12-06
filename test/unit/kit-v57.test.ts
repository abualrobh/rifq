// Kit v57: ayah of the hour selection (AH6, AH7), the list check (AH1 to AH4, AH20), Jumu'ah (D-624),
// the strings (D-625), the spacing tokens (D-593, SP1) and the D-624 check-no-quran exemption. Numbers
// and refs only; no Quran text here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { AH_PER_FILE, fileCount, hourIndex, hourIndexOf, seededOrder, slotOf, type AyahHourList } from '../../src/core/ayah-hour.ts';
import { ayahHourProblems } from '../../scripts/ayah-hour-build.ts';
import { isFriday, prayerKey } from '../../src/core/prayer.ts';
import { STRINGS } from '../../src/core/strings.ts';
import { exemptLines, JUMUAH_NAME_EXEMPTION, NAME_EXEMPTIONS } from '../../scripts/check-no-quran.ts';

const src = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

test('V57-U01 (AH6, D-584 A): the hour index and the slot', () => {
  assert.equal(hourIndex({ y: 2026, m: 1, d: 1, h: 0 }), 0);
  assert.equal(hourIndex({ y: 2026, m: 1, d: 1, h: 23 }), 23);
  assert.equal(hourIndex({ y: 2026, m: 1, d: 2, h: 0 }), 24, '23:59 -> 00:00 is the next hour');
  assert.equal(hourIndex({ y: 2025, m: 12, d: 31, h: 23 }), -1, 'before the epoch');
  assert.deepEqual(slotOf(-1, 10), { idx: 9, file: 0, entry: 9 }, 'non-negative modulo');
  assert.deepEqual(slotOf(0, 1), { idx: 0, file: 0, entry: 0 }, 'N = 1');
  assert.deepEqual(slotOf(53, 50), { idx: 3, file: 0, entry: 3 });
  assert.deepEqual(slotOf(30, 100), { idx: 30, file: 1, entry: 6 });
  assert.equal(fileCount(5007), 209);
  assert.equal(AH_PER_FILE, 24);
  // Daylight saving: local wall-clock fields only; a skipped hour skips one index, a repeated hour repeats it.
  assert.equal(hourIndex({ y: 2026, m: 3, d: 29, h: 3 }) - hourIndex({ y: 2026, m: 3, d: 29, h: 1 }), 2);
  // AH7: the same local date and hour give the same index on any device.
  const a = new Date(2026, 5, 10, 14, 5), b = new Date(2026, 5, 10, 14, 59);
  assert.equal(hourIndexOf(a), hourIndexOf(b));
});

test('V57-U02 (D-584 A): the order is a fixed permutation of the seed', () => {
  const o = seededOrder(5007, 20261205);
  assert.deepEqual([...o].sort((x, y) => x - y), Array.from({ length: 5007 }, (_, i) => i));
  assert.deepEqual(seededOrder(5007, 20261205), o, 'reproducible');
  assert.notDeepEqual(seededOrder(5007, 1), o);
});

test('V57-U03 (AH1 to AH4, D-585 B, D-586): the build refuses a list made for other inputs', () => {
  const good = (): AyahHourList => ({ format: 'rifq-ayah-hour-list', v: 1, source: 'x', seed: 1, settings: { width: 390, textWidth: 324, fontPx: 24, lineHeight: 2.2, fonts: {}, numberCss: '', engines: [] }, rules: { maxLines: 3, oneWordLeftOut: 28, leftOut11: true }, items: [{ s: 2, a: 1, lines: 1 }], order: [0], reserve: { from: 1.5, to: 38, step: 0.25, sizesPx: [24], steps: [[1.5, 3]], rises: 0, sizeSpread: 0, atPoolWidth: [3] } });
  const p = ayahHourProblems(good(), 'x');
  assert.ok(p.some((x) => x.startsWith('font')), 'font hashes differ: measure again');
  assert.ok(p.includes('ayah number style'));
  assert.ok(ayahHourProblems(good(), 'y').includes('source (another Quran file)'));
  const w = good(); w.settings.textWidth = 300;
  assert.ok(ayahHourProblems(w, 'x').some((x) => x.startsWith('card box')));
  const one = good(); one.items = [{ s: 1, a: 1, lines: 1 }];
  assert.ok(ayahHourProblems(one, 'x').includes('1:1 is in the list (D-586)'));
  const four = good(); four.items = [{ s: 2, a: 1, lines: 4 }];
  assert.ok(ayahHourProblems(four, 'x').includes('items'));
  const perm = good(); perm.order = [1];
  assert.ok(ayahHourProblems(perm, 'x').includes('order is not a permutation'));
  const m = src('scripts/ayah-hour-measure.ts');
  assert.match(m, /D-585 B/);
  assert.match(m, /a\.sora === 1 && a\.aya_no === 1/);
});

test('V57-U04 (D-624): Dhuhr is named Jumuah on a Friday at the place; other prayers and days unchanged', () => {
  assert.equal(isFriday({ y: 2026, m: 12, d: 4 }), true);
  assert.equal(isFriday({ y: 2026, m: 12, d: 5 }), false);
  assert.equal(prayerKey('dhuhr', { y: 2026, m: 12, d: 4 }), 'prayerJumuah');
  assert.equal(prayerKey('dhuhr', { y: 2026, m: 12, d: 3 }), 'prayerDhuhr');
  assert.equal(prayerKey('asr', { y: 2026, m: 12, d: 4 }), 'prayerAsr');
  assert.equal(prayerKey('dhuhr', null), 'prayerDhuhr');
  assert.equal(STRINGS.en.prayerJumuah, "Jumu'ah");
});

test('V57-U05 (D-624): the check-no-quran exemption covers prayerJumuah for surah 62 only', () => {
  assert.deepEqual(JUMUAH_NAME_EXEMPTION, { file: 'src/core/strings.ts', keys: ['prayerJumuah'], surahs: [62] });
  assert.ok(NAME_EXEMPTIONS.includes(JUMUAH_NAME_EXEMPTION));
  const text = src('src/core/strings.ts');
  const lines = exemptLines('src/core/strings.ts', text, JUMUAH_NAME_EXEMPTION);
  assert.equal(lines.size, 1, 'the Arabic line only (the English one has an apostrophe and is not a surah name)');
  assert.ok(text.split('\n')[[...lines][0]].startsWith('  prayerJumuah:'));
});

test('V57-U06 (D-625): the approved strings are there; the unused ones are gone; ayahHourOpen not used', () => {
  for (const l of ['ar', 'en'] as const) for (const k of ['ayahHourTitle', 'settingAyahHour', 'duaMore', 'duaLess', 'pvDuas', 'jnSettingsLink', 'reciterChangeLink', 'prayerJumuah', 'duaRef']) assert.ok((STRINGS[l] as Record<string, string>)[k], `${l}.${k}`);
  for (const k of ['settingDuaOfDay', 'duaOfDayMore', 'ayahHourOpen']) assert.equal((STRINGS.ar as Record<string, string>)[k], undefined, k);
  assert.match(STRINGS.en.pvDuas, /ayah of the hour/);
});

test('V57-U07 (D-593, SP1; v57.1 UX S11: the hub section gap comes from the heading margin with the page gap): the layout rules use the spacing tokens', () => {
  const css = src('src/site/styles/global.css');
  assert.match(css, /--gap-card: \.5rem; --gap-sec: 1\.25rem; --gap-group: 1\.75rem; --gutter: 1rem; --pad-card: \.8rem 1rem;/);
  assert.match(css, /--gap-head: \.5rem;/, 'D-683 B');
  const want: [string, RegExp][] = [
    ['main, .site-footer', /padding-inline: var\(--gutter\)/], ['.home-sec', /margin-block: var\(--gap-sec\)/], ['.set-sec', /margin-block: var\(--gap-sec\)/],
    ['.pw-card', /margin: var\(--gap-card\) 0 0/], ['.jn-hcard', /margin: var\(--gap-card\) 0 0/], ['.du-hcard-static', /margin: var\(--gap-card\) 0 0/],
    ['.du-hpair', /gap: var\(--gap-card\)/], ['.du-list', /gap: var\(--gap-card\)/], ['.nts-list', /gap: var\(--gap-card\)/], ['.ss-list', /gap: var\(--gap-card\)/],
    ['.set-group-h', /margin-block: var\(--gap-group\) var\(--gap-head\)/], ['.du-hub-sec + .du-hub-sec', /margin-block-start: 0/], ['.du-chapters h2', /margin-block: calc\(var\(--gap-sec\) - var\(--gap-card\)\) var\(--gap-head\)/], ['.home-sec h2', /margin-block: 0 var\(--gap-head\)/], ['.index-card-wrap', /margin-block: var\(--gap-sec\)/],
  ];
  for (const [sel, re] of want) {
    const rule = css.split('\n').find((l) => l.startsWith(`${sel} {`));
    assert.ok(rule, sel);
    assert.match(rule!, re, sel);
  }
});

test('V57-U08 (AH20, D-157): no ayah-hour list or day file in the repository', () => {
  const root = new URL('../../', import.meta.url).pathname;
  const hits: string[] = [];
  const walk = (d: string) => { for (const n of readdirSync(d)) { if (['node_modules', '.git', '.astro', '.out', '.synthetic'].includes(n)) continue; const f = join(d, n); if (statSync(f).isDirectory()) { if (n === 'ayah-hour' && f.includes('data')) hits.push(f); walk(f); } else if (n === 'ayah-hour-list.json') hits.push(f); } };
  walk(root);
  assert.deepEqual(hits, []);
});
