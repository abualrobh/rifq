// Kit v51 (RQ-014 v1.1) in the browser: the duas hub, chapter pages, Quranic page, Save, Share, Play,
// Saved, Settings, Sources, Daily, privacy, the dua of the day and the development check page. Texts
// are compared with the build's private view file (BUILD/duas-view.json), code point for code point,
// and never printed. Two kinds of build: the draft build from the real files (most tests) and the
// made-up fixture build (the Quranic flows: dua of the day, Quranic cards, Play), which each test
// detects and skips otherwise. No Arabic and no Quran text in this file.
import type { Browser, Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect, hydrated, noOverflow, ROOT_200, rootFontPx, BUILD } from './helpers.ts';
import { serveAudio, audioState, STEP } from './audio-helpers.ts';
import { t, type Lang } from '../../src/core/strings.ts';
import { dayIndex } from '../../src/core/duas.ts';
import type { DuasView } from '../../scripts/duas-build.ts';

const VIEW_PATH = join(BUILD, 'duas-view.json');
const view: DuasView | null = existsSync(VIEW_PATH) ? JSON.parse(readFileSync(VIEW_PATH, 'utf8')) : null;
const REAL = !!view && view.draft && view.items.length === 267;
const FIXTURE = !!view && view.items.length === 7;
const LANGS: Lang[] = ['ar', 'en'];
const home = (l: Lang) => (l === 'ar' ? '/' : '/en/');
const TIPS = () => { try { localStorage.setItem('rifq.tips', '1p'); } catch { /* blocked */ } };
const item = (id: number) => view!.items.find((x) => x.id === id)!;
const chapter = (c: number) => view!.chapters.find((x) => x.id === c)!;

async function open(browser: Browser, path: string, o: { lang?: Lang; w?: number; h?: number; dark?: boolean; big?: boolean; js?: boolean; init?: () => void; settings?: object } = {}): Promise<Page> {
  const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:8812', viewport: { width: o.w ?? 390, height: o.h ?? 844 }, locale: o.lang ?? 'ar', javaScriptEnabled: o.js ?? true });
  await ctx.addInitScript(TIPS);
  const st = { ...(o.dark ? { dark: true } : {}), ...(o.settings ?? {}) };
  if (Object.keys(st).length) await ctx.addInitScript((v) => { try { localStorage.setItem('rifq.settings', v); } catch { /* blocked */ } }, JSON.stringify(st));
  if (o.big) await ctx.addInitScript(ROOT_200);
  if (o.init) await ctx.addInitScript(o.init);
  const page = await ctx.newPage();
  await page.goto(path);
  if (o.js !== false) await hydrated(page).catch(() => undefined);
  return page;
}

// ----- the draft build from the real files -----
for (const lang of LANGS) for (const [w, big, dark] of [[390, false, false], [320, false, true], [1280, false, false], [390, true, true]] as const) {
  test(`V51-01 (AC21 to AC23, AC30, AC33, D-452, D-453): the hub: h1, the draft note, chapters 1-132 in id order with counts, the filter, the footer; ${lang} ${w}px${big ? ' 200%' : ''}${dark ? ' dark' : ''}`, async ({ browser }) => {
    test.skip(!REAL, 'needs the draft build from the real files');
    const page = await open(browser, `${home(lang)}duas/`, { lang, w, big, dark });
    if (big) expect(await rootFontPx(page)).toBe(32);
    await expect(page.locator('h1[data-du-h]')).toHaveText(t(lang, 'duasHubTitle'));
    await expect(page.locator('[data-du-dev-note]')).toHaveText(t(lang, 'duasDevNote'));
    await expect(page.locator('[data-du-en-note]')).toHaveCount(lang === 'en' ? 1 : 0);
    // The link to the Quranic page only when Quranic items are shown (kit v54: the reviewed mapping has some).
    await expect(page.locator('[data-du-quran-link]')).toHaveCount(view!.counts.quran > 0 ? 1 : 0);
    const ids = await page.locator('[data-du-list] > li').evaluateAll((ls) => ls.map((l) => Number((l as HTMLElement).dataset.duCh)));
    const want = view!.chapters.filter((c) => c.shown > 0).map((c) => c.id);
    expect(ids).toEqual(want);
    expect(ids).toEqual([...ids].sort((a, b) => a - b));
    // Titles and counts as stored (titles code point for code point).
    for (const c of [1, 27, 47, 84, 85, 100]) {
      const row = page.locator(`[data-du-list] > li[data-du-ch="${c}"]`);
      if (!want.includes(c)) continue;
      expect(await row.locator('.du-ch-title').evaluate((e) => e.textContent)).toBe(lang === 'ar' ? chapter(c).titleAr : chapter(c).titleEn);
      await expect(row.locator('.du-ch-count')).toHaveText(t(lang, 'chapterItemsCount', { n: chapter(c).shown }));
    }
    await expect(page.locator('footer [data-du-footer]')).toContainText(t(lang, 'duasFooterSource'));
    await expect(page.locator('footer [data-du-sources-link]')).toHaveAttribute('href', `${home(lang)}settings/sources/`); // kit v54 (D-476 A)
    await noOverflow(page);
    await page.context().close();
  });
}

