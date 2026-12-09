// Kit v56 in the browser: duas and adhkar audio (RQ-014 v1.3, D-580). No Arabic, no dua text here; the
// audio host is answered by the tests (route), never contacted.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect, hydrated, BUILD, MOBILE, clickLink } from './helpers.ts';
import type { DuasView } from '../../scripts/duas-build.ts';
import type { AudioMap } from '../../src/core/duas-audio.ts';
import type { Browser, BrowserContext, Page, Route } from '@playwright/test';
import { STRINGS } from '../../src/core/strings.ts';
import { wav } from './audio-helpers.ts';

const VIEW_PATH = join(BUILD, 'duas-view.json');
const view: DuasView | null = existsSync(VIEW_PATH) ? JSON.parse(readFileSync(VIEW_PATH, 'utf8')) : null;
const HOST = 'https://www.hisnmuslim.com';

// Open question 6: the dev page's CORS GET check reports PASS when the host lets the page read the
// body (CORS header), FAIL when it does not; only after a tap; lengths only.
for (const cors of [true, false]) {
  test(`V56-01 (OQ6): /dev/duas-audio-check/ CORS GET check after a tap: ${cors ? 'readable, PASS' : 'not readable, FAIL'}`, async ({ browser }) => {
    test.skip(!view?.audio?.length, 'needs the duas with their audio links (development build)');
    const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:8812' });
    let gets = 0;
    await ctx.route(`${HOST}/**`, (r) => { if (r.request().method() === 'GET') gets++; return r.fulfill({ status: 200, headers: { 'content-type': 'audio/mpeg', 'access-control-allow-origin': cors ? '*' : 'https://example.invalid' }, body: Buffer.alloc(1234, 1) }); });
    const page = await ctx.newPage();
    await page.goto('/dev/duas-audio-check/');
    await hydrated(page);
    expect(gets, 'nothing before a tap').toBe(0);
    await page.locator('[data-da-cors]').click();
    await expect(page.locator('[data-da-cors-verdict]')).toHaveText(cors ? 'PASS: readable' : 'FAIL: not readable', { timeout: 20000 });
    await expect(page.locator('[data-da-cors-row]')).toHaveCount(5);
    expect(gets).toBe(cors ? 5 : 5);
    if (cors) for (const t of await page.locator('[data-da-cors-row] td:nth-child(5)').allTextContents()) expect(t).toBe('1234');
    await page.locator('[data-da-export]').click();
    const ex = JSON.parse(await page.locator('[data-da-out]').inputValue());
    expect(ex.corsGet).toHaveLength(5);
    for (const k of ['key', 'url', 'readable']) expect(ex.corsGet[0]).toHaveProperty(k);
    await ctx.close();
  });
}

