// Kit v58 in the browser (Chromium): the Quran Atlas (RQ-015 v0.2, D-626 to D-675). The index (IX1 to
// IX4), the places map and list (PL1 to PL9), the place pages (D-651, D-664, context D-628 A), the
// prophets list and pages (PR1, PR2, D-656, D-660, show more D-634), the cards (AY1, AY2: the approved
// bytes, Play and Share ready), the Home Browse row (D-661 A count, D-635 stacking), the sources page (SC1, sourcesTitle),
// the review page (RV1, RV2) and large text (D-648). No Quran text is written here: ayat are compared
// by reference with the approved file's bytes. Skipped in builds without --atlas.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { test, expect, BUILD, MOBILE, sliceOf, utf8, ROOT_200, rootFontPx, noOverflow } from './helpers.ts';
import { STRINGS, ATLAS_LOC_EN } from '../../src/core/strings.ts';
import { hasArabic } from '../../src/core/atlas.ts';
import type { AtlasView } from '../../scripts/atlas-build.ts';

const VIEW: AtlasView | null = existsSync(join(BUILD, 'atlas-view.json')) ? JSON.parse(readFileSync(join(BUILD, 'atlas-view.json'), 'utf8')) : null;
const AR = STRINGS.ar as Record<string, string>, EN = STRINGS.en as Record<string, string>;
const TIPS = () => { try { localStorage.setItem('rifq.tips', '1'); } catch { /* blocked */ } };
const count = () => (VIEW ? VIEW.places.filter((p) => p.n > 0).length + VIEW.prophets.filter((p) => p.ayat.length > 0).length : 0);
test.beforeEach(async ({ page }) => { test.skip(!VIEW, 'needs a build with --atlas'); await page.addInitScript(TIPS); await page.setViewportSize(MOBILE); });

// Every p.ayah[data-r] on the page equals the approved bytes (its text content: the underline markup of
// the review page adds no characters).
async function ayatEqual(page: Page) {
  const rows = await page.$$eval('p.ayah[data-r]', (ps) => ps.map((p) => [p.getAttribute('data-r') as string, p.textContent ?? ''] as const));
  expect(rows.length).toBeGreaterThan(0);
  for (const [r, text] of rows) { const [s, a] = r.split(':').map(Number); expect(utf8(text).equals(Buffer.from(sliceOf(s, a))), `${r} equals the approved file`).toBe(true); }
  return rows.length;
}

test('V58-01 (IX1, D-636, D-641, D-661 A): Home Browse shows the Atlas as the third row with the count; it links to /atlas/', async ({ page }) => {
  await page.goto('/');
  const rows = page.locator('[data-home-browse] .browse-rows > li');
  await expect(rows).toHaveCount(3);
  const row = page.locator('[data-home-atlas-row]');
  await expect(row).toHaveAttribute('href', '/atlas/');
  await expect(row).toContainText(AR.atlasTitle);
  await expect(row.locator('.br-n')).toHaveText(String(count()));
  expect(await row.locator('svg.hi-atlas').getAttribute('aria-hidden')).toBe('true');
  await page.goto('/en/');
  await expect(page.locator('[data-home-atlas-row]')).toHaveAttribute('href', '/en/atlas/');
});

test('V58-02 (IX2, D-635): at 200% text and 320 px all three Browse rows stack, nothing overflows', async ({ page }) => {
  await page.addInitScript(ROOT_200);
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/');
  expect(await rootFontPx(page)).toBe(32);
  await noOverflow(page);
  const r = await page.$$eval('[data-home-browse] .browse-rows a', (as) => as.map((a) => { const s = a.querySelector('span:not(.br-n)')!.getBoundingClientRect(), n = a.querySelector('.br-n')!.getBoundingClientRect(); return n.top >= s.bottom - 1; }));
  expect(r).toEqual([true, true, true]);
});

