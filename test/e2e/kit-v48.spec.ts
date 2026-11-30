// Kit v48 in the browser: the page-view note mark touches no ink, neither the ayah-number ornament's
// drawn glyph nor any letter (D-411 A, replacing QA v47.1 FIND-ES / D-409 A); the note sheet's Save
// stays above the on-screen keyboard (D-412 A); the city list (D-405 A, D-410 A) when the build has it.
// The ink test takes screenshots in memory only (never written): everything but the Quran text is
// hidden, then the dark pixels inside each mark's box are counted with the mark hidden. No Quran text
// and no Arabic characters in this file.
import type { Browser, Page } from '@playwright/test';
import { test, expect, hydrated } from './helpers.ts';
import { readPng, darkPixels, lightPixels } from './png.ts';
import { t, type Lang } from '../../src/core/strings.ts';

const home = (l: Lang) => (l === 'ar' ? '/' : '/en/');
const TIPS = () => { try { localStorage.setItem('rifq.tips', '1p'); } catch { /* blocked */ } };
const NOW = () => new Date().toISOString().slice(0, 16) + 'Z';
const BIG = () => { const s = () => { const r = document.documentElement; if (r && r.style.fontSize !== '200%') r.style.fontSize = '200%'; }; s(); new MutationObserver(s).observe(document, { childList: true }); };

async function notedPage(browser: Browser, lang: Lang, w: number, h: number, pg: number, opts: { size?: number; big?: boolean; scale?: number; dark?: boolean } = {}): Promise<Page> {
  const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:8812', viewport: { width: w, height: h }, deviceScaleFactor: opts.scale ?? 2, locale: lang });
  await ctx.addInitScript(TIPS);
  if (opts.size || opts.dark) await ctx.addInitScript((v) => { try { localStorage.setItem('rifq.settings', JSON.stringify(v)); } catch { /* blocked */ } }, { ...(opts.size ? { size: opts.size } : {}), ...(opts.dark ? { dark: true } : {}) });
  if (opts.big) await ctx.addInitScript(BIG);
  const page = await ctx.newPage();
  await page.goto(`${home(lang)}page/${pg}/`);
  await hydrated(page);
  // A note on every ayah of this page (references from the rows' data attributes only).
  await page.evaluate((now) => { const n = [...document.querySelectorAll<HTMLElement>('.mp-flow li.ayah-row')].map((r) => [Number(r.dataset.s), Number(r.dataset.a), 'n', now]); localStorage.setItem('rifq.notes', JSON.stringify({ v: 1, n, x: null })); }, NOW());
  await page.reload();
  await hydrated(page);
  await expect(page.locator('[data-nt-mark]').first()).toBeAttached();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  return page;
}

