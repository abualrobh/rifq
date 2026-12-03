// Kit v49 in the browser: Home's prayer widget (D-415 B, D-418 A, D-419 A, D-420 C), the invite card
// without the on-device line (D-424 A), the note sheet's page lock and hidden bottom bars (D-425 A)
// with short visual viewports (QA v48 FIND-EU), and the source notes moved from every page's footer
// to the Settings page's Sources section (D-426). No Quran text and no Arabic characters in this
// file: every expected word comes from strings.ts. RIFQ_SHOTS (private folder, optional): V49-SHOTS
// writes screenshots there.
import type { Browser, Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { test, expect, hydrated, noOverflow, ROOT_200, rootFontPx } from './helpers.ts';
import { t, type Key, type Lang } from '../../src/core/strings.ts';
import { PRAYERS, PRAYER_KEYS, placeDate, timeText, addDaysYmd, type PrayerSettings } from '../../src/core/prayer.ts';
import { dayTimes } from '../../src/core/prayer-calc.ts';

const LANGS: Lang[] = ['ar', 'en'];
const home = (l: Lang) => (l === 'ar' ? '/' : '/en/');
const TIPS = () => { try { localStorage.setItem('rifq.tips', '1p'); } catch { /* blocked */ } };
const TZ = 'Asia/Riyadh';
const PRAYER: PrayerSettings = { v: 1, p: { k: 'l', lat: 24.71, lon: 46.68, tz: TZ }, m: 'UmmAlQura', h: false, r: true, f: 12 };
// 13:31 at the place (next: Asr, today) and 19:10 (next: Fajr, tomorrow).
const AFTERNOON = new Date('2026-12-01T10:31:00Z');
const EVENING = new Date('2026-12-01T16:10:00Z');

type Opts = { lang: Lang; w?: number; h?: number; dark?: boolean; big?: boolean; zoom?: number; at?: Date; prayer?: string | null; kb?: boolean; touch?: boolean };
async function open(browser: Browser, path: string, o: Opts): Promise<Page> {
  const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:8812', viewport: { width: o.w ?? 390, height: o.h ?? 844 }, timezoneId: TZ, locale: o.lang, hasTouch: o.touch ?? false });
  await ctx.addInitScript(TIPS);
  const items: [string, string][] = [];
  if (o.prayer !== null) items.push(['rifq.prayer', o.prayer ?? JSON.stringify(PRAYER)]);
  if (o.dark) items.push(['rifq.settings', JSON.stringify({ dark: true })]);
  await ctx.addInitScript((it) => { try { for (const [k, v] of it) localStorage.setItem(k, v); } catch { /* blocked */ } }, items);
  if (o.big) await ctx.addInitScript(ROOT_200);
  if (o.zoom) await ctx.addInitScript((z) => { const set = () => { const r = document.documentElement; if (r && r.style.fontSize !== `${z}%`) r.style.fontSize = `${z}%`; }; set(); new MutationObserver(set).observe(document, { childList: true }); document.addEventListener('DOMContentLoaded', set); }, o.zoom);
  if (o.kb) await ctx.addInitScript(() => {
    // A stand-in for iPhone Safari's visual viewport with the keyboard open (as V48-03).
    const tg = new EventTarget() as EventTarget & Record<string, unknown>;
    let kb = 0;
    Object.defineProperties(tg, { height: { get: () => innerHeight - kb }, width: { get: () => innerWidth }, offsetTop: { get: () => 0 }, offsetLeft: { get: () => 0 }, scale: { get: () => 1 }, pageTop: { get: () => scrollY }, pageLeft: { get: () => 0 } });
    Object.defineProperty(window, 'visualViewport', { configurable: true, get: () => tg });
    (window as unknown as { __kb: (h: number) => void }).__kb = (h) => { kb = h; tg.dispatchEvent(new Event('resize')); };
  });
  const page = await ctx.newPage();
  if (o.at) await page.clock.setFixedTime(o.at);
  await page.goto(path);
  await hydrated(page);
  return page;
}
const widget = (page: Page) => page.locator('[data-pr-widget]');
const pname = (lang: Lang, k: typeof PRAYERS[number]) => t(lang, PRAYER_KEYS[k] as Key);
const sep = (lang: Lang) => (lang === 'ar' ? String.fromCodePoint(0x60c) + ' ' : ', ');

for (const lang of LANGS) {
  test(`V49-01 (D-415 B, D-419 A, AC32, AC33): the widget: six tiles in order with their times, the next one marked, one link to Daily, read as a list; ${lang}`, async ({ browser }) => {
    const page = await open(browser, home(lang), { lang, at: AFTERNOON });
    const w = widget(page);
    await expect(w).toHaveCount(1);
    const tiles = w.locator('li[data-pr-tile]');
    expect(await tiles.evaluateAll((ls) => ls.map((l) => l.getAttribute('data-pr-tile')))).toEqual([...PRAYERS]);
    const d = dayTimes(PRAYER, placeDate(AFTERNOON, TZ), 0);
    for (const k of PRAYERS) {
      const tile = w.locator(`li[data-pr-tile="${k}"]`);
      await expect(tile.locator('.pw-n')).toHaveText(pname(lang, k));
      await expect(tile.locator('.pw-tm bdi[dir="ltr"]')).toHaveText(timeText(lang, d.times[k]!, TZ, 12));
      // The icon is decoration: hidden from screen readers.
      await expect(tile.locator('svg.pw-ic')).toHaveAttribute('aria-hidden', 'true');
    }
    // The next prayer at 13:31 is Asr: the selected tint, a 2px border and the countdown.
    const next = w.locator('li.pw-next');
    await expect(next).toHaveCount(1);
    await expect(next).toHaveAttribute('data-pr-tile', 'asr');
    const st = await next.evaluate((e) => { const c = getComputedStyle(e); return { bw: c.borderTopWidth, bc: c.borderTopColor, bg: c.backgroundColor }; });
    const tok = await page.evaluate(() => { const p = document.createElement('i'); document.body.append(p); p.style.color = 'var(--primary)'; p.style.backgroundColor = 'var(--selected)'; const c = getComputedStyle(p); const r = { primary: c.color, selected: c.backgroundColor }; p.remove(); return r; });
    expect(st).toEqual({ bw: '2px', bc: tok.primary, bg: tok.selected });
    const cd = next.locator('[data-pr-countdown]');
    await expect(cd).toHaveAttribute('aria-hidden', 'true');
    await expect(cd.locator('bdi[dir="ltr"]'), 'FIND-FA: one LTR isolate around the whole time').toHaveCount(1);
    await expect(cd).toHaveText(t(lang, 'countdown', { h: 1, mm: '12' }));
    // Screen readers: the list is labelled; the next item adds the marker and the spoken countdown.
    await expect(w.locator('ol[data-pr-grid]')).toHaveAttribute('aria-label', t(lang, 'prayerTimesTitle'));
    const sr = await next.locator('[data-pr-next-sr]').textContent();
    expect(sr!.startsWith(sep(lang) + t(lang, 'nextMarker') + sep(lang)), 'name, time, then the next marker').toBe(true);
    expect(sr).toMatch(/12/);
    await expect(w.locator('[aria-live]'), 'AC33: nothing announced').toHaveCount(0);
    // One link: the heading, to Daily; no other link or button in the card; no note line (D-415).
    // Kit v55 (SP-5 A): plus the share button, outside the heading link.
    await expect(w.locator('a')).toHaveCount(1);
    await expect(w.locator('button')).toHaveCount(1);
    await expect(w.locator('button[data-pr-share]')).toHaveAttribute('aria-label', t(lang, 'prayerShareSr'));
    await expect(w.locator('a[data-pr-card="next"]')).toHaveAttribute('href', `${home(lang)}daily/`);
    const place = await w.locator('a[data-pr-card="next"] bdi').innerText();
    await expect(w.locator('a[data-pr-card="next"]')).toHaveText(t(lang, 'nextPrayerLine', { place }));
    for (const k of ['computedOnDevice', 'prayerInviteLine', 'geonamesCredit'] as Key[]) expect(await w.innerText()).not.toContain(t(lang, k));
    // A tap on any tile opens Daily (the heading's box covers the card).
    // Kit v55.3: with the dua of the day on Home (D-533) the widget can start below the first screen.
    await w.locator('li[data-pr-tile="isha"]').scrollIntoViewIfNeeded();
    const ib = (await w.locator('li[data-pr-tile="isha"]').boundingBox())!;
    await page.mouse.click(ib.x + ib.width / 2, ib.y + ib.height / 2);
    await expect(page).toHaveURL(new RegExp(`${home(lang)}daily/$`));
    await page.context().close();
  });

  test(`V49-02 (D-415 B): after Isha the next prayer is tomorrow's Fajr: its tile shows tomorrow's time and the tomorrow tag; ${lang}`, async ({ browser }) => {
    const page = await open(browser, home(lang), { lang, at: EVENING, dark: true });
    const next = widget(page).locator('li.pw-next');
    await expect(next).toHaveAttribute('data-pr-tile', 'fajr');
    const tmr = dayTimes(PRAYER, addDaysYmd(placeDate(EVENING, TZ), 1), 0);
    await expect(next.locator('.pw-tm bdi')).toHaveText(timeText(lang, tmr.times.fajr!, TZ, 12));
    await expect(next.locator('[data-pr-tomorrow]')).toHaveText(t(lang, 'tomorrowTag'));
    await expect(widget(page).locator('[data-pr-tomorrow]')).toHaveCount(1);
    // Dark: the icons in the dark link green, the border the dark primary.
    const c = await page.evaluate(() => { const p = document.createElement('i'); document.body.append(p); p.style.color = 'var(--link)'; p.style.borderColor = 'var(--primary)'; const s = getComputedStyle(p); const r = [s.color, s.borderTopColor]; p.remove(); return r; });
    expect(await widget(page).locator('svg.pw-ic').first().evaluate((e) => getComputedStyle(e).color)).toBe(c[0]);
    expect(await next.evaluate((e) => getComputedStyle(e).borderTopColor)).toBe(c[1]);
    await page.context().close();
  });
}

// D-418 A: grid 3 x 2 on phones (also 320 px), one row of six from 52rem, the list under 20rem or at
// large text (a 390 px phone switches at about 122%).
const LAYOUTS = [
  { name: '390', w: 390, cols: 3, list: false }, { name: '320', w: 320, cols: 3, list: false },
  { name: '1280', w: 1280, cols: 6, list: false }, { name: '390 at 115%', w: 390, zoom: 115, cols: 3, list: false },
  { name: '390 at 130%', w: 390, zoom: 130, cols: 1, list: true }, { name: '390 at 200%', w: 390, big: true, cols: 1, list: true },
  { name: '300', w: 300, cols: 1, list: true }, { name: '1280 at 200%', w: 1280, big: true, cols: 1, list: true },
] as const;
for (const lang of LANGS) for (const L of LAYOUTS) {
  test(`V49-03 (D-418 A): widget layout at ${L.name}: ${L.list ? 'the list' : `${L.cols} columns`}, no sideways scroll, nothing cut; ${lang}`, async ({ browser }) => {
    const page = await open(browser, home(lang), { lang, w: L.w, at: AFTERNOON, big: 'big' in L, zoom: 'zoom' in L ? L.zoom : undefined });
    await expect(widget(page).locator('li[data-pr-tile]')).toHaveCount(6);
    if ('big' in L) expect(await rootFontPx(page)).toBe(32);
    expect(await page.evaluate(() => document.documentElement.classList.contains('rifq-pw-list'))).toBe(L.list);
    const boxes = await widget(page).locator('li[data-pr-tile]').evaluateAll((ls) => ls.map((l) => { const b = l.getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), r: Math.round(b.right) }; }));
    expect(new Set(boxes.map((b) => b.x)).size, 'columns').toBe(L.cols);
    expect(new Set(boxes.map((b) => b.y)).size, 'rows').toBe(6 / L.cols);
    if (!L.list) {
      // Order follows the page direction: Fajr first at the right in Arabic, at the left in English.
      const first = boxes.slice(0, L.cols).map((b) => b.x);
      expect(first).toEqual([...first].sort((a, b) => (lang === 'ar' ? b - a : a - b)));
    }
    // Nothing inside a tile is wider than the tile.
    const cut = await widget(page).locator('li[data-pr-tile]').evaluateAll((ls) => ls.filter((l) => l.scrollWidth > l.clientWidth + 1).map((l) => l.getAttribute('data-pr-tile')));
    expect(cut).toEqual([]);
    await noOverflow(page);
    await page.context().close();
  });
}