// ----- RQ-014 v1.3 duas audio (build with --duas-audio; the host answered here with a made-up silent WAV) -----
const MAP_PATH = join(BUILD, 'duas-audio-map.json');
const map: AudioMap | null = existsSync(MAP_PATH) ? JSON.parse(readFileSync(MAP_PATH, 'utf8')) : null;
const SITE = join(BUILD, 'site');
const AR = STRINGS.ar;
const needAudio = () => test.skip(!map, 'needs a build with --duas-audio');
type Hits = { url: string; method: string; range: string }[];
// The host: each file answers with a WAV of `ms` (per URL), with CORS unless told not to, Range supported.
// Kit v58.1 (D-707 A): the answer has the byte size the build recorded for that URL (the WAV padded
// with zeros), since a saved file of another size is refused; size() can give another size.
const recorded = (u: string): number | null => { if (!map) return null; for (const e of [...Object.values(map.items), ...Object.values(map.chapters)]) if (e[0] === u) return e[1]; return null; };
async function host(ctx: BrowserContext, o: { ms?: (u: string) => number; cors?: boolean; fail?: (u: string, n: number) => 'abort' | 404 | 'offline' | null; size?: (u: string) => number | null } = {}): Promise<Hits> {
  const hits: Hits = [];
  await ctx.route(`${HOST}/**`, async (route: Route) => {
    const req = route.request();
    const u = req.url();
    hits.push({ url: u, method: req.method(), range: req.headers()['range'] ?? '' });
    const f = o.fail?.(u, hits.filter((h) => h.url === u).length) ?? null;
    if (f === 'offline') { await ctx.setOffline(true); return route.abort('internetdisconnected'); }
    if (f === 'abort') return route.abort('failed');
    if (f === 404) return route.fulfill({ status: 404, body: 'no', headers: { 'access-control-allow-origin': '*' } });
    const w = wav(o.ms?.(u) ?? 1000), n = (o.size ?? recorded)(u);
    const body = n === null ? w : n >= w.length ? Buffer.concat([w, Buffer.alloc(n - w.length)]) : w.subarray(0, n);
    // A refusal names another origin: Playwright adds an allowing header to a fulfilled cross-origin answer that has none.
    const cors: Record<string, string> = { 'access-control-allow-origin': o.cors === false ? 'https://example.invalid' : '*' };
    const m = /bytes=(\d+)-(\d*)/.exec(req.headers()['range'] ?? '');
    if (!m) return route.fulfill({ status: 200, body, headers: { 'content-type': 'audio/wav', 'accept-ranges': 'bytes', 'content-length': String(body.length), ...cors } });
    const a = Number(m[1]), z = m[2] ? Math.min(Number(m[2]), body.length - 1) : body.length - 1;
    return route.fulfill({ status: 206, body: body.subarray(a, z + 1), headers: { 'content-type': 'audio/wav', 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${z}/${body.length}`, ...cors } });
  });
  return hits;
}
async function ctxOf(browser: Browser, sw = false, init?: () => void): Promise<BrowserContext> {
  const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:8812', viewport: MOBILE, serviceWorkers: sw ? 'allow' : 'block' });
  await ctx.addInitScript(() => {
    (window as any).__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => (window as any).__csp.push(e.violatedDirective + ' ' + e.blockedURI));
    try { if (localStorage.getItem('rifq.tips') === null) localStorage.setItem('rifq.tips', '1'); } catch { /* blocked */ }
  });
  if (init) await ctx.addInitScript(init);
  return ctx;
}
const csp = (page: Page) => page.evaluate(() => (window as any).__csp as string[]);
const engine = (page: Page) => page.evaluate(() => { const a = document.querySelector('audio[data-audio]') as HTMLAudioElement; return { paused: a.paused, src: a.currentSrc, mini: document.querySelector('[data-mini-player]')?.getAttribute('data-mini-dua') ?? null, id: Number(document.querySelector('[data-mini-player]')?.getAttribute('data-id') ?? 0), phase: document.querySelector('[data-mini-player]')?.getAttribute('data-phase') ?? null }; });
const ready = async (page: Page) => { await hydrated(page); await page.waitForFunction(() => !document.querySelector('[data-du-audio][data-pending], [data-du-chapter-play][data-pending]')); };
const fileOf = (u: string) => u.replace(`${HOST}/audio/ar/`, '');
const itemUrl = (id: number) => map!.items[id][0];
const chUrl = (c: number) => map!.chapters[c][0];
const keys = (page: Page) => page.evaluate(async () => (await caches.has('rifq-duas-audio-v1')) ? (await (await caches.open('rifq-duas-audio-v1')).keys()).map((r) => r.url) : []);
const pageKeys = (page: Page) => page.evaluate(async () => { const out: string[] = []; for (const k of await caches.keys()) if (k.startsWith('rifq-duas-pages-')) for (const r of await (await caches.open(k)).keys()) out.push(new URL(r.url).pathname); return out; });

test('V56-02 (AC93 to AC97, AC113, P-17): Plays in the built pages; ids only; the D-600 B headers', async () => {
  needAudio();
  let items = 0, chapters = 0;
  for (const c of view!.chapters) {
    const html = readFileSync(join(SITE, 'duas', String(c.id), 'index.html'), 'utf8');
    items += (html.match(/data-du-audio="\d+"/g) ?? []).length;
    if (html.includes('data-du-chapter-play=')) chapters++;
    expect(html, `chapter ${c.id}: no URL of the host's files (P-17)`).not.toMatch(/hisnmuslim\.com\/audio\//);
  }
  expect(items).toBe(264);
  expect(chapters).toBe(130);
  for (const c of [1, 28]) expect(readFileSync(join(SITE, 'duas', String(c), 'index.html'), 'utf8')).not.toContain('data-du-chapter-play=');
  expect(readFileSync(join(SITE, 'duas', '52', 'index.html'), 'utf8')).toContain('data-du-chapter-play="52"');
  for (const id of [4, 101]) {
    const c = view!.items.find((x) => x.id === id)!.chapter;
    const html = readFileSync(join(SITE, 'duas', String(c), 'index.html'), 'utf8');
    expect(html).not.toContain(`data-du-audio="${id}"`);
  }
  expect(readFileSync(join(SITE, 'duas', String(view!.items.find((x) => x.id === 153)!.chapter), 'index.html'), 'utf8')).not.toContain('data-du-audio="153"');
  // AC97: no dua Play on the hub, Saved or Settings.
  for (const f of ['duas/index.html', 'saved/index.html', 'settings/index.html', 'en/duas/index.html']) if (existsSync(join(SITE, f))) expect(readFileSync(join(SITE, f), 'utf8'), f).not.toMatch(/data-du-audio=|data-du-chapter-play=/);
  // AC113 (D-600 B): every page: media-src with the host and blob:, connect-src without it; the duas pages: connect-src with it.
  const h = readFileSync(join(SITE, '_headers'), 'utf8');
  const rule = (r: string) => { const i = h.indexOf(`${r}\n`); return h.slice(i, h.indexOf('\n/', i + 1) > 0 ? h.indexOf('\n/', i + 1) : undefined); };
  const all = /Content-Security-Policy: ([^\n]+)/.exec(rule('/*'))![1];
  expect(all).toMatch(/media-src [^;]*https:\/\/www\.hisnmuslim\.com blob:/);
  expect(all).toMatch(/connect-src 'self';/);
  expect(all).toMatch(/worker-src 'self'/);
  for (const r of ['/duas/*', '/en/duas/*']) expect(/Content-Security-Policy: ([^\n]+)/.exec(rule(r))![1]).toMatch(/connect-src 'self' https:\/\/www\.hisnmuslim\.com/);
  expect(h).not.toContain('http://www.hisnmuslim.com');
  expect(existsSync(join(SITE, 'duas', 'sw.js')) && existsSync(join(SITE, 'en', 'duas', 'sw.js')) && existsSync(join(SITE, 'duas', 'audio-map.json'))).toBe(true);
});

test('V56-03 (AC98, AC101, AC104, AC108, AC109): item Play on chapter 1 plays its items in id order, skips the Q item and ends', async ({ browser }) => {
  needAudio();
  const ctx = await ctxOf(browser);
  const hits = await host(ctx, { ms: () => 1000 });
  const page = await ctx.newPage();
  await page.goto('/duas/1/');
  await ready(page);
  await page.mouse.wheel(0, 800);
  await page.waitForTimeout(300);
  expect(hits, 'AC98: nothing before a Play').toEqual([]);
  const before = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])));
  const order = map!.order[1];
  expect(order).not.toContain(4);
  const first = page.locator(`[data-du-audio="${order[0]}"]`);
  await expect(first).toHaveAttribute('aria-label', AR.hisnPlay.replace('{n}', String(order[0])));
  // AC93: first in its row, 44 px.
  expect(await first.evaluate((b) => b.parentElement!.firstElementChild === b)).toBe(true);
  const bb = (await first.boundingBox())!;
  expect(bb.width).toBeGreaterThanOrEqual(44); expect(bb.height).toBeGreaterThanOrEqual(44);
  await first.click();
  await expect(page.locator('[data-mini-player][data-mini-dua="item"]')).toBeVisible();
  await expect(first).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-mini-dua-sub]')).toHaveText(AR.hisnNumber.replace('{n}', String(order[0])));
  await expect(page.locator('[data-mini-player]')).toHaveAttribute('data-phase', 'ended', { timeout: 20000 });
  await expect(page.locator('[data-mini-state]')).toHaveText(AR.miniDuaEnded);
  const got = [...new Set(hits.map((x) => fileOf(x.url)))];
  expect(got).toEqual(order.map((id) => fileOf(itemUrl(id))));
  expect(await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])))).toEqual(before);
  // AC104: no surah, ayah or reciter line.
  expect(await page.locator('[data-mini-player] [data-mini-surah], [data-mini-player] [data-mini-ayah], [data-mini-player] [data-mini-reciter]').count()).toBe(0);
  expect(await csp(page)).toEqual([]);
  await ctx.close();
});

