// Kit v52: Home's duas card (D-466 A) and the Saved duas line's separator (V51-H1), in the source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

test('V52-U01 (D-466 A): the Home duas card follows the duas flag, reuses duasHubTitle, sits after the journey card and before the Daily link, and has a kept room', () => {
  const s = src('src/site/islands/HomeJourney.tsx');
  assert.match(s, /const DUAS = typeof __RIFQ_DUAS__ !== 'undefined' && __RIFQ_DUAS__;/);
  assert.match(s, /const duasCard = DUAS \? <p className="jn-hcard du-hcard"><a href=\{duasPath\(lang\)\} data-du-home-link><span className="jn-hk">\{t\(lang, 'duasHubTitle'\)\}<\/span><\/a><\/p> : null;/);
  assert.match(s, /data-jn-card=\{kind\}>\{body\}<\/a><\/p>\s*\{duasCard\}\s*\{daily\}/);
  assert.match(s, /\{prayer\}\{duasCard\}\{daily\}/);
  assert.match(s, /\{DUAS && <p className="jn-hcard du-hcard"><a><span className="jn-hk">\{t\(lang, 'duasHubTitle'\)\}<\/span><\/a><\/p>\}\s*<p className="pry-daily">/);
  const css = src('src/site/styles/global.css');
  const a = css.indexOf('/* @duas:start'), b = css.indexOf('/* @duas:end */'), c = css.indexOf('.jn-reserve-home .du-hcard a');
  assert.ok(a >= 0 && a < c && c < b, 'the reserve rule is inside the duas markers');
});

test('V52-U02 (V51-H1): the Saved duas line is one inline box with space, middle dot, space', () => {
  const s = src('src/site/islands/SavedDuas.tsx');
  assert.match(s, /const SEP = ' \\u00b7 ';/);
  assert.match(s, /<span data-du-saved-line><span lang=\{lang === 'ar' \? 'ar' : 'en'\}>\{x\[1\]\}<\/span>\{SEP\}<bdi dir="ltr">/);
  assert.doesNotMatch(s, /<\/span> · <bdi/);
});