for (const lang of LANGS) for (const big of [false, true]) {
  test(`V49-04 (RQ-013 AC36, D-415 B): Home keeps the widget's room before the island loads: layout shift under 0.1${big ? ' at 200%' : ''}; ${lang}`, async ({ browser }) => {
    const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:8812', viewport: { width: 390, height: 844 }, timezoneId: TZ, locale: lang });
    await ctx.addInitScript(TIPS);
    await ctx.addInitScript((v) => { try { localStorage.setItem('rifq.prayer', v); } catch { /* blocked */ } }, JSON.stringify(PRAYER));
    if (big) await ctx.addInitScript(ROOT_200);
    await ctx.addInitScript(() => { (window as unknown as { __cls: number }).__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) (window as unknown as { __cls: number }).__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); });
    const page = await ctx.newPage();
    await page.clock.setFixedTime(AFTERNOON);
    await page.goto(home(lang));
    await hydrated(page);
    await expect(widget(page)).toHaveCount(1);
    await page.waitForTimeout(800);
    const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
    expect(cls, 'CLS').toBeLessThan(0.1);
    await ctx.close();
  });
}

for (const lang of LANGS) {
  test(`V49-05 (D-424 A): the invite card has no on-device line; Daily keeps the place and method link; ${lang}`, async ({ browser }) => {
    let page = await open(browser, home(lang), { lang, prayer: null });
    const inv = page.locator('[data-pr-card="invite"]');
    // Kit v50 (D-428 A): the title and the choose-your-city line (V50-01 checks it in full).
    await expect(inv.locator('.jn-hk')).toHaveText(t(lang, 'prayerInviteTitle'));
    await expect(inv.locator('[data-pr-invite-line]')).toHaveText(t(lang, 'prayerInviteChoose'));
    expect(await page.locator('main').innerText()).not.toContain(t(lang, 'prayerInviteLine'));
    await page.context().close();
    page = await open(browser, home(lang), { lang, prayer: '{bad' });
    await expect(page.locator('[data-pr-card="bad"] [data-pr-extra]')).toHaveText(t(lang, 'prayerUnreadable'));
    expect(await page.locator('[data-pr-card="bad"]').innerText()).not.toContain(t(lang, 'prayerInviteLine'));
    await page.context().close();
    page = await open(browser, `${home(lang)}daily/`, { lang, at: AFTERNOON });
    await expect(page.locator('[data-pr-place-method]')).toHaveAttribute('href', `${home(lang)}settings/prayer/`);
    await page.context().close();
  });
}

