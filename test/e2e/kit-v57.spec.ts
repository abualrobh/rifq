// Kit v57 in the browser (Chromium): the ayah of the hour (D-579, D-583 to D-589, D-623), the dua of
// the day on the hub (D-590, D-591), the Settings bar (D-581, D-596 to D-598), the Journey group
// (D-601 to D-605), the reader's reciter link (D-608 B), Jumu'ah (D-624), the spacing tokens (D-593),
// the Browse rows (D-635) and the v56 fixes (V56-H1, V56-H2). No Quran text is written here: ayat are
// compared by reference with the approved file's bytes.
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import type { Browser, Page } from '@playwright/test';
import { test, expect, hydrated, BUILD, MOBILE, sliceOf, utf8, clickLink } from './helpers.ts';
import { STRINGS } from '../../src/core/strings.ts';
import { hourIndexOf, slotOf, AH_DIR, type DayFile } from '../../src/core/ayah-hour.ts';
import { ayahPath } from '../../src/core/strings.ts';
import type { DuasView } from '../../scripts/duas-build.ts';

const SITE = join(BUILD, 'site');
const AH_N = existsSync(join(SITE, AH_DIR, '0.json')) ? (() => { let n = 0, k = 0; while (existsSync(join(SITE, AH_DIR, `${k}.json`))) { n += (JSON.parse(readFileSync(join(SITE, AH_DIR, `${k}.json`), 'utf8')) as DayFile).items.length; k++; } return n; })() : 0;
const VIEW: DuasView | null = existsSync(join(BUILD, 'duas-view.json')) ? JSON.parse(readFileSync(join(BUILD, 'duas-view.json'), 'utf8')) : null;
const AR = STRINGS.ar, EN = STRINGS.en;
const TIPS = () => { try { localStorage.setItem('rifq.tips', '1'); } catch { /* blocked */ } };
async function ctxOf(browser: Browser, init?: () => void, o: { w?: number; h?: number; reduced?: boolean } = {}) {
  const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:8812', viewport: { width: o.w ?? MOBILE.width, height: o.h ?? MOBILE.height }, serviceWorkers: 'block', reducedMotion: o.reduced ? 'reduce' : 'no-preference' });
  await ctx.addInitScript(TIPS);
  await ctx.addInitScript(() => { (window as any).__csp = []; document.addEventListener('securitypolicyviolation', (e) => (window as any).__csp.push(e.violatedDirective + ' ' + e.blockedURI)); });
  if (init) await ctx.addInitScript(init);
  return ctx;
}
const csp = (p: Page) => p.evaluate(() => (window as any).__csp as string[]);

test('V57-01 (AH5, AH9, AH11, AH16, D-623): the ayah of the hour: first card, the approved bytes with the number, the reference link, no layout shift', async ({ browser }) => {
  test.skip(!AH_N, 'needs a build with --ayah-hour');
  const ctx = await ctxOf(browser, () => { (window as any).__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries() as any[]) if (!e.hadRecentInput) (window as any).__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); });
  const page = await ctx.newPage();
  await page.goto('/');
  await hydrated(page);
  const before = await page.evaluate(() => localStorage.getItem('rifq.saves'));
  const card = page.locator('[data-ah-card]');
  await expect(card).toBeVisible();
  await expect(card).toHaveAttribute('data-ah-filled', '1');
  // D-681 B: after Continue (or the start card) and recently read, before Today.
  expect(await page.evaluate(() => {
    const c = document.querySelector('[data-ah-card]')!, before = [...document.querySelectorAll('.home-continue:not(.ph), [data-home-start], .home-recent:not(.ph)')].filter((e) => (e as HTMLElement).checkVisibility()), after = document.querySelector('[data-home-today]');
    return before.length > 0 && before.every((e) => !!(e.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING)) && (!after || !!(c.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING));
  }), 'D-681 B: after Continue and recently read, before Today').toBe(true);
  // D-680 B: Play and Share in the title row; the reference right under the ayah; the DOM order stays
  // heading, ayah, reference, buttons; border and radius as the journey card.
  const lay = await page.evaluate(() => {
    const c = document.querySelector('[data-ah-card]')!, h = c.querySelector('h2')!.getBoundingClientRect(), sh = c.querySelector('[data-ah-share]')!.getBoundingClientRect();
    const q = c.querySelector('[data-ah-q]')!.getBoundingClientRect(), ref = c.querySelector('.ah-ref')!.getBoundingClientRect();
    const order = [...c.querySelectorAll('h2, [data-ah-q], [data-ah-ref], [data-ah-share]')].map((e) => e.tagName.toLowerCase() + (e.hasAttribute('data-ah-share') ? '.share' : ''));
    const jn = document.querySelector('.jn-hcard a, .bm-rows'); const cs = getComputedStyle(c), js = jn ? getComputedStyle(jn) : null;
    return { sameRow: Math.abs((sh.top + sh.bottom) / 2 - (h.top + h.bottom) / 2) < 12, refGap: Math.round(ref.top - q.bottom), order, border: js ? cs.borderTopColor === js.borderTopColor : true, radius: cs.borderTopLeftRadius };
  });
  expect(lay.sameRow, 'D-680 B: Share in the title row').toBe(true);
  expect(lay.refGap, 'D-680 B: the reference right under the ayah').toBeLessThanOrEqual(6);
  expect(lay.order).toEqual(['h2', 'blockquote', 'a', 'button.share']);
  expect(lay.border).toBe(true);
  expect(lay.radius).toBe('14px');
  await expect(card.locator('h2')).toHaveText(AR.ayahHourTitle);
  const s = Number(await card.getAttribute('data-s')), a = Number(await card.getAttribute('data-a'));
  const want = slotOf(hourIndexOf(new Date(await page.evaluate(() => Date.now()))), AH_N);
  const f = JSON.parse(readFileSync(join(SITE, AH_DIR, `${want.file}.json`), 'utf8')) as DayFile;
  expect([s, a]).toEqual([f.items[want.entry].s, f.items[want.entry].a]);
  const text = await card.locator('[data-ah-q] p.ayah').evaluate((p) => p.textContent ?? '');
  expect(Buffer.compare(utf8(text), sliceOf(s, a)), 'AH5: the approved bytes with the number').toBe(0);
  await expect(card.locator('[data-ah-q] .ayah-no')).toHaveCount(1);
  const ref = card.locator('[data-ah-ref]');
  await expect(ref).toHaveAttribute('href', ayahPath('ar', s, a));
  const meta = JSON.parse(readFileSync(join(BUILD, 'reports', 'build-summary.json'), 'utf8'));
  expect(meta.ayahHour.n).toBe(AH_N);
  await expect(card.locator('[data-ah-share]')).toBeVisible();
  expect(await page.evaluate(() => (window as any).__cls)).toBeLessThanOrEqual(0.1);
  // AH11: opening the reference does not touch the last position or recently read.
  await ref.click();
  await page.waitForURL(`**/${s}/#a${a}`);
  expect(await page.evaluate(() => localStorage.getItem('rifq.saves'))).toBe(before);
  expect(await csp(page)).toEqual([]);
  await ctx.close();
});