test('V58-03 (IX3, D-658): /atlas/ has the two groups, each a row with its count, and a back link', async ({ page }) => {
  await page.goto('/atlas/');
  await expect(page.locator('h1')).toHaveText(AR.atlasTitle);
  await expect(page.locator('[data-at-row="places"] .br-n')).toHaveText(String(VIEW!.places.filter((p) => p.n > 0).length));
  await expect(page.locator('[data-at-row="prophets"] .br-n')).toHaveText(String(VIEW!.prophets.filter((p) => p.ayat.length > 0).length));
  await expect(page.locator('h2')).toHaveText([AR.atlasGroupPlaces, AR.atlasGroupProphets]);
  await expect(page.locator('[data-at-back]')).toHaveAttribute('href', '/');
  if (VIEW!.draft) await expect(page.locator('[data-at-dev-note]')).toHaveText(AR.atlasDevNote);
});

test('V58-04 (PL1 to PL6, D-645, D-649, D-650): places: Map first, one chip per pin, the pin card, the list view', async ({ page }) => {
  await page.goto('/atlas/places/');
  const root = page.locator('[data-at-places]');
  await expect(root).toHaveAttribute('data-view', 'map');
  await expect(page.locator('[data-at-view="map"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-at-listview]')).toBeHidden();
  const pins = VIEW!.pins.filter((p) => VIEW!.places.some((x) => x.pin === p.id));
  await expect(page.locator('[data-at-pin]')).toHaveCount(pins.length);
  // Chips are 44 px targets inside the map box.
  const boxes = await page.$$eval('[data-at-pin]', (bs) => { const m = document.querySelector('[data-at-map]')!.getBoundingClientRect(); return bs.map((b) => { const r = b.getBoundingClientRect(); return { h: r.height, inside: r.left >= m.left - 1 && r.right <= m.right + 1 && r.top >= m.top - 1 && r.bottom <= m.bottom + 1 }; }); });
  for (const b of boxes) { expect(b.h).toBeGreaterThanOrEqual(44); expect(b.inside).toBe(true); }
  // The shared pin (Makkah: several places) has a count badge and its card lists them.
  const shared = pins.find((p) => VIEW!.places.filter((x) => x.pin === p.id).length > 1)!;
  const chip = page.locator(`[data-at-pin="${shared.id}"]`);
  await expect(chip.locator('.at-n')).toHaveText(String(VIEW!.places.filter((x) => x.pin === shared.id).length));
  await chip.click();
  const card = page.locator(`[data-at-pin-card="${shared.id}"]`);
  await expect(card).toBeVisible();
  await expect(card.locator('[data-at-pin-place]')).toHaveCount(VIEW!.places.filter((x) => x.pin === shared.id).length);
  await page.keyboard.press('Escape');
  await expect(card).toBeHidden();
  await expect(chip).toBeFocused();
  // Approximate pins say so (D-644).
  const approx = VIEW!.places.find((p) => p.kind === 'approx' && p.pin)!;
  await page.locator(`[data-at-pin="${approx.pin}"]`).click();
  await expect(page.locator(`[data-at-pin-card="${approx.pin}"] [data-at-approx]`)).toBeVisible();
  await page.locator(`[data-at-pin-card="${approx.pin}"] [data-at-pin-close]`).click();
  // Egypt's outline beside the region group (D-647); the list view has all places.
  await expect(page.locator('[data-at-egypt]')).toBeVisible();
  await page.locator('[data-at-view="list"]').click();
  await expect(page.locator('[data-at-listview]')).toBeVisible();
  await expect(page.locator('[data-at-mapview]')).toBeHidden();
  await expect(page.locator('[data-at-listview] [data-at-place]')).toHaveCount(VIEW!.places.length);
  await noOverflow(page);
});