const PAGES = ['', '2/', 'page/50/', 'surahs/', 'search/', 'saved/', 'settings/', 'privacy/', 'daily/', 'settings/prayer/', 'journey/', 'tafseer/2/'];
for (const lang of LANGS) {
  test(`V49-06 (D-426, D-099): no source box in any footer, one privacy link per page; the Settings page's Sources section; ${lang}`, async ({ browser, request }) => {
    const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:8812', viewport: { width: 390, height: 844 }, locale: lang });
    await ctx.addInitScript(TIPS);
    const page = await ctx.newPage();
    for (const p of PAGES) {
      await page.goto(`${home(lang)}${p}`);
      await expect(page.locator('footer.site-footer [data-source-details], footer.site-footer details'), p).toHaveCount(0);
      await expect(page.locator('footer.site-footer a'), p).toHaveCount(1);
      await expect(page.locator(`a[href="${home(lang)}privacy/"]`), p).toHaveCount(1);
      await expect(page.locator('footer.site-footer [data-privacy-link]'), p).toHaveText(t(lang, 'privacyLink'));
      expect(await page.locator('footer.site-footer').innerText(), p).not.toContain(t(lang, 'quranTextSource'));
      if (p !== 'settings/') await expect(page.locator('[data-source-details]'), p).toHaveCount(0);
    }
    // Kit v54 (D-476 A): Sources is a sub-page of Settings (Settings keeps a link card to it); the
    // Quran text's technical record is behind Technical details, closed by default.
    await page.goto(`${home(lang)}settings/`);
    await expect(page.locator('section[data-set-sources]')).toHaveCount(0);
    await expect(page.locator('a[data-set-sources-link]')).toHaveAttribute('href', `${home(lang)}settings/sources/`);
    await page.goto(`${home(lang)}settings/sources/`);
    await expect(page.locator('h1')).toHaveText(t(lang, 'sourcesTitle'));
    const sec = page.locator('main');
    await expect(page.locator('section[data-set-sources] h2')).toHaveText(t(lang, 'quranTextSource'));
    await expect(page.locator('[data-src-tech]')).not.toHaveAttribute('open', '');
    for (const k of ['sourceName', 'sourceEdition', 'sourceStatus'] as Key[]) await expect(sec.locator('dl dt', { hasText: t(lang, k) })).toHaveCount(1);
    await expect(sec.locator('[data-source-sha] code')).toHaveText(/^[0-9a-f]{64}$/);
    await expect(sec.locator('[data-src-qf-tafseer]')).toHaveText(t(lang, 'tafseerCredit'));
    await expect(sec.locator('[data-src-qf-audio]')).toHaveText(t(lang, 'audioCredit'));
    await expect(sec.locator('[data-src-qf-terms]')).toHaveText(t(lang, 'audioLicence'));
    await expect(sec.locator('[data-src-computed]')).toHaveText(t(lang, 'computedOnDevice'));
    await expect(sec.locator('a[data-src-method]')).toHaveAttribute('href', `${home(lang)}settings/prayer/`);
    await expect(sec.locator('a[data-src-method]')).toHaveText(t(lang, 'methodLabel'));
    await expect(sec.locator('[data-src-geonames]')).toHaveText(t(lang, 'geonamesCredit'));
    // The link is at least 44 px tall; the section fits the screen.
    expect((await sec.locator('a[data-src-method]').boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await noOverflow(page);
    // The GeoNames credit stays on the prayer settings page (D-405).
    await page.goto(`${home(lang)}settings/prayer/`);
    await expect(page.getByText(t(lang, 'geonamesCredit'), { exact: true })).toHaveCount(1);
    await ctx.close();
    // The Worker's no-JavaScript results page: no source line, the privacy link only.
    const r = await request.post('/api/search', { form: { q: String.fromCodePoint(0x628, 0x633, 0x645), lang } });
    const html = await r.text();
    expect(html).not.toContain(t(lang, 'quranTextSource'));
    expect(html).toContain(`<footer><p><a href="${home(lang)}privacy/">${t(lang, 'privacyLink')}</a></p></footer>`);
  });
}

// D-425 A: the page behind the note sheet is locked, the bottom bars are hidden; closing restores both.
async function openSheet(page: Page, a: number) {
  await page.locator(`button.ayah-act[data-act="${a}"]:not([data-pending])`).click();
  // Kit v54 (D-474 A): the actions panel may first move the ayah just above it; the page's place is
  // taken after that (what closing the note sheet returns to).
  await expect(page.locator('dialog[data-ayah-panel]')).toHaveJSProperty('open', true);
  await page.waitForTimeout(100);
  (page as unknown as { __y0: number }).__y0 = await page.evaluate(() => scrollY);
  await page.locator('dialog[data-ayah-panel] [data-act-note-btn]').click();
  const sheet = page.locator('dialog[data-note-sheet]');
  await expect(sheet).toHaveJSProperty('open', true);
  return sheet;
}
for (const lang of LANGS) {
  test(`V49-07 (D-425 A): with the note sheet open the page does not scroll (wheel, touch move, keys) and the tab bar is hidden; closing restores the scroll position and the bar; ${lang}`, async ({ browser }) => {
    const page = await open(browser, `${home(lang)}2/`, { lang, touch: true, prayer: null });
    await page.evaluate(() => window.scrollTo({ top: 1500, behavior: 'instant' as ScrollBehavior }));
    await page.waitForTimeout(200);
    const y0 = await page.evaluate(() => scrollY);
    expect(y0).toBeGreaterThan(1000);
    const a = await page.evaluate(() => { for (const r of document.querySelectorAll<HTMLElement>('li.ayah-row')) { const b = r.querySelector('button.ayah-act')?.getBoundingClientRect(); if (b && b.top > 120 && b.bottom < innerHeight - 200) return Number(r.dataset.a); } return 0; });
    expect(a).toBeGreaterThan(0);
    const before = await page.locator(`li#a${a}`).evaluate((e) => Math.round(e.getBoundingClientRect().top));
    const sheet = await openSheet(page, a);
    await expect(page.locator('.tabbar-bottom')).toBeHidden();
    // The page behind keeps its place on the screen.
    expect(await page.locator(`li#a${a}`).evaluate((e) => Math.round(e.getBoundingClientRect().top))).toBe(before);
    // A wheel over the backdrop, a touch move outside the sheet (stopped), keys: nothing moves.
    await page.mouse.move(195, 40);
    await page.mouse.wheel(0, 900);
    const prevented = await page.evaluate(() => { const ev = new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [] }); return !document.querySelector('main')!.dispatchEvent(ev); });
    expect(prevented, 'a touch move outside the sheet is stopped').toBe(true);
    const inside = await page.evaluate(() => { const ev = new TouchEvent('touchmove', { bubbles: true, cancelable: true }); return !document.querySelector('[data-nt-text]')!.dispatchEvent(ev); });
    expect(inside, 'a touch move inside the sheet is not stopped').toBe(false);
    await page.waitForTimeout(300);
    expect(await page.locator(`li#a${a}`).evaluate((e) => Math.round(e.getBoundingClientRect().top))).toBe(before);
    // Closing: the same scroll position and the tab bar back.
    await sheet.locator('[data-nt-close]').click();
    await expect(sheet).toHaveCount(0);
    expect(await page.evaluate(() => scrollY)).toBe(y0);
    await expect(page.locator('.tabbar-bottom')).toBeVisible();
    expect(await page.evaluate(() => document.body.style.position)).toBe('');
    // Escape closes it the same way.
    const again = await openSheet(page, a);
    await page.keyboard.press('Escape');
    await expect(again).toHaveCount(0);
    expect(await page.evaluate(() => scrollY)).toBe(y0);
    await page.context().close();
  });
}