for (const lang of LANGS) {
  test(`V51-02 (AC12, P-11): the hub filter finds titles by words, also a title written with presentation forms; ${lang}`, async ({ browser }) => {
    test.skip(!REAL, 'needs the draft build from the real files');
    const page = await open(browser, `${home(lang)}duas/`, { lang });
    // Chapter 47's Arabic title starts with presentation-form letters: typed with base letters
    // (their compatibility form), it is still found. The words come from the page, not this file.
    const t47 = chapter(47).titleAr;
    const pres = (c: string) => { const n = c.codePointAt(0) as number; return (n >= 0xfb50 && n <= 0xfdff) || (n >= 0xfe70 && n <= 0xfeff); };
    const typed = [...t47].map((c) => (pres(c) ? c.normalize('NFKC') : c)).join('').replace(/\p{Mn}/gu, '').split(' ')[0];
    await page.locator('[data-du-filter]').fill(typed);
    await expect(page.locator('[data-du-list] > li[data-du-ch="47"]')).toBeVisible();
    await expect(page.locator('[data-du-filter-count]')).toContainText(/\d/);
    const n = await page.locator('[data-du-list] > li:visible').count();
    expect(n).toBeGreaterThan(0);
    await page.locator('[data-du-filter]').fill('zzzqqq');
    await expect(page.locator('[data-du-filter-none]')).toHaveText(t(lang, 'duasFilterNone'));
    await expect(page.locator('[data-du-list] > li:visible')).toHaveCount(0);
    await page.context().close();
  });
}

const CHAPTERS = [1, 27, 28, 47, 84, 85, 130];
for (const lang of LANGS) {
  test(`V51-03 (AC6, AC18, AC24 to AC27, AC34, D-450, D-455): chapter pages: items in id order as stored, Tajawal, repeat only above 1, hidden count; ${lang}`, async ({ browser }) => {
    test.skip(!REAL, 'needs the draft build from the real files');
    test.setTimeout(120_000);
    const page = await open(browser, `${home(lang)}duas/1/`, { lang });
    for (const c of CHAPTERS) {
      const ch = chapter(c);
      if (!ch.shown) continue;
      await page.goto(`${home(lang)}duas/${c}/`);
      expect(await page.locator('h1[data-du-title]').evaluate((e) => e.textContent)).toBe(lang === 'ar' ? ch.titleAr : ch.titleEn);
      const shown = ch.items.filter((id) => item(id).shown !== 'hidden');
      expect(await page.locator('[data-du-item]').evaluateAll((as) => as.map((a) => Number((a as HTMLElement).dataset.duItem)))).toEqual(shown);
      for (const [i, id] of shown.entries()) {
        const card = page.locator(`[data-du-item="${id}"]`);
        await expect(card).toHaveAttribute('aria-label', t(lang, 'duaItemLabel', { n: i + 1, total: shown.length }));
        await expect(card.locator('.du-num')).toContainText(t(lang, 'hisnNumber', { n: id }));
        // Kit v54: Quranic items (reviewed mapping) and items shown as surahs (D-498, D-502) have no source text block.
        if (item(id).shown !== 'text') { await expect(card.locator('[data-du-text]')).toHaveCount(0); continue; }
        const p = card.locator(`[data-du-text="${id}"]`);
        expect(await p.evaluate((e) => e.textContent), `item ${id}: text as stored`).toBe(item(id).ar);
        await expect(p).toHaveAttribute('lang', 'ar');
        await expect(p).toHaveAttribute('dir', 'rtl');
        expect(await p.evaluate((e) => getComputedStyle(e).fontFamily)).not.toMatch(/Naskh|Scheherazade/);
        await expect(card.locator('[data-du-repeat]')).toHaveCount(item(id).repeat > 1 ? 1 : 0);
        if (item(id).repeat > 1) await expect(card.locator('[data-du-repeat]')).toHaveText(t(lang, 'repeatCount', { n: item(id).repeat }));
      }
      await expect(page.locator('[data-du-hidden]')).toHaveCount(ch.hidden ? 1 : 0);
      if (ch.hidden) await expect(page.locator('[data-du-hidden]')).toHaveText(t(lang, 'itemsHidden', { n: ch.hidden }));
      await expect(page.locator('[data-du-dev-note]')).toHaveText(t(lang, 'duasDevNote'));
    }
    await page.context().close();
  });
}

