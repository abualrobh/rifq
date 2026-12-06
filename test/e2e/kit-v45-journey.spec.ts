// Kit v45: RQ-011 v1.1 My journey (D-343 A) in the browser, against the local Worker. Pages, surahs
// and juz come from the source named by RIFQ_RECORD; no Quran text and no Arabic characters here.
import type { Page } from '@playwright/test';
import { test, expect, src, surahs, hydrated, ROOT_200, rootFontPx } from './helpers.ts';
import { t, type Lang } from '../../src/core/strings.ts';
import { JOURNEY_KEY, has, makeTables, parseJourney, posOf, progress, type Journey } from '../../src/core/journey.ts';
import { juzStarts } from '../../src/core/source-adapter.ts';
import { pagesOf, pageStarts } from '../../src/core/mushaf.ts';

const LANGS: Lang[] = ['ar', 'en'];
const home = (l: Lang) => (l === 'ar' ? '/' : '/en/');
const JP = (l: Lang) => `${home(l)}journey/`;
const PG = (l: Lang, p: number) => `${home(l)}page/${p}/`;
const counts = [0, ...surahs.map((s) => s.items.length)];
const tb = makeTables(counts, pageStarts(pagesOf(src.list)), juzStarts(src.list));
const TIPS = () => { try { localStorage.setItem('rifq.tips', '1p'); } catch { /* blocked */ } };
const stored = async (page: Page): Promise<Journey | null> => {
  const raw = await page.evaluate((k) => localStorage.getItem(k), JOURNEY_KEY);
  const r = parseJourney(raw, tb.n);
  return r.kind === 'ok' ? r.j : null;
};
async function start(page: Page, lang: Lang) {
  await page.goto(JP(lang));
  await hydrated(page);
  await page.locator('[data-jn-start]').click();
  await expect(page.locator('[data-jn-state]')).toHaveAttribute('data-jn-state', 'noplan');
}
// Kit v57.1 (QA FIND-IC; D-601, D-602 A, D-605): plan, place and Clear are in the Settings Journey group;
// the journey page keeps progress only. These open Settings and use the same dialogs.
const SP = (l: Lang) => `${home(l)}settings/`;
async function inSettings(page: Page, lang: Lang) {
  if (!page.url().endsWith(SP(lang))) { await page.goto(SP(lang)); await hydrated(page); }
}
async function setPlace(page: Page, lang: Lang, v: string) {
  await inSettings(page, lang);
  await page.locator('[data-set-place]').click();
  await page.locator('[data-jn-place]').fill(v);
  await page.locator('[data-jn-place-save]').click();
}
async function setPlan(page: Page, lang: Lang, days: string) {
  await inSettings(page, lang);
  await page.locator('[data-set-plan]').click();
  const d = page.locator('dialog[data-jn-dialog="plan"]');
  await expect(d).toHaveJSProperty('open', true);
  await d.locator(`[data-jn-days="${days}"]`).check();
  await d.locator('[data-jn-plan-save]').click();
  await expect(page.locator('[data-set-jn-status]')).toHaveText(t(lang, 'planSaved'));
}
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

