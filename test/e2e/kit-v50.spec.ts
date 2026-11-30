// Kit v50 in the browser: the prayer invite card's line (D-428 A) and the prayer widget under Safari's
// aA page zoom (V49-H1). Safari's aA zoom on iPhone reflows the page as a narrower CSS viewport with
// the same root font size (16px), unlike browser text zoom (root font larger); the widget must be the
// list there too. No Arabic characters in this file: every expected word comes from strings.ts.
import type { Browser, Page } from '@playwright/test';
import { test, expect, hydrated, noOverflow } from './helpers.ts';
import { t, type Lang } from '../../src/core/strings.ts';

const LANGS: Lang[] = ['ar', 'en'];
const home = (l: Lang) => (l === 'ar' ? '/' : '/en/');
const TIPS = () => { try { localStorage.setItem('rifq.tips', '1p'); } catch { /* blocked */ } };
const TZ = 'Asia/Riyadh';
const PRAYER = JSON.stringify({ v: 1, p: { k: 'l', lat: 24.71, lon: 46.68, tz: TZ }, m: 'UmmAlQura', h: false, r: true, f: 24 });

async function ctxFor(browser: Browser, o: { lang: Lang; w: number; h: number; scale?: number; dark?: boolean; prayer?: string | null; cls?: boolean }) {
  const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:8812', viewport: { width: o.w, height: o.h }, deviceScaleFactor: o.scale ?? 1, timezoneId: TZ, locale: o.lang, hasTouch: true });
  await ctx.addInitScript(TIPS);
  const items: [string, string][] = [];
  if (o.prayer) items.push(['rifq.prayer', o.prayer]);
  if (o.dark) items.push(['rifq.settings', JSON.stringify({ dark: true })]);
  await ctx.addInitScript((it) => { try { for (const [k, v] of it) localStorage.setItem(k, v); } catch { /* blocked */ } }, items);
  if (o.cls) await ctx.addInitScript(() => { (window as unknown as { __cls: number }).__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) (window as unknown as { __cls: number }).__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); });
  return ctx;
}

for (const lang of LANGS) for (const dark of [false, true]) {
  test(`V50-01 (D-428 A): the invite card shows its title and the choose-your-city line, one link to prayer settings, no layout shift; ${lang} ${dark ? 'dark' : 'light'}`, async ({ browser }) => {
    const ctx = await ctxFor(browser, { lang, w: 390, h: 844, dark, cls: true });
    const page = await ctx.newPage();
    await page.goto(home(lang));
    await hydrated(page);
    const card = page.locator('[data-pr-card="invite"]');
    await expect(card).toHaveCount(1);
    await expect(card).toHaveAttribute('href', `${home(lang)}settings/prayer/`);
    await expect(card.locator('.jn-hk')).toHaveText(t(lang, 'prayerInviteTitle'));
    await expect(card.locator('[data-pr-invite-line]')).toHaveText(t(lang, 'prayerInviteChoose'));
    // One link, nothing else to tap inside it; the old on-device sentence stays gone (D-424 A).
    await expect(card.locator('a, button')).toHaveCount(0);
    expect(await page.locator('main').innerText()).not.toContain(t(lang, 'prayerInviteLine'));
    expect((await card.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.waitForTimeout(600);
    expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls), 'CLS').toBeLessThan(0.1);
    await noOverflow(page);
    await ctx.close();
  });
}

// V49-H1: Safari aA at about 175% to 300% on a 390 x 664 px iPhone viewport.
for (const lang of LANGS) for (const z of [1.75, 2, 2.5, 3]) {
  test(`V50-02 (V49-H1, D-418 A): Safari-style page zoom ${z * 100}%: the widget is the list (one column, nothing cut, no sideways scroll); ${lang}`, async ({ browser }) => {
    const ctx = await ctxFor(browser, { lang, w: Math.round(390 / z), h: Math.round(664 / z), scale: 3 * z, prayer: PRAYER });
    const page: Page = await ctx.newPage();
    await page.clock.setFixedTime(new Date('2026-11-30T23:18:00Z'));
    await page.goto(home(lang));
    await hydrated(page);
    const tiles = page.locator('[data-pr-widget] li[data-pr-tile]');
    await expect(tiles).toHaveCount(6);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe('16px');
    expect(await page.evaluate(() => document.documentElement.classList.contains('rifq-pw-list')), 'the list class').toBe(true);
    const boxes = await tiles.evaluateAll((ls) => ls.map((l) => { const b = l.getBoundingClientRect(); return { x: Math.round(b.left), w: Math.round(b.width), sw: l.scrollWidth, cw: l.clientWidth }; }));
    expect(new Set(boxes.map((b) => b.x)).size, 'one column').toBe(1);
    expect(boxes.filter((b) => b.sw > b.cw + 1), 'nothing cut inside a row').toEqual([]);
    const card = (await page.locator('[data-pr-widget]').boundingBox())!;
    expect(card.x).toBeGreaterThanOrEqual(0);
    expect(card.x + card.width).toBeLessThanOrEqual(Math.round(390 / z) + 1);
    await noOverflow(page);
    await ctx.close();
  });
}