for (const lang of LANGS) for (const [w, big] of [[320, false], [390, true], [320, true]] as const) {
  test(`V51-04 (AC65, AC64): the largest chapter (27) and the longest shown item at ${w}px${big ? ' 200%' : ''}: no sideways scroll, nothing cut, 44px buttons; ${lang}`, async ({ browser }) => {
    test.skip(!REAL, 'needs the draft build from the real files');
    const longest = view!.items.filter((x) => x.shown === 'text').sort((a, b) => [...b.ar].length - [...a.ar].length)[0];
    for (const c of [27, longest.chapter]) {
      const page = await open(browser, `${home(lang)}duas/${c}/`, { lang, w, big });
      await noOverflow(page);
      const cut = await page.locator('[data-du-item]').evaluateAll((as) => as.filter((a) => a.scrollWidth > a.clientWidth + 1).length);
      expect(cut).toBe(0);
      const sizes = await page.locator('.du-btn').evaluateAll((bs) => bs.slice(0, 6).map((b) => { const r = b.getBoundingClientRect(); return [r.width, r.height]; }));
      for (const [bw, bh] of sizes) { expect(bw).toBeGreaterThanOrEqual(44); expect(bh).toBeGreaterThanOrEqual(44); }
      await page.context().close();
    }
  });
}

// Share: the item text as stored, then the reference and the source lines (AC47 to AC49).
const SHARE_CAPTURE = () => { (window as unknown as { __shared: string[] }).__shared = []; Object.defineProperty(navigator, 'share', { configurable: true, value: async (d: { text: string; url?: string }) => { (window as unknown as { __shared: unknown[] }).__shared.push(d); } }); };
const NO_SHARE_CLIP = () => { (window as unknown as { __clip: string[] }).__clip = []; Object.defineProperty(navigator, 'share', { configurable: true, value: undefined }); Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (s: string) => { (window as unknown as { __clip: string[] }).__clip.push(s); } } }); };
const NOTHING = () => { Object.defineProperty(navigator, 'share', { configurable: true, value: async () => { throw new DOMException('no', 'NotAllowedError'); } }); Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new DOMException('no', 'NotAllowedError'); } } }); };
const CANCEL = () => { (window as unknown as { __clip: string[] }).__clip = []; Object.defineProperty(navigator, 'share', { configurable: true, value: async () => { throw new DOMException('cancelled', 'AbortError'); } }); Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (s: string) => { (window as unknown as { __clip: string[] }).__clip.push(s); } } }); };
for (const lang of LANGS) {
  test(`V51-05 (AC46 to AC50, P-10): Share of a hadith or adhkar item: Web Share with text only, the clipboard, the copy dialog, cancel; ${lang}`, async ({ browser }) => {
    test.skip(!REAL, 'needs the draft build from the real files');
    // An item with edge or double spaces, if shown (the stored spaces are kept in the shared text).
    const it = view!.items.find((x) => x.shown === 'text' && x.flags.includes('double-space')) ?? view!.items.find((x) => x.shown === 'text')!;
    const want = `${it.ar}\n${t(lang, 'shareHisnRef', { n: it.id })}\n${t(lang, 'shareHisnSource')}`;
    let page = await open(browser, `${home(lang)}duas/${it.chapter}/`, { lang, init: SHARE_CAPTURE });
    const btn = page.locator(`[data-du-item="${it.id}"] [data-du-share]`);
    await expect(btn).toHaveAttribute('aria-label', t(lang, 'duaShare', { ref: t(lang, 'hisnNumber', { n: it.id }) }));
    await btn.click();
    await page.locator('dialog[data-share-sheet] [data-share-text]').click(); // kit v55 (SP-3)
    expect(await page.evaluate(() => (window as unknown as { __shared: unknown[] }).__shared)).toEqual([{ text: want }]);
    await page.context().close();
    page = await open(browser, `${home(lang)}duas/${it.chapter}/`, { lang, init: NO_SHARE_CLIP });
    await page.locator(`[data-du-item="${it.id}"] [data-du-share]`).click();
    await page.locator('dialog[data-share-sheet] [data-share-text]').click(); // kit v55 (SP-3): the text share is in the share sheet
    await expect(page.locator('[data-du-status]')).toHaveText(t(lang, 'shareCopied'));
    expect(await page.evaluate(() => (window as unknown as { __clip: string[] }).__clip)).toEqual([want]);
    await page.context().close();
    page = await open(browser, `${home(lang)}duas/${it.chapter}/`, { lang, init: NOTHING });
    await page.locator(`[data-du-item="${it.id}"] [data-du-share]`).click();
    await page.locator('dialog[data-share-sheet] [data-share-text]').click(); // kit v55 (SP-3): the text share is in the share sheet
    const dlg = page.locator('dialog[data-du-copy]');
    await expect(dlg).toHaveJSProperty('open', true);
    await expect(dlg.locator('#du-copy-h')).toHaveText(t(lang, 'shareCopyTitle'));
    expect(await dlg.locator('[data-du-copy-text]').inputValue()).toBe(want);
    await expect(dlg.locator('[data-du-copy-btn]')).toHaveText(t(lang, 'shareCopyBtn'));
    await page.keyboard.press('Escape');
    await expect(dlg).toHaveCount(0);
    await page.context().close();
    page = await open(browser, `${home(lang)}duas/${it.chapter}/`, { lang, init: CANCEL });
    await page.locator(`[data-du-item="${it.id}"] [data-du-share]`).click();
    await page.locator('dialog[data-share-sheet] [data-share-text]').click(); // kit v55 (SP-3): the text share is in the share sheet
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => (window as unknown as { __clip: string[] }).__clip), 'a cancel does nothing more').toEqual([]);
    await expect(page.locator('dialog[data-du-copy]')).toHaveCount(0);
    await page.context().close();
  });
}

