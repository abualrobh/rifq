// Kit v53 in the browser: the UX review's stages 1 and 2 (D-469 to D-473, D-477, D-480 to D-482).
// Home order, start card, Saved rows, Browse rows, the hidden brand heading, quiet placeholders and
// CLS; the reader header below 24rem; the outlined Play surah pill; the focus ring after script focus;
// 44 px source details; no decision IDs on reader pages. Works on development and release builds
// (sections a build leaves out are left out of the expected order). No Arabic in this file.
import type { Browser, Page } from '@playwright/test';
import { test, expect, hydrated, noOverflow, ROOT_200 } from './helpers.ts';
import { t, type Lang } from '../../src/core/strings.ts';

const LANGS: Lang[] = ['ar', 'en'];
const home = (l: Lang) => (l === 'ar' ? '/' : '/en/');
const PRAYER = JSON.stringify({ v: 1, p: { k: 'l', lat: 24.71, lon: 46.68, tz: 'Asia/Riyadh' }, m: 'UmmAlQura', h: false, r: true, f: 12 });
const SAVES = JSON.stringify({ v: 1, b: [[2, 255], [18, 10], [36, 1]], l: [2, 25] });
const RECENT = JSON.stringify({ v: 1, s: [2, 18, 36] });
// CLS, and what moved (for the report when a test fails): element, before and after boxes.
const CLS = () => {
  const w = window as unknown as { __cls: number; __shifts: string[] };
  w.__cls = 0; w.__shifts = [];
  new PerformanceObserver((l) => {
    for (const e of l.getEntries() as unknown as { value: number; hadRecentInput: boolean; startTime: number; sources?: { node?: Node; previousRect: DOMRectReadOnly; currentRect: DOMRectReadOnly }[] }[]) {
      if (e.hadRecentInput) continue;
      w.__cls += e.value;
      w.__shifts.push(`${e.value.toFixed(4)}@${Math.round(e.startTime)}: ${(e.sources ?? []).map((s) => { const n = s.node as Element | undefined; const r = (x: DOMRectReadOnly) => `${Math.round(x.y)}+${Math.round(x.height)}`; return `${n && n.nodeType === 1 ? `${n.tagName}.${n.className}` : n ? '#text' : '?'} ${r(s.previousRect)}->${r(s.currentRect)}`; }).join(' | ')}`);
    }
  }).observe({ type: 'layout-shift', buffered: true });
};
const SIZES = [[390, false, false], [320, false, true], [1280, false, false], [390, true, true]] as const;
const label = (w: number, big: boolean, dark: boolean) => `${w}px${big ? ' 200%' : ''} ${dark ? 'dark' : 'light'}`;
type O = { lang: Lang; w: number; big?: boolean; dark?: boolean; items?: [string, string][]; tips?: boolean; hold?: boolean };

async function open(browser: Browser, path: string, o: O): Promise<{ page: Page; release: () => void }> {
  const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:8812', viewport: { width: o.w, height: 844 }, locale: o.lang, timezoneId: 'Asia/Riyadh' });
  const items: [string, string][] = [...(o.tips === false ? [] : [['rifq.tips', '1p'] as [string, string]]), ...(o.items ?? [])];
  if (o.dark) items.push(['rifq.settings', JSON.stringify({ dark: true })]);
  await ctx.addInitScript((it) => { try { for (const [k, v] of it) localStorage.setItem(k, v); } catch { /* blocked */ } }, items);
  if (o.big) await ctx.addInitScript(ROOT_200);
  await ctx.addInitScript(CLS);
  let release = () => { /* nothing held */ };
  if (o.hold) {
    const held = new Promise<void>((r) => { release = r; });
    await ctx.route(/\/_astro\/HomeSaved\.[^/]+\.js$/, async (r) => { await held; await r.continue(); });
  }
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2026-12-02T09:00:00Z'));
  await page.goto(path, { waitUntil: o.hold ? 'domcontentloaded' : 'load' });
  if (!o.hold) await hydrated(page);
  return { page, release };
}
const cls = async (page: Page) => {
  const r = await page.evaluate(() => { const w = window as unknown as { __cls: number; __shifts: string[] }; return { v: w.__cls, s: w.__shifts }; });
  if (r.s.length) test.info().annotations.push({ type: 'shifts', description: r.s.join(' || ') });
  return r.v;
};
// The Home blocks in document order, by their markers.
const order = (page: Page) => page.evaluate(() => [...document.querySelectorAll('.home [data-du-dod], .home [data-continue], .home [data-home-start], .home [data-recent], .home [data-home-today], .home [data-my-saved], .home [data-home-browse]')]
  .filter((e) => (e as HTMLElement).offsetParent !== null && !e.closest('[aria-hidden="true"]'))
  .map((e) => e.hasAttribute('data-du-dod') ? 'dod' : e.hasAttribute('data-continue') ? 'continue' : e.hasAttribute('data-home-start') ? 'start' : e.hasAttribute('data-recent') ? 'recent' : e.hasAttribute('data-home-today') ? 'today' : e.hasAttribute('data-my-saved') ? 'saved' : 'browse'));