test('V57-02 (AH14, AH15, D-589; v57.2 FIND-IJ): the switch turns the card off; the stored value is kept; a failed fetch keeps the room, hidden, with no layout shift', async ({ browser }) => {
  test.skip(!AH_N, 'needs a build with --ayah-hour');
  const ctx = await ctxOf(browser, () => { try { localStorage.setItem('rifq.settings', JSON.stringify({ dod: false })); } catch { /* none */ } });
  const page = await ctx.newPage();
  await page.goto('/en/');
  await hydrated(page);
  await expect(page.locator('[data-ah-card]')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.hasAttribute('data-ah'))).toBe(false);
  await page.goto('/en/settings/');
  await hydrated(page);
  const sw = page.locator('[data-ah-switch]');
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await expect(sw).toContainText(EN.settingAyahHour);
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('rifq.settings') ?? '{}').dod)).toBeUndefined();
  await ctx.close();
  // Kit v57.2 (QA v57.1 FIND-IJ): a failed day file (404, bad JSON, aborted) keeps the card's room,
  // hidden; Home does not move (layout shift 0.1 or less at 390 and 320 px).
  for (const [w, kind] of [[390, '404'], [320, '404'], [390, 'json'], [390, 'abort']] as const) {
    const c2 = await ctxOf(browser, () => { (window as any).__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries() as any[]) if (!e.hadRecentInput) (window as any).__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); }, { w });
    await c2.route(`**/${AH_DIR}/**`, (r) => kind === 'abort' ? r.abort() : r.fulfill({ status: kind === '404' ? 404 : 200, body: kind === '404' ? 'no' : '{not json', headers: { 'content-type': 'application/json' } }));
    const p2 = await c2.newPage();
    await p2.goto('/');
    await expect(p2.locator('[data-ah-card]')).toHaveAttribute('data-ah-failed', '1');
    await hydrated(p2);
    await p2.waitForTimeout(800);
    const r = await p2.evaluate(() => { const c = document.querySelector('[data-ah-card]')!; const st = getComputedStyle(c); return { vis: st.visibility, h: c.getBoundingClientRect().height, cls: (window as any).__cls as number, focusable: [...c.querySelectorAll<HTMLElement>('a, button')].filter((e) => getComputedStyle(e).visibility !== 'hidden' && e.tabIndex >= 0).length }; });
    expect(r.vis, `${w}px ${kind}: hidden`).toBe('hidden');
    expect(r.h, `${w}px ${kind}: the room is kept`).toBeGreaterThan(100);
    expect(r.focusable, `${w}px ${kind}: nothing in it can take focus`).toBe(0);
    expect(r.cls, `${w}px ${kind}: layout shift`).toBeLessThanOrEqual(0.1);
    await c2.close();
  }
});

test('V57-03 (D-588, dev clock): a new hour shows when the page is shown again, not live', async ({ browser }) => {
  test.skip(!AH_N, 'needs a build with --ayah-hour');
  const ctx = await ctxOf(browser);
  const page = await ctx.newPage();
  await page.goto('/');
  await expect(page.locator('[data-ah-card]')).toHaveAttribute('data-ah-filled', '1');
  const first = await page.locator('[data-ah-card]').getAttribute('data-a') + ':' + await page.locator('[data-ah-card]').getAttribute('data-s');
  await page.evaluate(() => sessionStorage.setItem('rifq.devShift', String(3600000)));
  await page.waitForTimeout(300);
  expect(await page.locator('[data-ah-card]').getAttribute('data-a') + ':' + await page.locator('[data-ah-card]').getAttribute('data-s')).toBe(first);
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  const want = slotOf(hourIndexOf(new Date(Date.now() + 3600000)), AH_N);
  const f = JSON.parse(readFileSync(join(SITE, AH_DIR, `${want.file}.json`), 'utf8')) as DayFile;
  await expect.poll(async () => Number(await page.locator('[data-ah-card]').getAttribute('data-a'))).toBe(f.items[want.entry].a);
  await ctx.close();
});

