// Kit v57 in the browser (Chromium): the ayah of the hour (D-579, D-583 to D-589, D-623), the dua of
// the day on the hub (D-590, D-591), the Settings bar (D-581, D-596 to D-598), the Journey group
// (D-601 to D-605), the reader's reciter link (D-608 B), Jumu'ah (D-624), the spacing tokens (D-593),
// the Browse rows (D-635) and the v56 fixes (V56-H1, V56-H2). No Quran text is written here: ayat are
// compared by reference with the approved file's bytes.
import { existsSync, readFileSync } from 'node:fs';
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
  expect(await page.evaluate(() => document.querySelector('main h1')?.nextElementSibling?.hasAttribute('data-ah-card'))).toBe(true);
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

test('V57-02 (AH14, AH15, D-589): the switch turns the card off; the stored value is kept; a failed fetch leaves no card and no room', async ({ browser }) => {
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
  const c2 = await ctxOf(browser);
  await c2.route(`**/${AH_DIR}/**`, (r) => r.fulfill({ status: 404, body: 'no' }));
  const p2 = await c2.newPage();
  await p2.goto('/');
  await expect.poll(() => p2.evaluate(() => document.documentElement.hasAttribute('data-ah'))).toBe(false);
  await expect(p2.locator('[data-ah-card]')).toBeHidden();
  await c2.close();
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

test('V57-04 (D-579, D-590, D-591): the dua of the day is on the hub, clamped to 3 lines with See more in place; not on Home', async ({ browser }) => {
  test.skip(!VIEW?.pool.length, 'needs the duas with a pool');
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
  const tall = await box.evaluate((b) => b.classList.contains('is-clamped'));
  if (tall) {
    await expect(more).toBeVisible();
    await expect(more).toHaveText(AR.duaMore);
    await expect(more).toHaveAttribute('aria-expanded', 'false');
    expect(await more.getAttribute('aria-controls')).toBe(await box.getAttribute('id'));
    const lh = await box.evaluate((b) => parseFloat(getComputedStyle(b.querySelector('p')!).lineHeight));
    expect(Math.round((await box.boundingBox())!.height)).toBeLessThanOrEqual(Math.round(lh * 3) + 1);
    await more.click();
    await expect(more).toHaveAttribute('aria-expanded', 'true');
    await expect(more).toHaveText(AR.duaLess);
    expect(await box.evaluate((b) => b.classList.contains('is-clamped'))).toBe(false);
  } else await expect(more).toBeHidden();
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

test('V57-11 (AH16, D-587): Home layout shift with the ayah of the hour, measured and reported at each text size (asserted at the default size)', async ({ browser }) => {
  test.skip(!AH_N, 'needs a build with --ayah-hour');
  const out: Record<string, number> = {};
  for (const size of [1.5, 1.75, 2, 2.5, 0]) {
    const ctx = await ctxOf(browser, () => { (window as any).__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries() as any[]) if (!e.hadRecentInput) (window as any).__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); });
    if (size) await ctx.addInitScript((z) => { try { localStorage.setItem('rifq.settings', JSON.stringify({ size: z })); } catch { /* none */ } }, size);
    else await ctx.addInitScript(() => { const set = () => { if (document.documentElement) document.documentElement.style.fontSize = '200%'; }; set(); new MutationObserver(set).observe(document, { childList: true }); });
    const page = await ctx.newPage();
    await page.goto('/');
    await expect(page.locator('[data-ah-card]')).toHaveAttribute('data-ah-filled', '1');
    await page.waitForTimeout(800);
    out[size ? `size ${size}rem` : '200% text'] = Math.round(await page.evaluate(() => (window as any).__cls) * 1000) / 1000;
    await ctx.close();
  }
  test.info().annotations.push({ type: 'ayah-hour layout shift', description: JSON.stringify(out) });
  expect(out['size 1.5rem'], 'AH16: at the default size').toBeLessThanOrEqual(0.1);
});