for (const lang of LANGS) for (const [w, big, dark] of SIZES) {
  test(`V53-01 (D-470 A, D-471 A, D-472 A): returning reader: Home order, Saved rows, Browse rows, hidden brand heading, CLS; ${lang} ${label(w, big, dark)}`, async ({ browser }) => {
    const { page } = await open(browser, home(lang), { lang, w, big, dark, items: [['rifq.saves', SAVES], ['rifq.recent', RECENT], ['rifq.prayer', PRAYER]] });
    await expect(page.locator('.jn-reserve-home')).toHaveCount(0);
    const today = (await page.locator('[data-home-today]').count()) > 0;
    const dod = (await page.locator('[data-du-dod]').count()) > 0;
    expect(await order(page)).toEqual([...(dod ? ['dod'] : []), 'continue', 'recent', ...(today ? ['today'] : []), 'saved', 'browse']);
    // D-472: the brand heading is there for screen readers, not drawn.
    const h1 = page.locator('.home h1');
    await expect(h1).toHaveText(t(lang, 'siteName'));
    expect((await h1.boundingBox())!.width).toBeLessThanOrEqual(1);
    // Saved: up to 3 rows, each a link to its ayah with the reference; no start card.
    const rows = page.locator('[data-my-saved] [data-bm-card]');
    expect(await rows.evaluateAll((r) => r.map((a) => a.getAttribute('data-bm-card')))).toEqual(['2:255', '18:10', '36:1']);
    await expect(rows.first()).toHaveAttribute('href', `${home(lang)}2/#a255`);
    for (const h of await rows.evaluateAll((r) => r.map((a) => a.getBoundingClientRect().height))) expect(h).toBeGreaterThanOrEqual(44);
    await expect(page.locator('[data-home-start]')).toHaveCount(0);
    // D-471: no juz grid; Browse has all surahs and one juz row to the index page's juz list.
    await expect(page.locator('.juz-grid')).toHaveCount(0);
    const browse = page.locator('[data-home-browse]');
    await expect(browse.locator('h2')).toHaveText(t(lang, 'browseTitle'));
    await expect(browse.locator('a[data-all-surahs]')).toHaveAttribute('href', `${home(lang)}surahs/`);
    await expect(browse.locator('a[data-all-surahs]')).toContainText(t(lang, 'allSurahs'));
    const juz = browse.locator('a[data-home-juz-row]');
    await expect(juz).toHaveAttribute('href', `${home(lang)}surahs/#juz-h`);
    await expect(juz).toContainText(t(lang, 'juzTitle'));
    await expect(juz.locator('.br-n')).toHaveText('30');
    for (const h of await browse.locator('a').evaluateAll((r) => r.map((a) => a.getBoundingClientRect().height))) expect(h).toBeGreaterThanOrEqual(44);
    await noOverflow(page);
    await page.waitForTimeout(400);
    expect(await cls(page), 'CLS').toBeLessThan(0.1);
    // The juz row opens the juz list (D-106 kept).
    await juz.click();
    await expect(page).toHaveURL(new RegExp(`${home(lang)}surahs/#juz-h$`));
    await expect(page.locator('[data-juz-list] [data-juz-link]')).toHaveCount(30);
    await page.context().close();
  });

  test(`V53-02 (D-469 A): first run: the start card in Continue's place with its two chips; no Saved preview; CLS; ${lang} ${label(w, big, dark)}`, async ({ browser }) => {
    const { page } = await open(browser, home(lang), { lang, w, big, dark });
    await expect(page.locator('.jn-reserve-home')).toHaveCount(0);
    const today = (await page.locator('[data-home-today]').count()) > 0;
    const dod = (await page.locator('[data-du-dod]').count()) > 0;
    expect(await order(page)).toEqual([...(dod ? ['dod'] : []), 'start', ...(today ? ['today'] : []), 'browse']);
    const card = page.locator('a[data-start-link]');
    await expect(card).toHaveAttribute('href', `${home(lang)}1/`);
    await expect(card.locator('.cc-kicker')).toHaveText(t(lang, 'startKicker'));
    await expect(card.locator('.cc-sub')).toHaveText(t(lang, 'startOr'));
    const name = await card.locator('[data-start-name]').innerText();
    expect(name.startsWith(t(lang, 'pageSurahTitle', { name: '' }).trim()) || name.endsWith(t(lang, 'pageSurahTitle', { name: '' }).trim())).toBe(true);
    await expect(page.locator('a[data-start-index]')).toHaveText(t(lang, 'surahIndex'));
    await expect(page.locator('a[data-start-index]')).toHaveAttribute('href', `${home(lang)}surahs/`);
    await expect(page.locator('a[data-start-goto]')).toHaveText(t(lang, 'goToAyahChip'));
    await expect(page.locator('a[data-start-goto]')).toHaveAttribute('href', `${home(lang)}search/`);
    for (const h of await page.locator('[data-home-start] a').evaluateAll((r) => r.map((a) => a.getBoundingClientRect().height))) expect(h).toBeGreaterThanOrEqual(44);
    await expect(page.locator('[data-my-saved]')).toHaveCount(0);
    await expect(page.locator('[data-recent]')).toHaveCount(0);
    await noOverflow(page);
    await page.waitForTimeout(400);
    expect(await cls(page), 'CLS').toBeLessThan(0.1);
    await card.click();
    await expect(page).toHaveURL(new RegExp(`${home(lang)}1/`));
    await page.context().close();
  });
}

