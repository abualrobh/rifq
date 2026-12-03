// Kit v45 in the browser, against the local Worker: the reader header's surah button and list
// (D-342 A; BA change note RQ-008-009-change-v45-v0.1 AC130 to AC150, P-25 to P-32), the Mushaf page
// fixes (D-287 A, D-288 A, D-291 A), the banner and page note with the approved official record
// (D-339 A, D-336 A), the /dev/ fixes (D-340). No Quran text and no Arabic characters in this file:
// names and queries come from the source named by RIFQ_RECORD, digits from code points.
import type { Page } from '@playwright/test';
import { test, expect, src, surahs, hydrated, ROOT_200, rootFontPx } from './helpers.ts';
import { t, type Lang } from '../../src/core/strings.ts';
import { readRecord } from '../../src/core/source-adapter.ts';
import { AUDIO_HOST } from '../../src/core/audio.ts';
import { audioState, serveAudio, STEP } from './audio-helpers.ts';

test.use({ allowHosts: [AUDIO_HOST] });
const LANGS: Lang[] = ['ar', 'en'];
const home = (l: Lang) => (l === 'ar' ? '/' : '/en/');
const PG = (l: Lang, p: number) => `${home(l)}page/${p}/`;
const n = (s: number) => surahs[s - 1].items.length;
const refsOn = (p: number) => src.list.filter((x) => (x as { page?: number }).page === p).map((x) => `${x.sora}:${x.aya_no}`);
const BOTH_TIPS = () => { try { localStorage.setItem('rifq.tips', '1p'); } catch { /* blocked */ } };
const record = readRecord(process.env.RIFQ_RECORD!).record;
const approved = record.status === 'approved';
const sheet = (page: Page) => page.locator('dialog[data-surah-list]');
const btn = (page: Page) => page.locator('button[data-surah-switch]');
async function openList(page: Page) {
  await expect(btn(page)).toHaveCount(1);
  await btn(page).click();
  await expect(sheet(page)).toHaveJSProperty('open', true);
}
const visibleRows = (page: Page, sel: string) => page.locator(sel).evaluateAll((els) => els.filter((e) => !(e as HTMLElement).hidden).map((e) => Number((e as HTMLElement).dataset.row)));