// QA v48 FIND-EU: short visual viewports. Save fully on screen above the keyboard and the text box at
// least three lines tall in view, also after typing many lines, at the top and on a scrolled page.
const KB = [
  { name: '320x640, keyboard 380', w: 320, h: 640, kb: 380, big: false },
  { name: '390x844 at 200%, keyboard 380', w: 390, h: 844, kb: 380, big: true },
  { name: '390x844, keyboard 380', w: 390, h: 844, kb: 380, big: false },
  { name: '320x568, keyboard 300', w: 320, h: 568, kb: 300, big: false },
] as const;
for (const lang of LANGS) for (const K of KB) for (const scrolled of [false, true]) {
  test(`V49-08 (FIND-EU, D-412 A, D-425 A): ${K.name}${scrolled ? ', scrolled page' : ''}: Save above the keyboard, the text box usable; ${lang}`, async ({ browser }) => {
    const page = await open(browser, `${home(lang)}18/`, { lang, w: K.w, h: K.h, big: K.big, kb: true, prayer: null });
    if (scrolled) { await page.evaluate(() => window.scrollTo({ top: 1200, behavior: 'instant' as ScrollBehavior })); await page.waitForTimeout(200); }
    // The first ayah whose actions button is below the top of the screen, its button brought to the middle.
    const a = await page.evaluate(() => { for (const r of document.querySelectorAll<HTMLElement>('li.ayah-row')) { const btn = r.querySelector<HTMLElement>('button.ayah-act'); if (btn && btn.getBoundingClientRect().top > 100) { btn.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior }); return Number(r.dataset.a); } } return 0; });
    expect(a).toBeGreaterThan(0);
    await page.waitForTimeout(200);
    const sheet = await openSheet(page, a);
    const y0 = (page as unknown as { __y0: number }).__y0;
    await page.evaluate((h) => (window as unknown as { __kb: (h: number) => void }).__kb(h), K.kb);
    await expect(sheet).toHaveAttribute('data-nt-kb', '');
    const kbTop = K.h - K.kb;
    const check = async (label: string) => {
      await page.waitForTimeout(150);
      const g = await page.evaluate(() => {
        const s = document.querySelector('dialog[data-note-sheet]')!.getBoundingClientRect();
        const save = document.querySelector('[data-nt-save]')!.getBoundingClientRect();
        const foot = document.querySelector('.nts-foot')!.getBoundingClientRect();
        const box = document.querySelector<HTMLTextAreaElement>('[data-nt-text]')!;
        const b = box.getBoundingClientRect();
        const lh = parseFloat(getComputedStyle(box).lineHeight);
        return { sheetBottom: s.bottom, saveTop: save.top, saveBottom: save.bottom, seen: Math.min(b.bottom, foot.top) - Math.max(b.top, s.top), lh, active: document.activeElement === box };
      });
      expect(g.saveTop, `${label}: Save on the screen`).toBeGreaterThanOrEqual(0);
      expect(g.saveBottom, `${label}: Save above the keyboard`).toBeLessThanOrEqual(kbTop + 1);
      expect(g.sheetBottom, `${label}: sheet above the keyboard`).toBeLessThanOrEqual(kbTop + 1);
      expect(g.seen, `${label}: text box at least 3 lines in view (${g.seen} px, line ${g.lh} px)`).toBeGreaterThanOrEqual(3 * g.lh - 1);
    };
    await check('empty');
    await sheet.locator('[data-nt-text]').fill(Array.from({ length: 30 }, (_, i) => `line ${i + 1}`).join('\n'));
    await check('30 lines');
    await expect(page.locator('.tabbar-bottom')).toBeHidden();
    expect(await page.evaluate(() => scrollY)).toBe(0);
    await page.evaluate(() => (window as unknown as { __kb: (h: number) => void }).__kb(0));
    await expect(sheet).not.toHaveAttribute('data-nt-kb', '');
    await sheet.locator('[data-nt-close]').click();
    await page.locator('dialog [data-nt-discard]').click();
    await expect(sheet).toHaveCount(0);
    expect(await page.evaluate(() => scrollY), 'scroll position restored').toBe(y0);
    await page.context().close();
  });
}