// Kit v58.1 (QA v58 FIND-IS, PL2): at 320 to 390 px, in both languages, every chip is shown and sits
// inside the map (the longer English Madinah and Makkah chips are moved back inside the edge).
for (const lang of ['ar', 'en'] as const) for (const w of [320, 360, 375, 390]) {
  test(`V58-04b (PL2, FIND-IS): ${lang} ${w} px: all chips shown, none crosses the map's edge, Madinah and Makkah included`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 800 });
    await page.goto(`${lang === 'en' ? '/en' : ''}/atlas/places/`);
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('[data-at-places]')).not.toHaveAttribute('data-at-dots', '');
    const r = await page.evaluate(() => { const m = document.querySelector('[data-at-map]')!.getBoundingClientRect(); return [...document.querySelectorAll<HTMLElement>('[data-at-pin]')].map((c) => { const b = c.getBoundingClientRect(); return { id: c.dataset.atPin, shown: c.checkVisibility(), inside: b.left >= m.left - 0.5 && b.right <= m.right + 0.5 && b.top >= m.top - 0.5 && b.bottom <= m.bottom + 0.5 }; }); });
    expect(r.length).toBeGreaterThan(0);
    for (const x of r) { expect(x.shown, `${x.id} shown`).toBe(true); expect(x.inside, `${x.id} inside the map`).toBe(true); }
    expect(r.map((x) => x.id)).toEqual(expect.arrayContaining(['madinah', 'makkah']));
    await noOverflow(page);
  });
}

// Kit v58.1 (QA v58 FIND-IR, PL3): Safari-style page zoom (like V50-02: the viewport divided by the zoom,
// the root text size unchanged): the chips would overlap or cross the edge, so the map shows dots only
// and bigNote points to the list; no sideways scroll; the list view still has every place.
for (const lang of ['ar', 'en'] as const) for (const z of [1.5, 2, 3]) {
  test(`V58-11 (FIND-IR, PL3): page zoom ${z * 100}%: dots only, bigNote shown, no sideways scroll; ${lang}`, async ({ browser }) => {
    const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:8812', viewport: { width: Math.round(390 / z), height: Math.round(664 / z) }, deviceScaleFactor: 3 * z, serviceWorkers: 'block' });
    await ctx.addInitScript(TIPS);
    const page = await ctx.newPage();
    await page.goto(`${lang === 'en' ? '/en' : ''}/atlas/places/`);
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe('16px');
    await expect(page.locator('[data-at-places]')).toHaveAttribute('data-at-dots', '');
    await expect(page.locator('[data-at-big-note]')).toBeVisible();
    expect(await page.locator('[data-at-pin]').evaluateAll((cs) => cs.filter((c) => (c as HTMLElement).checkVisibility()).length)).toBe(0);
    await noOverflow(page);
    await page.locator('[data-at-view="list"]').click();
    await expect(page.locator('[data-at-listview] [data-at-place]')).toHaveCount(VIEW!.places.length);
    await noOverflow(page);
    await ctx.close();
  });
}

// Kit v58.1 (QA v58 FIND-IT, AY5): English at 200% text, 300 and 320 px: the Egypt caption wraps.
for (const w of [300, 320]) {
  test(`V58-12 (FIND-IT, FIND-IZ): English, 200% text, ${w} px: the Egypt caption and every place page's location line wrap inside the page, no sideways scroll`, async ({ page }) => {
    await page.addInitScript(ROOT_200);
    await page.setViewportSize({ width: w, height: 700 });
    await page.goto('/en/atlas/places/');
    expect(await rootFontPx(page)).toBe(32);
    const cap = await page.locator('[data-at-egypt] figcaption').evaluate((e) => { const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, sw: e.scrollWidth, cw: e.clientWidth }; });
    expect(cap.l).toBeGreaterThanOrEqual(0);
    expect(cap.r).toBeLessThanOrEqual(w + 1);
    expect(cap.sw).toBeLessThanOrEqual(cap.cw + 1);
    await noOverflow(page);
    // Kit v58.2 (QA v58.1 FIND-IZ): every English place page: the location line wraps, no sideways scroll.
    for (const p of VIEW!.places.filter((x) => x.n > 0)) {
      await page.goto(`/en/atlas/places/${p.id}/`);
      const l = await page.locator('[data-at-loc]').evaluate((e) => { const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, sw: e.scrollWidth, cw: e.clientWidth }; });
      expect(l.l, `place ${p.id}`).toBeGreaterThanOrEqual(0);
      expect(l.r, `place ${p.id}`).toBeLessThanOrEqual(w + 1);
      expect(l.sw, `place ${p.id}: nothing cut`).toBeLessThanOrEqual(l.cw + 1);
      await noOverflow(page);
    }
  });
}