test('V57-04 (D-579, D-590, D-591; v57.1 FIND-IA): the dua of the day is on the hub, clamped by CSS to 3 lines from the first paint with See more in place; no layout shift; hidden links out of the tab order; not on Home', async ({ browser }) => {
  test.skip(!VIEW?.pool.length, 'needs the duas with a pool');
  // FIND-IA: each pool item (the dev clock picks the day), 390 and 320 px, default and largest size: the
  // hub's load layout shift is 0.1 or less, and before any island runs the box is already clamped.
  const cls: Record<string, number> = {};
  for (const [w, size] of [[390, 0], [320, 0], [390, 2.5]] as const) for (let i = 0; i < VIEW!.pool.length; i++) {
    const c = await ctxOf(browser, () => { (window as any).__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries() as any[]) if (!e.hadRecentInput) (window as any).__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); }, { w });
    if (size) await c.addInitScript((z) => { try { localStorage.setItem('rifq.settings', JSON.stringify({ size: z })); } catch { /* none */ } }, size);
    const p = await c.newPage();
    // Item i from the first paint: the early script picks pool[X mod N] for the device's local date X
    // (days from 2026-01-01); the Playwright clock moves the date (time still flows).
    const n = VIEW!.pool.length, D = new Date(), X0 = Math.round((Date.UTC(D.getFullYear(), D.getMonth(), D.getDate()) - Date.UTC(2026, 0, 1)) / 864e5);
    await p.clock.install({ time: new Date(Date.now() + (((i - X0) % n + n) % n) * 864e5) });
    await p.goto('/duas/');
    expect(await p.evaluate(() => document.documentElement.getAttribute('data-dod'))).toBe(String(i));
    await hydrated(p);
    await p.waitForTimeout(1500);
    cls[`${w}px ${size || 1.5}rem item ${i}`] = Math.round(await p.evaluate(() => (window as any).__cls) * 1000) / 1000;
    await c.close();
  }
  test.info().annotations.push({ type: 'hub layout shift', description: JSON.stringify(cls) });
  for (const [k, v] of Object.entries(cls)) expect(v, `${k}: hub layout shift`).toBeLessThanOrEqual(0.1);
  // Before any script: the clamp is CSS (scripts off).
  const nojs = await browser.newContext({ baseURL: 'http://127.0.0.1:8812', viewport: { width: MOBILE.width, height: MOBILE.height }, javaScriptEnabled: false });
  const pn = await nojs.newPage();
  await pn.goto('/duas/');
  await pn.evaluate(() => { document.documentElement.setAttribute('data-dod', '0'); });
  const pre = await pn.locator('.du-dod-i[data-dod-i="0"] [data-du-clamp]').evaluate((b) => { const st = getComputedStyle(b); return { over: st.overflow, max: st.maxHeight, h: b.getBoundingClientRect().height, sh: b.scrollHeight }; });
  expect(pre.over).toBe('hidden');
  expect(pre.max).not.toBe('none');
  expect(pre.h).toBeLessThanOrEqual(parseFloat(pre.max) + 1);
  await nojs.close();
  const ctx = await ctxOf(browser);
  const page = await ctx.newPage();
  await page.goto('/');
  await hydrated(page);
  await expect(page.locator('[data-du-dod]')).toHaveCount(0);
  await page.goto('/duas/');
  await hydrated(page);
  const dod = page.locator('[data-du-dod]');
  await expect(dod).toBeVisible();
  const item = dod.locator('.du-dod-i:visible');
  const more = item.locator('[data-du-more]');
  const box = item.locator('[data-du-clamp]');
  await expect(more).not.toHaveAttribute('data-pending', '');
  const tall = !(await more.evaluate((b) => b.hasAttribute('data-du-short')));
  if (tall) {
    // A link in the hidden part is out of the tab order; Tab from the button never lands in the box.
    const hiddenFocusable = await box.evaluate((b) => { const r = b.getBoundingClientRect(); return [...b.querySelectorAll<HTMLElement>('a[href], button')].filter((a) => a.getBoundingClientRect().bottom > r.bottom + 1 && a.tabIndex >= 0).length; });
    expect(hiddenFocusable, 'no focusable link in the hidden part').toBe(0);
    await expect(more).toBeVisible();
    await expect(more).toHaveText(AR.duaMore);
    await expect(more).toHaveAttribute('aria-expanded', 'false');
    expect(await more.getAttribute('aria-controls')).toBe(await box.getAttribute('id'));
    const lh = await box.evaluate((b) => parseFloat(getComputedStyle(b.querySelector('p')!).lineHeight));
    expect(Math.round((await box.boundingBox())!.height)).toBeLessThanOrEqual(Math.round(lh * 3) + 1);
    await more.click();
    await expect(more).toHaveAttribute('aria-expanded', 'true');
    await expect(more).toHaveText(AR.duaLess);
    expect(await box.evaluate((b) => b.classList.contains('is-open') && getComputedStyle(b).maxHeight === 'none')).toBe(true);
    expect(await box.evaluate((b) => [...b.querySelectorAll<HTMLElement>('a[href]')].every((a) => a.tabIndex >= 0)), 'opened: links back in the tab order').toBe(true);
    await more.click();
    await expect(more).toHaveAttribute('aria-expanded', 'false');
    expect(await box.evaluate((b) => getComputedStyle(b).maxHeight !== 'none')).toBe(true);
  } else { await expect(more).toHaveCSS('visibility', 'hidden'); expect(await more.getAttribute('tabindex')).toBe('-1'); }
  // The whole text is in the page in both states (no character added).
  expect(await page.locator('[data-du-dod] [data-du-switch], [data-du-dod-switch]').count()).toBe(0);
  await ctx.close();
});

test('V57-05 (D-624): on a Friday at the place, Dhuhr reads Jumuah on Home and Daily; on another day Dhuhr', async ({ browser }) => {
  test.skip(!existsSync(join(SITE, 'daily')), 'needs prayer times (journey build)');
  const seed = () => { try { localStorage.setItem('rifq.prayer', JSON.stringify({ v: 1, p: { k: 'l', lat: 24.71, lon: 46.68, tz: 'Asia/Riyadh' }, m: 'UmmAlQura', h: false, r: true, f: 12 })); } catch { /* none */ } };
  for (const friday of [true, false]) {
    const ctx = await ctxOf(browser, seed);
    const page = await ctx.newPage();
    await page.goto('/dev/clock/');
    // Next Friday (or the day after it) at noon, Riyadh time, from now.
    await page.evaluate((fr) => {
      const now = Date.now();
      const riyadh = new Date(now + 3 * 3600000);
      const add = ((5 - riyadh.getUTCDay() + 7) % 7 || 7) + (fr ? 0 : 1);
      const t = Date.UTC(riyadh.getUTCFullYear(), riyadh.getUTCMonth(), riyadh.getUTCDate() + add, 9, 0);
      sessionStorage.setItem('rifq.devShift', String(t - now));
    }, friday);
    await page.goto('/daily/');
    await hydrated(page);
    await expect(page.locator('[data-pr-row="dhuhr"] th')).toContainText(friday ? AR.prayerJumuah : AR.prayerDhuhr);
    await page.goto('/');
    await hydrated(page);
    await expect(page.locator('[data-pr-tile="dhuhr"] .pw-n')).toHaveText(friday ? AR.prayerJumuah : AR.prayerDhuhr);
    await ctx.close();
  }
});

