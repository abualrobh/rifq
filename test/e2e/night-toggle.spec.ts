// Colours (theme). Kit v54 (D-475 A) replaces the night switch of kit v37: three choices on the
// Settings screen, Automatic (the default, follows the phone's prefers-color-scheme), Light and Dark,
// as one radio group. The choice persists after a reload and applies on every page before paint; an
// older stored {"dark":true} stays dark. No page header has a night or theme button; without
// JavaScript the choices are disabled (no control that does nothing).
import { test, expect, MOBILE, DESKTOP, hydrated, noOverflow } from './helpers.ts';
import { t } from '../../src/core/strings.ts';

const settings = (lang: 'ar' | 'en') => (lang === 'ar' ? '/settings/' : '/en/settings/');
const radio = (page: import('@playwright/test').Page, v: 'auto' | 'light' | 'dark') => page.locator(`[data-set-theme="${v}"]`);

for (const lang of ['ar', 'en'] as const) for (const vp of [MOBILE, DESKTOP]) {
  test(`NT-01 (D-475 A): Automatic by default; Dark and Light apply at once, after reload and on other pages, ${lang} ${vp.width}px`, async ({ page }) => {
    await page.setViewportSize(vp);
    const pre = lang === 'ar' ? '/' : '/en/';
    await page.goto(settings(lang));
    await hydrated(page);
    const group = page.getByRole('radiogroup', { name: t(lang, 'themeLabel') });
    await expect(group).toBeVisible();
    for (const [v, k] of [['auto', 'themeAuto'], ['light', 'themeLight'], ['dark', 'themeDark']] as const) await expect(group.getByRole('radio', { name: t(lang, k) })).toHaveAttribute('data-set-theme', v);
    await expect(page.locator('#set-theme-help')).toHaveText(t(lang, 'themeAutoHelp'));
    await expect(radio(page, 'auto')).toBeChecked();
    await expect(page.locator('html')).not.toHaveClass(/dark/); // the test browser asks for light
    await radio(page, 'dark').check();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.reload();
    await hydrated(page);
    await expect(radio(page, 'dark')).toBeChecked();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.goto(`${pre}2/`);
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.goto(settings(lang));
    await hydrated(page);
    await radio(page, 'light').check();
    await expect(page.locator('html')).not.toHaveClass(/dark/);
    await page.reload();
    await hydrated(page);
    await expect(radio(page, 'light')).toBeChecked();
    await expect(page.locator('html')).not.toHaveClass(/dark/);
    await noOverflow(page);
  });
}

test('NT-02 (D-475 A): Automatic follows the phone, before paint and when the phone changes; Light and Dark do not', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/settings/');
  await expect(page.locator('html')).toHaveClass(/dark/);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'auto');
  await hydrated(page);
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).not.toHaveClass(/dark/);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveClass(/dark/);
  await radio(page, 'light').check();
  await expect(page.locator('html')).not.toHaveClass(/dark/);
  await page.emulateMedia({ colorScheme: 'light' });
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).not.toHaveClass(/dark/);
  // An in-place page change keeps the choice (ClientRouter swap).
  await page.locator('nav[data-tabbar]:visible a[data-tab="home"]').click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('html')).not.toHaveClass(/dark/);
});

test('NT-03: 44 px targets, visible focus; no header night button; without JavaScript the choices are disabled', async ({ page, browser }) => {
  await page.setViewportSize(MOBILE);
  for (const p of ['/', '/2/', '/surahs/', '/settings/', '/en/2/']) {
    await page.goto(p);
    await expect(page.locator('.site-header [data-night], .site-header .night-btn, [data-night-switch]')).toHaveCount(0);
  }
  await page.goto('/settings/');
  await hydrated(page);
  for (const v of ['auto', 'light', 'dark'] as const) {
    const box = (await page.locator('label', { has: radio(page, v) }).boundingBox())!;
    expect(box.height, v).toBeGreaterThanOrEqual(44);
  }
  await radio(page, 'light').focus();
  expect(await radio(page, 'light').evaluate((e) => getComputedStyle(e).outlineStyle)).not.toBe('none');
  for (const path of ['/', '/en/2/', '/settings/']) {
    const ctx = await browser.newContext({ javaScriptEnabled: false, viewport: MOBILE });
    const p2 = await ctx.newPage();
    await p2.goto(path);
    await expect(p2.locator('main h1, header h1').first()).toBeVisible();
    if (path === '/settings/') for (const v of ['auto', 'light', 'dark'] as const) await expect(radio(p2, v)).toBeDisabled();
    await noOverflow(p2);
    await ctx.close();
  }
});

test('NT-04: an older stored {"dark":true} is dark before paint and shows Dark once loaded; nothing is checked before the island loads', async ({ page }) => {
  await page.addInitScript(() => { try { if (!sessionStorage.getItem('x')) { sessionStorage.setItem('x', '1'); localStorage.setItem('rifq.settings', '{"dark":true}'); } } catch { /* none */ } });
  await page.goto('/settings/');
  await expect(page.locator('html')).toHaveClass(/dark/);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await hydrated(page);
  await expect(radio(page, 'dark')).toBeChecked();
  const html = await (await page.request.get('/settings/')).text();
  expect(html).not.toMatch(/data-set-theme="[a-z]+"[^>]*checked|checked[^>]*data-set-theme/);
});