test('V58-05 (D-648): at large text the chips hide and bigNote points to the list', async ({ page }) => {
  await page.addInitScript(ROOT_200);
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/atlas/places/');
  await expect(page.locator('[data-at-big-note]')).toBeVisible();
  await expect(page.locator('[data-at-pin]').first()).toBeHidden();
  await noOverflow(page);
});

// Kit v58.1 (D-693 B, D-700 A, D-715): every place has its approved English location on the English
// pages (place page, list rows, pin cards), with no Arabic wording left there; Arabic pages unchanged.
test('V58-13 (D-715): every place shows its English location (atlasLoc1 to atlasLoc26) on /en/ pages', async ({ page }) => {
  expect(Object.keys(ATLAS_LOC_EN).map(Number).sort((a, b) => a - b)).toEqual(VIEW!.places.map((p) => p.id).sort((a, b) => a - b));
  for (const p of VIEW!.places) expect(hasArabic(ATLAS_LOC_EN[p.id]), `atlasLoc${p.id}`).toBe(false);
  for (const p of VIEW!.places.filter((x) => x.n > 0)) {
    await page.goto(`/en/atlas/places/${p.id}/`);
    await expect(page.locator('[data-at-loc] [data-at-loc-text]'), `place ${p.id}`).toHaveText(ATLAS_LOC_EN[p.id]);
    expect(hasArabic(await page.locator('[data-at-loc]').innerText()), `place ${p.id}: no Arabic wording`).toBe(false);
  }
  await page.goto('/en/atlas/places/');
  await page.locator('[data-at-view="list"]').click();
  for (const p of VIEW!.places) await expect(page.locator(`[data-at-listview] [data-at-place="${p.id}"] [data-at-loc-text]`), `list row ${p.id}`).toHaveText(ATLAS_LOC_EN[p.id]);
  const cards = await page.$$eval('[data-at-pin-place]', (ls) => ls.map((l) => [Number(l.getAttribute('data-at-pin-place')), l.querySelector('[data-at-loc-text]')?.textContent ?? '']));
  expect(cards.length).toBeGreaterThan(0);
  for (const [id, text] of cards) expect(text, `pin card ${id}`).toBe(ATLAS_LOC_EN[id as number]);
  await page.goto(`/atlas/places/${VIEW!.places[0].id}/`);
  await expect(page.locator('[data-at-loc] [data-at-loc-text]')).toHaveText(VIEW!.places[0].locationAr);
});

test('V58-06 (D-651, D-664, D-628 A, AY1): a place page: naming ayat first with the approved bytes, then the context group', async ({ page }) => {
  const p = VIEW!.places.find((x) => x.links.some((l) => l.role === 'context'))!;
  await page.goto(`/atlas/places/${p.id}/`);
  await expect(page.locator('h1')).toHaveText(p.nameAr);
  await expect(page.locator('[data-at-loc]')).toContainText(p.locationAr);
  const n = await ayatEqual(page);
  const all = p.links.reduce((k, l) => k + l.b - l.a + 1, 0);
  expect(n).toBe(all);
  await expect(page.locator('[data-at-ctx] [data-at-ctx-tag]').first()).toHaveText(AR.ctxTag);
  expect(await page.evaluate(() => { const c = document.querySelector('[data-at-ctx]')!, h = document.querySelector('#at-ayat-h')!; return !!(h.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING); })).toBe(true);
  await expect(page.locator('[data-at-source]')).toHaveText(AR.atlasListSource);
  // Play and Share are ready (no longer pending) once the script runs.
  await expect(page.locator('[data-at-share]').first()).not.toHaveAttribute('data-pending', '');
});

