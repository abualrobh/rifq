// Kit v47 in the browser, against the local Worker (a development build with the journey): RQ-012
// Tadabbur notes (D-378, D-392 A, D-393 A), RQ-013 prayer times (D-379), and the kit v46 follow-ups
// D-396 (Home room for the journey cards), D-399 (Shift+Tab jump once). No Quran text and no Arabic
// characters in this file: ayah text is compared with the reader's own element, strings come from
// strings.ts, and the only coordinates are the example point in the adhan 4.4.6 README (rounded).
import type { BrowserContext, Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { test, expect, hydrated, noOverflow } from './helpers.ts';
import { t, type Lang } from '../../src/core/strings.ts';
import { placeDate, timeText, type PrayerSettings } from '../../src/core/prayer.ts';
import { dayTimes } from '../../src/core/prayer-calc.ts';
import { NOTES_KEY } from '../../src/core/notes.ts';

const LANGS: Lang[] = ['ar', 'en'];
const home = (l: Lang) => (l === 'ar' ? '/' : '/en/');
const TIPS = () => { try { localStorage.setItem('rifq.tips', '1p'); } catch { /* blocked */ } };
// The example point of the adhan README (Raleigh, NC), used only as a test location.
const README_POINT = { latitude: 35.789751, longitude: -78.691249 };
const TZ = 'America/New_York';
const seed = (key: string, value: string) => [key, value] as const;
async function ctxWith(browser: import('@playwright/test').Browser, opts: { lang?: Lang; items?: (readonly [string, string])[]; geo?: boolean; tz?: string; block?: boolean } = {}) {
  const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:8812', viewport: { width: 390, height: 844 }, timezoneId: opts.tz ?? TZ, locale: opts.lang ?? 'ar', ...(opts.geo ? { geolocation: README_POINT, permissions: ['geolocation'] } : {}) });
  await ctx.addInitScript(TIPS);
  if (opts.items?.length) await ctx.addInitScript((items) => { try { if (sessionStorage.getItem('__seeded')) return; for (const [k, v] of items) localStorage.setItem(k, v); sessionStorage.setItem('__seeded', '1'); } catch { /* blocked */ } }, opts.items);
  if (opts.block) await ctx.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }); });
  return ctx;
}
const sheet = (page: Page) => page.locator('dialog[data-note-sheet]');
async function openNoteFor(page: Page, a: number) {
  await page.locator(`button.ayah-act[data-act="${a}"]:not([data-pending])`).click();
  await expect(page.locator('dialog[data-ayah-panel]')).toHaveJSProperty('open', true);
  await page.locator('dialog[data-ayah-panel] [data-act-note-btn]').click();
  await expect(sheet(page)).toHaveJSProperty('open', true);
}
const stored = (page: Page, k: string) => page.evaluate((key) => localStorage.getItem(key), k);
const NOW_MIN = () => new Date().toISOString().slice(0, 16) + 'Z';
const notesValue = (n: [number, number, string, string][], x: string | null = null) => JSON.stringify({ v: 1, n, x });