// D-480 A: before the Home island loads, quiet shapes in the kept rooms (aria-busy); when it loads,
// the real cards take the same places (CLS < 0.1), for first-run and returning readers, with and
// without prayer times.
for (const lang of LANGS) for (const [w, big, dark] of [[390, false, false], [320, false, true], [390, true, false]] as const) for (const [st, items] of [['first-run', []], ['returning', [['rifq.saves', SAVES], ['rifq.recent', RECENT]]], ['returning+prayer', [['rifq.saves', SAVES], ['rifq.recent', RECENT], ['rifq.prayer', PRAYER]]]] as const) {
  test(`V53-03 (D-480 A): quiet placeholders before the island loads, then the cards in the same places; ${st}; ${lang} ${label(w, big, dark)}`, async ({ browser }) => {
    const { page, release } = await open(browser, home(lang), { lang, w, big, dark, items: [...(items as unknown as [string, string][])], hold: true });
    const region = page.locator('[data-home-saved]');
    await expect(region).toHaveAttribute('aria-busy', 'true');
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    if (st === 'first-run') {
      await expect(page.locator('[data-home-start]')).toBeVisible();
      await expect(page.locator('.reserve-last')).toBeHidden();
    } else {
      await expect(page.locator('[data-home-start]')).toBeHidden();
      const ph = await page.locator('.reserve-last a').evaluate((a) => getComputedStyle(a).backgroundColor);
      expect(ph, 'a tinted shape, not a blank band').not.toBe(bg);
      await expect(page.locator('.reserve-rc')).toBeVisible();
      await expect(page.locator('.reserve-bm-sec .bm-rows li:visible')).toHaveCount(3);
    }
    const browseY = (await page.locator('[data-home-browse]').boundingBox())!.y;
    release();
    await hydrated(page);
    await expect(region).not.toHaveAttribute('aria-busy', 'true');
    await page.waitForTimeout(500);
    if (!big) expect(Math.abs((await page.locator('[data-home-browse]').boundingBox())!.y - browseY), 'Browse stays in place').toBeLessThan(2);
    expect(await cls(page), 'CLS').toBeLessThan(0.1);
    await page.context().close();
  });
}

