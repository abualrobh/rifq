// Kit v52 in the browser: Home's duas card in the Today section (D-466 A) and the Saved duas line's
// separator (V51-H1). Runs on any duas build (the draft build from the real files, or the made-up
// fixture build, which also has the dua of the day card); builds without the duas skip. No Arabic and
// no item or title text in this file: words come from strings.ts and titles are never printed.
import type { Browser, Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect, hydrated, noOverflow, ROOT_200, BUILD } from './helpers.ts';
import { t, type Lang } from '../../src/core/strings.ts';
import type { DuasView } from '../../scripts/duas-build.ts';

const VIEW_PATH = join(BUILD, 'duas-view.json');
const view: DuasView | null = existsSync(VIEW_PATH) ? JSON.parse(readFileSync(VIEW_PATH, 'utf8')) : null;
const LANGS: Lang[] = ['ar', 'en'];
const home = (l: Lang) => (l === 'ar' ? '/' : '/en/');
const TIPS = () => { try { localStorage.setItem('rifq.tips', '1p'); } catch { /* blocked */ } };
const PRAYER = JSON.stringify({ v: 1, p: { k: 'l', lat: 24.71, lon: 46.68, tz: 'Asia/Riyadh' }, m: 'UmmAlQura', h: false, r: true, f: 12 });
const CLS = () => { (window as unknown as { __cls: number }).__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) (window as unknown as { __cls: number }).__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); };
const SIZES = [[390, false, false], [320, false, true], [1280, false, false], [390, true, true]] as const;
const label = (w: number, big: boolean, dark: boolean) => `${w}px${big ? ' 200%' : ''} ${dark ? 'dark' : 'light'}`;

async function open(browser: Browser, path: string, o: { lang: Lang; w: number; big: boolean; dark: boolean; items?: [string, string][] }): Promise<Page> {
  const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:8812', viewport: { width: o.w, height: 844 }, locale: o.lang, timezoneId: 'Asia/Riyadh' });
  await ctx.addInitScript(TIPS);
  const items: [string, string][] = [...(o.items ?? [])];
  if (o.dark) items.push(['rifq.settings', JSON.stringify({ dark: true })]);
  await ctx.addInitScript((it) => { try { for (const [k, v] of it) localStorage.setItem(k, v); } catch { /* blocked */ } }, items);
  if (o.big) await ctx.addInitScript(ROOT_200);
  await ctx.addInitScript(CLS);
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2026-12-03T09:00:00Z'));
  await page.goto(path);
  await hydrated(page);
  return page;
}

for (const lang of LANGS) for (const [w, big, dark] of SIZES) {
  test(`V52-01 (D-466 A): Home's Today section has the duas card after the prayer widget and the journey card, before the Daily link, styled as the other cards, one tap to the hub; ${lang} ${label(w, big, dark)}`, async ({ browser }) => {
    test.skip(!view, 'needs a duas build');
    const page = await open(browser, home(lang), { lang, w, big, dark, items: [['rifq.prayer', PRAYER]] });
    const sec = page.locator('[data-home-today]');
    await expect(sec).toHaveCount(1);
    // Kit v55.3 (D-532 B): with the chapter tags built, the two cards side by side (duas, adhkar), each
    // to its list on the hub; else the one card to the hub.
    const split = !!view?.tags;
    const card = sec.locator('a[data-du-home-link]').first();
    await expect(sec.locator('a[data-du-home-link]')).toHaveCount(split ? 2 : 1);
    await expect(card).toHaveText(t(lang, split ? 'duasCardDuas' : 'duasHubTitle'));
    await expect(card).toHaveAttribute('href', `${home(lang)}duas/${split ? '#du-duas-h' : ''}`);
    // Order inside the section: widget, journey card, duas card, Daily link.
    const order = await sec.evaluate((s) => [...s.querySelectorAll('[data-pr-widget], a[data-jn-card], a[data-du-home-link], a[data-pr-daily-link]')].map((e) => e.matches('[data-pr-widget]') ? 'prayer' : e.matches('[data-jn-card]') ? 'journey' : e.matches('[data-du-home-link]') ? 'duas' : 'daily'));
    expect(order.filter((x, i) => x !== order[i - 1])).toEqual(['prayer', 'journey', 'duas', 'daily']);
    // The same card style as the journey card (box, border, radius, background, text colour).
    const style = (sel: string) => sec.locator(sel).first().evaluate((a) => { const c = getComputedStyle(a); return { d: c.display, b: c.borderTopWidth, bc: c.borderTopColor, r: c.borderTopLeftRadius, bg: c.backgroundColor, fg: c.color, pad: c.paddingTop }; });
    expect(await style('a[data-du-home-link]')).toEqual(await style('a[data-jn-card]'));
    const h = (await card.boundingBox())!.height;
    expect(h, 'a 44px target at least').toBeGreaterThanOrEqual(44);
    await noOverflow(page);
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls), 'CLS').toBeLessThan(0.1);
    // One tap opens the hub.
    await card.click();
    await expect(page).toHaveURL(new RegExp(`${home(lang)}duas/${split ? '#du-duas-h' : ''}$`));
    // The Daily page keeps its own card.
    await page.goto(`${home(lang)}daily/`);
    await expect(page.locator('a[data-du-daily-link]')).toHaveText(t(lang, 'duasHubTitle'));
    await page.context().close();
  });
}