test('V56-04 (AC102, AC104, AC106): item mode previous and next in the chapter; the lock screen title and handlers', async ({ browser }) => {
  needAudio();
  const ctx = await ctxOf(browser);
  await host(ctx, { ms: () => 30000 });
  const page = await ctx.newPage();
  await page.goto('/duas/27/');
  await ready(page);
  const order = map!.order[27];
  expect(order.length).toBe(24);
  await page.locator(`[data-du-audio="${order[0]}"]`).click();
  await expect.poll(async () => (await engine(page)).paused).toBe(false);
  // Kit v57.1 (D-682 B): Previous, Next and Go to the item are in the More sheet in item mode.
  await page.locator('[data-mini-more]').click();
  await expect(page.locator('[data-mini-prev]')).toBeDisabled();
  await page.locator('[data-mini-next]').click();
  await expect.poll(async () => (await engine(page)).id).toBe(order[1]);
  await expect.poll(() => page.evaluate(() => navigator.mediaSession.metadata?.title)).toBe(`${AR.hisnNumber.replace('{n}', String(order[1]))} · ${view!.chapters.find((c) => c.id === 27)!.titleAr}`);
  expect(await page.evaluate(() => navigator.mediaSession.metadata?.artist)).toBe(AR.duaAudioCredit);
  await page.locator('[data-mini-prev]').click();
  await expect.poll(async () => (await engine(page)).id).toBe(order[0]);
  // AC110: More shows the credit and a link to the sources.
  await expect(page.locator('[data-mini-dua-credit]')).toHaveText(AR.duaAudioCredit);
  await expect(page.locator('[data-mini-dua-sources]')).toHaveAttribute('href', '/settings/sources/');
  await page.keyboard.press('Escape');
  // AC105: go to the playing item from another page.
  await clickLink(page, '/duas/');
  await page.waitForURL('**/duas/');
  await page.locator('[data-mini-more]').click();
  await page.locator('dialog[data-mini-sheet] [data-mini-go]').click();
  await page.waitForURL(`**/duas/27/#h${order[0]}`);
  await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe(`h${order[0]}`);
  expect(await csp(page)).toEqual([]);
  await ctx.close();
});