for (const lang of LANGS) for (const dark of [false, true]) {
  test(`V53-04 (D-473 A): reader header at 320 px: meta hidden visually but in the switch's name, the name on one line, "Aa" 44 px button named textSize; at 390 px as before; ${lang} ${dark ? 'dark' : 'light'}`, async ({ browser }) => {
    const { page } = await open(browser, `${home(lang)}2/`, { lang, w: 320, dark });
    const sw = page.locator('.reader-head [data-surah-switch]');
    const meta = sw.locator('[data-reader-meta]');
    const m = (await meta.textContent())!.trim();
    expect((await meta.boundingBox())?.width ?? 0).toBeLessThanOrEqual(1);
    const name = await sw.evaluate((e) => e.getAttribute('aria-label') ?? '');
    expect(name).toContain(m);
    const nm = sw.locator('[data-sw-name]');
    const lh = await nm.evaluate((e) => parseFloat(getComputedStyle(e).lineHeight) || parseFloat(getComputedStyle(e).fontSize) * 1.3);
    expect((await nm.boundingBox())!.height, 'one line').toBeLessThan(lh * 1.6);
    const sb = (await sw.boundingBox())!;
    expect(sb.height).toBeLessThanOrEqual(60);
    const aa = page.locator('.reader-head [data-display-toggle]');
    await expect(aa).toHaveAccessibleName(t(lang, 'textSize'));
    const ab = (await aa.boundingBox())!;
    expect(ab.width).toBeGreaterThanOrEqual(44);
    expect(ab.height).toBeGreaterThanOrEqual(44);
    expect(await aa.evaluate((e) => getComputedStyle(e, '::before').content)).toContain('Aa');
    await noOverflow(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(async () => (await meta.boundingBox())?.width ?? 0).toBeGreaterThan(20);
    expect(await aa.evaluate((e) => getComputedStyle(e, '::before').content)).toBe('none');
    await page.context().close();
  });

  test(`V53-05 (D-481 A): Play surah is an outlined pill, 44 px tall, its text at 4.5:1 at least; ${lang} ${dark ? 'dark' : 'light'}`, async ({ browser }) => {
    const { page } = await open(browser, `${home(lang)}2/`, { lang, w: 390, dark });
    const b = page.locator('main [data-play-surah]');
    test.skip(!(await b.count()), 'no audio in this build');
    const st = await b.evaluate((e) => { const c = getComputedStyle(e); return { bg: c.backgroundColor, bw: c.borderTopWidth, fg: c.color, h: e.getBoundingClientRect().height, w: e.getBoundingClientRect().width, pw: e.parentElement!.getBoundingClientRect().width }; });
    expect(st.bg).toBe('rgba(0, 0, 0, 0)');
    expect(st.bw).toBe('2px');
    expect(st.h).toBeGreaterThanOrEqual(44);
    expect(st.w, 'a pill, not the full row').toBeLessThan(st.pw * 0.8);
    const ratio = await page.evaluate((fg) => {
      const lum = (c: string) => { const v = c.match(/[\d.]+/g)!.slice(0, 3).map(Number).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
      const bg = getComputedStyle(document.body).backgroundColor;
      const a = lum(fg), b2 = lum(bg);
      return (Math.max(a, b2) + 0.05) / (Math.min(a, b2) + 0.05);
    }, st.fg);
    expect(ratio).toBeGreaterThanOrEqual(4.5);
    await page.context().close();
  });
}

test.describe('tips not seen', () => {
test.use({ tipsSeen: false });
for (const lang of LANGS) {
  test(`V53-06 (D-482 A): the tips dialog title has no focus ring after a tap or on load; it has one after keyboard use; ${lang}`, async ({ browser }) => {
    const { page } = await open(browser, `${home(lang)}2/`, { lang, w: 390, tips: false });
    const h = page.locator('#tips-h');
    await h.waitFor({ timeout: 15000 }).catch(() => undefined);
    test.skip(!(await h.count()), 'no tips in this build');
    await expect(h).toBeFocused();
    expect(await h.evaluate((e) => getComputedStyle(e).outlineStyle)).toBe('none');
    await page.keyboard.press('Shift');
    await h.evaluate((e) => { (e as HTMLElement).blur(); (e as HTMLElement).focus(); });
    expect(await page.evaluate(() => document.documentElement.hasAttribute('data-kbd'))).toBe(true);
    expect(await h.evaluate((e) => getComputedStyle(e).outlineStyle)).not.toBe('none');
    await page.mouse.click(5, 5);
    expect(await page.evaluate(() => document.documentElement.hasAttribute('data-kbd'))).toBe(false);
    await page.context().close();
  });
}
});

for (const lang of LANGS) {
  test(`V53-07 (D-482 A, D-477 A): the source details targets are 44 px; search and settings show no decision IDs; ${lang}`, async ({ browser }) => {
    const { page } = await open(browser, `${home(lang)}duas/`, { lang, w: 390 });
    const link = page.locator('a[data-du-sources-link]');
    if (await link.count()) expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.goto(`${home(lang)}settings/sources/`); // kit v54 (D-476 A)
    const sum = page.locator('[data-src-duas-files] > summary');
    if (await sum.count()) expect((await sum.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    const noIds = async () => page.evaluate(() => {
      const c = document.body.cloneNode(true) as HTMLElement;
      c.querySelectorAll('[data-dev-banner], [data-source-edition], script, style').forEach((e) => e.remove());
      return (c.textContent ?? '').match(/\bD-\d{3}\b/g) ?? [];
    });
    expect(await noIds()).toEqual([]);
    await page.goto(`${home(lang)}search/`);
    await hydrated(page);
    expect(await noIds()).toEqual([]);
    await page.context().close();
  });
}