for (const lang of LANGS) {
  test(`J45-01 (AC1, AC2, AC53, AC71): a new device: off, nothing counted, the Home invite card; Start creates the journey and moves focus to the heading; ${lang}`, async ({ page }) => {
    await page.addInitScript(TIPS);
    await page.goto(`${home(lang)}2/`);
    await hydrated(page);
    await page.waitForTimeout(3800);
    expect(await page.evaluate((k) => localStorage.getItem(k), JOURNEY_KEY), 'AC4: reading does not create it').toBeNull();
    await page.goto(home(lang));
    await hydrated(page);
    const card = page.locator('[data-jn-card]');
    await expect(card).toHaveAttribute('data-jn-card', 'invite');
    await expect(card).toHaveAttribute('href', JP(lang));
    await expect(page.locator('#home-today-h')).toHaveText(t(lang, 'todayHeading'));
    await expect(card).toContainText(t(lang, 'inviteLine'));
    expect((await card.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    // AC58, kit v53 (D-470 A): Today sits after the start card (no last position) and before Browse;
    // the empty Saved preview is not on Home (D-469 A).
    await expect(page.locator('[data-my-saved]')).toHaveCount(0);
    expect(await page.evaluate(() => { const s = document.querySelector('[data-home-start], [data-continue]')!, a = document.querySelector('[data-home-today]')!, b = document.querySelector('[data-home-browse]')!; return !!(s.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING) && !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING); })).toBe(true);
    await page.goto(JP(lang));
    await hydrated(page);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('[data-jn-intro]')).toHaveText(t(lang, 'journeyIntro'));
    await expect(page.locator('[data-jn-device]')).toHaveText(t(lang, 'journeyDeviceOnly'));
    await expect(page.locator('[data-jn-safari]')).toHaveText(t(lang, 'safariNote'));
    // Kit v48.1 (D-414 A): the page's privacy link is the footer's, one per page.
    await expect(page.locator('footer [data-privacy-link]')).toHaveCount(1);
    await expect(page.locator('[data-jn-privacy]')).toHaveCount(0);
    const b = page.locator('[data-jn-start]');
    expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await b.click();
    await expect(page.locator('[data-jn-status]')).toHaveText(t(lang, 'journeyStarted'));
    await expect(page.locator('[data-jn-h]')).toBeFocused();
    const j = (await stored(page))!;
    expect([j.on, j.ks, j.p, j.k, progress(tb, j.a).r]).toEqual([true, today(), null, 0, 0]);
    await expect(page.locator('[data-jn-noplan]')).toContainText(t(lang, 'noPlan'));
    await expect(page.locator('[data-jn-bar]')).toHaveAttribute('role', 'progressbar');
    await expect(page.locator('[data-jn-bar]')).toHaveAttribute('aria-valuemax', '604');
    await expect(page.locator('[data-jn-calm]')).toHaveText(t(lang, 'calmLine'));
    await expect(page.locator('[data-jn-cell]')).toHaveCount(30);
    await expect(page.locator('[data-jn-cell="1"]')).toHaveAttribute('aria-label', t(lang, 'juzNotYet', { j: 1 }));
  });

  test(`J45-02 (AC7, AC8, AC14, AC5): page view: every ayah in view for 3 s counts, the rest does not; the last position is what it would be without the journey; scroll view completes the same page; ${lang}`, async ({ page, browser }) => {
    test.setTimeout(90_000);
    await page.addInitScript(TIPS);
    await page.setViewportSize({ width: 390, height: 844 });
    await start(page, lang);
    await page.goto(PG(lang, 50));
    await hydrated(page);
    await page.waitForTimeout(4500);
    const shown = await page.evaluate(() => {
      const c = document.querySelector('[data-mushaf-card]')!.getBoundingClientRect();
      const top = Math.max(c.top, parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-h')) || 0);
      return [...document.querySelectorAll('[data-mushaf-card] li.ayah-row')].map((r) => { const b = r.getBoundingClientRect(); const vis = Math.min(b.bottom, c.bottom, innerHeight) - Math.max(b.top, top); return { s: Number((r as HTMLElement).dataset.s), a: Number((r as HTMLElement).dataset.a), vis: vis / b.height }; });
    });
    await page.goto(home(lang)); // page hide writes
    const j = (await stored(page))!;
    for (const x of shown) {
      const c = has(j.a, posOf(tb, x.s, x.a));
      if (x.vis >= 0.6) expect(c, `${x.s}:${x.a} in view`).toBe(true);
      if (x.vis <= 0) expect(c, `${x.s}:${x.a} not in view`).toBe(false);
    }
    // AC5: the same steps without the journey give the same last position.
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript(TIPS);
    const p2 = await ctx.newPage();
    await p2.goto(`http://127.0.0.1:8812${PG(lang, 50)}`);
    await hydrated(p2);
    await p2.waitForTimeout(4500);
    const last2 = await p2.evaluate(() => JSON.parse(localStorage.getItem('rifq.saves') ?? '{}').l);
    await ctx.close();
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('rifq.saves') ?? '{}').l)).toEqual(last2);
    // AC14: the rest of page 50 in the scroll view completes it.
    const rest = shown.filter((x) => !has(j.a, posOf(tb, x.s, x.a)));
    if (rest.length) {
      await page.goto(`${home(lang)}${rest[0].s}/#a${rest[0].a}`);
      await hydrated(page);
      for (let i = 0; i < 6 && !(await stored(page).then((x) => x && rest.every((r) => has(x.a, posOf(tb, r.s, r.a))))); i++) {
        await page.waitForTimeout(4200);
        await page.evaluate(() => window.scrollBy(0, innerHeight * 0.4));
      }
      await page.goto(home(lang));
    }
    const k = (await stored(page))!;
    expect(progress(tb, k.a).r >= 1 || rest.length === 0).toBe(true);
  });

  test(`J45-03 (AC9, AC12, AC13): a page turned after 2 s counts nothing; an open ayah panel stops counting; the journey and Tafseer pages count nothing; ${lang}`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.addInitScript(TIPS);
    await start(page, lang);
    await page.goto(PG(lang, 100));
    await hydrated(page);
    await page.waitForTimeout(2000);
    await page.locator('nav[data-turn="end"] [data-page-next]').click();
    await expect(page.locator('[data-mushaf]')).toHaveAttribute('data-mushaf', '101');
    // Kit v55.3 (D-551 A): the page turn runs through the router's view transition; tap the ayah only
    // after it has finished and the new page's panel buttons are ready (as V45-08 does), else under
    // load the tap can land on the transition's overlay.
    await page.waitForFunction(() => !document.documentElement.hasAttribute('data-astro-transition') && !(document as unknown as { activeViewTransition?: unknown }).activeViewTransition);
    await expect(page.locator('[data-mushaf-card] li.ayah-row').first().locator('button.ayah-act:not([data-pending])')).toHaveCount(1);
    await page.locator('[data-mushaf-card] li.ayah-row').first().locator('.ayah').click();
    await expect(page.locator('dialog[open]')).toHaveCount(1);
    await page.waitForTimeout(4000);
    await page.goto(`${home(lang)}tafseer/2/`);
    await page.waitForTimeout(3600);
    await page.goto(home(lang));
    const j = (await stored(page))!;
    for (let i = tb.first[100]; i <= tb.last[101]; i++) expect(has(j.a, i), `position ${i}`).toBe(false);
    expect(progress(tb, j.a).r).toBe(0);
  });

  test(`J45-04 (AC20 to AC31, AC54, AC55, AC57, D-321 B; v57.1: in Settings): a plan: the dialog, invalid input, today's portion, the status, the Home card and its accessible name; remove keeps progress; ${lang}`, async ({ page }) => {
    await page.addInitScript(TIPS);
    await start(page, lang);
    await setPlace(page, lang, String.fromCodePoint(0x0661, 0x0660)); // 10 in Arabic-Indic digits
    await expect(page.locator('[data-set-jn-status]')).toHaveText(t(lang, 'setPlaceDone', { c: 11 }));
    await page.locator('[data-set-plan]').click();
    const d = page.locator('dialog[data-jn-dialog="plan"]');
    await expect(d).toHaveJSProperty('open', true);
    await expect(d.locator('[data-jn-days]')).toHaveCount(8);
    await d.locator('[data-jn-plan-save]').click();
    await expect(d.locator('[data-jn-days-invalid]')).toHaveCount(1); // P-4: Save needs a choice
    await d.locator('[data-jn-days="other"]').check();
    await d.locator('[data-jn-other]').fill('366');
    await d.locator('[data-jn-plan-save]').click();
    await expect(d.locator('[data-jn-other]')).toHaveAttribute('aria-invalid', 'true');
    await d.locator('[data-jn-days="30"]').check();
    await expect(d.locator('[data-jn-perday]')).toContainText('20'); // q(1) for N = 30, B = 10: 10 + round(594 / 30) - 10 = 20
    await expect(d.locator('[data-jn-keep]')).toBeChecked();
    for (const c of await d.locator('button, input').all()) { const b = await c.boundingBox(); if (b && (await c.getAttribute('type')) !== 'radio') expect(b.height).toBeGreaterThanOrEqual(44); }
    await d.locator('[data-jn-plan-save]').click();
    await expect(page.locator('[data-set-jn-status]')).toHaveText(t(lang, 'planSaved'));
    await expect.poll(() => page.evaluate(() => document.activeElement?.hasAttribute('data-set-plan'))).toBe(true);
    const j = (await stored(page))!;
    expect(j.p).toEqual({ n: 30, s: today(), b: 10 });
    expect(j.t).toEqual({ d: today(), f: 11, l: 30 });
    await page.goto(JP(lang));
    await hydrated(page);
    await expect(page.locator('[data-jn-portion]')).toHaveText(t(lang, 'portionRange', { a: 11, b: 30 }));
    await expect(page.locator('[data-jn-statusline]')).toHaveText(t(lang, 'onPlan'));
    await expect(page.locator('[data-jn-continue]')).toHaveAttribute('data-jn-continue', `${tb.surahOf[tb.first[11]]}:${tb.ayahOf[tb.first[11]]}`);
    await page.goto(home(lang));
    await hydrated(page);
    const card = page.locator('[data-jn-card="plan"]');
    await expect(card).toContainText(t(lang, 'portionRange', { a: 11, b: 30 }));
    await expect(card.locator('[data-jn-bar]')).toHaveAttribute('aria-hidden', 'true');
    await expect(card).toContainText(t(lang, 'progressValue', { r: 10 }));
    await inSettings(page, lang);
    await expect(page.locator('[data-set-plan]')).toHaveText(t(lang, 'changePlan'));
    await page.locator('[data-set-plan]').click();
    await page.locator('[data-jn-plan-remove]').click();
    await expect(page.locator('[data-set-jn-status]')).toHaveText(t(lang, 'planRemovedDone'));
    const k = (await stored(page))!;
    expect([k.p, k.t, progress(tb, k.a).r]).toEqual([null, null, 10]);
  });

  test(`J45-05 (AC38, AC39, AC40, AC93 to AC98, AC112; v57.1: place in Settings, D-604): finishing a khatma: one congratulation, never again for that completion; the finished block; a new khatma opens no plan dialog and links to Settings; ${lang}`, async ({ page, browser }) => {
    test.setTimeout(90_000);
    await page.addInitScript(TIPS);
    await page.setViewportSize({ width: 390, height: 844 });
    await start(page, lang);
    await setPlace(page, lang, '603');
    await expect(page.locator('[data-set-jn-status]')).toHaveText(t(lang, 'setPlaceDone', { c: 604 }));
    await page.goto(PG(lang, 604));
    await hydrated(page);
    await page.waitForTimeout(4200);
    const dlg = page.locator('dialog[data-jn-dialog="congrats"]');
    for (let i = 0; i < 6 && !(await dlg.count()); i++) { await page.evaluate(() => document.querySelector('[data-mushaf-card]')!.scrollBy(0, 200)); await page.waitForTimeout(4200); }
    await expect(dlg).toHaveJSProperty('open', true);
    const j = (await stored(page))!;
    expect([j.f, j.k, j.sh, j.p]).toEqual([today(), 1, true, null]);
    expect([1, 2, 3]).toContain(j.c);
    const key = (`khatmaCongrats${j.c}`) as 'khatmaCongrats1' | 'khatmaCongrats2' | 'khatmaCongrats3';
    await expect(dlg.locator('h2')).toHaveText(t(lang, 'khatmaComplete'));
    await expect(dlg.locator('.jn-phrase-ar')).toHaveText(t('ar', key));
    await expect(dlg.locator('.jn-phrase-ar')).toHaveAttribute('lang', 'ar');
    await expect(dlg.locator('.jn-phrase-en')).toHaveCount(lang === 'en' ? 1 : 0);
    if (lang === 'en') await expect(dlg.locator('.jn-phrase-en')).toHaveText(t('en', key));
    await expect(dlg.locator('[data-jn-count]')).toHaveText(t(lang, 'khatmasCompleted', { n: 1 }));
    await expect(dlg.locator('img, [class*="confetti"]')).toHaveCount(0);
    await dlg.locator('[data-jn-cg-done]').click();
    await expect(dlg).toHaveCount(0);
    // AC95: never again for this completion: reload, Home, another tab.
    await page.reload(); await hydrated(page); await page.waitForTimeout(1500);
    await expect(page.locator('dialog[data-jn-dialog="congrats"]')).toHaveCount(0);
    await page.goto(home(lang)); await hydrated(page);
    await expect(page.locator('dialog[data-jn-dialog="congrats"]')).toHaveCount(0);
    await expect(page.locator('[data-jn-card="finished"]')).toContainText(t(lang, 'khatmaComplete'));
    await page.goto(JP(lang)); await hydrated(page);
    await expect(page.locator('[data-jn-finished] .jn-phrase-ar')).toHaveText(t('ar', key)); // AC97: same option
    await page.locator('[data-jn-new]').click();
    // D-604: no plan dialog after a new khatma; the page links to the Settings Journey group.
    await expect(page.locator('[data-jn-status]')).toHaveText(t(lang, 'newKhatmaDone'));
    await expect(page.locator('dialog[open]')).toHaveCount(0);
    await expect(page.locator('[data-jn-settings-link]').first()).toHaveAttribute('href', `${SP(lang)}#set-g-journey`);
    const k = (await stored(page))!;
    expect([k.f, k.k, progress(tb, k.a).r, k.c]).toEqual([null, 1, 0, null]);
  });

  test(`J45-06 (AC62, AC63, AC64, AC114; v57.1: Clear in Settings): Clear journey data removes only rifq.journey; Clear all bookmarks keeps the journey and says so; ${lang}`, async ({ page }) => {
    await page.addInitScript(TIPS);
    await start(page, lang);
    await page.evaluate(() => { localStorage.setItem('rifq.saves', JSON.stringify({ v: 1, b: [[2, 255]], l: [2, 3] })); localStorage.setItem('rifq.recent', JSON.stringify({ v: 1, s: [2] })); });
    // Kit v55.2 (D-527 A): Clear all bookmarks is in Settings.
    await inSettings(page, lang);
    const before = await page.evaluate((k) => localStorage.getItem(k), JOURNEY_KEY);
    await page.locator('[data-set-clear-all]').click();
    await page.locator('[data-set-clear-all-confirm]').click();
    await expect(page.locator('[data-set-data-status]')).toHaveText(t(lang, 'cleared') + ' ' + t(lang, 'clearedJourneyKept'));
    expect(await page.evaluate((k) => localStorage.getItem(k), JOURNEY_KEY)).toBe(before);
    const keep = await page.evaluate((k) => Object.fromEntries(Object.keys(localStorage).filter((x) => x !== k).map((x) => [x, localStorage.getItem(x)])), JOURNEY_KEY);
    const clr = page.locator('[data-set-journey-group] [data-set-clear-journey], [data-set-clear-journey]').first();
    await clr.click();
    const d = page.locator('dialog[data-jn-dialog="clear"]');
    await expect(d.locator('h2')).toHaveText(t(lang, 'clearJourneyTitle'));
    await d.locator('[data-jn-clear-cancel]').click();
    await expect(d).toHaveCount(0);
    expect(await page.evaluate((k) => localStorage.getItem(k), JOURNEY_KEY)).toBe(before);
    await clr.click();
    await page.locator('[data-jn-clear-confirm]').click();
    // The group has two parts (the switch, and Clear), each with its own status line; Clear's says it.
    await expect(page.locator('[data-set-journey-status]').filter({ hasText: t(lang, 'clearJourneyDone') })).toHaveCount(1);
    await expect.poll(() => page.evaluate(() => document.activeElement?.hasAttribute('data-journey-switch'))).toBe(true);
    expect(await page.evaluate((k) => localStorage.getItem(k), JOURNEY_KEY)).toBeNull();
    expect(await page.evaluate((k) => Object.fromEntries(Object.keys(localStorage).filter((x) => x !== k).map((x) => [x, localStorage.getItem(x)])), JOURNEY_KEY)).toEqual(keep);
    await page.goto(JP(lang));
    await hydrated(page);
    await expect(page.locator('[data-jn-start]')).toBeVisible();
  });

  test(`J45-07 (AC3, AC61, AC65): the Settings switch turns recording off on every open tab at once; data stays; Home shows paused; ${lang}`, async ({ page, context }) => {
    test.setTimeout(60_000);
    await page.addInitScript(TIPS);
    await start(page, lang);
    const reader = await context.newPage();
    await reader.goto(PG(lang, 300));
    await hydrated(reader);
    await page.goto(`${home(lang)}settings/`);
    await hydrated(page);
    const sw = page.locator('[data-journey-switch]');
    await expect(sw).toHaveAttribute('role', 'switch');
    await expect(sw).toHaveAttribute('aria-checked', 'true');
    await sw.click();
    await expect(sw).toHaveAttribute('aria-checked', 'false');
    await reader.bringToFront();
    await reader.waitForTimeout(4500);
    await reader.close();
    const j = (await stored(page))!;
    expect(j.on).toBe(false);
    for (let i = tb.first[300]; i <= tb.last[300]; i++) expect(has(j.a, i)).toBe(false);
    await page.goto(home(lang));
    await hydrated(page);
    await expect(page.locator('[data-jn-card="paused"]')).toContainText(t(lang, 'journeyPaused'));
  });

  test(`J45-08 (AC100 to AC105, P-18; v57.1: plan in Settings): Dates in Settings: Hijri and Gregorian by default; Gregorian only changes the plan start at once; the adjustment shows for Hijri only; ${lang}`, async ({ page }) => {
    await page.addInitScript(TIPS);
    await start(page, lang);
    await setPlan(page, lang, '7');
    await page.goto(JP(lang));
    await hydrated(page);
    const both = await page.locator('[data-jn-started] .jn-date bdi').count();
    const hasHijri = await page.evaluate(() => { try { return new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura').resolvedOptions().calendar === 'islamic-umalqura'; } catch { return false; } });
    expect(both).toBe(hasHijri ? 2 : 1);
    await page.goto(`${home(lang)}settings/`);
    await hydrated(page);
    await expect(page.locator('[data-set-cal="b"]')).toBeChecked();
    await expect(page.locator('[data-set-hadj]')).toHaveCount(hasHijri ? 1 : 0);
    await page.locator('[data-set-cal="g"]').check();
    await expect(page.locator('[data-set-hadj]')).toHaveCount(0);
    const s = await page.evaluate(() => JSON.parse(localStorage.getItem('rifq.settings') ?? '{}'));
    expect(s.cal).toBe('g');
    await page.goto(JP(lang));
    await hydrated(page);
    const g = new Intl.DateTimeFormat(lang, { calendar: 'gregory', numberingSystem: 'latn', timeZone: 'UTC', day: 'numeric', month: 'long' }).format(new Date(`${today()}T12:00:00Z`));
    await expect(page.locator('[data-jn-started] .jn-date')).toHaveText(g);
    // The other settings writers keep the date values (text size).
    await page.goto(`${home(lang)}settings/`);
    await hydrated(page);
    await page.locator('[data-set-larger]').click();
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('rifq.settings') ?? '{}').cal)).toBe('g');
  });

  test(`J45-09 (AC72, AC74; v57.1: place and plan set in Settings): no journey value leaves the device; ${lang}`, async ({ page, seen }) => {
    test.setTimeout(60_000);
    await page.addInitScript(TIPS);
    await start(page, lang);
    await setPlace(page, lang, '77');
    await expect(page.locator('[data-set-jn-status]')).toHaveText(t(lang, 'setPlaceDone', { c: 78 }));
    await setPlan(page, lang, '30');
    await page.goto(PG(lang, 78));
    await hydrated(page);
    await page.waitForTimeout(4000);
    await page.goto(home(lang));
    const raw = (await page.evaluate((k) => localStorage.getItem(k), JOURNEY_KEY))!;
    const a = JSON.parse(raw).a as string;
    for (const s of seen) {
      const text = s.url + JSON.stringify(s.headers) + (s.body ?? '');
      expect(text.includes(a.slice(0, 40))).toBe(false);
      expect(text).not.toContain(JOURNEY_KEY);
      expect(new URL(s.url).pathname.startsWith('/api/journey')).toBe(false);
    }
  });

  test(`J45-10 (AC78, AC58; v57.1: dialogs from Settings, the ayah of the hour on): 200% text at 320 px: the journey page, the Settings Journey group and its dialogs and the Home card have no sideways scroll; the juz grid has at most 6 columns; the Home layout does not jump; ${lang}`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.addInitScript(TIPS);
    await page.addInitScript(ROOT_200);
    await page.setViewportSize({ width: 320, height: 640 });
    await start(page, lang);
    expect(await rootFontPx(page)).toBe(32);
    const side = () => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth || [...document.querySelectorAll('dialog[open]')].some((d) => d.scrollWidth > d.clientWidth + 1));
    await inSettings(page, lang);
    expect(await rootFontPx(page)).toBe(32);
    expect(await side()).toBe(false);
    await page.locator('[data-set-plan]').click();
    await expect(page.locator('dialog[data-jn-dialog="plan"]')).toHaveJSProperty('open', true);
    expect(await side()).toBe(false);
    await page.locator('[data-jn-days="30"]').check();
    await page.locator('[data-jn-plan-save]').click();
    await expect(page.locator('[data-set-jn-status]')).toHaveText(t(lang, 'planSaved'));
    await page.locator('[data-set-plan]').click();
    await expect(page.locator('dialog[data-jn-dialog="plan"]')).toHaveJSProperty('open', true);
    expect(await side()).toBe(false);
    await page.keyboard.press('Escape');
    await page.locator('[data-set-place]').click();
    await expect(page.locator('dialog[data-jn-dialog="place"]')).toHaveJSProperty('open', true);
    expect(await side()).toBe(false);
    await page.keyboard.press('Escape');
    await page.locator('[data-set-clear-journey]').click();
    await expect(page.locator('dialog[data-jn-dialog="clear"]')).toHaveJSProperty('open', true);
    expect(await side()).toBe(false);
    await page.keyboard.press('Escape');
    await page.goto(JP(lang));
    await hydrated(page);
    expect(await side()).toBe(false);
    const cols = await page.locator('[data-jn-cell]').evaluateAll((els) => new Set(els.map((e) => Math.round(e.getBoundingClientRect().top))).size);
    expect(cols).toBeGreaterThanOrEqual(5); // 30 cells in rows of at most 6
    await page.addInitScript(() => { (window as unknown as { __cls: number }).__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) (window as unknown as { __cls: number }).__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); });
    await page.goto(home(lang));
    await hydrated(page);
    await page.waitForTimeout(800);
    expect(await side()).toBe(false);
    expect(await page.evaluate((k) => localStorage.getItem(k) !== null, JOURNEY_KEY)).toBe(true);
    expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBeLessThanOrEqual(0.1);
  });
}