test('V56-05 (AC103, AC104, AC106): chapter Play plays the chapter file to its end; no previous or next', async ({ browser }) => {
  needAudio();
  const ctx = await ctxOf(browser);
  const hits = await host(ctx, { ms: () => 2000 });
  const page = await ctx.newPage();
  await page.goto('/duas/27/');
  await ready(page);
  const cp = page.locator('[data-du-chapter-play="27"]');
  await expect(cp).toContainText(AR.duaPlayChapter);
  await cp.click();
  await expect(page.locator('[data-mini-player][data-mini-dua="chapter"]')).toBeVisible();
  await expect(page.locator('[data-mini-prev], [data-mini-next]')).toHaveCount(0);
  await expect(page.locator('[data-mini-dua-sub]')).toHaveText(AR.miniDuaWhole);
  await expect(page.locator('[data-mini-dua-time]')).toBeVisible();
  await expect.poll(() => page.evaluate(() => navigator.mediaSession.metadata?.title)).toBe(`${view!.chapters.find((c) => c.id === 27)!.titleAr} · ${AR.miniDuaWhole}`);
  await expect(page.locator('[data-mini-player]')).toHaveAttribute('data-phase', 'ended', { timeout: 15000 });
  expect([...new Set(hits.map((h) => fileOf(h.url)))]).toEqual([fileOf(chUrl(27))]);
  // Switching: an item Play during chapter play stops the chapter (AC99: one sound).
  await cp.click();
  await expect.poll(async () => (await engine(page)).paused).toBe(false);
  await page.locator(`[data-du-audio="${map!.order[27][3]}"]`).click();
  await expect.poll(async () => (await engine(page)).mini).toBe('item');
  expect(await page.locator('audio').count()).toBe(1);
  await ctx.close();
});

test('V56-06 (AC100): two tabs: playing in one pauses the other', async ({ browser }) => {
  needAudio();
  const ctx = await ctxOf(browser);
  await host(ctx, { ms: () => 30000 });
  const a = await ctx.newPage(), b = await ctx.newPage();
  for (const p of [a, b]) { await p.goto('/duas/27/'); await ready(p); }
  await a.locator('[data-du-chapter-play="27"]').click();
  await expect.poll(async () => (await engine(a)).paused).toBe(false);
  await b.locator(`[data-du-audio="${map!.order[27][0]}"]`).click();
  await expect.poll(async () => (await engine(b)).paused).toBe(false);
  await expect.poll(async () => (await engine(a)).paused).toBe(true);
  await ctx.close();
});

