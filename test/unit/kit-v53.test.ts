// Kit v53: the decision-ID check (D-477 A), the new Home strings (D-469 A, D-470 A, D-471 A; drafts
// for B-09) and the early script's new Home classes. No Arabic characters in this file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { STRINGS } from '../../src/core/strings.ts';
import { DECISION_ID, DEV_ONLY_KEYS, pagesWithIds, stringsWithIds } from '../../scripts/decision-ids.ts';

const src = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

test('V53-U01 (D-477 A): no reader-facing string holds a decision ID; only the development strings may', () => {
  assert.deepEqual(stringsWithIds(), []);
  assert.deepEqual([...DEV_ONLY_KEYS], ['tafseerDevNote']); // kit v54 (D-491 A): the banner strings are gone
  for (const k of ['searchPlaceholderForm', 'tafseerNotConfigured', 'tafseerEnNotConfigured'] as const) for (const l of ['ar', 'en'] as const) assert.doesNotMatch(STRINGS[l][k], DECISION_ID, `${l}.${k}`);
  // A made-up table with an ID is caught, by language and key.
  assert.deepEqual(stringsWithIds({ ar: { a: 'x D-123 y', tafseerDevNote: 'D-045' }, en: { b: 'D-12 is not one', c: 'AD-123' } }), ['ar.a']);
});

test('V53-U02 (D-477 A; kit v54 D-487 A, FIND-FY): the page check reads rendered text and the aria-label, title, placeholder and alt attributes, skips /dev/ and the development strings; the record edition note is no longer exempt', () => {
  const dir = join(process.cwd(), '.synthetic', `kit-v53-${process.pid}`, 'site');
  mkdirSync(join(dir, 'dev', 'x'), { recursive: true });
  mkdirSync(join(dir, 'search'), { recursive: true });
  mkdirSync(join(dir, 'settings'), { recursive: true });
  writeFileSync(join(dir, 'index.html'), `<p>${STRINGS.en.tafseerDevNote}</p><p data-x="D-999">fine</p><script>var a="D-888"</script>`);
  writeFileSync(join(dir, 'dev', 'x', 'index.html'), '<h1>D-285: development page</h1>');
  writeFileSync(join(dir, 'settings', 'index.html'), '<dl><dt>Edition</dt><dd data-source-edition>from the D-045 file (D-285 A)</dd></dl>');
  writeFileSync(join(dir, 'search', 'index.html'), '<p>Search applies the D-027 rules</p><button aria-label="Close D-321">x</button><input placeholder="D\u2011400"><img alt="D-401" src="a.png">');
  const r = pagesWithIds(dir);
  assert.equal(r.files, 3, 'the /dev/ page is not read');
  assert.deepEqual(r.hits, ['search/index.html: D-027 D-321 D\u2011400 D-401', 'settings/index.html: D-045 D-285']);
});

test('V53-U03 (D-469 A, D-470 A, D-471 A): the new Home strings exist in both languages (drafts for B-09); reused strings are used', () => {
  for (const k of ['startKicker', 'startOr', 'goToAyahChip', 'browseTitle'] as const) {
    assert.ok(STRINGS.ar[k].length > 0 && STRINGS.en[k].length > 0, k);
    assert.ok([...STRINGS.ar[k]].some((c) => c.codePointAt(0)! >= 0x600 && c.codePointAt(0)! <= 0x6ff), `${k} ar is Arabic`);
  }
  assert.equal(STRINGS.en.startKicker, 'Start reading');
  assert.equal(STRINGS.en.browseTitle, 'Browse the Mushaf');
  const saved = src('src/site/islands/HomeSaved.tsx'), home = src('src/site/components/Home.astro');
  assert.match(saved, /t\(lang, 'pageSurahTitle', \{ name: name\(1\) \}\)/);
  assert.match(saved, /t\(lang, 'surahIndex'\)/);
  assert.match(home, /t\(lang, 'allSurahs'\)/);
  assert.match(home, /t\(lang, 'juzTitle'\)/);
  assert.match(home, /href=\{`\$\{indexPath\(lang\)\}#juz-h`\}/);
  assert.match(home, /<h1 class="home-title sr-only">/);
  assert.doesNotMatch(home, /juz-grid|HomeRecent/);
});

test('V53-U04 (D-470 A, D-480 A): the early script marks recently read and the bookmark count; nothing else is read', () => {
  const lay = src('src/site/layouts/Layout.astro');
  assert.match(lay, /var c=JSON\.parse\(localStorage\.getItem\('rifq\.recent'\)\|\|'\{\}'\);if\(c&&c\.v===1&&c\.s&&c\.s\.length\)d\.classList\.add\('rifq-rc'\)/);
  assert.match(lay, /d\.setAttribute\('data-bmn',String\(Math\.min\(w\.b\.length,3\)\)\)/);
  const css = src('src/site/styles/global.css');
  assert.match(css, /:root\.rifq-rc \.home-recent\.reserve-rc \{ display: flex; \}/);
  assert.match(css, /:root:not\(\[data-kbd\]\) :is\(h1, h2, h3\)\[tabindex="-1"\]:focus-visible \{ outline: none; \}/);
  assert.match(src('src/site/client/tabbar.ts'), /setAttribute\('data-kbd', ''\)/);
});
