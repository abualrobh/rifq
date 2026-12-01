// Kit v50 unit checks: the prayer widget's list class only in builds with prayer times (QA v49
// FIND-FD), the release leftover markers know it, and the invite card's new line (D-428 A).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STRINGS } from '../../src/core/strings.ts';
import { JOURNEY_MARKERS, FEATURE_CSS_MARKERS } from '../../scripts/build.ts';

const layout = readFileSync(new URL('../../src/site/layouts/Layout.astro', import.meta.url), 'utf8');
const tabbar = readFileSync(new URL('../../src/site/client/tabbar.ts', import.meta.url), 'utf8');
const card = readFileSync(new URL('../../src/site/islands/PrayerCard.tsx', import.meta.url), 'utf8');

test('V50-U01 (FIND-FD): rifq-pw-list is set only in the journey part of the early script and behind the define in tabbar.ts', () => {
  assert.match(layout, /\$\{journeyOn \? `;if\(d\.clientWidth<20\*r\|\|r>=24\)d\.classList\.add\('rifq-pw-list'\)` : ''\}/);
  // Outside that ternary the script never names the class.
  assert.equal(layout.split("rifq-pw-list')").length - 1, 1);
  assert.match(tabbar, /if \(typeof __RIFQ_JOURNEY__ !== 'undefined' && __RIFQ_JOURNEY__\) root\.classList\.toggle\('rifq-pw-list'/);
  assert.ok(JOURNEY_MARKERS.includes('rifq-pw-') && JOURNEY_MARKERS.includes('rifq-sheet-open'));
  assert.ok(FEATURE_CSS_MARKERS.includes('.pw-') && FEATURE_CSS_MARKERS.includes('rifq-pw-'));
});

test('V50-U02 (D-428 A): prayerInviteChoose in both languages, rendered on the invite card', () => {
  assert.equal(STRINGS.en.prayerInviteChoose, 'Choose your city to see the times here.');
  assert.ok(STRINGS.ar.prayerInviteChoose.length > 0 && STRINGS.ar.prayerInviteLine.startsWith(STRINGS.ar.prayerInviteChoose));
  assert.match(card, /t\(lang, 'prayerInviteChoose'\)/);
});