const CASES = [
  ['ar', 390, 844, {}], ['en', 390, 844, {}], ['ar', 320, 640, {}], ['ar', 390, 844, { size: 2.5 }],
  ['ar', 390, 844, { big: true }], ['en', 1280, 900, {}], ['ar', 390, 844, { dark: true }],
] as const;
// QA v48 FIND-ET: 523, 600 and 604 hold more than one surah (one list per surah); 106 and 293 too.
const MARK_PAGES = [42, 50, 52, 106, 293, 300, 523, 560, 600, 604];
const MULTI = [106, 293, 523, 600, 604];
for (const [lang, w, h, o] of CASES) {
  test(`V48-01 (D-411 A, FIND-ES, RQ-012 AC14, AC16): page view: no ink under any note mark (ornament glyph or letters), each mark under its ornament; ${lang} ${w}px${'size' in o ? ` size ${o.size}` : ''}${'big' in o ? ' 200%' : ''}${'dark' in o ? ' dark' : ''}`, async ({ browser }) => {
    test.setTimeout(600_000);
    for (const pg of MARK_PAGES) {
      const page = await notedPage(browser, lang, w, h, pg, o);
      // FIND-ET: a note on every ayah row of every surah list, and every mark drawn (width > 0).
      const lists = await page.locator('ol.ayat.mp-flow').count();
      if (MULTI.includes(pg)) expect(lists, `page ${pg}: more than one surah list`).toBeGreaterThan(1);
      const drawn = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('ol.ayat.mp-flow')].map((l) => ({ rows: l.querySelectorAll('li.ayah-row').length, marks: [...l.querySelectorAll<HTMLElement>('[data-nt-mark]')].map((m) => m.getBoundingClientRect().width) })));
      expect(drawn.map((d) => d.marks.length), `page ${pg}: one mark per row in every list`).toEqual(drawn.map((d) => d.rows));
      expect(drawn.flatMap((d) => d.marks).filter((x) => !(x > 0)), `page ${pg}: every mark drawn`).toEqual([]);
      // Placement: centred within its ornament's width, below the ornament's middle, visible.
      const geo = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-nt-mark]')].map((m) => {
        const o = m.closest('li')!.querySelector('.ayah-no')!.getBoundingClientRect(), q = m.getBoundingClientRect();
        return { w: q.width, under: q.left >= o.left - 1 && q.right <= o.right + 1, below: q.top >= (o.top + o.bottom) / 2 };
      }));
      expect(geo.length).toBeGreaterThan(0);
      expect(geo.filter((g) => !(g.w >= 8 && g.under && g.below)), `page ${pg}: placement`).toEqual([]);
      // Ink: only the Quran text visible, the mark hidden; its box must hold no dark pixel.
      await page.evaluate(() => { document.body.style.visibility = 'hidden'; for (const e of document.querySelectorAll<HTMLElement>('p.ayah[data-r]')) e.style.visibility = 'visible'; });
      const n = await page.locator('[data-nt-mark]').count();
      const inked: string[] = [];
      for (let i = 0; i < n; i++) {
        const m = page.locator('[data-nt-mark]').nth(i);
        await m.evaluate((e) => { e.scrollIntoView({ block: 'center' }); (e as HTMLElement).style.visibility = 'hidden'; });
        const bb = (await m.boundingBox())!;
        const img = readPng(await page.screenshot({ clip: { x: bb.x, y: bb.y, width: bb.width, height: bb.height } }));
        const d = 'dark' in o ? lightPixels(img) : darkPixels(img);
        if (d > 0) inked.push(`mark ${i}: ${d}`);
      }
      expect(inked, `page ${pg}: ink under a mark`).toEqual([]);
      await page.context().close();
    }
  });
}

for (const pg of [52, 523, 600, 604]) test(`V48-02 (D-411 A, AC16, FIND-ET): placing the marks moves no line of the page, and every mark is drawn; page ${pg}`, async ({ browser }) => {
  const rects = async (notes: boolean) => {
    const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:8812', viewport: { width: 390, height: 844 } });
    await ctx.addInitScript(TIPS);
    const page = await ctx.newPage();
    await page.goto(`/page/${pg}/`);
    await hydrated(page);
    if (notes) {
      await page.evaluate((now) => { const n = [...document.querySelectorAll<HTMLElement>('.mp-flow li.ayah-row')].map((r) => [Number(r.dataset.s), Number(r.dataset.a), 'n', now]); localStorage.setItem('rifq.notes', JSON.stringify({ v: 1, n, x: null })); }, NOW());
      await page.reload();
      await hydrated(page);
      await expect(page.locator('[data-nt-mark]').first()).toBeAttached();
    }
    await page.waitForTimeout(300);
    if (notes) {
      const w = await page.evaluate(() => ({ rows: document.querySelectorAll('.mp-flow li.ayah-row').length, lists: document.querySelectorAll('ol.ayat.mp-flow').length, marks: [...document.querySelectorAll<HTMLElement>('[data-nt-mark]')].map((m) => m.getBoundingClientRect().width) }));
      if (pg !== 52) expect(w.lists, 'more than one surah list').toBeGreaterThan(1);
      expect(w.marks.length).toBe(w.rows);
      expect(w.marks.filter((x) => !(x > 0)), 'every mark drawn').toEqual([]);
    }
    const r = await page.evaluate(() => [...document.querySelectorAll('.mp-flow p.ayah, .mp-flow .ayah-no')].map((e) => { const b = e.getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map(Math.round).join(','); }));
    await ctx.close();
    return r;
  };
  expect(await rects(true)).toEqual(await rects(false));
});

