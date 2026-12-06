// Kit v46 in the browser, against the local Worker: closing the surah list does not re-render the
// page and focus stays on the header button (D-352, QA v45 FIND-DO, AC141); after a reload with the
// list open the first Back leaves the page (FIND-DS); one Shift+Tab from the current row reaches the
// filter (P-27, FIND-DQ); every switch draws its state from its own aria-checked (D-355, V45-H1);
// Home has no Go to box (D-356 A). No Quran text and no Arabic characters in this file.
import type { Page } from '@playwright/test';
import { test, expect, hydrated, noOverflow, ROOT_200, rootFontPx } from './helpers.ts';
import { t, type Lang } from '../../src/core/strings.ts';

const LANGS: Lang[] = ['ar', 'en'];
const home = (l: Lang) => (l === 'ar' ? '/' : '/en/');
const TIPS = () => { try { localStorage.setItem('rifq.tips', '1p'); } catch { /* blocked */ } };
const DARK = () => { try { localStorage.setItem('rifq.settings', JSON.stringify({ dark: true })); } catch { /* blocked */ } };
const sheet = (page: Page) => page.locator('dialog[data-surah-list]');
const btn = (page: Page) => page.locator('button[data-surah-switch]');
// Router events and the main element, to see whether the page was swapped in again.
const WATCH = () => {
  const w = window as unknown as { __ev: string[] };
  w.__ev = [];
  for (const e of ['astro:before-preparation', 'astro:before-swap', 'astro:after-swap', 'astro:page-load']) document.addEventListener(e, () => w.__ev.push(e));
};
async function openList(page: Page) {
  await btn(page).click();
  await expect(sheet(page)).toHaveJSProperty('open', true);
  await expect(sheet(page).locator('a[aria-current]')).toBeFocused();
}
async function swipeDown(page: Page) {
  await page.locator('[data-ss-top]').evaluate((el) => {
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + 10;
    const touch = (yy: number) => new Touch({ identifier: 1, target: el, clientX: x, clientY: yy });
    el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [touch(y)], changedTouches: [touch(y)] }));
    el.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, touches: [touch(y + 60)], changedTouches: [touch(y + 60)] }));
    el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [touch(y + 120)] }));
  });
}

const PLACES = [['ar', '18/'], ['en', '18/'], ['ar', 'page/50/']] as const;
for (const [lang, path] of PLACES) {
  test(`V46-01 (D-352, AC141, FIND-DO): Back, Esc, the close button, a swipe down and the dimmed area close the list without swapping the page; focus is still on the header button 1 s later; scroll place and address kept; ${lang} ${path}`, async ({ browser }) => {
    const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:8812', viewport: { width: 390, height: 844 }, hasTouch: true });
    await ctx.addInitScript(TIPS);
    await ctx.addInitScript(WATCH);
    const page = await ctx.newPage();
    await page.goto(`${home(lang)}${path}`);
    await hydrated(page);
    await expect(btn(page)).toHaveCount(1);
    await page.evaluate(() => { window.scrollTo(0, 600); (window as unknown as { __main: Element }).__main = document.querySelector('main')!; });
    await page.waitForTimeout(300);
    const y0 = await page.evaluate(() => scrollY);
    const url0 = page.url();
    for (const how of ['back', 'esc', 'close', 'swipe', 'dim'] as const) {
      await page.evaluate(() => { (window as unknown as { __ev: string[] }).__ev = []; });
      await openList(page);
      if (how === 'back') await page.goBack({ waitUntil: 'commit' }).catch(() => page.evaluate(() => history.back()));
      else if (how === 'esc') await page.keyboard.press('Escape');
      else if (how === 'close') await sheet(page).locator('[data-ss-close]').click();
      else if (how === 'swipe') await swipeDown(page);
      else await page.mouse.click(195, 12);
      await expect(sheet(page), how).toHaveCount(0);
      await page.waitForTimeout(1000); // settle: a swap and its page-load focus would have happened by now
      const r = await page.evaluate(() => {
        const w = window as unknown as { __ev: string[]; __main: Element };
        const a = document.activeElement as HTMLElement | null;
        return { ev: w.__ev, sameMain: w.__main === document.querySelector('main'), focus: !!a?.matches('button[data-surah-switch]'), y: scrollY };
      });
      expect(r.ev, `${how}: no router navigation`).toEqual([]);
      expect(r.sameMain, `${how}: the same main element`).toBe(true);
      expect(r.focus, `${how}: focus on the header button after 1 s`).toBe(true);
      expect(r.y, `${how}: scroll place`).toBe(y0);
      expect(page.url(), `${how}: address`).toBe(url0);
      await expect(btn(page)).toBeFocused();
      await expect(btn(page)).toHaveAttribute('aria-expanded', 'false');
    }
    await ctx.close();
  });
}