for (const lang of LANGS) {
  test(`V51-06 (AC40 to AC45, D-451): Save of a hadith or adhkar item: rifq.duas with ids only, Saved section, Settings count and Clear, Clear all keeps it, other tabs follow; ${lang}`, async ({ browser }) => {
    test.skip(!REAL, 'needs the draft build from the real files');
    const it = view!.items.find((x) => x.shown === 'text')!;
    const page = await open(browser, `${home(lang)}duas/${it.chapter}/`, { lang });
    const other = await page.context().newPage();
    await other.goto(`${home(lang)}duas/${it.chapter}/`);
    await hydrated(other);
    const save = page.locator(`[data-du-item="${it.id}"] [data-du-save]`);
    await expect(save).toHaveAttribute('aria-pressed', 'false');
    await expect(save).toHaveAttribute('aria-label', t(lang, 'hisnSaveOff', { n: t(lang, 'hisnNumber', { n: it.id }) }));
    await save.click();
    await expect(save).toHaveAttribute('aria-pressed', 'true');
    await expect(save).toHaveAttribute('aria-label', t(lang, 'hisnSaveOn', { n: t(lang, 'hisnNumber', { n: it.id }) }));
    expect(await page.evaluate(() => localStorage.getItem('rifq.duas'))).toBe(JSON.stringify({ v: 1, ids: [it.id] }));
    await expect(other.locator(`[data-du-item="${it.id}"] [data-du-save]`), 'AC45: the other tab follows').toHaveAttribute('aria-pressed', 'true');
    // Saved: the section lists it with its chapter and number.
    await page.goto(`${home(lang)}saved/`);
    await hydrated(page);
    await expect(page.locator('#du-saved-h')).toHaveText(t(lang, 'hisnSavedHeading', { n: 1 }));
    await expect(page.locator(`[data-du-saved-item="${it.id}"] a`)).toHaveAttribute('href', `${home(lang)}duas/${it.chapter}/#h${it.id}`);
    // Clear all bookmarks keeps rifq.duas and says so (AC43).
    await page.evaluate(() => localStorage.setItem('rifq.saves', JSON.stringify({ v: 1, b: [[1, 1]], l: null })));
    // Kit v55.2 (D-527 A): Clear all bookmarks is in Settings.
    await page.goto(`${home(lang)}settings/`); await hydrated(page);
    await page.locator('[data-set-clear-all]').click();
    await page.locator('[data-set-clear-all-confirm]').click();
    await expect(page.locator('[data-set-data-status]')).toContainText(t(lang, 'clearedDuasKept'));
    expect(await page.evaluate(() => localStorage.getItem('rifq.duas'))).toBe(JSON.stringify({ v: 1, ids: [it.id] }));
    // Settings: the count, then Clear with its confirm.
    await page.goto(`${home(lang)}settings/`);
    await hydrated(page);
    await expect(page.locator('[data-du-count]')).toHaveText(t(lang, 'hisnSettingsCount', { n: 1 }));
    await page.locator('[data-du-clear]').click();
    const dlg = page.locator('dialog[data-du-clear-dlg]');
    await expect(dlg.locator('#du-clear-h')).toHaveText(t(lang, 'hisnClearTitle'));
    await expect(dlg).toContainText(t(lang, 'hisnClearBody'));
    await dlg.locator('[data-du-clear-confirm]').click();
    await expect(page.locator('[data-du-set-status]')).toHaveText(t(lang, 'hisnCleared'));
    await expect(page.locator('[data-du-count]')).toHaveText(t(lang, 'hisnSettingsCount', { n: 0 }));
    expect(await page.evaluate(() => localStorage.getItem('rifq.duas'))).toBeNull();
    expect(await page.evaluate(() => localStorage.getItem('rifq.saves')), 'bookmarks unchanged').not.toBeNull();
    // An id not in the data: hisnUnavailable with Remove.
    await page.evaluate(() => localStorage.setItem('rifq.duas', JSON.stringify({ v: 1, ids: [99999] })));
    await page.goto(`${home(lang)}saved/`);
    await hydrated(page);
    await expect(page.locator('[data-du-saved-item="99999"] [data-du-unavailable]')).toHaveText(t(lang, 'hisnUnavailable'));
    await page.locator('[data-du-remove="99999"]').click();
    await expect(page.locator('[data-du-saved-none]')).toHaveText(t(lang, 'hisnSavedNone'));
    await page.context().close();
  });
}