test('V48-03 (D-412 A, RQ-012 AC5): with the keyboard open (a smaller visual viewport), the note sheet ends above it and Save is fully above it', async ({ browser }) => {
  const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:8812', viewport: { width: 390, height: 844 }, hasTouch: true });
  await ctx.addInitScript(TIPS);
  // A stand-in for iPhone Safari's visual viewport with the keyboard and its toolbar open (the layout
  // viewport keeps its height, the visual viewport is 380 px shorter).
  await ctx.addInitScript(() => {
    const t = new EventTarget() as EventTarget & Record<string, unknown>;
    let kb = 0;
    Object.defineProperties(t, { height: { get: () => innerHeight - kb }, width: { get: () => innerWidth }, offsetTop: { get: () => 0 }, offsetLeft: { get: () => 0 }, scale: { get: () => 1 }, pageTop: { get: () => scrollY }, pageLeft: { get: () => 0 } });
    Object.defineProperty(window, 'visualViewport', { configurable: true, get: () => t });
    (window as unknown as { __kb: (h: number) => void }).__kb = (h) => { kb = h; t.dispatchEvent(new Event('resize')); };
  });
  const page = await ctx.newPage();
  await page.goto('/18/');
  await hydrated(page);
  await page.locator('button.ayah-act[data-act="3"]:not([data-pending])').click();
  await page.locator('dialog[data-ayah-panel] [data-act-note-btn]').click();
  const sheet = page.locator('dialog[data-note-sheet]');
  await expect(sheet).toHaveJSProperty('open', true);
  await page.evaluate(() => (window as unknown as { __kb: (h: number) => void }).__kb(380));
  const kbTop = 844 - 380;
  await expect.poll(async () => (await sheet.boundingBox())!.y + (await sheet.boundingBox())!.height).toBeLessThanOrEqual(kbTop + 1);
  const save = (await sheet.locator('[data-nt-save]').boundingBox())!;
  expect(save.y + save.height, 'Save above the keyboard').toBeLessThanOrEqual(kbTop);
  expect(save.y, 'Save on the screen').toBeGreaterThanOrEqual(0);
  // The text box is still reachable and the sheet is back to normal when the keyboard closes.
  await expect(sheet.locator('[data-nt-text]')).toBeInViewport();
  await page.evaluate(() => (window as unknown as { __kb: (h: number) => void }).__kb(0));
  await expect(sheet).not.toHaveAttribute('data-nt-kb', '');
  await ctx.close();
});

// The city list, when the build was made with one (--cities); builds made without it skip this.
for (const lang of ['ar', 'en'] as Lang[]) {
  test(`V48-04 (RQ-013 AC3 to AC6, AC9, AC74, D-405 A): city search finds the capital by its name in either script; choosing it stores the city with its zone; the credit shows; ${lang}`, async ({ browser }) => {
    const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:8812', viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Riyadh', locale: lang });
    await ctx.addInitScript(TIPS);
    const page = await ctx.newPage();
    await page.goto(`${home(lang)}settings/prayer/`);
    await hydrated(page);
    await page.locator('[data-pr-q]').fill('Riyadh');
    await page.waitForTimeout(800);
    test.skip(await page.locator('[data-pr-count]').textContent() === t(lang, 'cityNone'), 'this build has no city list');
    const res = page.locator('[data-pr-result="108410"]');
    await expect(res).toBeVisible();
    expect((await page.locator('[data-pr-result]').count())).toBeLessThanOrEqual(20);
    expect((await res.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    // The Arabic name typed with the hamza-free folded letters still finds it (written as code points).
    await page.locator('[data-pr-q]').fill(String.fromCodePoint(0x627, 0x644, 0x631, 0x64a, 0x627));
    await expect(page.locator('[data-pr-result="108410"]')).toBeVisible();
    await page.locator('[data-pr-result="108410"]').click();
    await expect(page.locator('[data-pr-chosen="c"]')).toBeFocused();
    const v = JSON.parse((await page.evaluate(() => localStorage.getItem('rifq.prayer')))!);
    expect([v.p.k, v.p.id, v.p.cc, v.p.tz]).toEqual(['c', 108410, 'SA', 'Asia/Riyadh']);
    await page.goto(`${home(lang)}daily/`);
    await hydrated(page);
    await expect(page.locator('[data-pr-credit]')).toHaveText(t(lang, 'geonamesCredit'));
    await ctx.close();
  });
}