for (const lang of LANGS) {
  test(`V46-02 (D-345, FIND-DS): after a reload with the list open, the list is closed and the first Back leaves the page; ${lang}`, async ({ page }) => {
    await page.addInitScript(TIPS);
    await page.goto(`${home(lang)}1/`);
    await hydrated(page);
    await page.evaluate((h) => { const a = document.createElement('a'); a.href = h; document.body.append(a); a.click(); }, `${home(lang)}2/`);
    await expect(page).toHaveURL(new RegExp(`${home(lang)}2/$`));
    await expect(btn(page)).toHaveCount(1);
    await openList(page);
    await page.reload();
    await hydrated(page);
    await expect(btn(page)).toHaveCount(1);
    await expect(sheet(page)).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => !!(history.state as Record<string, unknown> | null)?.rifqSurahList)).toBe(false);
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`${home(lang)}1/$`));
  });

  test(`V46-03 (P-27, FIND-DQ): one Shift+Tab from the focused current row reaches the filter; Tab from the filter reaches the first row; ${lang}`, async ({ page }) => {
    await page.addInitScript(TIPS);
    await page.setViewportSize({ width: 390, height: 844 });
    for (const s of [18, 1, 114]) {
      await page.goto(`${home(lang)}${s}/`);
      await hydrated(page);
      await openList(page);
      await expect(sheet(page).locator('a[aria-current]')).toHaveAttribute('data-ss-link', String(s));
      await page.keyboard.press('Shift+Tab');
      await expect(sheet(page).locator('[data-ss-filter]'), `from row ${s}`).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(sheet(page).locator('a[data-ss-link="1"]')).toBeFocused();
      // Other rows keep the plain order.
      await page.keyboard.press('Tab');
      await page.keyboard.press('Shift+Tab');
      if (s !== 1) await expect(sheet(page).locator('a[data-ss-link="1"]')).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(btn(page)).toBeFocused();
    }
  });
}

// D-355: the switch's state from its own aria-checked. The knob is at the inline end when on, and
// the track has the primary colour.
async function look(page: Page, sel: string) {
  return page.locator(sel).evaluate((b) => {
    const tr = b.querySelector('.switch-track')!, th = b.querySelector('.switch-thumb')!;
    const r = tr.getBoundingClientRect(), k = th.getBoundingClientRect();
    const rtl = getComputedStyle(b).direction === 'rtl';
    const end = rtl ? (k.left + k.right) / 2 < (r.left + r.right) / 2 : (k.left + k.right) / 2 > (r.left + r.right) / 2;
    const probe = document.createElement('span'); probe.style.background = 'var(--primary)'; document.body.append(probe);
    const primary = getComputedStyle(probe).backgroundColor; probe.remove();
    return { end, filled: getComputedStyle(tr).backgroundColor === primary, checked: b.getAttribute('aria-checked') };
  });
}
for (const lang of LANGS) for (const dark of [false, true]) {
  test(`V46-04 (D-355, V45-H1): the journey recording switch shows its own state off and on in ${dark ? 'dark' : 'light'} mode; the night switch is unchanged; ${lang}`, async ({ page }) => {
    await page.addInitScript(TIPS);
    if (dark) await page.addInitScript(DARK);
    await page.goto(`${home(lang)}settings/`);
    await hydrated(page);
    // Kit v54 (D-475 A): the night switch is now the Colours choice; it shows Dark or Automatic.
    await expect(page.locator(`[data-set-theme="${dark ? 'dark' : 'auto'}"]`)).toBeChecked();
    const sw = page.locator('[data-journey-switch]');
    test.skip((await sw.count()) === 0, 'no journey in this build');
    await expect(sw).toHaveAttribute('aria-checked', 'false');
    expect(await look(page, '[data-journey-switch]')).toEqual({ end: false, filled: false, checked: 'false' });
    await sw.click();
    await expect(sw).toHaveAttribute('aria-checked', 'true');
    expect(await look(page, '[data-journey-switch]')).toEqual({ end: true, filled: true, checked: 'true' });
    await sw.click();
    await expect(sw).toHaveAttribute('aria-checked', 'false');
    expect(await look(page, '[data-journey-switch]')).toEqual({ end: false, filled: false, checked: 'false' });
    await expect(page.locator(`[data-set-theme="${dark ? 'dark' : 'auto'}"]`)).toBeChecked();
  });

  test(`V46-05 (D-355): before the Settings island loads, the night switch follows night mode (no flash); ${dark ? 'dark' : 'light'}, ${lang}`, async ({ page }) => {
    await page.addInitScript(TIPS);
    if (dark) await page.addInitScript(DARK);
    // No island hydrates: astro-island is taken by an empty element before Astro defines it. The
    // layout's early inline script still runs (it sets html.dark).
    await page.addInitScript(() => { customElements.define('astro-island', class extends HTMLElement {}); });
    await page.goto(`${home(lang)}settings/`);
    await page.waitForTimeout(800);
    // Kit v54 (D-475 A): the Colours choices are disabled and none is shown chosen before the island
    // loads (no wrong state); the page itself is already in its colours.
    for (const v of ['auto', 'light', 'dark']) { await expect(page.locator(`[data-set-theme="${v}"]`)).toBeDisabled(); await expect(page.locator(`[data-set-theme="${v}"]`)).not.toBeChecked(); }
    expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(dark);
  });
}