test('V57-06 (D-581, D-596, D-597, D-598, SG1 to SG5): the Settings bar: framed, sticky under the header, one current link, a tap selects and focuses', async ({ browser }) => {
  const ctx = await ctxOf(browser);
  const page = await ctx.newPage();
  await page.goto('/en/settings/');
  await hydrated(page);
  const bar = page.locator('[data-set-jump]');
  const links = bar.locator('a');
  const n = await links.count();
  expect(n).toBe(existsSync(join(SITE, 'journey')) ? 6 : 4);
  for (let i = 0; i < n; i++) {
    const st = await links.nth(i).evaluate((a) => { const c = getComputedStyle(a); const r = a.getBoundingClientRect(); return { b: c.borderTopWidth, w: r.width, h: r.height }; });
    expect(st.b).toBe('1px');
    expect(st.h).toBeGreaterThanOrEqual(44); expect(st.w).toBeGreaterThanOrEqual(44);
  }
  await expect(bar.locator('a[aria-current="true"]')).toHaveCount(1);
  const h0 = (await bar.boundingBox())!.height;
  await page.mouse.wheel(0, 1500);
  await page.waitForTimeout(400);
  const hh = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-h')));
  expect(Math.abs((await bar.boundingBox())!.y - hh)).toBeLessThanOrEqual(2);
  await expect(bar.locator('a[aria-current="true"]')).toHaveCount(1);
  const data = bar.locator('a[href="#set-g-data"]');
  await data.click();
  await expect(data).toHaveAttribute('aria-current', 'true');
  await page.waitForTimeout(1200);
  await expect(data).toHaveAttribute('aria-current', 'true');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('set-g-data');
  const hb = (await page.locator('#set-g-data').boundingBox())!, bb = (await bar.boundingBox())!;
  expect(hb.y).toBeGreaterThanOrEqual(bb.y + bb.height - 1);
  // Kit v57.1 (UX F-06, D-596): the heading lands 8 px under the bar (v57: 73 px).
  if (!(await page.evaluate(() => innerHeight + scrollY >= document.documentElement.scrollHeight - 2))) expect(Math.abs(hb.y - (bb.y + bb.height) - 8), 'SG4: 8 px under the bar').toBeLessThanOrEqual(2);
  expect((await bar.boundingBox())!.height, 'SG5: no size change').toBeCloseTo(h0, 0);
  // At the bottom the last group is current.
  await page.mouse.wheel(0, 30000);
  await page.waitForTimeout(800);
  await expect(bar.locator('a').last()).toHaveAttribute('aria-current', 'true');
  // D-598: 320 px with 200% text: one line, scrolling inside, no page scroll.
  await page.setViewportSize({ width: 320, height: 700 });
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await page.waitForTimeout(300);
  const one = await bar.evaluate((b) => { const tops = new Set([...b.querySelectorAll('a')].map((a) => Math.round(a.getBoundingClientRect().top))); return tops.size; });
  expect(one).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await ctx.close();
});

test('V57-07 (D-601 to D-605, JS1, JS6 to JS8): the Journey group in Settings; the journey page keeps progress only and links to it', async ({ browser }) => {
  test.skip(!existsSync(join(SITE, 'journey')), 'needs the journey');
  const ctx = await ctxOf(browser);
  const page = await ctx.newPage();
  await page.goto('/settings/');
  await hydrated(page);
  const order = await page.evaluate(() => [...document.querySelectorAll('h2.set-group-h')].map((h) => h.id));
  expect(order.indexOf('set-g-journey')).toBe(order.indexOf('set-g-appearance') + 1);
  for (const sel of ['[data-journey-switch]', '[data-set-plan]', '[data-set-place]', '[data-jn-how]']) await expect(page.locator(`[data-set-journey-group] ${sel}, [data-set-journey-how] ${sel}`).first()).toHaveCount(1);
  expect(await page.locator('[data-set-data] [data-journey-switch]').count()).toBe(0);
  // Start the journey, then the journey page.
  await page.locator('[data-journey-switch]').click();
  await expect(page.locator('[data-set-plan]')).toBeEnabled();
  await page.goto('/journey/');
  await hydrated(page);
  for (const sel of ['[data-jn-setplan]', '[data-jn-setplan2]', '[data-jn-changeplan]', '[data-jn-setplace]', '[data-jn-clear]', '[data-jn-how]']) expect(await page.locator(sel).count(), sel).toBe(0);
  const link = page.locator('[data-jn-settings-link]').first();
  await expect(link).toHaveText(AR.jnSettingsLink);
  await link.click();
  await page.waitForURL('**/settings/#set-g-journey');
  await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe('set-g-journey');
  await expect(page.locator('[data-set-jump] a[href="#set-g-journey"]')).toHaveAttribute('aria-current', 'true');
  // JS3, JS4: the plan and place dialogs from Settings; focus returns to the button; the journey page follows.
  await page.locator('[data-set-place]').click();
  await page.locator('[data-jn-place]').fill('10');
  await page.locator('[data-jn-place-save]').click();
  await expect(page.locator('[data-set-jn-status]')).toHaveText(AR.setPlaceDone.replace('{c}', '11'));
  await expect.poll(() => page.evaluate(() => document.activeElement?.hasAttribute('data-set-place'))).toBe(true);
  await page.locator('[data-set-plan]').click();
  await expect(page.locator('dialog[open]')).toHaveCount(1);
  await page.locator('dialog[open] input[data-jn-days]').first().check();
  await page.locator('dialog[open] [data-jn-plan-save]').click();
  await expect(page.locator('[data-set-jn-status]')).toHaveText(AR.planSaved);
  await page.goto('/journey/');
  await hydrated(page);
  await expect(page.locator('[data-jn-state="plan"]')).toBeVisible();
  // JS5 / Clear in Settings (its existing confirm).
  await page.goto('/settings/');
  await hydrated(page);
  await page.locator('[data-set-clear-journey]').click();
  await page.locator('dialog[open] [data-jn-clear-confirm]').click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('rifq.journey'))).toBeNull();
  await ctx.close();
});

test('V57-08 (D-608 B, AU3): the reader player has no reciter list, and links to the Settings choice', async ({ browser }) => {
  test.skip(!existsSync(join(BUILD, 'worker-config.json')) || !JSON.parse(readFileSync(join(BUILD, 'worker-config.json'), 'utf8')).audio, 'needs audio');
  const ctx = await ctxOf(browser);
  const page = await ctx.newPage();
  await page.goto('/2/');
  await hydrated(page);
  await page.locator('[data-reciter-btn]').click();
  expect(await page.locator('[data-audio-player] input[type="radio"], [data-reciters]').count()).toBe(0);
  const a = page.locator('[data-reciter-change]');
  await expect(a).toHaveText(AR.reciterChangeLink);
  await expect(a).toHaveAttribute('href', '/settings/#set-reciter-h');
  await a.click();
  await page.waitForURL('**/settings/#set-reciter-h');
  await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe('set-reciter-h');
  await ctx.close();
});

test('V57-09 (D-635, D-593 SP3): Browse rows at 320 px with 200% text do not overflow; Home card gaps equal the card token', async ({ browser }) => {
  const ctx = await ctxOf(browser, undefined, { w: 320, h: 700 });
  const page = await ctx.newPage();
  await page.goto('/en/');
  await hydrated(page);
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; document.documentElement.classList.add('rifq-big'); });
  await page.waitForTimeout(200);
  const over = await page.locator('.browse-rows a').evaluateAll((as) => as.filter((a) => a.scrollWidth > a.clientWidth + 1).length);
  expect(over).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--gap-card').trim())).toBe('.5rem');
  await ctx.close();
});