for (const lang of LANGS) {
  test(`V51-07 (AC54, AC58, AC59, AC61, D-439, D-099): no Home card with draft data (no layout shift), Daily link card, Sources record, privacy placeholder; ${lang}`, async ({ browser }) => {
    test.skip(!REAL, 'needs the draft build from the real files');
    const page = await open(browser, home(lang), { lang });
    await expect(page.locator('[data-du-dod]')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.hasAttribute('data-dod'))).toBe(false);
    await page.goto(`${home(lang)}daily/`);
    await hydrated(page);
    await expect(page.locator('a[data-du-daily-link]')).toHaveAttribute('href', `${home(lang)}duas/`);
    await expect(page.locator('a[data-du-daily-link]')).toHaveText(t(lang, 'duasHubTitle'));
    await page.goto(`${home(lang)}settings/sources/`); // kit v54 (D-476 A): the Sources sub-page
    const src = page.locator('[data-src-duas]');
    await expect(src.locator('[data-src-duas-item]')).toHaveText(t(lang, 'duasSourceItem', { date: '2026-12-01' }));
    await expect(src.locator('details')).not.toHaveAttribute('open', '');
    for (const f of ['husn_ar.json', 'husn_en.json', 'hisn-api.zip']) await expect(src.locator('dt', { hasText: f })).toHaveCount(1);
    await expect(src.locator('dd code').first()).toHaveText(/^[0-9a-f]{64}$/);
    // No dua of the day switch while there is no pool.
    await page.goto(`${home(lang)}settings/`);
    await expect(page.locator('[data-du-dod-switch]')).toHaveCount(0);
    await page.goto(`${home(lang)}privacy/`);
    await expect(page.locator('[data-pv-item="duas"]')).toHaveAttribute('data-pv-draft', '');
    await expect(page.locator('[data-pv-item="duas"]')).toContainText(t(lang, 'pvDuas'));
    await page.context().close();
  });
}

test('V51-08 (AC14, AC11): /dev/duas-check/ lists every item with class, candidates, source text as stored, the summary and fingerprints', async ({ browser }) => {
  test.skip(!REAL, 'needs the draft build from the real files');
  const page = await open(browser, '/dev/duas-check/', { lang: 'en' });
  await expect(page.locator('[data-du-check]')).toHaveCount(267);
  for (const c of ['Q', 'P', 'M', 'X', 'N']) await expect(page.locator(`details[data-du-class="${c}"] [data-du-check]`)).toHaveCount(view!.counts[c]);
  for (const id of [1, 4, 128, 236, 267]) {
    expect(await page.locator(`[data-du-src="${id}"]`).evaluate((e) => e.textContent), `item ${id}`).toBe(item(id).ar);
  }
  // Kit v51.1 (QA v51 FIND-FK): held items are listed by id only, with no text; the Quran side is
  // RIFQ's Uthmani text only (aya_text with its marks).
  for (const x of view!.items.filter((y) => y.held === 'd157')) {
    await expect(page.locator(`[data-du-check="${x.id}"][data-du-held]`)).toHaveCount(1);
    await expect(page.locator(`[data-du-src="${x.id}"]`)).toHaveCount(0);
  }
  // The first-difference line comes from the program's own classes (a draft mapping); kit v54 builds with the reviewed mapping have none.
  await expect(page.locator('details[data-du-class="X"] [data-du-diff]')).toHaveCount(view!.items.filter((x) => x.cls === 'X' && x.diff).length);
  await expect(page.locator('[data-du-summary]')).toContainText(view!.fingerprints.data);
  await expect(page.locator('[data-du-anomalies]')).toContainText('Equal to the recorded list: yes');
  // Matched words are underlined around whole words; the text itself is unchanged.
  // (Underlines come from the program's runs, which only a draft mapping build carries.)
  if (view!.items.some((x) => x.runs.length)) expect(await page.locator('[data-du-src] u').count()).toBeGreaterThan(0);
  await page.context().close();
});