test('V58-07 (PR1, PR2, D-656, D-660, D-634): prophets: the list in his order; a page with every kept ayah in Mushaf order, 10 first then show more', async ({ page }) => {
  await page.goto('/atlas/prophets/');
  const shown = VIEW!.prophets.filter((p) => p.ayat.length > 0);
  await expect(page.locator('[data-at-prophet]')).toHaveCount(shown.length);
  const big = [...shown].sort((a, b) => b.ayat.length - a.ayat.length)[0];
  await page.goto(`/atlas/prophets/${big.id}/`);
  const cards = page.locator('[data-at-cards] > [data-at-card]');
  const runs = await cards.count();
  const visible = await cards.evaluateAll((cs) => cs.filter((c) => (c as HTMLElement).checkVisibility()).length);
  if (runs > 10) {
    expect(visible).toBe(10);
    await page.locator('[data-at-more-btn]').click();
    await expect.poll(() => cards.evaluateAll((cs) => cs.filter((c) => (c as HTMLElement).checkVisibility()).length)).toBe(runs);
    await expect(page.locator('[data-at-more-btn]')).toBeHidden();
  }
  const refs = await page.$$eval('p.ayah[data-r]', (ps) => ps.map((p) => p.getAttribute('data-r')!));
  expect(refs).toEqual(big.ayat.map((x) => `${x.s}:${x.a}`));
  await ayatEqual(page);
  await page.goto(`/en/atlas/prophets/${VIEW!.prophets[0].id}/`);
  await expect(page.locator('h1')).toContainText(`(${EN.honorificPbuh})`);
});

test('V58-08 (SC1, D-640): the sources page (sourcesTitle) has the Atlas section with the credits and a closed details part', async ({ page }) => {
  await page.goto('/settings/sources/');
  const s = page.locator('[data-src-atlas]');
  await expect(s).toBeVisible();
  await expect(s.locator('[data-src-atlas-places]')).toHaveText(AR.atlasPlacesSourceItem);
  await expect(s.locator('[data-src-atlas-prophets]')).toHaveText(AR.atlasProphetsSourceItem);
  await expect(s.locator('[data-src-atlas-ne]')).toHaveText(AR.naturalEarthCredit);
  await expect(s.locator('[data-src-atlas-geonames]')).toHaveText(AR.atlasGeonamesCredit);
  expect(await s.locator('[data-src-atlas-details]').evaluate((d) => (d as HTMLDetailsElement).open)).toBe(false);
});

test('V58-09 (RV1, RV2, D-665): the review page: choices kept on reload, the export is text free', async ({ page }) => {
  test.skip(!VIEW!.review, 'development builds only');
  await page.goto('/dev/atlas-check/');
  const hit = page.locator('[data-ar-hit]').first();
  await hit.locator('xpath=ancestor::details').first().evaluate((d) => ((d as HTMLDetailsElement).open = true));
  await hit.locator('[data-ar-remove]').check();
  await page.reload();
  await page.locator('[data-ar-hit]').first().locator('xpath=ancestor::details').first().evaluate((d) => ((d as HTMLDetailsElement).open = true));
  await expect(page.locator('[data-ar-hit]').first().locator('[data-ar-remove]')).toBeChecked();
  const dl = page.waitForEvent('download');
  await page.locator('[data-ar-export]').click();
  const f = await dl;
  expect(f.suggestedFilename()).toMatch(/^atlas-decisions-\d{4}-\d{2}-\d{2}\.json$/);
  const body = readFileSync(await f.path(), 'utf8');
  expect(hasArabic(body)).toBe(false);
  const d = JSON.parse(body);
  expect(d.format).toBe('rifq-atlas-decisions');
  expect(d.ayat.length).toBe(1);
  expect(d.ayat[0].keep).toBe(false);
  await ayatEqual(page);
});

test('V58-10 (AT9, AC: no outside requests, no CSP violation, no layout shift on the Atlas pages)', async ({ page }) => {
  await page.addInitScript(() => { (window as any).__csp = []; (window as any).__cls = 0; document.addEventListener('securitypolicyviolation', (e) => (window as any).__csp.push(e.violatedDirective)); new PerformanceObserver((l) => { for (const e of l.getEntries() as any[]) if (!e.hadRecentInput) (window as any).__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); });
  for (const u of ['/atlas/', '/atlas/places/', `/atlas/places/${VIEW!.places[0].id}/`, '/atlas/prophets/', `/en/atlas/prophets/${VIEW!.prophets[0].id}/`]) {
    await page.goto(u);
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => (window as any).__csp), `${u}: CSP`).toEqual([]);
    expect(await page.evaluate(() => (window as any).__cls), `${u}: layout shift`).toBeLessThan(0.05);
    await noOverflow(page);
  }
});
