// Kit v46 (D-353, RQ-011 AC6, QA v45 FIND-DP): the journey strings are in their own objects and
// stay in the interface tables outside the Astro build (Worker, Node, these tests); the build's
// journey check finds journey code in a site folder. No Arabic characters in this file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { STRINGS } from '../../src/core/strings.ts';
import { JOURNEY_MARKERS, journeyCodeIn } from '../../scripts/build.ts';

test('V46-U1: outside the Astro build every string is kept, journey strings included, in both languages', () => {
  for (const k of ['journeySwitch', 'journeyTitle', 'setPlaceSave', 'khatmaCongrats1', 'khatmaCongrats3', 'daysN_other', 'surahListPlaceholder', 'gotoLabel'] as const) {
    assert.ok(STRINGS.ar[k], `ar ${k}`);
    assert.ok(STRINGS.en[k], `en ${k}`);
  }
  assert.deepEqual(Object.keys(STRINGS.ar), Object.keys(STRINGS.en));
});

test('V46-U2: the journey check finds journey modules by name and journey markers in .js and .html, and nothing in a clean site', () => {
  const d = mkdtempSync(join(tmpdir(), 'rifq-v46-'));
  mkdirSync(join(d, '_astro'));
  mkdirSync(join(d, 'settings'));
  writeFileSync(join(d, '_astro', 'strings.abc.js'), 'export const a={x:"y"};');
  writeFileSync(join(d, 'settings', 'index.html'), '<p>ok</p>');
  // Kit v47 (D-397, QA v46 FIND-EA): .css files are scanned now, so the clean site has clean CSS here
  // (kit v46 wrote journey classes into this file to show CSS was not scanned; see kit-v47.test.ts).
  writeFileSync(join(d, '_astro', 'Layout.css'), '.home{} [data-x]{}');
  assert.deepEqual(journeyCodeIn(d), { files: [], hits: [] });
  writeFileSync(join(d, '_astro', 'JourneyParts.Ab12-x_Y.js'), 'export{}');
  writeFileSync(join(d, '_astro', 'meta.abc.js'), 'const K="rifq.journey";');
  writeFileSync(join(d, 'settings', 'index.html'), '<button data-journey-switch>journeySwitch</button>');
  const r = journeyCodeIn(d);
  assert.deepEqual(r.files, ['_astro/JourneyParts.Ab12-x_Y.js']);
  assert.ok(r.hits.includes('_astro/meta.abc.js: rifq.journey'));
  assert.ok(r.hits.includes('settings/index.html: journeySwitch'));
  assert.ok(JOURNEY_MARKERS.length >= 5);
});