const SAVES = () => { try { localStorage.setItem('rifq.saves', JSON.stringify({ v: 1, b: [[2, 255], [18, 10]], l: [2, 255] })); } catch { /* blocked */ } };
for (const lang of LANGS) for (const dark of [false, true]) for (const big of [false, true]) for (const data of [false, true]) {
  test(`V46-06 (D-356 A): Home has no Go to box and does not load the Go to island; title, then the cards; no empty gap or layout shift at the top; ${big ? '200%' : '100%'} ${dark ? 'dark' : 'light'} ${data ? 'with a last position and bookmarks' : 'new device'} ${lang}`, async ({ page }) => {
    await page.addInitScript(TIPS);
    if (data) await page.addInitScript(SAVES);
    if (dark) await page.addInitScript(DARK);
    if (big) await page.addInitScript(ROOT_200);
    await page.addInitScript(() => {
      const w = window as unknown as { __cls: number; __ls: { value: number; nodes: (Node | null)[] }[] };
      w.__cls = 0; w.__ls = [];
      new PerformanceObserver((l) => { for (const e of l.getEntries() as unknown as { value: number; hadRecentInput: boolean; sources?: { node: Node | null }[] }[]) if (!e.hadRecentInput) { w.__cls += e.value; w.__ls.push({ value: e.value, nodes: (e.sources ?? []).map((x) => x.node) }); } }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.setViewportSize({ width: 390, height: 844 });
    const js: string[] = [];
    page.on('request', (r) => { if (/\.js$/.test(new URL(r.url()).pathname)) js.push(new URL(r.url()).pathname); });
    await page.goto(home(lang));
    await hydrated(page);
    await page.waitForTimeout(1500);
    if (big) expect(await rootFontPx(page)).toBe(32);
    await expect(page.locator('[data-home-goto], [data-goto], #q, input[type="search"]')).toHaveCount(0);
    await expect(page.getByLabel(t(lang, 'gotoLabel'))).toHaveCount(0);
    expect(js.filter((p) => /\/GoTo\./.test(p)), 'Go to island not loaded').toEqual([]);
    const gap = await page.evaluate(() => {
      const h = document.querySelector('h1.home-title')!;
      // The first box after the title (islands are display: contents, so look inside them).
      const n = [...document.querySelectorAll<HTMLElement>('.home > *, .home > astro-island > *')]
        .find((e) => e !== h && (h.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING) && e.getBoundingClientRect().height > 0);
      return { gap: n!.getBoundingClientRect().top - h.getBoundingClientRect().bottom, rem: parseFloat(getComputedStyle(document.documentElement).fontSize) };
    });
    test.info().annotations.push({ type: 'home-gap', description: JSON.stringify(gap) });
    expect(gap.gap).toBeGreaterThanOrEqual(0);
    expect(gap.gap).toBeLessThanOrEqual(2.5 * gap.rem);
    const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
    test.info().annotations.push({ type: 'home-cls', description: String(cls) });
    // Kit v57.1 (D-679 B): where the ayah card's room is capped (large text) the card may grow when its
    // ayah comes, moving what is below it; that is the recorded exception. Everything above the card
    // (the title, Continue, recently read) must still not move, and elsewhere the limit is unchanged.
    const ah = await page.evaluate(() => {
      const card = document.querySelector('[data-ah-card]') as HTMLElement | null, b = document.querySelector('[data-ah-body]') as HTMLElement | null;
      if (!card || !b || !card.checkVisibility()) return { capped: false, above: 0 };
      const min = parseFloat(getComputedStyle(b).minHeight); card.style.setProperty('--ah-cap', '100000px'); const free = parseFloat(getComputedStyle(b).minHeight); card.style.removeProperty('--ah-cap');
      const w = window as unknown as { __ls: { value: number; nodes: (Node | null)[] }[] };
      const above = w.__ls.filter((e) => e.nodes.some((n) => n && !card.contains(n) && !!(n.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING))).reduce((a, e) => a + e.value, 0);
      return { capped: free > min + 1, above };
    });
    test.info().annotations.push({ type: 'ayah card (D-679 B)', description: JSON.stringify(ah) });
    expect(ah.above, 'nothing above the ayah card moves').toBeLessThan(0.01);
    if (!ah.capped) expect(cls).toBeLessThan(0.01);
    await noOverflow(page);
    // Go to stays on the Search tab.
    await page.locator('nav[data-tabbar]:visible a[data-tab="search"]').click();
    await expect(page).toHaveURL(new RegExp(`${home(lang)}search/$`));
    await expect(page.locator('main [data-goto-input]')).toBeVisible();
  });
}