test('V56-07 (AC114 a, b, c; D-600 B): in-place moves keep a dua playing; a dua page reached in place from the reader plays with no CSP violation', async ({ browser }) => {
  needAudio();
  const ctx = await ctxOf(browser);
  await host(ctx, { ms: () => 60000 });
  const page = await ctx.newPage();
  // (a)
  await page.goto('/duas/27/');
  await ready(page);
  await page.locator(`[data-du-audio="${map!.order[27][0]}"]`).click();
  await expect.poll(async () => (await engine(page)).paused).toBe(false);
  for (const to of ['/1/', '/settings/', '/privacy/', '/duas/27/']) {
    await clickLink(page, to);
    await page.waitForURL(`**${to}`);
    expect((await engine(page)).paused, `still playing on ${to}`).toBe(false);
  }
  // (b) reader first, then a duas page in place, item Play; (c) chapter Play.
  const p2 = await ctx.newPage();
  await p2.goto('/1/');
  await hydrated(p2);
  await clickLink(p2, '/duas/90/');
  await p2.waitForURL('**/duas/90/');
  await ready(p2);
  await p2.locator(`[data-du-audio="${map!.order[90][0]}"]`).click();
  await expect.poll(async () => (await engine(p2)).paused).toBe(false);
  await p2.locator('[data-du-chapter-play="90"]').click();
  await expect.poll(async () => (await engine(p2)).mini).toBe('chapter');
  await expect.poll(async () => (await engine(p2)).paused).toBe(false);
  for (const p of [page, p2]) expect(await csp(p)).toEqual([]);
  await ctx.close();
});

test('V56-08 (AC132, D-575 A): a failing item says duaAudioUnavailable once, the button returns to Play and auto-next stops', async ({ browser }) => {
  needAudio();
  const ctx = await ctxOf(browser);
  const order = map!.order[27];
  const hits = await host(ctx, { ms: () => 800, fail: (u) => (u === itemUrl(order[1]) ? 404 : null) });
  const page = await ctx.newPage();
  await page.goto('/duas/27/');
  await ready(page);
  await page.locator(`[data-du-audio="${order[0]}"]`).click();
  await expect(page.locator('[data-mini-player]')).toHaveAttribute('data-phase', 'failed', { timeout: 15000 });
  await expect(page.locator('[data-mini-state]')).toHaveText(AR.duaAudioUnavailable);
  await expect(page.locator(`[data-du-audio="${order[1]}"]`)).toHaveAttribute('aria-pressed', 'false');
  await page.waitForTimeout(1500);
  expect(hits.some((h) => h.url === itemUrl(order[2])), 'no jump past the failed item').toBe(false);
  await ctx.close();
});

test('V56-09 (AC116, AC117, AC119, AC120, AC129, AC131): save 91 and 90 offline (shared chapter file), remove 90, clear in Settings', async ({ browser }) => {
  needAudio();
  const ctx = await ctxOf(browser, true, () => { (window as any).__persist = 0; const s = navigator.storage; if (s?.persist) { const o = s.persist.bind(s); (s as any).persist = () => { (window as any).__persist++; return o(); }; } });
  const hits = await host(ctx, { ms: () => 1000 });
  const page = await ctx.newPage();
  const lsBefore = async () => page.evaluate(() => Object.keys(localStorage).sort());
  for (const c of [91, 90]) {
    await page.goto(`/duas/${c}/`);
    await ready(page);
    const box = page.locator(`[data-du-save-box="${c}"]`);
    await expect(box).toHaveAttribute('data-state', 'none');
    const n0 = hits.length;
    await page.locator('[data-du-save-btn]').click();
    await expect(page.locator('[data-du-save-confirm]')).toBeVisible();
    await expect(page.locator('[data-du-save-body]')).toHaveText(AR.duaSaveConfirmBody.replace('{size}', (await box.getAttribute('data-mb'))!));
    expect(hits.length, 'AC116: no request before the confirm').toBe(n0);
    const ls0 = await lsBefore();
    await page.locator('[data-du-save-yes]').click();
    await expect(box).toHaveAttribute('data-state', 'saved', { timeout: 20000 });
    await expect(page.locator('[data-du-save-status]')).toHaveText(AR.duaSavedOffline);
    expect(await lsBefore(), 'AC131: no new localStorage key').toEqual(ls0);
    await expect.poll(() => page.evaluate(() => (window as any).__persist), { message: 'AC129: persist() on the first save only' }).toBe(c === 91 ? 1 : 0);
  }
  const k = await keys(page);
  expect(k.filter((u) => u.startsWith(HOST)).sort()).toEqual([...new Set([...map!.order[90].map(itemUrl), ...map!.order[91].map(itemUrl), chUrl(90), chUrl(91)])].sort());
  expect(chUrl(90)).toBe(chUrl(91));
  expect(hits.filter((h) => h.url === chUrl(90)).length, 'P-20: the shared file fetched once').toBe(1);
  // AC119: remove 90; the file 91 still needs stays.
  await page.locator('[data-du-remove]').click();
  await expect(page.locator('[data-du-save-box="90"]')).toHaveAttribute('data-state', 'none');
  const k2 = await keys(page);
  expect(k2).toContain(chUrl(91));
  for (const id of map!.order[90]) expect(k2).not.toContain(itemUrl(id));
  // AC120: Settings.
  await page.goto('/settings/');
  await hydrated(page);
  await expect(page.locator('[data-du-audio-count]')).toContainText('1');
  // Kit v58.1 (D-698 A, V58-H1): no unlabelled storage estimate line under it.
  await expect(page.locator('[data-du-audio-estimate]')).toHaveCount(0);
  expect(await page.locator('[data-du-audio-settings]').innerText()).not.toMatch(/\d\s*\/\s*[\d.]+\s*MB/);
  await page.locator('[data-du-audio-clear]').click();
  await page.locator('[data-du-clear-confirm]').click();
  await expect(page.locator('[data-du-audio-status]')).toHaveText(AR.duaAudioCleared);
  expect(await keys(page)).toEqual([]);
  await ctx.close();
});

