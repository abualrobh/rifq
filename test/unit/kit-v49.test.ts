// Kit v49 unit checks: the prayer widget's list rule is the same in the early inline script and in
// client/tabbar.ts (D-418 A), the footer and the Worker's no-JavaScript page no longer carry the
// Quran text source (D-426), and the new Sources heading exists in both languages (for B-09).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STRINGS } from '../../src/core/strings.ts';

const layout = readFileSync(new URL('../../src/site/layouts/Layout.astro', import.meta.url), 'utf8');
const tabbar = readFileSync(new URL('../../src/site/client/tabbar.ts', import.meta.url), 'utf8');
const page = readFileSync(new URL('../../src/worker/page.ts', import.meta.url), 'utf8');
const card = readFileSync(new URL('../../src/site/islands/PrayerCard.tsx', import.meta.url), 'utf8');
const home = readFileSync(new URL('../../src/site/islands/HomeJourney.tsx', import.meta.url), 'utf8');

test('V49-U01 (D-418 A): rifq-pw-list uses the same width rule (PW_LIST_REM) and the large-text class in both places', () => {
  const n = Number(/export const PW_LIST_REM = (\d+);/.exec(tabbar)![1]);
  assert.equal(n, 20);
  const early = /const early = String\.raw`(\(function\(\)\{[\s\S]*?\}\)\(\);)`;/.exec(layout)![1];
  // Kit v51.1 (V50-H1): large text is the root font size (PW_LIST_FONT_PX), not the height-based T.
  const px = Number(/export const PW_LIST_FONT_PX = (\d+);/.exec(tabbar)![1]);
  assert.match(early, new RegExp(`if\\(d\\.clientWidth<${n}\\*r\\|\\|r>=${px}\\)d\\.classList\\.add\\('rifq-pw-list'\\)`));
  assert.match(tabbar, /root\.classList\.toggle\('rifq-pw-list', root\.clientWidth < PW_LIST_REM \* rem \|\| rem >= PW_LIST_FONT_PX\)/);
  assert.match(tabbar, /addEventListener\('pageshow', tallText\)/);
});

test('V49-U02 (D-426): no source box in the layout footer or on the Worker page; the footer keeps the privacy link', () => {
  const footer = layout.slice(layout.indexOf('<footer class="site-footer">'), layout.indexOf('</footer>'));
  assert.doesNotMatch(footer, /data-source-details|quranTextSource|record\./);
  assert.match(footer, /data-privacy-link/);
  assert.doesNotMatch(page, /quranTextSource|cfg\.record\.(name|edition)/);
  assert.match(page, /<footer><p><a href="\$\{privacyPath\(lang\)\}">\$\{h\(t\(lang, 'privacyLink'\)\)\}<\/a><\/p><\/footer>/);
});

test('V49-U03 (D-424 A, D-426): the invite card no longer renders prayerInviteLine; sourcesTitle exists in both languages', () => {
  assert.doesNotMatch(card, /'prayerInviteLine'/);
  assert.doesNotMatch(home, /'prayerInviteLine'/);
  assert.equal(typeof STRINGS.ar.sourcesTitle, 'string');
  assert.equal(STRINGS.en.sourcesTitle, 'Sources');
  assert.ok(STRINGS.ar.sourcesTitle.length > 0);
});