for (const lang of LANGS) {
  test(`V45-01 (AC130, AC132, AC133, AC149, P-25): the reader header's surah name is one button inside the heading; without JavaScript a link to the index; ${lang}`, async ({ page, browser }) => {
    await page.addInitScript(BOTH_TIPS);
    await page.goto(`${home(lang)}2/`);
    await hydrated(page);
    const b = btn(page);
    await expect(b).toHaveAttribute('aria-haspopup', 'dialog');
    await expect(b).toHaveAttribute('aria-expanded', 'false');
    const name = lang === 'ar' ? surahs[1].ar : surahs[1].en;
    // Kit v53 (D-473 A): the name also carries the meta line (hidden visually below 24rem).
    const meta = (await b.locator('[data-reader-meta]').textContent())!.trim();
    await expect(b).toHaveAttribute('aria-label', t(lang, 'surahSwitchName', { s: 2, name }).replace(`${name}. `, `${name}. ${meta}. `));
    await expect(page.locator('h1 button[data-surah-switch]')).toHaveCount(1);
    await expect(b.locator('[data-reader-meta]')).toHaveCount(1);
    await expect(b.locator('svg.rh-chev')).toHaveAttribute('aria-hidden', 'true');
    const box = (await b.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
    // The visible text starts the accessible name (WCAG 2.5.3).
    const vis = (await b.locator('.rh-sw-name').innerText()).replace(/\s+/g, ' ').trim();
    expect(t(lang, 'surahSwitchName', { s: 2, name }).startsWith(vis)).toBe(true);
    // AC133: no JavaScript: a plain link to the surah index with the same text.
    const ctx = await browser.newContext({ javaScriptEnabled: false });
    const p2 = await ctx.newPage();
    await p2.goto(`http://127.0.0.1:8812${home(lang)}2/`);
    const a = p2.locator('h1 a[data-surah-switch]');
    await expect(a).toHaveAttribute('href', `${home(lang)}surahs/`);
    expect((await a.locator('.rh-sw-name').innerText()).replace(/\s+/g, ' ').trim()).toBe(vis);
    await ctx.close();
  });

  test(`V45-02 (AC134 to AC136, AC141, AC143, P-27, P-28, D-345): the list opens as a modal dialog with 114 rows, the current surah marked and focused; Esc, the close button, the dimmed area and Back close it and focus returns; ${lang}`, async ({ page }) => {
    await page.addInitScript(BOTH_TIPS);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${home(lang)}18/`);
    await hydrated(page);
    const hist = await page.evaluate(() => history.length);
    const y0 = await page.evaluate(() => scrollY);
    await openList(page);
    const d = sheet(page);
    await expect(d).toHaveAttribute('aria-modal', 'true');
    await expect(d.locator('#ss-h')).toHaveText(t(lang, 'surahListTitle'));
    await expect(d.locator('li[data-row]')).toHaveCount(surahs.length);
    await expect(d.locator('ol[data-ss-list]')).toHaveAttribute('aria-label', t(lang, 'indexListLabel', { n: surahs.length }));
    const cur = d.locator('a[aria-current]');
    await expect(cur).toHaveCount(1);
    await expect(cur).toHaveAttribute('data-ss-link', '18');
    await expect(cur).toHaveAttribute('aria-current', 'page');
    await expect(cur.locator('[data-ss-current]')).toHaveText(t(lang, 'surahCurrent'));
    await expect(cur).toBeFocused();
    expect(await cur.evaluate((a) => { const r = a.getBoundingClientRect(), s = document.querySelector('[data-ss-scroll]')!.getBoundingClientRect(); return r.top >= s.top && r.bottom <= s.bottom; })).toBe(true);
    // Each row: number, name (and the Arabic name in English), ayah count, juz (AC134).
    const row = d.locator('a[data-ss-link="2"]');
    await expect(row.locator('[data-sn]')).toHaveText('2.');
    await expect(row.locator('[data-name]')).toHaveText(lang === 'ar' ? surahs[1].ar : surahs[1].en);
    if (lang === 'en') await expect(row.locator('.surah-alt')).toHaveText(surahs[1].ar);
    await expect(row.locator('.surah-juz')).toHaveText(t(lang, 'juzOf', { n: surahs[1].items[0].jozz! }));
    for (const r of await d.locator('li[data-row] a').all().then((x) => x.slice(0, 6))) expect((await r.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    // The page behind counts as having a panel open (AC143), and is inert.
    expect(await page.evaluate(() => document.documentElement.dataset.panel)).toBe('1');
    // Tab stays inside.
    for (let i = 0; i < 5; i++) await page.keyboard.press('Shift+Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('dialog[data-surah-list]'))).toBe(true);
    await page.keyboard.press('Escape');
    await expect(d).toHaveCount(0);
    await expect(btn(page)).toBeFocused();
    await expect(btn(page)).toHaveAttribute('aria-expanded', 'false');
    expect(await page.evaluate(() => document.documentElement.dataset.panel)).toBeUndefined();
    await openList(page);
    await sheet(page).locator('[data-ss-close]').click();
    await expect(sheet(page)).toHaveCount(0);
    await expect(btn(page)).toBeFocused();
    await openList(page);
    await page.mouse.click(195, 12); // the dimmed area above the sheet
    await expect(sheet(page)).toHaveCount(0);
    expect(await page.evaluate(() => scrollY)).toBe(y0);
    // D-345: each way of closing leaves the list's history entry: the entry before it is current.
    expect(await page.evaluate(() => !!(history.state as { rifqSurahList?: number } | null)?.rifqSurahList)).toBe(false);
    // D-345: the phone's Back gesture (browser Back) closes the open list and stays on the page.
    await page.evaluate(() => { (window as unknown as { __keep45: number }).__keep45 = 1; });
    await openList(page);
    await page.goBack();
    await expect(sheet(page)).toHaveCount(0);
    expect(page.url()).toMatch(new RegExp(`${home(lang)}18/$`));
    expect(await page.evaluate(() => (window as unknown as { __keep45?: number }).__keep45)).toBe(1);
    await expect(btn(page)).toBeFocused();
    expect(await page.evaluate(() => history.length)).toBe(hist + 1);
    expect(await page.evaluate(() => scrollY)).toBe(y0);
    // P-32: the filter is empty at each opening.
    await openList(page);
    await expect(sheet(page).locator('[data-ss-filter]')).toHaveValue('');
  });

  test(`V45-03 (AC137, AC138, AC139, AC144): the filter shows exactly the index page's rows for the same text, and nothing is requested while the list is open; ${lang}`, async ({ page, seen }) => {
    await page.addInitScript(BOTH_TIPS);
    const ai = (d: number) => String.fromCodePoint(0x0660 + d);
    const name2 = surahs[1].ar, name3 = surahs[2].ar;
    const qs = ['2', '2:255', ai(1) + ai(8), '999', name2.slice(0, 4), name3.slice(0, 5), 'zz', 'baq', 'al-', 'x'.repeat(101)];
    const want: Record<string, number[]> = {};
    await page.goto(`${home(lang)}surahs/`);
    await hydrated(page);
    for (const q of qs) {
      await page.locator('#sq').fill(q);
      await page.waitForTimeout(150);
      want[q] = await visibleRows(page, '[data-index-list] > li[data-row]');
    }
    await page.goto(`${home(lang)}2/`);
    await hydrated(page);
    await openList(page);
    const before = seen.length;
    const box = sheet(page).locator('[data-ss-filter]');
    await expect(box).toHaveAttribute('placeholder', t(lang, 'surahListPlaceholder'));
    for (const q of qs) {
      await box.fill(q);
      await page.waitForTimeout(150);
      expect(await visibleRows(page, '[data-ss-list] > li[data-row]'), `query ${JSON.stringify(q.slice(0, 12))}`).toEqual(want[q]);
    }
    await box.fill('zz');
    await expect(sheet(page).locator('[data-ss-status]')).toHaveText(lang === 'ar' ? t(lang, 'latinOnly') : t(lang, 'filterNone'));
    await box.fill('');
    await expect(sheet(page).locator('[data-ss-status]')).toHaveText(t(lang, 'filterAll', { n: surahs.length }));
    expect(seen.slice(before), 'AC144: no request while open and typing').toEqual([]);
    expect(await page.evaluate(() => JSON.stringify({ ...localStorage }) + location.href + JSON.stringify(history.state ?? null))).not.toContain('zz');
  });

  test(`V45-04 (AC140, AC131, P-26): a row opens its surah at the start in the stored view: scroll reader, or the Mushaf page of its first ayah; on a Mushaf page the current surah is the page's first ayah's surah; ${lang}`, async ({ page }) => {
    await page.addInitScript(BOTH_TIPS);
    await page.goto(`${home(lang)}2/`);
    await hydrated(page);
    await openList(page);
    await sheet(page).locator('a[data-ss-link="36"]').click();
    await page.waitForURL(new RegExp(`${home(lang)}36/$`));
    await expect(sheet(page)).toHaveCount(0);
    await expect(page.locator('h1 [data-sw-name]')).toHaveText(lang === 'ar' ? surahs[35].ar : surahs[35].en);
    // D-345: Back from the chosen surah goes to the page the list was opened on, with the list closed.
    await page.goBack();
    await page.waitForURL(new RegExp(`${home(lang)}2/$`));
    await expect(sheet(page)).toHaveCount(0);
    await page.goForward();
    await page.waitForURL(new RegExp(`${home(lang)}36/$`));
    // A Mushaf page: the current surah is the surah of the page's first ayah (P-26).
    const p50 = refsOn(50)[0].split(':').map(Number);
    await page.goto(PG(lang, 50));
    await hydrated(page);
    await expect(page.locator('h1[data-mushaf-h]')).toHaveCount(1);
    await expect(page.locator('.rh-meta-sw button[data-surah-switch]')).toHaveAttribute('data-surah-switch', String(p50[0]));
    await openList(page);
    const cur = sheet(page).locator('a[aria-current]');
    await expect(cur).toHaveAttribute('data-ss-link', String(p50[0]));
    await expect(cur).toHaveAttribute('aria-current', 'true');
    // Page view directly opened for this visit only: the stored view (scroll) is used (AC140).
    await sheet(page).locator('a[data-ss-link="18"]').click();
    await page.waitForURL(new RegExp(`${home(lang)}18/$`));
    // With Mushaf pages as the stored view: the page holding the surah's first ayah.
    await page.evaluate(() => localStorage.setItem('rifq.settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('rifq.settings') ?? '{}'), view: 'pages' })));
    await page.goto(PG(lang, 50));
    await hydrated(page);
    await openList(page);
    await sheet(page).locator('a[data-ss-link="18"]').click();
    const first18 = src.list.find((x) => x.sora === 18 && x.aya_no === 1) as { page?: number };
    await page.waitForURL(new RegExp(`${home(lang)}page/${first18.page}/`));
    await expect(page.locator('li#m18-1')).toBeVisible();
    await expect(page.locator('[data-mp-title="18"]')).toBeVisible();
  });

  test(`V45-05 (AC145, AC146): at 200% text and 320 px the header with the button does not scroll sideways and its controls stay 44 px; the list keeps its top area and shows at least two rows; ${lang}`, async ({ page }) => {
    await page.addInitScript(BOTH_TIPS);
    await page.addInitScript(ROOT_200);
    for (const [w, h] of [[390, 844], [320, 640]]) {
      await page.setViewportSize({ width: w, height: h });
      for (const path of [`${home(lang)}2/`, `${home(lang)}26/`, PG(lang, 50)]) {
        await page.goto(path);
        await hydrated(page);
        expect(await rootFontPx(page)).toBe(32);
        const r = await page.evaluate(() => {
          const hd = document.querySelector('.site-header')!.getBoundingClientRect();
          const ctl = [...document.querySelectorAll('.site-header a, .site-header button')].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden').map((e) => e.getBoundingClientRect());
          return { side: document.documentElement.scrollWidth > document.documentElement.clientWidth, out: ctl.filter((b) => b.right > hd.right + 1 || b.left < hd.left - 1).length, small: ctl.filter((b) => b.height < 43.5 || b.width < 43.5).length };
        });
        expect(r, `${w} ${path}`).toEqual({ side: false, out: 0, small: 0 });
      }
      await openList(page);
      const s = await page.evaluate(() => {
        const sc = document.querySelector('[data-ss-scroll]')!.getBoundingClientRect();
        const rows = [...document.querySelectorAll('[data-ss-list] a')].map((a) => a.getBoundingClientRect()).filter((b) => b.top >= sc.top - 1 && b.bottom <= sc.bottom + 1);
        const d = document.querySelector('dialog[data-surah-list]')!;
        return { rows: rows.length, side: d.scrollWidth > d.clientWidth + 1, close: document.querySelector('[data-ss-close]')!.getBoundingClientRect().top >= 0 };
      });
      if (w === 390) expect(s.rows, 'AC146: two full rows at 200% on 390').toBeGreaterThanOrEqual(2);
      expect(s.side).toBe(false);
      expect(s.close).toBe(true);
      await page.keyboard.press('Escape');
    }
  });

  test(`V45-06 (D-291 A, QA v43 FIND-CZ): the Mushaf page switches to its large-text layout where the mini-player is one row (115% on 390, 100% at 320), not on the 40-line rule; ${lang}`, async ({ page, browser }) => {
    for (const [w, h, z, one] of [[390, 844, '100%', false], [390, 844, '115%', true], [390, 844, '130%', true], [320, 640, '100%', true], [390, 844, '200%', true]] as const) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h } });
      await ctx.addInitScript(BOTH_TIPS);
      await ctx.addInitScript((zz) => { const set = () => { const r = document.documentElement; if (r && r.style.fontSize !== zz) r.style.fontSize = zz; }; set(); new MutationObserver(set).observe(document, { childList: true }); }, z);
      const p = await ctx.newPage();
      await p.goto(`http://127.0.0.1:8812${PG(lang, 552)}`);
      await hydrated(p);
      const r = await p.evaluate(() => ({ one: document.documentElement.classList.contains('rifq-one-row'), inner: getComputedStyle(document.querySelector('[data-mushaf-card]')!).overflowY, top: getComputedStyle(document.querySelector('.mp-turn-top')!).display }));
      expect(r, `${w} ${z}`).toEqual(one ? { one: true, inner: 'visible', top: 'flex' } : { one: false, inner: 'auto', top: 'none' });
      // The class follows the mini-player's own rule (MiniPlayer.tsx compactNow).
      expect(await p.evaluate(() => { const root = document.documentElement, rem = parseFloat(getComputedStyle(root).fontSize); return root.clientWidth < 22 * rem || (innerHeight / rem < 40 && matchMedia('(max-width: 51.99rem)').matches); })).toBe(one);
      await ctx.close();
    }
  });

  test(`V45-07 (D-288 A, QA v43 FIND-DA): at 200% on a 390 x 844 phone a full line of page text shows on the first screen; the top turn row and the Play row are one 44 px line each; ${lang}`, async ({ page }) => {
    test.setTimeout(150_000);
    await page.addInitScript(BOTH_TIPS);
    await page.addInitScript(ROOT_200);
    await page.setViewportSize({ width: 390, height: 844 });
    // Kit v55.1 (QA v55 FIND-GW): and the 7 pages where a surah starts at the top with its basmala.
    for (const p of [1, 50, 552, 585, 342, 367, 507, 542, 549, 556, 574]) {
      await page.goto(PG(lang, p));
      await hydrated(page);
      await page.evaluate(() => document.fonts.ready);
      const r = await page.evaluate(() => {
        const card = document.querySelector('[data-mushaf-card]')!;
        const bottom = Math.min(innerHeight, document.querySelector('nav[data-tabbar="bottom"]')!.getBoundingClientRect().top);
        const lines = new Map<number, number>();
        for (const el of card.querySelectorAll('li.ayah-row > .ayah')) for (const rc of el.getClientRects()) { const k = Math.round(rc.top); lines.set(k, Math.max(lines.get(k) ?? 0, rc.bottom)); }
        let full = 0; for (const [top, bot] of lines) if (top >= 0 && bot <= bottom) full++;
        const h = (s: string) => Math.round(document.querySelector(s)!.getBoundingClientRect().height);
        const btns = [...document.querySelectorAll('.mp-turn-top .mp-btn, .mp-audio button')].map((b) => b.getBoundingClientRect().height);
        return { full, top: h('.mp-turn-top'), play: h('.mp-audio'), min: Math.min(...btns), names: [...document.querySelectorAll('.mp-turn-top .mp-btn')].map((b) => b.getAttribute('aria-label') ?? '') };
      });
      expect(r.full, `page ${p}: full lines on the first screen`).toBeGreaterThanOrEqual(1);
      expect(r.top).toBeLessThanOrEqual(46);
      expect(r.play).toBeLessThanOrEqual(46);
      expect(r.min).toBeGreaterThanOrEqual(44);
      for (const nm of r.names) expect(nm.length).toBeGreaterThan(0);
    }
    // FIND-DE 3: the two turn rows have different landmark names.
    await expect(page.locator('nav[data-turn="top"]')).toHaveAttribute('aria-label', t(lang, 'pageNavTopLabel'));
    await expect(page.locator('nav[data-turn="end"]')).toHaveAttribute('aria-label', t(lang, 'pageNavLabel'));
  });

  test(`V45-08 (D-287 A, QA v43 FIND-CY): "Recitation is on page N" is at least 44 px and never under the mini-player, at 100% and 200%; ${lang}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.addInitScript(BOTH_TIPS);
    await serveAudio(page, (s) => n(s) * STEP);
    for (const [w, h, big] of [[390, 844, false], [320, 640, false], [390, 844, true]] as const) {
      await page.setViewportSize({ width: w, height: h });
      if (big) await page.addInitScript(ROOT_200);
      await page.goto(PG(lang, 2));
      await hydrated(page);
      await page.locator('[data-play-surah]').click();
      await expect.poll(async () => { const x = await audioState(page); return !!x && !x.paused && x.ready >= 3; }).toBe(true);
      const lastOn2 = Number(refsOn(2).at(-1)!.split(':')[1]);
      await page.evaluate((ms) => { (document.querySelector('audio[data-audio]') as HTMLAudioElement).currentTime = ms / 1000; }, (lastOn2 - 1) * STEP + 4000);
      await expect(page.locator('[data-mushaf]')).toHaveAttribute('data-mushaf', '3', { timeout: 15_000 });
      await page.locator(big ? 'nav[data-turn="top"] [data-page-prev]' : 'nav[data-turn="end"] [data-page-prev]').click();
      await expect(page.locator('[data-mushaf]')).toHaveAttribute('data-mushaf', '2');
      const link = page.locator('[data-playing-on]');
      await expect(link).toHaveText(t(lang, 'playingOnPage', { p: 3 }));
      // Kit v47.1 (QA v47 FIND-EM): the page turn runs through the router's view transition; the hit
      // test waits until it has finished (during it, the point hits the transition's overlay).
      await page.waitForFunction(() => !document.documentElement.hasAttribute('data-astro-transition') && !(document as unknown as { activeViewTransition?: unknown }).activeViewTransition);
      const r = await link.evaluate((a) => { const b = a.getBoundingClientRect(); const e = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return { h: b.height, w: b.width, on: !!e && (e === a || a.contains(e)), inView: b.top >= 0 && b.bottom <= innerHeight }; });
      expect(r, `${w} ${big ? 200 : 100}%`).toMatchObject({ on: true, inView: true });
      expect(r.h).toBeGreaterThanOrEqual(44);
      await page.locator('[data-mini-player] [data-mini-close], [data-mini-player] [data-mini-toggle]').first().click().catch(() => undefined);
      await page.evaluate(() => (document.querySelector('audio[data-audio]') as HTMLAudioElement).pause());
    }
  });

  test(`V45-09 (D-339 A, D-336 A, FIND-DK): the banner and the footer agree with the record; page notes follow the record; ${lang}`, async ({ page }) => {
    await page.addInitScript(BOTH_TIPS);
    for (const path of [home(lang), `${home(lang)}2/`, PG(lang, 50), '/dev/text-check/']) {
      await page.goto(path);
      await expect(page.locator('[data-dev-banner]')).toHaveCount(0); // kit v54 (D-491 A): no banner on any page
    }
    // Kit v54 (D-476 A): the record's status is on the Settings › Sources sub-page.
    await page.goto(`${home(lang)}settings/sources/`);
    await expect(page.locator('[data-set-sources] [data-source-status]')).toHaveText(record.status);
    await page.goto(PG(lang, 50));
    await expect(page.locator('[data-page-dev]')).toHaveCount(approved ? 0 : 1);
  });
}

test('V45-10 (D-340, QA v44 Q4): the /dev/ pages make no CSP font report outside the font check, and their code lines do not scroll sideways at 390 px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const tool of ['verify-text', 'quote-check', 'tafseer-en-coverage', 'text-check']) {
    await page.goto(`/dev/${tool}/`);
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp), tool).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), tool).toBe(true);
  }
  // The font check page itself still asks for the QF font (its purpose); it is not visited here.
});