// ----- the made-up fixture build: the Quranic flows -----
const FX_DATE = new Date('2026-12-03T09:00:00Z');
for (const lang of LANGS) for (const [w, big, dark] of [[390, false, false], [320, false, true], [1280, false, false], [390, true, false]] as const) {
  test(`V51-09 (AC51 to AC57, D-437, D-447 to D-449): the dua of the day: pool[d mod N] before first paint, no layout shift; ${lang} ${w}px${big ? ' 200%' : ''}${dark ? ' dark' : ''}`, async ({ browser }) => {
    test.skip(!FIXTURE, 'needs the duas fixture build');
    const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:8812', viewport: { width: w, height: 844 }, locale: lang, timezoneId: 'Asia/Riyadh' });
    await ctx.addInitScript(TIPS);
    if (big) await ctx.addInitScript(ROOT_200);
    if (dark) await ctx.addInitScript(() => localStorage.setItem('rifq.settings', JSON.stringify({ dark: true })));
    await ctx.addInitScript(() => { (window as unknown as { __cls: number }).__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) (window as unknown as { __cls: number }).__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); });
    const page = await ctx.newPage();
    await page.clock.setFixedTime(FX_DATE);
    await page.goto(home(lang));
    await hydrated(page);
    const i = dayIndex(2026, 12, 3, view!.pool.length);
    expect(await page.evaluate(() => document.documentElement.getAttribute('data-dod'))).toBe(String(i));
    const card = page.locator('[data-du-dod]');
    await expect(card).toBeVisible();
    await expect(card.locator('#du-dod-h')).toHaveText(t(lang, 'duaOfDayTitle'));
    await expect(card.locator('.du-dod-i:visible')).toHaveCount(1);
    await expect(card.locator(`.du-dod-i[data-dod-i="${i}"] [data-du-item="${view!.pool[i]}"]`)).toBeVisible();
    await expect(card.locator('a[data-du-dod-more]')).toHaveAttribute('href', `${home(lang)}duas/`);
    await expect(card.locator('[data-du-footer]')).toHaveCount(0);
    // Order: brand h1, the card, then the continue card or the rest of Home (AC51).
    const order = await page.evaluate(() => { const h = document.querySelector('.home h1')!; return h.nextElementSibling?.matches('style') ? h.nextElementSibling.nextElementSibling?.hasAttribute('data-du-dod') : h.nextElementSibling?.hasAttribute('data-du-dod'); });
    expect(order).toBe(true);
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls), 'CLS with the card').toBeLessThan(0.1);
    await noOverflow(page);
    await ctx.close();
  });
}

test('V51-10 (AC54, AC57): the dua of the day switch in Settings turns the card off on the next load; no JavaScript, no card; storage blocked, the card shows', async ({ browser }) => {
  test.skip(true, 'kit v57: superseded (D-579, D-589, D-591: the switch turns the ayah of the hour; the dua of the day is on the hub); covered by kit-v57.spec.ts');
  test.skip(!FIXTURE, 'needs the duas fixture build');
  let page = await open(browser, '/en/settings/', { lang: 'en' });
  const sw = page.locator('[data-du-dod-switch]');
  await expect(sw).toHaveAttribute('role', 'switch');
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await expect(sw).toContainText(t('en', 'settingAyahHour'));
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('rifq.settings') ?? '{}').dod)).toBe(false);
  await page.goto('/en/');
  await expect(page.locator('[data-du-dod]')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.hasAttribute('data-dod'))).toBe(false);
  // Changing the theme keeps the switch's value (every writer of rifq.settings keeps dod).
  await page.goto('/en/settings/');
  await hydrated(page);
  await page.locator('[data-set-theme="dark"]').check(); // kit v54 (D-475 A)
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('rifq.settings') ?? '{}').theme)).toBe('dark');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('rifq.settings') ?? '{}').dod)).toBe(false);
  await page.context().close();
  page = await open(browser, '/en/', { lang: 'en', js: false });
  await expect(page.locator('[data-du-dod]')).toBeHidden();
  await page.context().close();
  page = await open(browser, '/en/', { lang: 'en', init: () => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }); } });
  await expect(page.locator('[data-du-dod]')).toBeVisible();
  await page.context().close();
});