// Home's room before the island loads: CLS under 0.1 for: nothing stored (prayer invite, journey
// invite) and prayer set with an unreadable journey; with the dua of the day card on the fixture
// build. Reloads with a slow island so the reserve is what the first paint shows.
for (const lang of LANGS) for (const [w, big, dark] of SIZES) for (const [st, items] of [['empty', []], ['prayer+bad-journey', [['rifq.prayer', PRAYER], ['rifq.journey', '{']]]] as const) {
  test(`V52-02 (D-466 A): Home keeps the duas card's room before the island loads (CLS < 0.1, card at the same place); ${st}; ${lang} ${label(w, big, dark)}`, async ({ browser }) => {
    test.skip(!view, 'needs a duas build');
    const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:8812', viewport: { width: w, height: 844 }, locale: lang, timezoneId: 'Asia/Riyadh' });
    await ctx.addInitScript(TIPS);
    const it: [string, string][] = [...(items as unknown as [string, string][])];
    if (dark) it.push(['rifq.settings', JSON.stringify({ dark: true })]);
    await ctx.addInitScript((x) => { try { for (const [k, v] of x) localStorage.setItem(k, v); } catch { /* blocked */ } }, it);
    if (big) await ctx.addInitScript(ROOT_200);
    await ctx.addInitScript(CLS);
    // Hold the Home island's script for a moment, so the first paint shows the kept room.
    let gate!: () => void;
    const held = new Promise<void>((r) => { gate = r; });
    await ctx.route(/\/_astro\/HomeSaved\.[^/]+\.js$/, async (r) => { await held; await r.continue(); });
    const page = await ctx.newPage();
    await page.clock.setFixedTime(new Date('2026-12-03T09:00:00Z'));
    await page.goto(home(lang), { waitUntil: 'domcontentloaded' });
    // The card's own room: its height, and its distance from the card above it and from the Daily link.
    const room = (sel: string) => page.locator(sel).evaluate((c) => {
      const vis = (e: Element | null, d: 'previousElementSibling' | 'nextElementSibling'): Element | null => { while (e && getComputedStyle(e).display === 'none') e = e[d]; return e; };
      const r = c.getBoundingClientRect(), p = vis(c.previousElementSibling, 'previousElementSibling')!.getBoundingClientRect(), n = vis(c.nextElementSibling, 'nextElementSibling')!.getBoundingClientRect();
      return { h: Math.round(r.height), above: Math.round(r.top - p.bottom), below: Math.round(n.top - r.bottom) };
    });
    // Kit v55.3 (D-532 B): with the tags, the kept room is the pair's (two cards side by side).
    const unit = view?.tags ? '.du-hpair' : '.du-hcard';
    await expect(page.locator(`.jn-reserve-home ${unit}`)).toHaveCount(1);
    const before = await room(`.jn-reserve-home ${unit}`);
    const juz0 = (await page.locator('[data-home-browse]').boundingBox())!.y;
    gate();
    await hydrated(page);
    await expect(page.locator('a[data-du-home-link]').first()).toBeVisible();
    expect(await room(`${unit}:has(a[data-du-home-link])`), 'the card takes the room kept for it').toEqual(before);
    // Below the Today section nothing moves, except where the prayer widget's own room differs at
    // large text (kit v49 widget; counted in CLS below, reported separately).
    const juz1 = (await page.locator('[data-home-browse]').boundingBox())!.y;
    if (!(big && st !== 'empty')) expect(Math.abs(juz1 - juz0), 'nothing below moves').toBeLessThan(1);
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls), 'CLS').toBeLessThan(0.1);
    await ctx.close();
  });
}

for (const lang of LANGS) for (const [w, big, dark] of SIZES) {
  test(`V52-03 (V51-H1): Saved: each duas line reads "{chapter title} · {hisnNumber}" with a space each side of the dot, as the app's other dot lines; ${lang} ${label(w, big, dark)}`, async ({ browser }) => {
    test.skip(!view, 'needs a duas build');
    const ids = view!.items.filter((x) => x.shown === 'text').slice(0, 2).map((x) => x.id);
    const page = await open(browser, `${home(lang)}saved/`, { lang, w, big, dark, items: [['rifq.duas', JSON.stringify({ v: 1, ids })]] });
    for (const id of ids) {
      const line = page.locator(`[data-du-saved-item="${id}"] [data-du-saved-line]`);
      await expect(line).toHaveCount(1);
      const r = await line.evaluate((l) => {
        const kids = [...l.childNodes];
        const title = kids[0] as HTMLElement, sep = kids[1], num = kids[2] as HTMLElement;
        const rg = document.createRange(); rg.selectNodeContents(sep);
        const dot = document.createRange(); dot.setStart(sep, 1); dot.setEnd(sep, 2);
        const tr = title.getClientRects(), nr = num.getClientRects();
        const sameLine = tr.length && nr.length && Math.abs(tr[tr.length - 1].top - nr[0].top) < 4;
        // The room between the title and the number on screen (either direction), when on one line.
        const gap = sameLine ? Math.max(nr[0].left - tr[tr.length - 1].right, tr[tr.length - 1].left - nr[0].right) : null;
        const a = l.parentElement!;
        return { n: kids.length, sep: sep.textContent, only: a.tagName === 'A' && a.childNodes.length === 1, num: num.textContent, gap, dotW: dot.getBoundingClientRect().width, sepW: rg.getBoundingClientRect().width };
      });
      expect(r.n).toBe(3);
      expect(r.sep).toBe(' · ');
      expect(r.num).toBe(t(lang, 'hisnNumber', { n: id }));
      // One box inside the link (its children are laid out as a row): the text is not a box of its own, so its
      // spaces stay.
      expect(r.only, 'the line is the link\'s only child, with no bare text beside it').toBe(true);
      expect(r.sepW, 'the spaces are drawn').toBeGreaterThan(r.dotW * 1.8);
      if (r.gap !== null) expect(r.gap).toBeGreaterThan(r.dotW * 1.8);
    }
    await noOverflow(page);
    await page.context().close();
  });
}