// ---------- Kit v48.1 (D-414 A) ----------
const PAGES = ['', '2/', 'page/50/', 'surahs/', 'search/', 'saved/', 'settings/', 'privacy/', 'daily/', 'settings/prayer/', 'journey/', 'tafseer/2/'];
for (const lang of ['ar', 'en'] as Lang[]) {
  test(`V48-05 (D-414 A, D-099; kit v49 D-426): every page has exactly one privacy link (the footer's), and the footer has no source box; ${lang}`, async ({ browser }) => {
    const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:8812', viewport: { width: 390, height: 844 }, locale: lang });
    await ctx.addInitScript(TIPS);
    const page = await ctx.newPage();
    for (const p of PAGES) {
      await page.goto(`${home(lang)}${p}`);
      await hydrated(page).catch(() => undefined);
      await page.waitForTimeout(300);
      const href = `${home(lang)}privacy/`;
      expect(await page.locator(`a[href="${href}"]`).count(), `${p}: privacy links`).toBe(1);
      await expect(page.locator('footer [data-privacy-link]'), p).toHaveAttribute('href', href);
      // Kit v49 (D-426): the footer has no source box any more (V49-06 checks the Sources section).
      await expect(page.locator('footer [data-source-details]'), p).toHaveCount(0);
    }
    await ctx.close();
  });

}

// D-417 A: the prayer card no longer shows the on-device line (key computedOnDevice, Daily's card was
// the only place it was drawn), and the Home card's countdown reads hours, colon, minutes from left
// to right in both languages (one LTR isolate around the whole time; QA countdown bidi report).
const PRAYER = JSON.stringify({ v: 1, p: { k: 'l', lat: 35.79, lon: -78.69, tz: 'America/New_York' }, m: 'UmmAlQura', h: false, r: true, f: 12 });
for (const lang of ['ar', 'en'] as const) {
  test(`V48-06 (D-417 A): no on-device line on the prayer cards; countdown digits in visual order; ${lang}`, async ({ browser }) => {
    const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:8812', viewport: { width: 390, height: 844 }, timezoneId: 'America/New_York', locale: lang });
    await ctx.addInitScript(TIPS);
    await ctx.addInitScript((v) => { try { localStorage.setItem('rifq.prayer', v); } catch { /* blocked */ } }, PRAYER);
    const page = await ctx.newPage();
    await page.goto(home(lang));
    await hydrated(page);
    const cd = page.locator('[data-pr-widget] [data-pr-countdown]'); // kit v49: the widget
    await expect(cd).toHaveCount(1);
    // The digits and the colon, once in DOM order and once sorted by where each is drawn.
    const order = await cd.evaluate((el) => {
      const chars: { c: string; x: number }[] = [];
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        const s = n.textContent ?? '';
        for (let i = 0; i < s.length; i++) {
          if (!/[0-9:]/.test(s[i])) continue;
          const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 1);
          chars.push({ c: s[i], x: r.getBoundingClientRect().left });
        }
      }
      return { logical: chars.map((c) => c.c).join(''), visual: [...chars].sort((a, b) => a.x - b.x).map((c) => c.c).join('') };
    });
    expect(order.logical).toMatch(/^\d+:\d\d$/);
    expect(order.visual, 'hours, colon, minutes from left to right').toBe(order.logical);
    await expect(cd.locator('bdi[dir="ltr"]'), 'one LTR isolate around the whole time').toHaveCount(1);
    expect(await page.locator('[data-pr-widget]').innerText()).not.toContain(t(lang, 'computedOnDevice'));
    await page.goto(`${home(lang)}daily/`);
    await hydrated(page);
    await expect(page.locator('[data-pr-table]')).toHaveCount(1);
    await expect(page.locator('[data-pr-computed]')).toHaveCount(0);
    expect(await page.locator('main').innerText()).not.toContain(t(lang, 'computedOnDevice'));
    await ctx.close();
  });
}