test('V56-10 (AC118, AC127, D-572 A): a saved chapter plays from the device offline and opens with no connection; chapter 1 pages are not kept', async ({ browser }) => {
  needAudio();
  const ctx = await ctxOf(browser, true);
  const hits = await host(ctx, { ms: () => 1500 });
  const page = await ctx.newPage();
  for (const c of [52, 1]) {
    await page.goto(`/duas/${c}/`);
    await ready(page);
    await page.locator('[data-du-save-btn]').click();
    await page.locator('[data-du-save-yes]').click();
    await expect(page.locator(`[data-du-save-box="${c}"]`)).toHaveAttribute('data-state', 'saved', { timeout: 20000 });
  }
  await expect.poll(() => pageKeys(page), { timeout: 20000 }).toContain('/duas/52/');
  // The worker keeps the page first, then the files it loads: wait until the list stops growing.
  let last = -1;
  await expect.poll(async () => { const n = (await pageKeys(page)).length; const same = n === last; last = n; return same && n > 1; }, { timeout: 30000, intervals: [1500] }).toBe(true);
  expect(await pageKeys(page)).not.toContain('/duas/1/');
  // AC114 (c): a saved (blob:) file on a duas page reached in place from the reader: no CSP violation.
  const p0 = await ctx.newPage();
  await p0.goto('/1/');
  await hydrated(p0);
  await clickLink(p0, '/duas/52/');
  await p0.waitForURL('**/duas/52/');
  await ready(p0);
  await p0.locator('[data-du-chapter-play="52"]').click();
  await expect.poll(async () => (await engine(p0)).src).toMatch(/^blob:/);
  await expect.poll(async () => (await engine(p0)).paused).toBe(false);
  expect(await csp(p0)).toEqual([]);
  await p0.close();
  // Offline, with the page open: Chapter Play plays the saved copy through blob:, no request to the host.
  await page.goto('/duas/52/');
  await ready(page);
  await ctx.setOffline(true);
  const n0 = hits.length;
  await page.locator('[data-du-chapter-play="52"]').click();
  await expect.poll(async () => (await engine(page)).src).toMatch(/^blob:/);
  await expect(page.locator('[data-mini-dua-saved]')).toHaveText(AR.miniDuaSaved);
  expect(hits.length).toBe(n0);
  // Offline, no page open: a new tab opens the saved chapter from the service worker.
  await page.close();
  const p2 = await ctx.newPage();
  await p2.goto('/duas/52/');
  await expect(p2.locator('[data-du-title]')).toBeVisible();
  await ready(p2);
  await p2.locator('[data-du-chapter-play="52"]').click();
  await expect.poll(async () => (await engine(p2)).src).toMatch(/^blob:/);
  // Not saved and offline: unavailable.
  const p3 = await ctx.newPage();
  const r3 = await p3.goto('/duas/27/').catch(() => null);
  expect(r3 === null || !r3.ok(), 'an unsaved chapter does not open offline').toBe(true);
  await ctx.setOffline(false);
  // AC127: an evicted file streams when online; the chapter then shows not complete.
  await p2.evaluate(async (u) => { await (await caches.open('rifq-duas-audio-v1')).delete(u); }, chUrl(52));
  await p2.goto('/duas/52/');
  await ready(p2);
  await expect(p2.locator('[data-du-save-box="52"]')).toHaveAttribute('data-state', 'incomplete');
  await p2.locator('[data-du-chapter-play="52"]').click();
  await expect.poll(async () => (await engine(p2)).src).toBe(chUrl(52));
  // Try again fetches only the missing file (AC123).
  const n1 = hits.filter((h) => h.method === 'GET' && !h.range).length;
  await p2.locator('[data-du-retry]').click();
  await expect(p2.locator('[data-du-save-box="52"]')).toHaveAttribute('data-state', 'saved', { timeout: 20000 });
  expect(hits.filter((h) => h.method === 'GET' && !h.range).length - n1).toBeLessThanOrEqual(1);
  await ctx.close();
});

