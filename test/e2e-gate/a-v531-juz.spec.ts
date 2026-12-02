// Kit v53.1 (QA v53 FIND-FV, D-471 A) on the gate-on build (the kit): Home's juz row lands on the
// index page's juz list, in place, with the heading under the header and focused; ar and en, 390 px
// and 200%. No Arabic in this file. The file name starts with "a-" so it runs before gate.spec.ts,
// whose failed sign-in tests trip the real config's sign-in limit (the kit's wrangler.jsonc).
import { test, expect, hydrated, ROOT_200 } from '../e2e/helpers.ts';

for (const lang of ['ar', 'en'] as const) for (const big of [false, true]) {
  test(`G531-01 (FIND-FV): the juz row lands on the juz list; ${lang} 390px${big ? ' 200%' : ''}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    if (big) await page.addInitScript(ROOT_200);
    await page.goto(lang === 'ar' ? '/' : '/en/');
    await hydrated(page);
    await page.locator('a[data-home-juz-row]').click();
    await expect(page).toHaveURL(/surahs\/#juz-h$/);
    await expect.poll(async () => page.evaluate(() => Math.round(document.getElementById('juz-h')?.getBoundingClientRect().top ?? -1)), { timeout: 15000 }).toBeGreaterThan(0);
    await page.waitForTimeout(1800);
    const r = await page.evaluate(() => {
      const h = document.getElementById('juz-h')!.getBoundingClientRect();
      const hd = document.querySelector('header.site-header')!;
      const sticky = getComputedStyle(hd).position === 'sticky';
      return { top: h.top, headBottom: sticky ? hd.getBoundingClientRect().bottom : 0, y: scrollY, vh: innerHeight, focused: document.activeElement?.id ?? '' };
    });
    expect(r.y).toBeGreaterThan(1000);
    expect(r.top).toBeGreaterThanOrEqual(r.headBottom - 1);
    expect(r.top).toBeLessThanOrEqual(r.headBottom + 0.25 * r.vh);
    expect(r.focused).toBe('juz-h');
  });
}