for (const lang of LANGS) {
  test(`V51-11 (AC17, AC28, AC29, AC39, AC49, D-433): Quranic items: RIFQ's ayat as the reader shows them, the reference link, the Quranic page, bookmark, share text; ${lang}`, async ({ browser }) => {
    test.skip(!FIXTURE, 'needs the duas fixture build');
    const page = await open(browser, `${home(lang)}duas/quran/`, { lang, init: SHARE_CAPTURE });
    const q = view!.items.filter((x) => x.shown === 'quran').map((x) => x.id);
    expect(await page.locator('[data-du-item]').evaluateAll((as) => as.map((a) => Number((a as HTMLElement).dataset.duItem)))).toEqual(q);
    for (const id of q) {
      const it = item(id), r = it.refs[0];
      const card = page.locator(`[data-du-item="${id}"]`);
      await expect(card.locator('[data-du-q]')).toHaveAttribute('lang', 'ar');
      await expect(card.locator('[data-du-q] p.ayah')).toHaveCount(r.b - r.a + 1);
      await expect(card.locator('a[data-du-ref]')).toHaveAttribute('href', `${home(lang)}${r.s}/#a${r.a}`);
      await expect(card.locator('a[data-du-chapter-link]')).toHaveAttribute('href', `${home(lang)}duas/${it.chapter}/#h${id}`);
      expect(await card.locator('[data-du-q] p.ayah').first().evaluate((e) => getComputedStyle(e).fontFamily)).toMatch(/Naskh|Scheherazade/);
    }
    // The same bytes as the reader page shows for that ayah.
    const r0 = item(q[0]).refs[0];
    const here = await page.locator(`[data-du-item="${q[0]}"] p.ayah[data-r="${r0.s}:${r0.a}"]`).evaluate((e) => e.textContent);
    // Share: the ayat, then the reference and the source line.
    await page.locator(`[data-du-item="${q[0]}"] [data-du-share]`).click();
    await page.locator('dialog[data-share-sheet] [data-share-text]').click(); // kit v55 (SP-3): the text share is in the share sheet
    const shared = await page.evaluate(() => (window as unknown as { __shared: { text: string }[] }).__shared);
    expect(shared.length).toBe(1);
    expect(shared[0].text.split('\n')[0]).toBe(here);
    expect(shared[0].text.split('\n')[2]).toMatch(new RegExp(`^${t(lang, 'shareQuranSource', { quranSource: '' }).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
    // Bookmark: the first ayah in rifq.saves, as the reader does (AC39).
    const save = page.locator(`[data-du-item="${q[0]}"] [data-du-save]`);
    await save.click();
    await expect(save).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('rifq.saves') ?? 'null')?.b)).toEqual([[r0.s, r0.a]]);
    await page.goto(`${home(lang)}${r0.s}/`);
    await hydrated(page);
    expect(await page.locator(`p.ayah[data-r="${r0.s}:${r0.a}"]`).evaluate((e) => e.textContent)).toBe(here);
    await page.context().close();
  });
}

test('V51-12 (AC36 to AC38, RQ-014 open question 1): Play on a 2-ayah Quranic item plays a to b with the reader engine from a duas page, shows the mini-player, Pause, and stops after b', async ({ browser }) => {
  test.skip(!FIXTURE, 'needs the duas fixture build');
  test.setTimeout(90_000);
  const two = view!.items.find((x) => x.shown === 'quran' && x.refs[0].b > x.refs[0].a)!;
  const r = two.refs[0];
  const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:8812', viewport: { width: 390, height: 844 }, locale: 'en' });
  await ctx.addInitScript(TIPS);
  const page = await ctx.newPage();
  await serveAudio(page, () => 20 * STEP);
  await page.goto(`/en/duas/${two.chapter}/`);
  await hydrated(page);
  await expect(page.locator('[data-mini-player]'), 'nothing before a tap (AC38)').toHaveCount(0);
  const play = page.locator(`[data-du-item="${two.id}"] [data-du-play]`);
  await play.click();
  await expect.poll(async () => { const x = await audioState(page); return !!x && !x.paused && x.ready >= 3; }, { timeout: 20_000 }).toBe(true);
  await expect(page.locator('[data-mini-player]')).toBeVisible();
  await expect(play).toHaveAttribute('aria-pressed', 'true');
  // Through the end of ayah a it keeps playing (the run goes on to b).
  await page.evaluate((ms) => { (document.querySelector('audio[data-audio]') as HTMLAudioElement).currentTime = ms / 1000; }, (r.a - 1) * STEP + 4800);
  await page.waitForTimeout(1200);
  expect((await audioState(page))!.paused, 'not stopped after ayah a').toBe(false);
  // After ayah b it stops.
  await page.evaluate((ms) => { (document.querySelector('audio[data-audio]') as HTMLAudioElement).currentTime = ms / 1000; }, (r.b - 1) * STEP + 4700);
  await expect.poll(async () => (await audioState(page))!.paused, { timeout: 10_000 }).toBe(true);
  expect((await audioState(page))!.t).toBeLessThan(r.b * STEP);
  await expect(play).toHaveAttribute('aria-pressed', 'false');
  await ctx.close();
});

test('V51-13 (RQ-014 open question 2, AC50, AC62): the served headers leave Web Share and clipboard write at their defaults; a real clipboard write works in Chromium (no stub); the CSP is unchanged', async ({ browser, request }) => {
  test.skip(!REAL && !FIXTURE, 'needs a duas build');
  const pageH = await request.get('/duas/');
  const pp = pageH.headers()['permissions-policy'] ?? '';
  expect(pp).not.toMatch(/web-share|clipboard-write/);
  const csp = pageH.headers()['content-security-policy'] ?? '';
  expect(csp).toMatch(/default-src 'none'|default-src 'self'/);
  // Record (for the hand-back) what this build sends on a page and on a Worker answer.
  const api = await request.get('/api/does-not-exist');
  test.info().annotations.push({ type: 'permissions-policy', description: `page: ${pp} | worker: ${api.headers()['permissions-policy'] ?? '(none)'}` });
  const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:8812', viewport: { width: 390, height: 844 }, locale: 'en', permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.addInitScript(TIPS);
  const page = await ctx.newPage();
  const it = view!.items.find((x) => x.shown === 'text')!;
  await page.goto(`/en/duas/${it.chapter}/`);
  await hydrated(page);
  const hasShare = await page.evaluate(() => typeof (navigator as Navigator & { share?: unknown }).share === 'function');
  test.info().annotations.push({ type: 'navigator.share in this Chromium', description: String(hasShare) });
  if (!hasShare) {
    await page.locator(`[data-du-item="${it.id}"] [data-du-share]`).click();
    await page.locator('dialog[data-share-sheet] [data-share-text]').click(); // kit v55 (SP-3): the text share is in the share sheet
    await expect(page.locator('[data-du-status]')).toHaveText(t('en', 'shareCopied'));
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${it.ar}\n${t('en', 'shareHisnRef', { n: it.id })}\n${t('en', 'shareHisnSource')}`);
  }
  await ctx.close();
});

// Kit v51.1 (V50-H1): at normal text the prayer widget is the grid in every load path, also when the
// screen reports a short height at load (iPhone Safari during a pull-to-refresh), after a reload, a
// back/forward cache restore (pageshow) and a rotation; the list stays for narrow screens and large text.
const PRAYER_V = JSON.stringify({ v: 1, p: { k: 'l', lat: 24.71, lon: 46.68, tz: 'Asia/Riyadh' }, m: 'UmmAlQura', h: false, r: true, f: 12 });
for (const lang of LANGS) {
  test(`V51-14 (V50-H1, D-418 A): the widget is the grid at normal text on a short-height load, reload, pageshow and rotation; ${lang}`, async ({ browser }) => {
    // Any build with prayer times (also a v50 build, to show the old behaviour): skipped without the widget.
    const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:8812', viewport: { width: 390, height: 560 }, locale: lang, timezoneId: 'Asia/Riyadh' });
    await ctx.addInitScript(TIPS);
    await ctx.addInitScript((v) => { try { localStorage.setItem('rifq.prayer', v); } catch { /* blocked */ } }, PRAYER_V);
    const page = await ctx.newPage();
    const cls = () => page.evaluate(() => ({ list: document.documentElement.classList.contains('rifq-pw-list'), tall: document.documentElement.classList.contains('rifq-tall-text') }));
    const cols = () => page.locator('[data-pr-widget] li[data-pr-tile]').evaluateAll((ls) => new Set(ls.map((l) => Math.round(l.getBoundingClientRect().left))).size);
    // A short screen at load (560 / 16 = 35 lines: the height-based large-text class comes on).
    await page.goto(home(lang));
    await hydrated(page);
    if (!(await page.locator('[data-pr-widget]').count())) { await ctx.close(); test.skip(true, 'no prayer widget in this build'); }
    await expect(page.locator('[data-pr-widget] li[data-pr-tile]')).toHaveCount(6);
    expect((await cls()).tall, 'the height-based class is on (as on the iPhone)').toBe(true);
    expect((await cls()).list, 'but the widget is the grid').toBe(false);
    expect(await cols()).toBe(3);
    // Reload, then the full height.
    await page.reload(); await hydrated(page);
    expect((await cls()).list).toBe(false);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(cls).toEqual({ list: false, tall: false });
    // A back/forward cache restore runs no script: the classes are measured again on pageshow.
    await page.evaluate(() => { document.documentElement.classList.add('rifq-pw-list', 'rifq-tall-text'); window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); });
    expect(await cls()).toEqual({ list: false, tall: false });
    // Rotation: landscape (one row of six from 52rem), then portrait again.
    await page.setViewportSize({ width: 844, height: 390 });
    await expect.poll(cols).toBe(6);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(cols).toBe(3);
    // D-418 A still holds: under 20rem, and at large text.
    await page.setViewportSize({ width: 300, height: 844 });
    await expect.poll(async () => (await cls()).list).toBe(true);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; window.dispatchEvent(new Event('resize')); });
    await expect.poll(async () => (await cls()).list).toBe(true);
    await ctx.close();
  });
}