test('V56-11 (AC123, AC125, AC126, AC128): network cut, CORS refusal, blocked storage, a URL no longer current', async ({ browser }) => {
  needAudio();
  // Network cut on the second file: not complete; Try again fetches the rest.
  const c1 = await ctxOf(browser, true);
  const order = map!.order[27];
  let cut = true;
  const hits = await host(c1, { ms: () => 500, fail: (u) => (cut && u === itemUrl(order[1]) ? 'offline' : null) });
  const p1 = await c1.newPage();
  await p1.goto('/duas/27/');
  await ready(p1);
  await p1.locator('[data-du-save-btn]').click();
  await p1.locator('[data-du-save-yes]').click();
  await expect(p1.locator('[data-du-save-box="27"]')).toHaveAttribute('data-state', 'incomplete', { timeout: 20000 });
  expect(await keys(p1)).toContain(itemUrl(order[0]));
  cut = false;
  await c1.setOffline(false);
  await p1.locator('[data-du-retry]').click();
  await expect(p1.locator('[data-du-save-box="27"]')).toHaveAttribute('data-state', 'saved', { timeout: 60000 });
  expect(hits.filter((h) => h.url === itemUrl(order[0])).length, 'the saved file is not fetched again').toBe(1);
  // AC128: a saved URL no longer in the map is deleted at the next load.
  await p1.evaluate(async ([stale, cur]) => { const c = await caches.open('rifq-duas-audio-v1'); const r = await c.match(cur); await c.put(stale, r!); await c.delete(cur); }, [`${HOST}/audio/ar/ar_7esn_AlMoslem_by_Doors_999.mp3`, chUrl(27)]);
  await p1.reload();
  await ready(p1);
  await expect(p1.locator('[data-du-save-box="27"]')).toHaveAttribute('data-state', 'incomplete');
  expect(await keys(p1)).not.toContain(`${HOST}/audio/ar/ar_7esn_AlMoslem_by_Doors_999.mp3`);
  await c1.close();
  // AC125: no CORS: the attempt is deleted, duaSaveFailed, not saved.
  const c2 = await ctxOf(browser, true);
  await host(c2, { cors: false });
  const p2 = await c2.newPage();
  await p2.goto('/duas/90/');
  await ready(p2);
  await p2.locator('[data-du-save-btn]').click();
  await p2.locator('[data-du-save-yes]').click();
  await expect(p2.locator('[data-du-save-alert]')).toHaveText(AR.duaSaveFailed, { timeout: 20000 });
  await expect(p2.locator('[data-du-save-box="90"]')).toHaveAttribute('data-state', 'none');
  expect((await keys(p2)).filter((u) => u.startsWith(HOST))).toEqual([]);
  await c2.close();
  // Kit v58.1 (D-707 A): a file whose size is not the recorded one is refused: duaSaveFailed, nothing kept.
  const c4 = await ctxOf(browser, true);
  await host(c4, { size: (u) => (recorded(u) ?? 1000) + 1 });
  const p4 = await c4.newPage();
  await p4.goto('/duas/90/');
  await ready(p4);
  await p4.locator('[data-du-save-btn]').click();
  await p4.locator('[data-du-save-yes]').click();
  await expect(p4.locator('[data-du-save-alert]')).toHaveText(AR.duaSaveFailed, { timeout: 20000 });
  await expect(p4.locator('[data-du-save-box="90"]')).toHaveAttribute('data-state', 'none');
  expect((await keys(p4)).filter((u) => u.startsWith(HOST))).toEqual([]);
  await c4.close();
  // AC126: storage blocked: the button is disabled with duaSaveBlocked; streaming works.
  const c3 = await ctxOf(browser, false, () => { Object.defineProperty(window, 'caches', { get() { throw new DOMException('blocked', 'SecurityError'); } }); });
  await host(c3);
  const p3 = await c3.newPage();
  await p3.goto('/duas/90/');
  await ready(p3);
  await expect(p3.locator('[data-du-save-box="90"]')).toHaveAttribute('data-state', 'blocked');
  await expect(p3.locator('[data-du-save-btn]')).toBeDisabled();
  await expect(p3.locator('[data-du-save-blocked]')).toHaveText(AR.duaSaveBlocked);
  await p3.locator(`[data-du-audio="${map!.order[90][0]}"]`).click();
  await expect.poll(async () => (await engine(p3)).src).toBe(itemUrl(map!.order[90][0]));
  await c3.close();
});

