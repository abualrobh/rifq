// Kit v53: screenshots for the hand-back (before on a v52 build, after on a v53 build), written to the
// private folder named by RIFQ_SHOTS; skipped without it. Home (first-run and returning), the reader
// header at 320 px, Saved and Settings. Nothing is checked here (the kit-v53 spec does that).
import type { Browser } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { test, hydrated } from './helpers.ts';

const DIR = process.env.RIFQ_SHOTS ?? '';
const PRAYER = JSON.stringify({ v: 1, p: { k: 'l', lat: 24.71, lon: 46.68, tz: 'Asia/Riyadh' }, m: 'UmmAlQura', h: false, r: true, f: 12 });
const RETURNING: [string, string][] = [
  ['rifq.saves', JSON.stringify({ v: 1, b: [[2, 255], [18, 10], [36, 1]], l: [2, 25] })],
  ['rifq.recent', JSON.stringify({ v: 1, s: [2, 18, 36] })],
  ['rifq.prayer', PRAYER],
];
async function shot(browser: Browser, name: string, path: string, o: { w: number; dark?: boolean; lang?: string; items?: [string, string][]; full?: boolean; clip?: number }) {
  const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:8812', viewport: { width: o.w, height: 844 }, deviceScaleFactor: 2, locale: o.lang ?? 'ar', timezoneId: 'Asia/Riyadh' });
  const items: [string, string][] = [['rifq.tips', '1p'], ...(o.items ?? [])];
  if (o.dark) items.push(['rifq.settings', JSON.stringify({ dark: true })]);
  await ctx.addInitScript((it) => { try { for (const [k, v] of it) localStorage.setItem(k, v); } catch { /* blocked */ } }, items);
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2026-12-02T09:00:00Z'));
  await page.goto(path);
  await hydrated(page);
  await page.waitForTimeout(800);
  // The fixed tab bar is made static so a full-page capture does not show it mid-page.
  await page.evaluate(() => document.querySelectorAll<HTMLElement>('nav.tabbar-bottom, .tabbar-bottom').forEach((e) => { e.style.setProperty('position', 'static', 'important'); }));
  await page.screenshot({ path: `${DIR}/${name}.png`, fullPage: o.full ?? true, ...(o.clip ? { clip: { x: 0, y: 0, width: o.w, height: o.clip }, fullPage: false } : {}) });
  await ctx.close();
}

test('V53-SHOTS: Home, reader header, Saved and Settings', async ({ browser }) => {
  test.skip(!DIR, 'RIFQ_SHOTS not set');
  test.setTimeout(240000);
  mkdirSync(DIR, { recursive: true });
  await shot(browser, 'home-returning-ar-390-light', '/', { w: 390, items: RETURNING });
  await shot(browser, 'home-returning-ar-390-dark', '/', { w: 390, items: RETURNING, dark: true });
  await shot(browser, 'home-returning-en-390-light', '/en/', { w: 390, items: RETURNING, lang: 'en' });
  await shot(browser, 'home-firstrun-ar-390-light', '/', { w: 390 });
  await shot(browser, 'home-firstrun-ar-320-dark', '/', { w: 320, dark: true });
  await shot(browser, 'reader-header-2-ar-320-light', '/2/', { w: 320, clip: 420 });
  await shot(browser, 'reader-header-2-ar-320-dark', '/2/', { w: 320, dark: true, clip: 420 });
  // Home while its island is held back (the kept rooms, D-480 A).
  {
    const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:8812', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ar', timezoneId: 'Asia/Riyadh' });
    await ctx.addInitScript((it) => { try { for (const [k, v] of it) localStorage.setItem(k, v); } catch { /* blocked */ } }, [['rifq.tips', '1p'], ...RETURNING]);
    await ctx.route(/\/_astro\/HomeSaved\.[^/]+\.js$/, () => new Promise(() => { /* held */ }));
    const page = await ctx.newPage();
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${DIR}/home-loading-ar-390-light.png` });
    await ctx.close();
  }
  await shot(browser, 'saved-ar-390-light', '/saved/', { w: 390, items: RETURNING });
  await shot(browser, 'settings-ar-390-light', '/settings/', { w: 390, items: RETURNING });
});