test('V57-10 (V56-H1, V56-H2): a paused item shows only play; the chapter bar is one row', async ({ browser }) => {
  test.skip(!existsSync(join(BUILD, 'duas-audio-map.json')), 'needs --duas-audio');
  const ctx = await ctxOf(browser);
  await ctx.route('https://www.hisnmuslim.com/**', async (r) => { const { wav } = await import('./audio-helpers.ts'); const body = wav(60000); await r.fulfill({ status: 200, body, headers: { 'content-type': 'audio/wav', 'access-control-allow-origin': '*' } }); });
  const page = await ctx.newPage();
  await page.goto('/duas/27/');
  await hydrated(page);
  await page.waitForFunction(() => !document.querySelector('[data-du-audio][data-pending]'));
  const b = page.locator('[data-du-audio]').first();
  const icons = () => b.evaluate((x) => [...x.querySelectorAll('svg')].map((s) => getComputedStyle(s).display));
  expect(await icons()).toEqual(['block', 'none']);
  await b.click();
  await expect(b).toHaveAttribute('aria-pressed', 'true');
  expect(await icons()).toEqual(['none', 'block']);
  await page.locator('[data-mini-toggle]').click();
  await expect(b).toHaveAttribute('aria-pressed', 'false');
  expect(await icons()).toEqual(['block', 'none']);
  await page.locator('[data-du-chapter-play="27"]').click();
  await expect(page.locator('[data-mini-player][data-mini-dua="chapter"]')).toBeVisible();
  for (const w of [390, 320]) {
    await page.setViewportSize({ width: w, height: 700 });
    await page.waitForTimeout(200);
    const tops = await page.locator('[data-mini-player][data-mini-dua] > button, [data-mini-player][data-mini-dua] > a').evaluateAll((es) => [...new Set(es.map((e) => Math.round(e.getBoundingClientRect().top / 8)))]);
    expect(tops.length, `${w}px: one row`).toBe(1);
  }
  await ctx.close();
});