test('V49-SHOTS: screenshots of the widget, the note sheet with the keyboard, Settings Sources (private folder, optional)', async ({ browser }) => {
  const dir = process.env.RIFQ_SHOTS;
  test.skip(!dir, 'RIFQ_SHOTS not set');
  mkdirSync(dir!, { recursive: true });
  test.setTimeout(300_000);
  for (const lang of LANGS) for (const dark of [false, true]) for (const [n, w, big, at] of [['390', 390, false, AFTERNOON], ['320', 320, false, AFTERNOON], ['1280', 1280, false, AFTERNOON], ['390-200', 390, true, AFTERNOON], ['390-evening', 390, false, EVENING]] as const) {
    const page = await open(browser, home(lang), { lang, w, dark, big, at });
    await page.waitForTimeout(300);
    await widget(page).screenshot({ path: `${dir}/widget-${lang}-${dark ? 'dark' : 'light'}-${n}.png` });
    await page.context().close();
  }
  for (const lang of LANGS) {
    let page = await open(browser, `${home(lang)}settings/sources/`, { lang });
    await page.locator('main').screenshot({ path: `${dir}/sources-${lang}.png` });
    await page.context().close();
    page = await open(browser, home(lang), { lang, prayer: null });
    await page.locator('[data-pr-card="invite"]').screenshot({ path: `${dir}/invite-${lang}.png` });
    await page.context().close();
    for (const [w, h, big] of [[320, 640, false], [390, 844, true]] as const) {
      page = await open(browser, `${home(lang)}18/`, { lang, w, h, big, kb: true, prayer: null });
      await openSheet(page, 3);
      await page.evaluate(() => (window as unknown as { __kb: (h: number) => void }).__kb(380));
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${dir}/sheet-kb-${lang}-${w}${big ? '-200' : ''}.png` });
      await page.context().close();
    }
  }
});