test('V56-12 (D-572 A): a worker taking over deletes older page caches and keeps the saved chapters again', async ({ browser }) => {
  needAudio();
  const ctx = await ctxOf(browser, true);
  await host(ctx);
  const page = await ctx.newPage();
  // Before any worker: chapter 52 saved (its marker and file) and a page cache of an older build.
  await page.goto('/settings/');
  await hydrated(page);
  await page.evaluate(async ([u, mark]) => {
    const a = await caches.open('rifq-duas-audio-v1');
    await a.put(u, new Response('x'));
    await a.put(mark, new Response(JSON.stringify([u])));
    await (await caches.open('rifq-duas-pages-0000000000000000')).put('/duas/52/', new Response('old'));
  }, [chUrl(52), `${new URL(page.url()).origin}/duas/saved-chapter/52`]);
  await page.goto('/duas/52/');
  await ready(page);
  await expect(page.locator('[data-du-save-box="52"]')).toHaveAttribute('data-state', 'saved');
  await expect.poll(() => page.evaluate(async () => (await caches.keys()).filter((k) => k.startsWith('rifq-duas-pages-'))), { timeout: 20000 }).toHaveLength(1);
  expect(await page.evaluate(async () => (await caches.keys()).includes('rifq-duas-pages-0000000000000000'))).toBe(false);
  await expect.poll(() => pageKeys(page), { timeout: 20000 }).toContain('/duas/52/');
  expect(await page.evaluate(async () => { for (const k of await caches.keys()) if (k.startsWith('rifq-duas-pages-')) return (await (await (await caches.open(k)).match('/duas/52/'))!.text()).includes('data-du-title'); return false; })).toBe(true);
  await ctx.close();
});

test('V56-13 (AC111, AC112, AC133): sources and privacy items; a CSP-blocked file says unavailable and logs csp in a development build', async ({ browser }) => {
  needAudio();
  const ctx = await ctxOf(browser);
  await host(ctx);
  const page = await ctx.newPage();
  await page.goto('/settings/sources/');
  const order = await page.evaluate(() => [...document.querySelectorAll('[data-src-duas-item], [data-src-duas-audio]')].map((e) => e.hasAttribute('data-src-duas-audio') ? 'audio' : 'duas'));
  expect(order).toEqual(['duas', 'audio']);
  await expect(page.locator('[data-src-duas-audio]')).toHaveText(AR.duasAudioSourceItem);
  await page.goto('/privacy/');
  await expect(page.locator('[data-pv-item="duas-audio"]')).toContainText(AR.pvDuasAudioL);
  // AC133: the page's policy without the host (as a page first loaded before --duas-audio).
  await ctx.route('**/duas/90/', async (r) => { const res = await r.fetch(); const h = res.headers(); h['content-security-policy'] = h['content-security-policy'].replace(/ https:\/\/www\.hisnmuslim\.com blob:/, ''); await r.fulfill({ response: res, headers: h }); });
  const warns: string[] = [];
  page.on('console', (m) => { if (m.type() === 'warning') warns.push(m.text()); });
  await page.goto('/duas/90/');
  await ready(page);
  await page.locator(`[data-du-audio="${map!.order[90][0]}"]`).click();
  await expect(page.locator('[data-mini-state]')).toHaveText(AR.duaAudioUnavailable, { timeout: 15000 });
  expect(warns.some((w) => w.includes('[RIFQ audio] csp'))).toBe(true);
  await ctx.close();
});