// Kit v57.1 (D-678 A, QA FIND-IB): the card keeps room for the longest pool ayah at the reader's text
// size and screen width, so Home does not shift as it loads: 0.1 or less at every text size, at 200%
// text and at 320 px, for the hour's ayah and for the pool's longest ayah (by its stored bytes; the dev
// clock picks its hour), and the ayah always fits in the room kept.
const LONGEST = (() => {
  if (!AH_N) return -1;
  let best = -1, len = -1, k = 0;
  while (existsSync(join(SITE, AH_DIR, `${k}.json`))) { const f = JSON.parse(readFileSync(join(SITE, AH_DIR, `${k}.json`), 'utf8')) as DayFile; f.items.forEach((it, i) => { const n = Buffer.byteLength(it.t); if (n > len) { len = n; best = k * 24 + i; } }); k++; }
  return best;
})();
test('V57-11 (AH16, D-587, D-678 A, D-679 B, D-681 B): Home layout shift with the ayah of the hour is 0.1 or less at every text size, at 200% text and at 320 px wherever the room is not capped; Continue never moves', async ({ browser }) => {
  test.skip(!AH_N, 'needs a build with --ayah-hour');
  test.setTimeout(300_000);
  const out: Record<string, { cls: number; fits: boolean; capped: boolean; contMoved: boolean }> = {};
  const capped: string[] = [];
  const cases: { w: number; size?: number; big?: boolean }[] = [
    ...[1.25, 1.5, 1.75, 2, 2.5].map((size) => ({ w: 390, size })),
    { w: 390, big: true }, { w: 390, big: true, size: 2.5 },
    { w: 320 }, { w: 320, size: 2.5 }, { w: 320, big: true }, { w: 320, big: true, size: 2.5 },
  ];
  const SAVES = () => { try { localStorage.setItem('rifq.saves', JSON.stringify({ v: 1, b: [], l: [2, 255] })); localStorage.setItem('rifq.recent', JSON.stringify({ v: 1, s: [2, 3] })); } catch { /* none */ } };
  for (const c of cases) for (const pick of ['hour', 'longest'] as const) {
    const ctx = await ctxOf(browser, () => {
      const w = window as any; w.__cls = 0; w.__contMoved = false;
      new PerformanceObserver((l) => { for (const e of l.getEntries() as any[]) { if (e.hadRecentInput) continue; w.__cls += e.value; for (const x of e.sources ?? []) if (x.node && (x.node as Element).closest?.('.home-continue')) w.__contMoved = true; } }).observe({ type: 'layout-shift', buffered: true });
    }, { w: c.w, h: 844 });
    await ctx.addInitScript(SAVES);
    if (c.size) await ctx.addInitScript((z) => { try { localStorage.setItem('rifq.settings', JSON.stringify({ size: z })); } catch { /* none */ } }, c.size);
    if (c.big) await ctx.addInitScript(() => { const set = () => { const r = document.documentElement; if (r && r.style.fontSize !== '200%') r.style.fontSize = '200%'; }; set(); new MutationObserver(set).observe(document, { childList: true }); document.addEventListener('DOMContentLoaded', set); });
    let want: { s: number; a: number } | null = null;
    if (pick === 'longest') {
      const h0 = hourIndexOf(new Date()), cur = slotOf(h0, AH_N).idx, d = ((LONGEST - cur) % AH_N + AH_N) % AH_N;
      await ctx.addInitScript((ms) => { try { sessionStorage.setItem('rifq.devShift', String(ms)); } catch { /* none */ } }, d * 3600000);
      const f = JSON.parse(readFileSync(join(SITE, AH_DIR, `${Math.floor(LONGEST / 24)}.json`), 'utf8')) as DayFile;
      want = f.items[LONGEST % 24];
    }
    const page = await ctx.newPage();
    await page.goto('/');
    const card = page.locator('[data-ah-card]');
    await expect(card).toHaveAttribute('data-ah-filled', '1');
    if (want) expect([Number(await card.getAttribute('data-s')), Number(await card.getAttribute('data-a'))]).toEqual([want.s, want.a]);
    await hydrated(page);
    await page.waitForTimeout(800);
    if (c.big) expect(await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize))).toBe(32);
    const r = await page.evaluate(() => {
      const b = document.querySelector('[data-ah-body]') as HTMLElement, q = b.querySelector('[data-ah-q]')!, ref = b.querySelector('.ah-ref')!;
      const min = parseFloat(getComputedStyle(b).minHeight);
      // The room without the cap (D-679 B): the same rules with the cap lifted, read and put back.
      const c = b.closest('[data-ah-card]') as HTMLElement; c.style.setProperty('--ah-cap', '100000px'); const free = parseFloat(getComputedStyle(b).minHeight); c.style.removeProperty('--ah-cap');
      const content = q.getBoundingClientRect().height + ref.getBoundingClientRect().height + parseFloat(getComputedStyle(ref).marginTop);
      const w = window as any;
      return { cls: Math.round(w.__cls * 1000) / 1000, fits: content <= min + 1, capped: free > min + 1, contMoved: !!w.__contMoved };
    });
    const tag = `${c.w}px ${c.big ? '200% ' : ''}${c.size ?? 1.5}rem ${pick}`;
    out[tag] = r;
    expect(r.contMoved, `${tag}: Continue never moves (D-681 B)`).toBe(false);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${tag}: no sideways scroll`).toBe(true);
    // D-679 B: the room is capped at half the space between the header and the tab bar; only there may
    // the card grow (recorded below), elsewhere the ayah fits its room and Home moves 0.1 or less.
    if (r.capped) capped.push(tag);
    else {
      expect(r.fits, `${tag}: the ayah fits the room kept`).toBe(true);
      expect(r.cls, `${tag}: layout shift`).toBeLessThanOrEqual(0.1);
    }
    await ctx.close();
  }
  test.info().annotations.push({ type: 'ayah-hour layout shift', description: JSON.stringify(out) });
  test.info().annotations.push({ type: 'D-679 B exception (room capped, the card may grow)', description: JSON.stringify(capped) });
  console.log(`V57-11 D-679 B capped cases: ${JSON.stringify(capped)}; results: ${JSON.stringify(out)}`);
  // The cap (on the whole room: the ayah and its reference line) is not reached at the default size at
  // 390 and 320 px, nor at sizes 1 to 3 at 390 px; so those keep the 0.1 limit for every hour.
  for (const t of ['390px 1.25rem hour', '390px 1.25rem longest', '390px 1.5rem hour', '390px 1.5rem longest', '390px 1.75rem hour', '390px 1.75rem longest', '320px 1.5rem hour', '320px 1.5rem longest']) expect(capped, t).not.toContain(t);
});

// Kit v57.1 (V57-H2, D-578, D-593): every pair of neighbouring cards (nothing shown between them) is
// the card gap apart, or the section gap where a new section starts; Home (with the ayah of the hour,
// prayer, journey, the duas pair, Saved and Browse), Daily, Saved, Settings and the duas hub, 390 and
// 320 px. A card: a box with a border or its own background and rounded corners (not a control).
test('V57-12 (V57-H2, D-578, D-593): neighbouring cards are the card gap apart, or the section gap where a section starts', async ({ browser }) => {
  test.setTimeout(120_000);
  const seed = () => { try { localStorage.setItem('rifq.prayer', JSON.stringify({ v: 1, p: { k: 'l', lat: 24.71, lon: 46.68, tz: 'Asia/Riyadh' }, m: 'UmmAlQura', h: false, r: true, f: 12 })); localStorage.setItem('rifq.saves', JSON.stringify({ v: 1, b: [[2, 255], [3, 1]], l: [2, 3] })); localStorage.setItem('rifq.recent', JSON.stringify({ v: 1, s: [2, 3] })); } catch { /* none */ } };
  const pages = ['/', '/saved/', '/settings/', ...(existsSync(join(SITE, 'daily')) ? ['/daily/'] : []), ...(VIEW ? ['/duas/'] : [])];
  const bad: string[] = [];
  let pairs = 0;
  for (const w of [390, 320]) {
    const ctx = await ctxOf(browser, seed, { w });
    const page = await ctx.newPage();
    for (const p of pages) {
      await page.goto(p);
      await hydrated(page);
      await page.waitForTimeout(600);
      const r = await page.evaluate(() => {
        const px = (v: string) => { const d = document.createElement('div'); d.style.height = v; document.body.append(d); const h = d.getBoundingClientRect().height; d.remove(); return h; };
        const st = getComputedStyle(document.documentElement);
        const gapCard = px(st.getPropertyValue('--gap-card')), gapSec = px(st.getPropertyValue('--gap-sec'));
        const bodyBg = getComputedStyle(document.body).backgroundColor;
        const isCard = (e: Element) => {
          if (e.matches('input, select, textarea, button, .btn, li.jn-cell, .pw-t, .chips a, .chips li')) return false;
          const s = getComputedStyle(e); if (s.display === 'inline' || s.display === 'contents') return false;
          const r = e.getBoundingClientRect(); if (r.height < 36 || r.width < 60) return false;
          const bg = s.backgroundColor !== 'rgba(0, 0, 0, 0)' && s.backgroundColor !== bodyBg;
          const bd = (['Top', 'Bottom', 'Left', 'Right'] as const).every((k) => parseFloat(s[`border${k}Width`]) >= 1);
          return (bd || bg) && parseFloat(s.borderTopLeftRadius) >= 6;
        };
        const all = [...document.querySelectorAll('main *')].filter((e) => e.checkVisibility() && !e.closest('dialog, .mini, .tabbar, [aria-hidden="true"]') && isCard(e));
        const cards = all.filter((e) => !all.some((o) => o !== e && o.contains(e))).map((e) => ({ e, r: e.getBoundingClientRect() }));
        const texts = [...document.querySelectorAll('main h2, main h3, main p, main a, main li, main button, main input')].filter((t) => t.checkVisibility() && getComputedStyle(t).visibility !== 'hidden');
        const name = (e: Element) => `${e.tagName.toLowerCase()}.${(typeof e.className === 'string' ? e.className : '').split(' ')[0]}<${(e.parentElement?.className || e.parentElement?.tagName || '').toString().split(' ')[0]}`;
        const secOf = (e: Element) => e.closest('.home-sec, .set-sec, .du-hub-sec, .ah-card');
        const out: { a: string; b: string; gap: number; want: number }[] = [];
        for (const a of cards) {
          const b = cards.filter((x) => x.r.top >= a.r.bottom - 1 && x.r.left < a.r.right && x.r.right > a.r.left).sort((x, y) => x.r.top - y.r.top)[0];
          if (!b) continue;
          const between = texts.some((t) => { if (a.e.contains(t) || b.e.contains(t) || t.contains(a.e) || t.contains(b.e)) return false; const q = t.getBoundingClientRect(); return q.height > 4 && q.top >= a.r.bottom - 1 && q.bottom <= b.r.top + 1 && q.left < a.r.right && q.right > a.r.left; });
          if (between) continue;
          out.push({ a: name(a.e), b: name(b.e), gap: Math.round((b.r.top - a.r.bottom) * 10) / 10, want: secOf(a.e) === secOf(b.e) ? gapCard : gapSec });
        }
        return out;
      });
      pairs += r.length;
      for (const x of r) if (Math.abs(x.gap - x.want) > 1) bad.push(`${w}px ${p}: ${x.a} -> ${x.b}: ${x.gap} px, want ${x.want}`);
    }
    await ctx.close();
  }
  // The UX/UI review's rows (v57 review, spacing table; S7 and S14 wait on D-683): the distance from
  // the bottom of A to the top of B, in tokens.
  const rows: [string, string, string, string, string][] = [
    ['S1', '/', '[data-jn-card]', '[data-du-home-pair]', '--gap-card'],
    ['S3', '/', '.site-header', '.home-continue:not(.ph)', '--gutter'],
    ['S5', '/', '.home-continue:not(.ph)', '.home-recent:not(.ph)', '--gap-card'],
    ['S4', '/', '.home-recent:not(.ph)', '[data-ah-card]', '--gap-sec'],
    ['D-681', '/', '[data-ah-card]', '[data-home-today]', '--gap-sec'],
    ['S6', '/saved/', '.saved > .continue', '#saved-h', '--gap-sec'],
    ['S7', '/saved/', '#saved-h', '#saved-h + *', '--gap-head'],
    ['S7b', '/', '#home-today-h', '#home-today-h + *', '--gap-head'],
    ['S14', '/settings/', '#set-g-reading', '#set-g-reading + *', '--gap-head'],
    ['S8', '/duas/', '[data-du-dod]', '.du-filter', '--gap-sec'],
    ['S9', '/duas/', '.du-filter', '#du-duas-h', '--gap-sec'],
    ['S10', '/duas/', '[data-du-quran-link]', '[data-du-tag="dua"] .du-list', '--gap-card'],
    ['S11', '/duas/', '[data-du-tag="dua"] .du-list', '#du-adhkar-h', '--gap-sec'],
    ['S12', '/duas/27/', '.du-items > .du-item:nth-child(1)', '.du-items > .du-item:nth-child(2)', '--gap-card'],
  ];
  const rowBad: string[] = [];
  for (const w of [390, 320]) {
    const ctx = await ctxOf(browser, seed, { w });
    const page = await ctx.newPage();
    for (const [id, p, a, b, tok] of rows) {
      if (p.startsWith('/duas') && !VIEW) continue;
      await page.goto(p);
      await hydrated(page);
      await page.waitForTimeout(400);
      const r = await page.evaluate(([a, b, tok]) => {
        const A = document.querySelector(a), B = document.querySelector(b);
        if (!A || !B) return null;
        const d = document.createElement('div'); d.style.height = `var(${tok})`; document.body.append(d); const want = d.getBoundingClientRect().height; d.remove();
        return { gap: Math.round((B.getBoundingClientRect().top - A.getBoundingClientRect().bottom) * 10) / 10, want };
      }, [a, b, tok]);
      if (!r) { rowBad.push(`${id} ${w}px: ${a} or ${b} not found`); continue; }
      if (Math.abs(r.gap - r.want) > 1) rowBad.push(`${id} ${w}px ${p}: ${r.gap} px, want ${tok} = ${r.want}`);
    }
    await ctx.close();
  }
  test.info().annotations.push({ type: 'card pairs checked', description: String(pairs) });
  expect(pairs).toBeGreaterThan(5);
  expect(bad).toEqual([]);
  expect(rowBad).toEqual([]);
});

// Kit v57.1 (V57-H1, D-682 B): an item playing: the bar is Play (first), the one-line title (the Hisn
// number opens the second line), Close and More; Previous, Next and Go to the item are in the More
// sheet. Every target 44 px; the bar fits the screen at 390 and 320 px.
test('V57-13 (V57-H1, D-682 B): the item mini-player: Play, one-line title, Close, More; steps and go in More; 44 px; fits at 320 px', async ({ browser }) => {
  test.skip(!existsSync(join(BUILD, 'duas-audio-map.json')), 'needs --duas-audio');
  const ctx = await ctxOf(browser);
  await ctx.route('https://www.hisnmuslim.com/**', async (r) => { const { wav } = await import('./audio-helpers.ts'); const body = wav(60000); await r.fulfill({ status: 200, body, headers: { 'content-type': 'audio/wav', 'access-control-allow-origin': '*' } }); });
  const page = await ctx.newPage();
  const map = JSON.parse(readFileSync(join(BUILD, 'duas-audio-map.json'), 'utf8'));
  // The chapter with audio whose title is the longest (the hardest title for the bar).
  const chs = Object.keys(map.order ?? {}).map(Number).filter((c) => (map.order[c] ?? []).length > 1);
  const len = (id: number) => VIEW!.chapters.find((c) => c.id === id)?.titleAr.length ?? 0;
  const ch = chs.sort((a, b) => len(b) - len(a))[0] ?? 27;
  await page.goto(`/duas/${ch}/`);
  await hydrated(page);
  await page.waitForFunction(() => !document.querySelector('[data-du-audio][data-pending]'));
  const first = Number(await page.locator('[data-du-audio]').first().getAttribute('data-du-audio'));
  await page.locator('[data-du-audio]').first().click();
  const mini = page.locator('[data-mini-player][data-mini-dua="item"]');
  await expect(mini).toBeVisible();
  for (const w of [390, 320]) {
    await page.setViewportSize({ width: w, height: 800 });
    await page.waitForTimeout(250);
    const r = await mini.evaluate((m) => {
      const ctl = [...m.querySelectorAll(':scope > button, :scope > a')].filter((e) => (e as HTMLElement).checkVisibility());
      const now = m.querySelector('.mini-now')!; const lh = parseFloat(getComputedStyle(now).lineHeight);
      const sub = m.querySelector('.mini-sub')!;
      return { ids: ctl.map((e) => [...e.attributes].map((a) => a.name).find((n) => n.startsWith('data-mini-')) ?? ''), sizes: ctl.map((e) => { const b = e.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)]; }), lines: Math.round(now.getBoundingClientRect().height / lh), subFirst: sub.firstElementChild?.hasAttribute('data-mini-dua-sub') ?? false, playFirst: m.firstElementChild?.hasAttribute('data-mini-toggle') ?? false, fits: m.scrollWidth <= m.clientWidth + 1 && [...m.children].every((c) => { const b = c.getBoundingClientRect(); return b.width === 0 || (b.left >= -1 && b.right <= innerWidth + 1); }) };
    });
    expect(r.playFirst, `${w}px: Play first`).toBe(true);
    // Kit v57.2 (QA v57.1 FIND-IH): at default text Close is in the bar at 390 and at 320 px (one tap to stop).
    expect(r.ids, `${w}px`).toEqual(['data-mini-toggle', 'data-mini-close', 'data-mini-more']);
    expect(r.lines, `${w}px: title lines`).toBe(1);
    expect(r.subFirst, `${w}px: the number opens the second line`).toBe(true);
    for (const [x, y] of r.sizes) { expect(x, `${w}px target width`).toBeGreaterThanOrEqual(44); expect(y).toBeGreaterThanOrEqual(44); }
    expect(r.fits, `${w}px: the bar fits the screen`).toBe(true);
  }
  await expect(mini.locator('[data-mini-dua-sub]')).toHaveText(AR.hisnNumber.replace('{n}', String(first)));
  await page.locator('[data-mini-more]').click();
  const sheet = page.locator('dialog[data-mini-sheet]');
  for (const sel of ['[data-mini-prev]', '[data-mini-next]', '[data-mini-go]']) await expect(sheet.locator(sel)).toBeVisible();
  for (const b of await sheet.locator('button, a').all()) { const x = await b.boundingBox(); if (x) expect(x.height).toBeGreaterThanOrEqual(44); }
  await ctx.close();
});

// Kit v57.1 (UX F-07, refines QA FIND-IF; D-597): scrolling the whole Settings page on a fresh device
// marks every group in turn, Data included, in Arabic and English, at 390 and 1280 px; and a jump to
// each group from the bar lands its heading 8 px under the bar (F-06).
test('V57-14 (F-06, F-07, D-596, D-597): every Settings group is marked in order while scrolling; jumps land 8 px under the bar', async ({ browser }) => {
  test.setTimeout(120_000);
  for (const lang of ['ar', 'en'] as const) for (const w of [390, 1280]) {
    const ctx = await ctxOf(browser, undefined, { w, h: 844 });
    const page = await ctx.newPage();
    await page.goto(lang === 'ar' ? '/settings/' : '/en/settings/');
    await hydrated(page);
    const bar = page.locator('[data-set-jump]');
    const hrefs = await bar.locator('a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
    const seen: string[] = [];
    for (let i = 0; i < 200; i++) {
      const cur = await bar.locator('a[aria-current="true"]').getAttribute('href');
      if (cur && seen[seen.length - 1] !== cur) seen.push(cur);
      const done = await page.evaluate(() => innerHeight + scrollY >= document.documentElement.scrollHeight - 1);
      if (done && i > 0) break;
      await page.mouse.wheel(0, 60);
      await page.waitForTimeout(40);
    }
    await page.waitForTimeout(300);
    const last = await bar.locator('a[aria-current="true"]').getAttribute('href');
    if (last && seen[seen.length - 1] !== last) seen.push(last);
    expect(seen, `${lang} ${w}px: every group marked in order`).toEqual(hrefs);
    for (const h of hrefs.slice(1)) {
      await page.evaluate(() => scrollTo(0, 0));
      await bar.locator(`a[href="${h}"]`).click();
      await page.waitForTimeout(900);
      const gap = await page.evaluate((id) => { const b = document.querySelector('[data-set-jump]')!.getBoundingClientRect(); const t = document.getElementById(id!.slice(1))!.getBoundingClientRect(); return { gap: t.top - b.bottom, end: innerHeight + scrollY >= document.documentElement.scrollHeight - 2 }; }, h);
      // A group near the end may not reach the line (the page cannot scroll further): then it is only below it.
      if (gap.end) expect(gap.gap, `${lang} ${w}px ${h}`).toBeGreaterThanOrEqual(6);
      else expect(Math.abs(gap.gap - 8), `${lang} ${w}px ${h}: 8 px under the bar`).toBeLessThanOrEqual(2);
    }
    await ctx.close();
  }
});

// Kit v57.2 (V571-H1): Share from the ayah of the hour card makes the image: the card's ayah carries the
// build-time hash of its stored text (data-h), so the source check passes; ar and en, a fresh load and
// after the dev clock moves to the next hour (another day file entry).
test('V57-15 (V571-H1, D-505, FIND-GS): sharing the ayah of the hour reaches a ready image (data-share-check ok, not source)', async ({ browser }) => {
  test.skip(!AH_N, 'needs a build with --ayah-hour');
  test.setTimeout(120_000);
  for (const lang of ['ar', 'en'] as const) for (const shift of [0, 3600000]) {
    const ctx = await ctxOf(browser);
    if (shift) await ctx.addInitScript((ms) => { try { sessionStorage.setItem('rifq.devShift', String(ms)); } catch { /* none */ } }, shift);
    const page = await ctx.newPage();
    await page.goto(lang === 'ar' ? '/' : '/en/');
    await hydrated(page);
    const card = page.locator('[data-ah-card]');
    await expect(card).toHaveAttribute('data-ah-filled', '1');
    const s = Number(await card.getAttribute('data-s')), a = Number(await card.getAttribute('data-a'));
    const h = await card.locator('[data-ah-q] p.ayah').getAttribute('data-h');
    expect(h, 'data-h on the card ayah').toMatch(/^[0-9a-f]{64}$/);
    expect(h).toBe(createHash('sha256').update(sliceOf(s, a)).digest('hex'));
    await page.waitForFunction(() => !document.querySelector('[data-ah-share][data-pending]'));
    await card.locator('[data-ah-share]').click();
    const sheet = page.locator('dialog[data-share-sheet]');
    await expect(sheet).toHaveAttribute('data-share-state', /ready|failed/, { timeout: 30000 });
    await expect(sheet, `${lang} shift ${shift}`).toHaveAttribute('data-share-state', 'ready');
    await expect(sheet).toHaveAttribute('data-share-check', 'ok');
    await expect(sheet).toHaveAttribute('data-share-names', new RegExp(`rifq-${s}-${a}`));
    expect(await csp(page)).toEqual([]);
    await ctx.close();
  }
});
