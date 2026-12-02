// Kit v51.1 (D-462 A) in the browser: for 10 minutes after each of the five prayers begins, Home's
// widget (grid and list) and the Daily card keep that prayer highlighted with prayerNow in place of
// the countdown (the item reads "{prayer}, now"; nothing announced, D-368); then the next prayer and
// its countdown. Sunrise never. A fake clock drives the existing once-a-minute update; a jump of the
// clock with no timer (a phone asleep) is caught on visibilitychange. Times at the place (D-366 A),
// also with the device in another zone. No Arabic characters in this file: words come from strings.ts.
import type { Browser, Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { test, expect, hydrated } from './helpers.ts';
import { t, type Key, type Lang } from '../../src/core/strings.ts';
import { addDaysYmd, placeDate, PRAYER_KEYS, timeText, type PrayerName, type PrayerSettings } from '../../src/core/prayer.ts';
import { dayTimes } from '../../src/core/prayer-calc.ts';

const LANGS: Lang[] = ['ar', 'en'];
const home = (l: Lang) => (l === 'ar' ? '/' : '/en/');
const daily = (l: Lang) => `${home(l)}daily/`;
const TIPS = () => { try { localStorage.setItem('rifq.tips', '1p'); } catch { /* blocked */ } };
const TZ = 'Asia/Riyadh';
const PRAYER: PrayerSettings = { v: 1, p: { k: 'l', lat: 24.71, lon: 46.68, tz: TZ }, m: 'UmmAlQura', h: false, r: true, f: 12 };
const DATE = placeDate(new Date('2026-12-02T09:00:00Z'), TZ);
const T = dayTimes(PRAYER, DATE, 0).times;
const T2 = dayTimes(PRAYER, addDaysYmd(DATE, 1), 0).times;
const MIN = 60000;
const plus = (k: PrayerName, ms: number) => new Date(T[k]!.getTime() + ms);
const sep = (lang: Lang) => (lang === 'ar' ? String.fromCodePoint(0x60c) + ' ' : ', ');

type O = { lang: Lang; w?: number; dark?: boolean; zone?: string };
async function open(browser: Browser, path: string, o: O, at: Date): Promise<Page> {
  const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:8812', viewport: { width: o.w ?? 390, height: 844 }, timezoneId: o.zone ?? TZ, locale: o.lang });
  await ctx.addInitScript(TIPS);
  const items: [string, string][] = [['rifq.prayer', JSON.stringify(PRAYER)]];
  if (o.dark) items.push(['rifq.settings', JSON.stringify({ dark: true })]);
  await ctx.addInitScript((it) => { try { for (const [k, v] of it) localStorage.setItem(k, v); } catch { /* blocked */ } }, items);
  const page = await ctx.newPage();
  await page.clock.install({ time: at });
  await page.goto(path);
  await hydrated(page);
  // The widget's island loads when the browser is idle: wait for it, so its minute timer is set
  // before the clock is moved.
  if (!path.includes('daily')) await page.locator('[data-pr-widget] li[data-pr-tile]').first().waitFor();
  return page;
}
// Moves the page's clock to `at` (it also runs on its own between steps), firing the timers on the way.
async function to(page: Page, at: Date) {
  const n = await page.evaluate(() => Date.now());
  // At least 1 ms: when a slow load has already passed `at`, this still fires the timers now due.
  await page.clock.runFor(Math.max(1, at.getTime() - n));
}
const state = (page: Page) => page.locator('[data-pr-widget]').evaluate((w) => {
  const n = w.querySelector('li.pw-next');
  return {
    next: n?.getAttribute('data-pr-tile') ?? null,
    now: w.querySelector('[data-pr-now]')?.getAttribute('data-pr-now') ?? null,
    nows: w.querySelectorAll('[data-pr-now]').length,
    countdown: !!n?.querySelector('[data-pr-countdown]'),
    tomorrow: !!n?.querySelector('[data-pr-tomorrow]'),
  };
});
async function nowTile(page: Page, lang: Lang, k: PrayerName) {
  const tile = page.locator(`[data-pr-widget] li[data-pr-tile="${k}"]`);
  await expect(tile).toHaveAttribute('data-pr-now', k);
  await expect(tile).toHaveClass(/pw-next/);
  await expect(tile.locator('[data-pr-now-text]')).toHaveText(t(lang, 'prayerNow'));
  await expect(tile.locator('[data-pr-now-text]')).toHaveAttribute('aria-hidden', 'true');
  await expect(tile.locator('[data-pr-countdown]')).toHaveCount(0);
  await expect(tile.locator('[data-pr-next-sr]')).toHaveCount(0);
  await expect(tile.locator('[data-pr-now-sr]')).toHaveText(sep(lang) + t(lang, 'prayerNow'));
  await expect(tile.locator('.pw-tm')).toHaveAttribute('aria-hidden', 'true');
  // What a screen reader reads for the item: the name, then ", now".
  const read = await tile.evaluate((li) => {
    const out: string[] = [];
    const walk = (n: Node) => { if (n.nodeType === 3) out.push(n.textContent ?? ''); else if (n instanceof Element && n.getAttribute('aria-hidden') !== 'true') n.childNodes.forEach(walk); };
    walk(li);
    return out.join('');
  });
  expect(read).toBe(t(lang, PRAYER_KEYS[k] as Key) + sep(lang) + t(lang, 'prayerNow'));
  await expect(page.locator('[data-pr-widget] [aria-live]')).toHaveCount(0);
}

for (const lang of LANGS) for (const [w, dark] of [[390, false], [390, true], [300, false], [300, true]] as const) {
  test(`V51-15 (D-462 A): Fajr is "now" from its time to +9:59 on the minute clock, then Dhuhr (never Sunrise) with its countdown; no layout shift; ${lang} ${w} ${dark ? 'dark' : 'light'}`, async ({ browser }) => {
    const page = await open(browser, home(lang), { lang, w, dark }, plus('fajr', -30000));
    expect(await page.evaluate(() => document.documentElement.classList.contains('rifq-pw-list')), 'grid at 390, list at 300 (D-418 A)').toBe(w < 320);
    // Half a minute before Fajr (room for a slow load): Fajr is next with "in 0:01".
    expect(await state(page)).toMatchObject({ next: 'fajr', now: null, countdown: true });
    const box0 = (await page.locator('[data-pr-widget]').boundingBox())!;
    const below0 = await page.evaluate(() => (document.querySelector('[data-pr-widget]')!.parentElement!.nextElementSibling as HTMLElement | null)?.getBoundingClientRect().top ?? 0);
    // The minute tick at Fajr: "now".
    await to(page, plus('fajr', 100));
    await nowTile(page, lang, 'fajr');
    expect((await state(page)).nows).toBe(1);
    const box1 = (await page.locator('[data-pr-widget]').boundingBox())!;
    expect(box1.height, 'no layout shift').toBe(box0.height);
    expect(await page.evaluate(() => (document.querySelector('[data-pr-widget]')!.parentElement!.nextElementSibling as HTMLElement | null)?.getBoundingClientRect().top ?? 0)).toBe(below0);
    if (process.env.RIFQ_SHOTS) { mkdirSync(process.env.RIFQ_SHOTS, { recursive: true }); await page.locator('[data-pr-widget]').screenshot({ path: `${process.env.RIFQ_SHOTS}/now-${lang}-${w}-${dark ? 'dark' : 'light'}.png` }); }
    // +9:59: still "now".
    await to(page, plus('fajr', 9 * MIN + 59000));
    expect(await state(page)).toMatchObject({ next: 'fajr', now: 'fajr' });
    // +10:00 (the next minute tick): the next prayer is Dhuhr, never Sunrise, with one LTR isolate in its countdown.
    await to(page, plus('fajr', 10 * MIN + 100));
    await expect.poll(() => state(page)).toMatchObject({ next: 'dhuhr', now: null, nows: 0, countdown: true });
    const cd = page.locator('li.pw-next [data-pr-countdown]');
    await expect(cd.locator('bdi[dir="ltr"]'), 'FIND-FA').toHaveCount(1);
    const left = Math.ceil((T.dhuhr!.getTime() - plus('fajr', 10 * MIN).getTime() - 100) / MIN);
    await expect(cd).toHaveText(t(lang, 'countdown', { h: Math.floor(left / 60), mm: String(left % 60).padStart(2, '0') }));
    expect((await page.locator('[data-pr-widget]').boundingBox())!.height).toBe(box0.height);
    await page.context().close();
  });
}

for (const lang of LANGS) {
  test(`V51-16 (D-462 A): each of the five at its time and +9:59 is "now", at +10:00 not; Sunrise at its time and +5 is not; ${lang}`, async ({ browser }) => {
    const page = await open(browser, home(lang), { lang }, plus('fajr', 0));
    for (const k of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const) {
      for (const [ms, now] of [[0, true], [9 * MIN + 59000, true], [10 * MIN, false]] as const) {
        await page.clock.setFixedTime(plus(k, ms));
        await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
        await expect.poll(async () => (await state(page)).now, `${k} +${ms}`).toBe(now ? k : null);
      }
    }
    for (const ms of [0, 5 * MIN]) {
      await page.clock.setFixedTime(plus('sunrise', ms));
      await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      await expect.poll(() => state(page)).toMatchObject({ next: 'dhuhr', now: null, countdown: true });
    }
    await page.context().close();
  });

  test(`V51-17 (D-462 A): Isha "now", then tomorrow's Fajr with its tag and countdown; a clock jump with no timer (sleep) is caught on resume; ${lang}`, async ({ browser }) => {
    const page = await open(browser, home(lang), { lang }, plus('isha', -30000));
    await to(page, plus('isha', 100));
    await nowTile(page, lang, 'isha');
    // Asleep: the clock moves 20 minutes with no timer; on resume the widget is right at once.
    await page.clock.setSystemTime(plus('isha', 20 * MIN));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect.poll(() => state(page)).toMatchObject({ next: 'fajr', now: null, tomorrow: true, countdown: true });
    await expect(page.locator('li.pw-next [data-pr-time]')).toHaveText(timeText(lang, T2.fajr!, TZ, 12));
    await page.context().close();
  });

  test(`V51-18 (D-462 A, D-366 A): the device in another zone: the place's Maghrib is "now" for 10 minutes; the Daily card's tag reads prayerNow, then Isha "next"; ${lang}`, async ({ browser }) => {
    const page = await open(browser, home(lang), { lang, zone: 'America/New_York' }, plus('maghrib', 3 * MIN));
    await expect(page.locator('[data-pr-zone]')).toHaveCount(1);
    await nowTile(page, lang, 'maghrib');
    await page.goto(daily(lang));
    await hydrated(page);
    const row = page.locator('tr[data-pr-row="maghrib"]');
    await expect(row).toHaveClass(/pry-next/);
    await expect(row.locator('[data-pr-tag]')).toHaveText(t(lang, 'prayerNow'));
    await expect(row.locator('[data-pr-tag]')).toHaveAttribute('data-pr-now', 'maghrib');
    const h0 = (await page.locator('[data-pr-table]').boundingBox())!.height;
    await to(page, plus('maghrib', 10 * MIN + 100));
    await expect(page.locator('tr[data-pr-next-row]')).toHaveAttribute('data-pr-row', 'isha');
    await expect(page.locator('tr[data-pr-row="isha"] [data-pr-tag]')).toHaveText(t(lang, 'nextMarker'));
    await expect(page.locator('[data-pr-now]')).toHaveCount(0);
    expect((await page.locator('[data-pr-table]').boundingBox())!.height, 'no layout shift').toBe(h0);
    await page.context().close();
  });
}
