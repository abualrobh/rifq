// Kit v53.1 (QA v53 FIND-FV, D-471 A): Home's juz row lands on the index page's juz list: by click or
// keyboard (in-place navigation), after Back and Forward, and on a full load; the list's heading is at
// the top under the header and has focus. Checked by position, not only by the address. No Arabic.
import type { Page } from '@playwright/test';
import { test, expect, hydrated, ROOT_200 } from './helpers.ts';

const home = (l: 'ar' | 'en') => (l === 'ar' ? '/' : '/en/');
async function landed(page: Page, focus = true) {
  await expect.poll(async () => page.evaluate(() => Math.round(document.getElementById('juz-h')?.getBoundingClientRect().top ?? -1)), { timeout: 15000 }).toBeGreaterThan(0);
  await page.waitForTimeout(1800); // the place is kept while the page settles (1.5 s)
  const r = await page.evaluate(() => {
    const h = document.getElementById('juz-h')!.getBoundingClientRect();
    const head = document.querySelector('header.site-header')!.getBoundingClientRect();
    const sticky = getComputedStyle(document.querySelector('header.site-header')!).position === 'sticky';
    return { top: h.top, bottom: h.bottom, headBottom: sticky ? head.bottom : 0, y: scrollY, vh: innerHeight, focused: document.activeElement?.id ?? '' };
  });
  expect(r.y, 'the page has scrolled down to the list').toBeGreaterThan(1000);
  expect(r.top, 'not under the header').toBeGreaterThanOrEqual(r.headBottom - 1);
  expect(r.top, 'at the top of the screen').toBeLessThanOrEqual(r.headBottom + 0.25 * r.vh);
  if (focus) expect(r.focused).toBe('juz-h');
}

for (const lang of ['ar', 'en'] as const) for (const big of [false, true]) {
  test(`V531-03 (FIND-FV, D-471 A): Home's juz row lands on the juz list (click, keyboard, Back and Forward, full load); ${lang} 390px${big ? ' 200%' : ''}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    if (big) await page.addInitScript(ROOT_200);
    await page.goto(home(lang));
    await hydrated(page);
    await page.evaluate(() => { (window as unknown as { __mark: number }).__mark = 1; });
    await page.locator('a[data-home-juz-row]').click();
    await expect(page).toHaveURL(new RegExp(`${home(lang)}surahs/#juz-h$`));
    expect(await page.evaluate(() => (window as unknown as { __mark?: number }).__mark), 'reached in place').toBe(1);
    await landed(page);
    // Back to Home, then Forward: the list again.
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`${home(lang)}$`));
    await expect(page.locator('[data-home-browse]')).toBeVisible(); // Home is drawn before going forward
    await page.waitForTimeout(500);
    await page.goForward();
    await expect(page).toHaveURL(/#juz-h$/);
    await landed(page, false); // Forward restores the place it left; focus is the page's
    // By keyboard from Home.
    await page.goto(home(lang));
    await hydrated(page);
    await page.locator('a[data-home-juz-row]').focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#juz-h$/);
    await landed(page);
    // A full load of the address.
    await page.goto(`${home(lang)}surahs/#juz-h`);
    await hydrated(page);
    await expect.poll(async () => page.evaluate(() => scrollY)).toBeGreaterThan(1000);
  });
}