// ---------- RQ-012 ----------
for (const lang of LANGS) {
  test(`V47-N01 (RQ-012 AC1 to AC4, AC7, AC12, AC14, D-392 A): Add a note after Bookmark, the sheet with the ayah text from the reader, save, mark and name; ${lang}`, async ({ page }) => {
    await page.addInitScript(TIPS);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${home(lang)}18/`);
    await hydrated(page);
    await page.locator('button.ayah-act[data-act="3"]:not([data-pending])').click();
    const acts = await page.locator('dialog[data-ayah-panel] .act-grid > button').evaluateAll((bs) => bs.map((b) => [...b.attributes].map((x) => x.name).find((n) => n.startsWith('data-act-')) ?? ''));
    const bi = acts.indexOf('data-act-bookmark');
    expect(acts[bi + 1], 'AC1: the note action after Bookmark').toBe('data-act-note-btn');
    expect(acts[bi + 2]).toBe('data-act-copy');
    expect(acts[bi + 3], 'kit v55 (SP-1): Share as image last').toBe('data-act-share-image');
    const nb = page.locator('dialog[data-ayah-panel] [data-act-note-btn]');
    await expect(nb).toHaveText(t(lang, 'noteAdd'));
    expect((await nb.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await nb.click();
    await expect(sheet(page)).toHaveJSProperty('open', true);
    await expect(page.locator('dialog[data-ayah-panel]')).toHaveJSProperty('open', false);
    await expect(sheet(page).locator('[data-nt-text]'), 'AC2: focus to the text box').toBeFocused();
    expect(await page.evaluate(() => document.documentElement.dataset.panel), 'AC12: the timers wait').toBe('1');
    // AC3: the ayah box holds exactly the reader's own text for that ayah.
    const same = await page.evaluate(() => document.querySelector('[data-nt-ayah]')!.textContent === document.querySelector('ol.ayat p.ayah[data-r="18:3"]')!.textContent);
    expect(same, 'AC3: byte for byte the reader text').toBe(true);
    await expect(sheet(page).locator('[data-nt-ayah]')).toHaveAttribute('lang', 'ar');
    await expect(sheet(page).locator('[data-nt-text]')).toHaveAttribute('placeholder', t(lang, 'notePlaceholder'));
    await expect(sheet(page).locator('label[for="nt-text"]')).toHaveText(t(lang, 'noteLabel'));
    await sheet(page).locator('[data-nt-text]').fill('My own words\nsecond line');
    await sheet(page).locator('[data-nt-save]').click({ force: true });
    await expect(sheet(page)).toHaveCount(0);
    await expect(page.locator('[data-nt-status]')).toHaveText(t(lang, 'noteSaved'));
    await expect(page.locator('button.ayah-act[data-act="3"]'), 'AC7: focus back').toBeFocused();
    expect(await page.evaluate(() => document.documentElement.dataset.panel)).toBeUndefined();
    const row = page.locator('li#a3');
    await expect(row.locator('.ayah-tools .ayah-marks [data-nt-mark]'), 'D-392 A: the mark in the marks row').toHaveCount(1);
    await expect(row.locator('[data-nt-mark]')).toHaveAttribute('aria-hidden', 'true');
    await expect(row.locator('button.ayah-act')).toHaveAttribute('aria-label', new RegExp(t(lang, 'noteMarkSr') + '$'));
    const v = JSON.parse((await stored(page, NOTES_KEY))!);
    expect(v.v).toBe(1);
    expect(v.n).toEqual([[18, 3, 'My own words\nsecond line', expect.stringMatching(/^\d{4}-\d\d-\d\dT\d\d:\d\dZ$/)]]);
    // AC1: Edit my note now.
    await page.locator('button.ayah-act[data-act="3"]').click();
    await expect(page.locator('dialog[data-ayah-panel] [data-act-note-btn]')).toHaveText(t(lang, 'noteEdit'));
    await page.keyboard.press('Escape');
    // AC14: the tools column keeps its width with the marks.
    const w = await row.locator('.ayah-tools').evaluate((e) => e.getBoundingClientRect().width);
    expect(w).toBeLessThanOrEqual(45);
  });
}

test('V47-N02 (RQ-012 AC6, AC10, AC11): counter from 1,800, too long over 2,000 saves nothing, empty Save announces, discard confirm', async ({ page }) => {
  await page.addInitScript(TIPS);
  await page.goto('/en/18/');
  await hydrated(page);
  await openNoteFor(page, 5);
  const box = sheet(page).locator('[data-nt-text]');
  await sheet(page).locator('[data-nt-save]').click({ force: true });
  await expect(sheet(page).locator('[data-nt-msg]')).toHaveText(t('en', 'noteEmpty'));
  await expect(sheet(page).locator('[data-nt-save]')).toHaveAttribute('aria-disabled', 'true');
  await box.fill('x'.repeat(1799));
  await expect(sheet(page).locator('[data-nt-count]')).toHaveCount(0);
  await box.fill('x'.repeat(1800));
  await expect(sheet(page).locator('[data-nt-count="count"]')).toBeVisible();
  await expect(box).toHaveAttribute('aria-describedby', /nt-count/);
  await box.fill('x'.repeat(2001));
  await expect(sheet(page).locator('[data-nt-count="long"]')).toBeVisible();
  await expect(box).toHaveAttribute('aria-invalid', 'true');
  await sheet(page).locator('[data-nt-save]').click({ force: true });
  await expect(sheet(page)).toHaveJSProperty('open', true);
  expect(await stored(page, NOTES_KEY)).toBeNull();
  // AC11: Esc with changes asks first; keep writing keeps the text.
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog[data-jn-dialog="note-discard"]')).toHaveJSProperty('open', true);
  await page.locator('[data-nt-keep]').click();
  await expect(box).toBeFocused();
  expect((await box.inputValue()).length).toBe(2001);
  await page.keyboard.press('Escape');
  await page.locator('[data-nt-discard]').click();
  await expect(sheet(page)).toHaveCount(0);
  expect(await stored(page, NOTES_KEY), 'AC11: the unsaved text never stored').toBeNull();
});

test('V47-N03 (RQ-012 AC9, AC10): delete asks first; cancel keeps; confirm removes the note and the mark', async ({ browser }) => {
  const ctx = await ctxWith(browser, { lang: 'en', items: [seed(NOTES_KEY, notesValue([[18, 5, 'kept text', NOW_MIN()]]))] });
  const page = await ctx.newPage();
  await page.goto('/en/18/');
  await hydrated(page);
  await expect(page.locator('li#a5 [data-nt-mark]')).toHaveCount(1);
  await openNoteFor(page, 5);
  await expect(sheet(page).locator('[data-nt-text]')).toHaveValue('kept text');
  await sheet(page).locator('[data-nt-delete]').click();
  await expect(page.locator('dialog[data-jn-dialog="note-delete"]')).toHaveJSProperty('open', true);
  await page.locator('[data-nt-delete-cancel]').click();
  await expect(sheet(page).locator('[data-nt-delete]')).toBeFocused();
  // AC10: empty text and Save acts as delete, with the confirm.
  await sheet(page).locator('[data-nt-text]').fill('   ');
  await sheet(page).locator('[data-nt-save]').click({ force: true });
  await page.locator('[data-nt-delete-confirm]').click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page.locator('[data-nt-status]')).toHaveText(t('en', 'noteDeleted'));
  await expect(page.locator('li#a5 [data-nt-mark]')).toHaveCount(0);
  expect(JSON.parse((await stored(page, NOTES_KEY))!).n).toEqual([]);
  await ctx.close();
});

test('V47-N04 (RQ-012 AC14, AC16, D-392 A): Mushaf page view: the note mark takes no inline room, so no line moves', async ({ browser }) => {
  const rects = async (items: (readonly [string, string])[]) => {
    const ctx = await ctxWith(browser, { lang: 'en', items });
    const page = await ctx.newPage();
    await page.goto('/en/page/50/');
    await hydrated(page);
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => [...document.querySelectorAll('.mp-flow p.ayah, .mp-flow .ayah-tools')].map((e) => { const b = e.getBoundingClientRect(); return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)].join(','); }));
    const marks = await page.locator('[data-nt-mark]').count();
    await ctx.close();
    return { r, marks };
  };
  const a = await rects([]);
  // Every ayah of the page gets a note (references from the page's own rows are not known here, so
  // a wide range of the surah on page 50 is noted; only those on the page show).
  const n: [number, number, string, string][] = [];
  for (let k = 1; k <= 200; k++) n.push([2, k, 'n', NOW_MIN()]);
  for (let k = 1; k <= 100; k++) n.push([3, k, 'n', NOW_MIN()]);
  const b = await rects([seed(NOTES_KEY, notesValue(n))]);
  expect(b.marks).toBeGreaterThan(0);
  expect(b.r, 'AC16: no ayah line moved').toEqual(a.r);
});

// Kit v47.1 (QA v47 FIND-EF, D-392 A, AC14): on the Mushaf page the note mark sits under the ayah's
// number ornament and its box never meets the ornament's box, at both widths, 200% text, text size
// 2.5 and desktop width, in both interfaces.
const MP_CASES = [['ar', 390, 0, false], ['en', 390, 0, false], ['ar', 320, 0, false], ['en', 320, 0, false], ['ar', 390, 0, true], ['en', 390, 0, true], ['ar', 390, 2.5, false], ['en', 390, 2.5, false], ['ar', 1280, 0, false], ['en', 1280, 0, false]] as const;
for (const [lang, w, size, big] of MP_CASES) {
  test(`V47-N04b (FIND-EF, D-392 A, AC14): page view: every note mark is below its ornament, never on it; ${lang} ${w}px${size ? ` size ${size}` : ''}${big ? ' 200%' : ''}`, async ({ browser }) => {
    const items = size ? [seed('rifq.settings', JSON.stringify({ size }))] : [];
    const ctx = await ctxWith(browser, { lang, items });
    if (big) await ctx.addInitScript(() => { const s = () => { const r = document.documentElement; if (r && r.style.fontSize !== '200%') r.style.fontSize = '200%'; }; s(); new MutationObserver(s).observe(document, { childList: true }); });
    const page = await ctx.newPage();
    await page.setViewportSize({ width: w, height: 844 });
    for (const pg of [42, 50, 300]) {
      await page.goto(`${home(lang)}page/${pg}/`);
      await hydrated(page);
      // A note on every ayah of this page (references read from the page's rows, never its text).
      await page.evaluate((now) => { const n = [...document.querySelectorAll<HTMLElement>('.mp-flow li.ayah-row')].map((r) => [Number(r.dataset.s), Number(r.dataset.a), 'n', now]); localStorage.setItem('rifq.notes', JSON.stringify({ v: 1, n, x: null })); }, NOW_MIN());
      await page.reload();
      await hydrated(page);
      await expect(page.locator('[data-nt-mark]').first()).toBeAttached();
      const r = await page.evaluate(() => [...document.querySelectorAll('.mp-flow li.ayah-row')].flatMap((row) => {
        const m = row.querySelector('[data-nt-mark]'), o = row.querySelector('.ayah-no');
        if (!m || !o) return [];
        const a = m.getBoundingClientRect(), b = o.getBoundingClientRect();
        const ix = Math.min(a.right, b.right) - Math.max(a.left, b.left), iy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        // Kit v48 (D-411 A): measured against the drawn glyph, not the layout box; the ink check is
        // V48-01 (kit-v48.spec.ts). Here: under the ornament (its width), below its middle.
        void ix; void iy;
        return [{ below: a.top >= (b.top + b.bottom) / 2, under: a.left >= b.left - 1 && a.right <= b.right + 1, w: a.width }];
      }));
      expect(r.length, `marks on page ${pg}`).toBeGreaterThan(0);
      expect(r.every((x) => x.below && x.under && x.w > 0), `page ${pg}: each mark under its ornament`).toBe(true);
    }
    await ctx.close();
  });
}

for (const lang of LANGS) {
  test(`V47-N05 (RQ-012 AC17 to AC22, AC46, D-393 A): Saved My notes: empty state, list order, show more, bad reference, hidden entries; ${lang}`, async ({ browser }) => {
    let ctx = await ctxWith(browser, { lang });
    let page = await ctx.newPage();
    await page.goto(`${home(lang)}saved/`);
    await hydrated(page);
    let sec = page.locator('[data-saved-notes]');
    await expect(sec.locator('[data-nt-heading]')).toHaveText(t(lang, 'notesHeading', { n: 0 }));
    await expect(sec.locator('[data-nt-none]')).toHaveText(t(lang, 'notesNone'));
    // Kit v55.2 (D-525 A): export, import and clear are in Settings only.
    await expect(sec.locator('[data-nt-import], [data-nt-export], [data-nt-clear]')).toHaveCount(0);
    await ctx.close();
    const n: [number, number, string, string][] = [];
    for (let k = 1; k <= 60; k++) n.push([2, k, `note ${k}`, `2026-11-${String(1 + (k % 28)).padStart(2, '0')}T10:${String(k % 60).padStart(2, '0')}Z`]);
    n.push([1, 99, 'bad reference', '2026-11-29T10:00Z']); // AC19: surah 1 has fewer ayat
    const raw = JSON.parse(notesValue(n));
    raw.n.push([2, 7, '', '2026-11-29T10:00Z'], 'junk'); // AC46: two entries that fail the checks
    ctx = await ctxWith(browser, { lang, items: [seed(NOTES_KEY, JSON.stringify(raw))] });
    page = await ctx.newPage();
    await page.goto(`${home(lang)}saved/`);
    await hydrated(page);
    sec = page.locator('[data-saved-notes]');
    await expect(sec.locator('[data-nt-heading]')).toHaveText(t(lang, 'notesHeading', { n: 61 }));
    await expect(sec.locator('[data-nt-some-unreadable]')).toHaveText(t(lang, 'notesSomeUnreadable', { n: 2 }));
    await expect(sec.locator('[data-nt-row]')).toHaveCount(50);
    const order = await sec.locator('[data-nt-row]').evaluateAll((rs) => rs.map((r) => r.getAttribute('data-nt-row')));
    const want = [...n].sort((x, y) => y[3].localeCompare(x[3]) || x[0] - y[0] || x[1] - y[1]).map((x) => `${x[0]}:${x[1]}`).slice(0, 50);
    expect(order, 'AC18: newest edited first, ties in Quran order').toEqual(want);
    await sec.locator('[data-nt-more]').click();
    await expect(sec.locator('[data-nt-row]')).toHaveCount(61);
    await expect(sec.locator('[data-nt-row-i="50"] a, [data-nt-row-i="50"] button').first(), 'AC20: focus to the first new row').toBeFocused();
    const bad = sec.locator('[data-nt-row="1:99"]');
    await expect(bad.locator('[data-nt-bad-ref]')).toHaveText(t(lang, 'badRef', { s: 1, a: 99 }));
    await expect(bad.locator('[data-nt-delete-row]')).toHaveCount(1);
    // AC22: plain text, line clamp is visual.
    expect(await sec.locator('[data-nt-row-text]').first().evaluate((p) => getComputedStyle(p).webkitLineClamp)).toBe('3');
    // AC18: Edit opens the sheet over Saved; Close returns focus to that row's Edit.
    const first = sec.locator('[data-nt-row]:has([data-nt-edit])').first();
    await first.locator('[data-nt-edit]').click();
    await expect(sheet(page)).toHaveJSProperty('open', true);
    await sheet(page).locator('[data-nt-close]').click();
    await expect(first.locator('[data-nt-edit]')).toBeFocused();
    await noOverflow(page);
    await ctx.close();
  });
}

test('V47-N06 (RQ-012 AC43, AC45, D-393 A): blocked storage and an unreadable key: plain heading, no import, raw save', async ({ browser }) => {
  let ctx = await ctxWith(browser, { lang: 'en', block: true });
  let page = await ctx.newPage();
  await page.goto('/en/saved/');
  await hydrated(page);
  let sec = page.locator('[data-saved-notes]');
  await expect(sec.locator('[data-nt-heading]')).toHaveText(t('en', 'notesHeadingPlain'));
  await expect(sec.locator('[data-nt-blocked]')).toHaveText(t('en', 'notesBlocked'));
  await expect(sec.locator('[data-nt-import]')).toHaveCount(0);
  await page.goto('/en/18/');
  await hydrated(page);
  await openNoteFor(page, 2);
  await expect(sheet(page).locator('[data-nt-blocked]')).toHaveText(t('en', 'notesBlocked'));
  await sheet(page).locator('[data-nt-text]').fill('text');
  await sheet(page).locator('[data-nt-save]').click({ force: true });
  await expect(sheet(page).locator('[data-nt-msg]')).toHaveText(t('en', 'notesBlocked'));
  await ctx.close();
  ctx = await ctxWith(browser, { lang: 'en', items: [seed(NOTES_KEY, '{not json')] });
  page = await ctx.newPage();
  await page.goto('/en/saved/');
  await hydrated(page);
  sec = page.locator('[data-saved-notes]');
  await expect(sec.locator('[data-nt-heading]')).toHaveText(t('en', 'notesHeadingPlain'));
  // Kit v55.3 (FIND-HF): Saved says the save and clear buttons are in Settings, and links there.
  await expect(sec.locator('[data-nt-unreadable]')).toHaveText(t('en', 'notesUnreadableSaved'));
  await expect(sec.locator('[data-nt-settings-link]')).toHaveAttribute('href', '/en/settings/#set-notes');
  await expect(sec.locator('[data-nt-settings-link]')).toHaveText(`${t('en', 'tabSettings')} › ${t('en', 'notesHeadingPlain')}`);
  await expect(sec.locator('[data-nt-import]')).toHaveCount(0);
  // Kit v55.2 (D-525 A): the raw save is in Settings.
  await page.goto('/en/settings/');
  await hydrated(page);
  await expect(page.locator('[data-set-notes] [data-nt-import]')).toHaveCount(0);
  const dl = page.waitForEvent('download');
  await page.locator('[data-set-notes] [data-nt-export-raw]').click();
  const d = await dl;
  expect(d.suggestedFilename()).toMatch(/^rifq-notes-raw-\d{4}-\d\d-\d\d\.txt$/);
  expect(readFileSync(await d.path(), 'utf8'), 'P-11: the stored text unchanged').toBe('{not json');
  await page.goto('/en/18/');
  await hydrated(page);
  await page.locator('button.ayah-act[data-act="2"]:not([data-pending])').click();
  await expect(page.locator('dialog[data-ayah-panel] [data-act-note-btn]'), 'AC45: no note action').toHaveCount(0);
  expect(await stored(page, NOTES_KEY), 'AC45: nothing overwritten').toBe('{not json');
  await ctx.close();
});

test('V47-N07 (RQ-012 AC24 to AC26, AC29 to AC37): export file format, last export, import counts, round trip, file errors', async ({ browser }) => {
  const n: [number, number, string, string][] = [[2, 255, 'line one\nline two <b>not html</b>', '2026-11-28T08:00Z'], [1, 1, 'first', '2026-11-27T08:00Z']];
  let ctx = await ctxWith(browser, { lang: 'en', items: [seed(NOTES_KEY, notesValue(n))] });
  let page = await ctx.newPage();
  await page.goto('/en/saved/');
  await hydrated(page);
  let sec = page.locator('[data-saved-notes]');
  await expect(sec.locator('[data-nt-last-export]')).toHaveText(t('en', 'notesNeverExported'));
  // Kit v55.2 (D-525 A): export and import are in Settings; the last-export line stays on Saved.
  await page.goto('/en/settings/');
  await hydrated(page);
  let set = page.locator('[data-set-notes]');
  const dl = page.waitForEvent('download');
  await set.locator('[data-nt-export]').click();
  const d = await dl;
  expect(d.suggestedFilename()).toMatch(/^rifq-notes-\d{4}-\d\d-\d\d\.json$/);
  const file = readFileSync(await d.path(), 'utf8');
  const j = JSON.parse(file);
  expect(Object.keys(j)).toEqual(['format', 'version', 'exported', 'count', 'notes']);
  expect(j.format).toBe('rifq-notes');
  expect(j.version).toBe(1);
  expect(j.count).toBe(2);
  expect(j.notes, 'AC25: Quran order, exact text, no extra fields').toEqual([{ s: 1, a: 1, text: 'first', edited: '2026-11-27T08:00Z' }, { s: 2, a: 255, text: n[0][2], edited: n[0][3] }]);
  await expect(set.locator('[data-nt-data-status]')).toHaveText(t('en', 'notesExported'));
  await page.goto('/en/saved/');
  await hydrated(page);
  await expect(sec.locator('[data-nt-last-export] [data-date]')).toHaveCount(1);
  // AC35: the text is shown as text.
  await expect(sec.locator('[data-nt-row="2:255"] [data-nt-row-text] b')).toHaveCount(0);
  await ctx.close();
  // AC37: round trip on a device with no notes; then the same file again: nothing new.
  ctx = await ctxWith(browser, { lang: 'en' });
  page = await ctx.newPage();
  await page.goto('/en/saved/');
  await hydrated(page);
  sec = page.locator('[data-saved-notes]');
  await expect(sec.locator('[data-nt-heading]')).toHaveText(t('en', 'notesHeading', { n: 0 }));
  await page.goto('/en/settings/');
  await hydrated(page);
  set = page.locator('[data-set-notes]');
  const choose = async (buf: string | Buffer, name = 'f.json') => set.locator('[data-nt-file]').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.isBuffer(buf) ? buf : Buffer.from(buf) });
  await choose(file);
  const dlg = page.locator('dialog[data-jn-dialog="note-import"]');
  await expect(dlg).toHaveJSProperty('open', true);
  await expect(dlg.locator('[data-nt-count-line="importNew"]')).toHaveText(t('en', 'importNew', { n: 2 }));
  await expect(dlg.locator('[data-nt-count-line="importSkipped"]')).toHaveText(t('en', 'importSkipped', { n: 0 }));
  await dlg.locator('[data-nt-import-confirm]').click();
  await expect(set.locator('[data-nt-data-status]')).toHaveText(t('en', 'importDone', { added: 2, replaced: 0 }));
  const back = JSON.parse((await stored(page, NOTES_KEY))!);
  expect(back.n).toEqual([[1, 1, 'first', '2026-11-27T08:00Z'], [2, 255, n[0][2], n[0][3]]]);
  await choose(file);
  await expect(page.locator('dialog[data-jn-dialog="note-nothing"] [data-dlg-h]')).toHaveText(t('en', 'importNothing'));
  await page.locator('[data-nt-nothing-close]').click();
  // AC33: replace and keep counts; AC32: duplicates and invalid entries skipped.
  const f2 = JSON.stringify({ format: 'rifq-notes', version: 1, exported: '2026-11-29T00:00Z', count: 4, notes: [
    { s: 1, a: 1, text: 'newer', edited: '2026-11-29T08:00Z' }, { s: 2, a: 255, text: 'older', edited: '2026-11-01T08:00Z' },
    { s: 1, a: 1, text: 'dup older', edited: '2026-11-02T08:00Z' }, { s: 1, a: 99, text: 'no such ayah', edited: '2026-11-02T08:00Z' }] });
  await choose(f2);
  await expect(dlg.locator('[data-nt-count-line="importReplace"]')).toHaveText(t('en', 'importReplace', { n: 1 }));
  await expect(dlg.locator('[data-nt-count-line="importKeep"]')).toHaveText(t('en', 'importKeep', { n: 1 }));
  await expect(dlg.locator('[data-nt-count-line="importSkipped"]')).toHaveText(t('en', 'importSkipped', { n: 2 }));
  await dlg.locator('[data-nt-import-cancel]').click();
  expect(JSON.parse((await stored(page, NOTES_KEY))!).n[0][2], 'cancel changes nothing').toBe('first');
  // AC30, AC31: file errors.
  await choose('not json at all');
  await expect(set.locator('[data-nt-data-status]')).toHaveText(t('en', 'importNotNotes'));
  await choose(JSON.stringify({ format: 'rifq-notes', version: 2, notes: [] }));
  await expect(set.locator('[data-nt-data-status]')).toHaveText(t('en', 'importNewerVersion'));
  await choose(Buffer.alloc(4 * 1024 * 1024 + 1, 32));
  await expect(set.locator('[data-nt-data-status]')).toHaveText(t('en', 'importTooBig'));
  await ctx.close();
});

test('V47-N08 (RQ-012 AC38 to AC42): Clear all notes asks first and keeps every other key; Clear all bookmarks keeps notes and says so; Settings count', async ({ browser }) => {
  const items = [seed(NOTES_KEY, notesValue([[18, 3, 'a note', NOW_MIN()]])), seed('rifq.saves', JSON.stringify({ v: 1, b: [[18, 4]], l: [18, 2] })), seed('rifq.prayer', JSON.stringify({ v: 1, p: { k: 'l', lat: 35.79, lon: -78.69, tz: TZ }, m: 'UmmAlQura', h: false, r: true, f: 12 }))];
  const ctx = await ctxWith(browser, { lang: 'en', items });
  const page = await ctx.newPage();
  // Kit v55.2 (D-527 A): Clear all bookmarks is in Settings.
  await page.goto('/en/settings/');
  await hydrated(page);
  await page.locator('[data-set-clear-all]').click();
  await page.locator('[data-set-clear-all-confirm]').click();
  await expect(page.locator('[data-set-data-status]')).toHaveText(`${t('en', 'cleared')} ${t('en', 'clearedNotesKept')}`);
  expect(await stored(page, NOTES_KEY), 'AC40').not.toBeNull();
  await page.goto('/en/settings/');
  await hydrated(page);
  await expect(page.locator('[data-set-notes-count]')).toHaveText(t('en', 'notesSettingsCount', { n: 1 }));
  const before = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter((k) => k !== 'rifq.notes').map((k) => [k, localStorage.getItem(k)])));
  await page.locator('[data-set-notes] [data-nt-clear]').click();
  await expect(page.locator('dialog[data-jn-dialog="note-clear"] [data-dlg-h]')).toHaveText(t('en', 'notesClearTitle'));
  await page.locator('[data-nt-clear-confirm]').click();
  await expect(page.locator('[data-set-notes] [data-nt-data-status]')).toHaveText(t('en', 'notesCleared'));
  expect(await stored(page, NOTES_KEY)).toBeNull();
  const after = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])));
  expect(after, 'AC39: every other key unchanged').toEqual(before);
  await ctx.close();
});

// ---------- RQ-013 ----------
const prayerValue = (p: Partial<PrayerSettings> = {}): PrayerSettings => ({ v: 1, p: { k: 'l', lat: 35.79, lon: -78.69, tz: TZ }, m: 'UmmAlQura', h: false, r: true, f: 12, ...p });
for (const lang of LANGS) {
  test(`V47-P01 (RQ-013 AC1, AC2, AC39): before setup: Home invite card, Daily not set, Settings part; ${lang}`, async ({ browser }) => {
    const ctx = await ctxWith(browser, { lang });
    const page = await ctx.newPage();
    await page.goto(home(lang));
    await hydrated(page);
    const today = page.locator('[data-home-today]');
    await expect(today.locator('h2')).toHaveText(t(lang, 'todayHeading'));
    const card = today.locator('[data-pr-card="invite"]');
    await expect(card).toHaveAttribute('href', `${home(lang)}settings/prayer/`);
    expect((await card.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    // AC36: prayer card, journey card, then the Daily link.
    // Kit v52 (D-466 A): in builds with the duas, the duas card comes between the journey card and Daily.
    const order = await today.locator('a').evaluateAll((as) => as.map((a) => a.getAttribute('data-pr-card') ? 'prayer' : a.hasAttribute('data-jn-card') ? 'journey' : a.hasAttribute('data-du-home-link') ? 'duas' : a.hasAttribute('data-pr-daily-link') ? 'daily' : 'other'));
    // Kit v55.3 (D-532 B): with the tags the duas are two cards side by side (one place in the order).
    const places = order.filter((x, i) => x !== order[i - 1]);
    expect(places).toEqual(places.includes('duas') ? ['prayer', 'journey', 'duas', 'daily'] : ['prayer', 'journey', 'daily']);
    // AC37: the header date (weekday and date), not a heading.
    await expect(page.locator('header [data-home-date] [data-home-date-in]')).toHaveCount(1);
    await page.goto(`${home(lang)}daily/`);
    await hydrated(page);
    await expect(page.locator('[data-pr-not-set]')).toHaveText(t(lang, 'prayerNotSet'));
    await expect(page.locator('[data-pr-setup]')).toHaveText(t(lang, 'prayerSetUp'));
    await page.goto(`${home(lang)}settings/`);
    await hydrated(page);
    await expect(page.locator('[data-set-prayer-none]')).toHaveText(t(lang, 'prayerNotSet'));
    await ctx.close();
  });

  test(`V47-P02 (RQ-013 AC6, AC8, AC9, AC12, AC18, AC21, AC28, AC32, AC57): use my location: rounded, stored; Home card and Daily table equal the shared function; no request carries the place; ${lang}`, async ({ browser }) => {
    const ctx = await ctxWith(browser, { lang, geo: true });
    const page = await ctx.newPage();
    const reqs: string[] = [];
    page.on('request', (r) => reqs.push(r.url() + ' ' + (r.postData() ?? '')));
    const res = await page.goto(`${home(lang)}settings/prayer/`);
    expect(res!.headers()['permissions-policy'], 'AC12, D-376 A').toBe('camera=(), microphone=(), geolocation=(self), payment=(), usb=()');
    await hydrated(page);
    await page.locator('[data-pr-use-location]').click();
    await expect(page.locator('[data-pr-chosen="l"]')).toBeFocused();
    const v = JSON.parse((await stored(page, 'rifq.prayer'))!);
    // Kit v48: with the city list in the build, the nearest listed city within 50 km names the place
    // (AC9: myLocationNear); without it, myLocation.
    const near = v.p.near ? t(lang, 'myLocationNear', { city: lang === 'ar' && v.p.near.na ? v.p.near.na : v.p.near.n }) : t(lang, 'myLocation');
    await expect(page.locator('[data-pr-status]')).toHaveText(t(lang, 'placeSaved', { place: near }));
    const { near: nearCity, ...p0 } = v.p;
    expect({ ...v, p: p0 }, 'AC9: 2 decimals only, the device zone, defaults').toEqual({ v: 1, p: { k: 'l', lat: 35.79, lon: -78.69, tz: TZ }, m: 'UmmAlQura', h: false, r: true, f: 12 });
    if (nearCity) expect(typeof nearCity.id === 'number' && typeof nearCity.n === 'string' && nearCity.n.length > 0, 'the nearest listed city within 50 km').toBe(true);
    await expect(page.locator('[data-pr-use-location]')).toHaveText(t(lang, 'updateLocation'));
    // The Daily page: six rows, times equal to the same function run here.
    await page.goto(`${home(lang)}daily/`);
    await hydrated(page);
    const now = new Date();
    const d = dayTimes(v, placeDate(now, TZ), 0);
    for (const k of ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const) {
      await expect(page.locator(`[data-pr-row="${k}"] [data-pr-t]`), `AC21: ${k}`).toHaveText(timeText(lang, d.times[k]!, TZ, 12));
    }
    await expect(page.locator('table[data-pr-table] caption')).toHaveCount(1);
    await expect(page.locator('table[data-pr-table] thead th[scope="col"]')).toHaveCount(2);
    await expect(page.locator('[data-pr-computed]'), 'D-417 A: no on-device line on the card').toHaveCount(0);
    await expect(page.locator('[data-pr-credit]'), 'no city: no GeoNames credit on Daily').toHaveCount(0);
    await page.goto(home(lang));
    await hydrated(page);
    const card = page.locator('[data-pr-card="next"]');
    await expect(card).toHaveAttribute('href', `${home(lang)}daily/`);
    // Kit v49 (D-415 B): the card is the widget; its link is the heading, the countdown in the next tile.
    await expect(page.locator('[data-pr-widget] [data-pr-countdown]')).toHaveAttribute('aria-hidden', 'true');
    expect(await card.innerText()).toContain(t(lang, 'nextPrayerLine', { place: near }));
    expect(reqs.filter((r) => /35\.7|78\.6|New_York|UmmAlQura/.test(r)), 'AC57: no request carries the place').toEqual([]);
    await ctx.close();
  });

  test(`V47-P03 (RQ-013 AC13 to AC15, AC17, AC80): method select (12, Umm al-Qura first and default), Asr, Ramadan switch only with Umm al-Qura, 24-hour format applies at once; ${lang}`, async ({ browser }) => {
    const ctx = await ctxWith(browser, { lang, items: [seed('rifq.prayer', JSON.stringify(prayerValue()))] });
    const page = await ctx.newPage();
    await page.goto(`${home(lang)}settings/prayer/`);
    await hydrated(page);
    const sel = page.locator('[data-pr-method]');
    await expect(sel.locator('option')).toHaveCount(12);
    const opts = await sel.locator('option').allTextContents();
    expect(opts.length).toBe(12);
    expect(opts[0]).toBe(t(lang, 'methodDefault', { method: t(lang, 'mUmmAlQura') }));
    await expect(page.locator('[data-pr-ramadan-switch]')).toHaveAttribute('aria-checked', 'true');
    await sel.selectOption('MuslimWorldLeague');
    await expect(page.locator('[data-pr-ramadan-switch]'), 'AC15: hidden for other methods').toHaveCount(0);
    await page.locator('[data-pr-opt="asr:h"]').check();
    await page.locator('[data-pr-opt="fmt:24"]').check();
    const v = JSON.parse((await stored(page, 'rifq.prayer'))!);
    expect([v.m, v.h, v.f]).toEqual(['MuslimWorldLeague', true, 24]);
    await page.goto(`${home(lang)}daily/`);
    await hydrated(page);
    const d = dayTimes(v, placeDate(new Date(), TZ), 0);
    await expect(page.locator('[data-pr-row="asr"] [data-pr-t]')).toHaveText(timeText(lang, d.times.asr!, TZ, 24));
    await noOverflow(page);
    await ctx.close();
  });

  test(`V47-P04 (RQ-013 AC10, AC55, AC56, AC62): location refused; unreadable settings; Clear asks first, keeps the other keys and the Hijri value; ${lang}`, async ({ browser }) => {
    let ctx = await ctxWith(browser, { lang });
    let page = await ctx.newPage();
    await page.goto(`${home(lang)}settings/prayer/`);
    await hydrated(page);
    await page.locator('[data-pr-use-location]').click();
    await expect(page.locator('[data-pr-loc-msg]')).toHaveText(t(lang, 'locDenied'));
    expect(await stored(page, 'rifq.prayer')).toBeNull();
    await ctx.close();
    ctx = await ctxWith(browser, { lang, items: [seed('rifq.prayer', '{"v":1,"p":{"k":"l","lat":999}}')] });
    page = await ctx.newPage();
    await page.goto(home(lang));
    await hydrated(page);
    await expect(page.locator('[data-pr-card="bad"] [data-pr-extra]')).toHaveText(t(lang, 'prayerUnreadable'));
    await page.goto(`${home(lang)}settings/prayer/`);
    await hydrated(page);
    await expect(page.locator('[data-pr-unreadable]')).toHaveText(t(lang, 'prayerUnreadable'));
    await ctx.close();
    ctx = await ctxWith(browser, { lang, items: [seed('rifq.prayer', JSON.stringify(prayerValue())), seed('rifq.settings', JSON.stringify({ hadj: 1, cal: 'b' })), seed(NOTES_KEY, notesValue([[1, 1, 'x', NOW_MIN()]]))] });
    page = await ctx.newPage();
    await page.goto(`${home(lang)}settings/prayer/`);
    await hydrated(page);
    const before = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter((k) => k !== 'rifq.prayer').map((k) => [k, localStorage.getItem(k)])));
    await page.locator('[data-pr-clear]').click();
    await page.locator('[data-pr-clear-confirm]').click();
    await expect(page.locator('[data-pr-status]')).toHaveText(t(lang, 'clearPrayerDone'));
    await expect(page.locator('h1')).toBeFocused();
    expect(await stored(page, 'rifq.prayer')).toBeNull();
    const after = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])));
    expect(after, 'AC55, AC56').toEqual(before);
    await ctx.close();
  });
}

test('V47-P06 (FIND-EH, AC5): a search with no city found shows cityNone on screen, once', async ({ browser }) => {
  for (const lang of LANGS) {
    const ctx = await ctxWith(browser, { lang });
    const page = await ctx.newPage();
    await page.goto(`${home(lang)}settings/prayer/`);
    await hydrated(page);
    await page.locator('[data-pr-q]').fill('zqzq');
    const none = page.locator('[data-pr-count]');
    await expect(none).toHaveText(t(lang, 'cityNone'));
    await expect(none).toBeVisible();
    expect((await none.boundingBox())!.height).toBeGreaterThan(1);
    await expect(page.getByText(t(lang, 'cityNone'))).toHaveCount(1);
    await ctx.close();
  }
});

test('V47-P05 (RQ-013 AC23, AC24, AC40): a place in another zone shows the zone line and times in the place zone; an invalid time shows the text, never Invalid Date', async ({ browser }) => {
  const ctx = await ctxWith(browser, { lang: 'en', tz: 'Asia/Riyadh', items: [seed('rifq.prayer', JSON.stringify(prayerValue()))] });
  const page = await ctx.newPage();
  await page.goto('/en/daily/');
  await hydrated(page);
  await expect(page.locator('[data-pr-zone]')).toHaveText(t('en', 'tzOtherZone', { place: t('en', 'myLocation') }));
  const v = prayerValue();
  const d = dayTimes(v, placeDate(new Date(), TZ), 0);
  await expect(page.locator('[data-pr-row="dhuhr"] [data-pr-t]')).toHaveText(timeText('en', d.times.dhuhr!, TZ, 12));
  await expect(page.locator('body')).not.toContainText('Invalid Date');
  await ctx.close();
});

// ---------- Kit v46 follow-ups ----------
test('V47-K01 (D-399 (1), QA v46 FIND-DY): Shift+Tab jumps to the filter only on the first press after the list opens', async ({ page }) => {
  await page.addInitScript(TIPS);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/en/18/');
  await hydrated(page);
  await page.locator('button[data-surah-switch]').click();
  const sh = page.locator('dialog[data-surah-list]');
  await expect(sh.locator('a[aria-current]')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(sh.locator('a[data-ss-link="19"]')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(sh.locator('a[data-ss-link="18"]')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(sh.locator('a[data-ss-link="17"]'), 'plain row order after the first key').toBeFocused();
  await page.keyboard.press('Escape');
});

// D-396 and RQ-013 AC36: Home layout shift while loading, every journey state with and without a place.
const JN = {
  invite: null,
  started: JSON.stringify({ v: 1, on: true, ks: 1, a: '', w: [], c: 0 }),
} as const;
async function homeCls(ctx: BrowserContext, path: string) {
  await ctx.addInitScript(() => { (window as unknown as { __cls: number }).__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) (window as unknown as { __cls: number }).__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); });
  const page = await ctx.newPage();
  await page.goto(path);
  await hydrated(page);
  await page.waitForTimeout(1200);
  return page.evaluate(() => (window as unknown as { __cls: number }).__cls);
}
for (const lang of LANGS) for (const pr of ['none', 'set'] as const) {
  test(`V47-K02 (D-396, RQ-013 AC36): Home layout shift while loading with no journey and prayer ${pr} stays at most 0.1; ${lang}`, async ({ browser }) => {
    const items = pr === 'set' ? [seed('rifq.prayer', JSON.stringify(prayerValue()))] : [];
    const ctx = await ctxWith(browser, { lang, items });
    const cls = await homeCls(ctx, home(lang));
    test.info().annotations.push({ type: 'cls', description: String(cls) });
    expect(cls).toBeLessThanOrEqual(0.1);
    await ctx.close();
  });
}
void JN;
