// Kit v55 in the browser: share as image (D-505 to D-509), the basmala above each surah (D-513), the
// release Home duas card (D-483 A) and the Sources link target (FIND-GG). No Arabic, no Quran or item
// text in this file: texts come from RIFQ's file (helpers) and the build's duas view, and are compared,
// never printed. The byte check runs the product's own layout code (bundled here from the source) with
// the browser's real fonts and canvas measurement, for every ayah and every shown duas item.
import type { Browser, Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildSync } from 'esbuild';
import { test, expect, hydrated, noOverflow, openAyah, BUILD, src, surahs, sliceOf, utf8 } from './helpers.ts';
import { t, type Lang } from '../../src/core/strings.ts';
import { basmalaHead, hasBasmala } from '../../src/core/ayah-number.ts';
import type { DuasView } from '../../scripts/duas-build.ts';

const LANGS: Lang[] = ['ar', 'en'];
const home = (l: Lang) => (l === 'ar' ? '/' : '/en/');
const VIEW_PATH = join(BUILD, 'duas-view.json');
const view: DuasView | null = existsSync(VIEW_PATH) ? JSON.parse(readFileSync(VIEW_PATH, 'utf8')) : null;
const CFG = existsSync(join(BUILD, 'worker-config.json')) ? JSON.parse(readFileSync(join(BUILD, 'worker-config.json'), 'utf8')) : {};
const RELEASE = CFG.dev === false;
const PRAYER = JSON.stringify({ v: 1, p: { k: 'l', lat: 24.71, lon: 46.68, tz: 'Asia/Riyadh' }, m: 'UmmAlQura', h: false, r: true, f: 12 });
const B11 = basmalaHead(src.list.find((x) => x.sora === 1 && x.aya_no === 1)!.aya_text);

// Captures what would be shared and every request after load (sharing must make none).
const CAPTURE = () => {
  const w = window as unknown as { __shared: { names: string[]; types: string[]; keys: string[] }[]; __canFiles: boolean };
  w.__shared = []; w.__canFiles = true;
  Object.defineProperty(navigator, 'canShare', { configurable: true, value: (d: { files?: File[] }) => !!d?.files && w.__canFiles });
  Object.defineProperty(navigator, 'share', { configurable: true, value: async (d: { files: File[] }) => { w.__shared.push({ names: d.files.map((f) => f.name), types: d.files.map((f) => f.type), keys: Object.keys(d) }); } });
};
async function open(browser: Browser, path: string, o: { lang: Lang; w?: number; items?: [string, string][]; dark?: boolean; bypassCSP?: boolean }) {
  // bypassCSP only for the byte check, which runs the product's layout code bundled from the source.
  const ctx = await browser.newContext({ bypassCSP: !!o.bypassCSP, baseURL: 'http://127.0.0.1:8812', viewport: { width: o.w ?? 390, height: 844 }, locale: o.lang, timezoneId: 'Asia/Riyadh', reducedMotion: 'reduce', colorScheme: o.dark ? 'dark' : 'light' });
  const items: [string, string][] = [['rifq.tips', '1p'], ...(o.items ?? [])];
  await ctx.addInitScript((it) => { try { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); for (const [k, v] of it) localStorage.setItem(k, v); } } catch { /* blocked */ } }, items);
  await ctx.addInitScript(CAPTURE);
  const page = await ctx.newPage();
  const reqs: string[] = [];
  page.on('request', (r) => reqs.push(r.url()));
  await page.goto(path);
  await hydrated(page);
  return { page, reqs };
}
const sheet = (page: Page) => page.locator('dialog[data-share-sheet]');
const ready = async (page: Page) => { await expect(sheet(page)).toHaveAttribute('data-share-state', /ready|failed/, { timeout: 30000 }); await expect(sheet(page)).toHaveAttribute('data-share-state', 'ready'); };
const imgSize = (page: Page, i = 1) => sheet(page).locator(`img[data-share-img="${i}"]`).evaluate(async (e: HTMLImageElement) => { await e.decode(); return [e.naturalWidth, e.naturalHeight]; });

for (const lang of LANGS) {
  test(`V55-01 (D-505, SP-1, SP-2, SP-7, SP-14): the 7th panel button opens the sheet; 2:255 as one image at both sizes; files only, no request; focus back; ${lang}`, async ({ browser }) => {
    const { page, reqs } = await open(browser, `${home(lang)}2/`, { lang });
    await openAyah(page, 255);
    const b = page.locator('dialog[data-ayah-panel] [data-act-share-image]');
    await expect(b).toHaveText(t(lang, 'shareImage'));
    await expect(b).toHaveAttribute('aria-label', t(lang, 'shareImageAyahSr', { a: 255 }));
    expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await b.click();
    await expect(page.locator('dialog[data-ayah-panel]')).toHaveJSProperty('open', false);
    await expect(sheet(page)).toHaveJSProperty('open', true);
    await expect(sheet(page).locator('#sh-h')).toBeFocused();
    await expect(sheet(page).locator('#sh-h')).toHaveText(t(lang, 'shareSheetTitle'));
    await ready(page);
    await expect(sheet(page)).toHaveAttribute('data-share-check', 'ok');
    await expect(sheet(page)).toHaveAttribute('data-share-parts', '1');
    await expect(sheet(page)).toHaveAttribute('data-share-names', 'rifq-2-255.png');
    expect(await imgSize(page)).toEqual([1080, 1350]);
    await expect(sheet(page).locator('[data-share-longs]')).toBeHidden();
    await expect(sheet(page).locator('[data-share-size="portrait"]')).toBeChecked();
    const n0 = reqs.length;
    await sheet(page).locator('[data-share-size="square"]').check();
    await ready(page);
    await expect(sheet(page)).toHaveAttribute('data-share-names', 'rifq-2-255-sq.png');
    expect(await imgSize(page)).toEqual([1080, 1080]);
    await sheet(page).locator('[data-share-go]').click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __shared: unknown[] }).__shared.length)).toBe(1);
    expect(await page.evaluate(() => (window as unknown as { __shared: unknown[] }).__shared[0])).toEqual({ names: ['rifq-2-255-sq.png'], types: ['image/png'], keys: ['files'] });
    expect(reqs.slice(n0).filter((u) => !u.startsWith('blob:')), 'making and sharing the image makes no request').toEqual([]);
    await sheet(page).locator('[data-share-close]').click();
    await expect(sheet(page)).toHaveCount(0);
    await expect(page.locator('button.ayah-act[data-act="255"]')).toBeFocused();
    expect(await page.evaluate(() => { try { return localStorage.getItem('rifq.shareSize'); } catch { return null; } })).toBe('square');
    await noOverflow(page);
    await page.context().close();
  });

  test(`V55-02 (D-507, D-508, SP-9, SP-15): 2:282: «several images» (default, balanced, the sign on the last) or «one image» (1080 wide, at most 4096); ${lang}`, async ({ browser }) => {
    const { page } = await open(browser, `${home(lang)}2/`, { lang });
    await openAyah(page, 282);
    await page.locator('dialog[data-ayah-panel] [data-act-share-image]').click();
    await ready(page);
    await expect(sheet(page).locator('[data-share-longs]')).toBeVisible();
    await expect(sheet(page).locator('[data-share-long="several"]')).toBeChecked();
    const n = Number(await sheet(page).getAttribute('data-share-parts'));
    expect(n).toBeGreaterThanOrEqual(2);
    expect(n).toBeLessThanOrEqual(4);
    await expect(sheet(page).locator('[data-share-parts-note]')).toHaveText(t(lang, n === 2 ? 'sharePartsN_two' : 'sharePartsN_few', { n }));
    await expect(sheet(page)).toHaveAttribute('data-share-names', Array.from({ length: n }, (_, i) => `rifq-2-282-${i + 1}of${n}.png`).join(' '));
    await expect(sheet(page).locator('[data-share-save]')).toHaveText(t(lang, 'shareSaveImages'));
    test.info().annotations.push({ type: '2:282 several, portrait', description: `${n} images, lines ${await sheet(page).getAttribute('data-share-lines')}, ${await sheet(page).getAttribute('data-share-px')} px` });
    await sheet(page).locator('[data-share-long="one"]').check();
    await ready(page);
    await expect(sheet(page)).toHaveAttribute('data-share-mode', 'tall');
    await expect(sheet(page)).toHaveAttribute('data-share-names', 'rifq-2-282-tall.png');
    await expect(sheet(page).locator('[data-share-tall-note]')).toHaveText(t(lang, 'shareOneTallNote'));
    await expect(sheet(page).locator('[data-share-size="portrait"]')).toBeDisabled();
    const [w, h] = await imgSize(page);
    expect(w).toBe(1080);
    expect(h).toBeLessThanOrEqual(4096);
    test.info().annotations.push({ type: '2:282 one tall image', description: `${w}x${h}, ${await sheet(page).getAttribute('data-share-px')} px, ${await sheet(page).getAttribute('data-share-lines')} lines` });
    await sheet(page).locator('[data-share-go]').click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __shared: { names: string[] }[] }).__shared.map((x) => x.names.join(' ')))).toEqual(['rifq-2-282-tall.png']);
    await page.context().close();
  });
}

test('V55-03 (D-508 byte check, every ayah and every shown duas item, both sizes): the drawn lines, joined back, are RIFQ\'s file; at most 4 images; one image at most 1080x4096', async ({ browser }) => {
  test.setTimeout(900_000);
  const bundle = buildSync({ stdin: { contents: "import * as I from './src/site/client/share-image.ts'; import * as L from './src/core/share-layout.ts'; (window as any).__rs = { I, L };", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'iife', write: false, platform: 'browser', target: 'es2022' }).outputFiles[0].text;
  const { page } = await open(browser, '/2/', { lang: 'ar', w: 1280, bypassCSP: true });
  await page.addScriptTag({ content: bundle });
  const name = (s: number) => surahs[s - 1].ar;
  const ayat = src.list.map((a) => ({ id: `${a.sora}:${a.aya_no}`, t1: t('ar', 'ayahActionsTitle', { name: name(a.sora), a: a.aya_no }), t2: t('ar', 'ayahActionsSub', { s: a.sora, a: a.aya_no, j: a.jozz ?? 1 }), src: a.aya_text }));
  const ok = await page.evaluate(async (list) => {
    const { I, L } = (window as unknown as { __rs: { I: typeof import('../../src/site/client/share-image.ts'); L: typeof import('../../src/core/share-layout.ts') } }).__rs;
    await I.loadFonts([{ kind: 'quran', px: 64, text: list.map((x) => x.src).join(' ').slice(0, 20000) }, { kind: 'quran', px: 44, text: 'a' }, { kind: 'text', px: 48, text: 'a' }]);
    const out = { checked: 0, fixed: 0, several: 0, tall: 0, none: [] as string[], bad: [] as string[], maxParts: 0, maxTall: 0, tallest: '', longChoice: 0, partsOf: {} as Record<string, number> };
    for (const size of ['portrait', 'square'] as const) for (const x of list) {
      const card = { lang: 'ar' as const, what: 'x', t1: x.t1, t2: x.t2, body: { kind: 'flow' as const, font: 'quran' as const, src: x.src }, sources: ['source line'] };
      const o = I.options(card, size);
      const p = o.plan!;
      if (o.none) { out.none.push(`${size}:${x.id}`); continue; }
      if (p.fixed) { out.fixed++; if (!L.checkDrawn(x.src, L.slices(x.src, p.fixed.lines))) out.bad.push(`${size}:${x.id}:fixed`); }
      if (p.several) {
        out.several++; const parts = p.several.split.parts;
        out.maxParts = Math.max(out.maxParts, parts.length);
        if (x.id === '2:282') out.partsOf[size] = parts.length;
        const all = parts.flatMap((q) => L.slices(x.src, q.lines));
        if (!L.checkDrawn(x.src, all) || all.join(' ') !== x.src.replace(/ +/g, ' ')) out.bad.push(`${size}:${x.id}:several`);
        // The ayah sign only on the last image.
        if (parts.slice(0, -1).some((q) => x.src.slice(q.range[0], q.range[1]).includes(String.fromCodePoint(0x6dd)))) out.bad.push(`${size}:${x.id}:sign`);
      }
      if (p.tall) { out.tall++; if (p.tall.height > out.maxTall) { out.maxTall = p.tall.height; out.tallest = x.id; } if (!L.checkDrawn(x.src, L.slices(x.src, p.tall.lines))) out.bad.push(`${size}:${x.id}:tall`); }
      if (o.needsChoice) out.longChoice++;
      out.checked++;
    }
    return out;
  }, ayat);
  test.info().annotations.push({ type: 'ayat', description: JSON.stringify({ ...ok, none: ok.none.length, bad: ok.bad.length }) });
  console.log('V55-03 ayat (counts and ids only):', JSON.stringify({ ...ok, none: ok.none.slice(0, 20), bad: ok.bad.slice(0, 20) }));
  expect(ok.bad).toEqual([]);
  expect(ok.none).toEqual([]);
  expect(ok.checked).toBe(src.list.length * 2);
  expect(ok.maxParts).toBeLessThanOrEqual(4);
  expect(ok.maxTall).toBeLessThanOrEqual(4096);
  // Shown duas items (development builds with the duas): text items, Quranic items, surahs items.
  if (view) {
    const items = view.items.filter((x) => x.shown !== 'hidden');
    const ayahText = (s: number, a: number) => src.list.find((y) => y.sora === s && y.aya_no === a)!.aya_text;
    const cards = items.map((x) => {
      if (x.shown === 'text') return { id: x.id, blocks: [{ font: 'text', src: x.ar }] };
      if (x.shown === 'quran') { const r = x.refs[0]; const srcs: string[] = []; for (let a = r.a; a <= r.b; a++) srcs.push(ayahText(r.s, a)); return { id: x.id, blocks: [{ font: 'quran', src: srcs.join(' ') }] }; }
      return { id: x.id, surahs: x.surahs!.list.map((s, i, all) => ({ blocks: [...(i === 0 && x.surahs!.before ? [{ font: 'text', src: x.surahs!.before }] : []), { font: 'title', src: surahs[s - 1].ar }, { font: 'quran', src: B11 }, { font: 'quran', src: surahs[s - 1].items.map((y) => y.aya_text).join(' ') }, ...(i === all.length - 1 && x.surahs!.after ? [{ font: 'text', src: x.surahs!.after }] : [])] })) };
    });
    const r = await page.evaluate(async (cs) => {
      const { I, L } = (window as unknown as { __rs: { I: typeof import('../../src/site/client/share-image.ts'); L: typeof import('../../src/core/share-layout.ts') } }).__rs;
      await I.loadFonts([{ kind: 'text', px: 48, text: cs.map((c) => (('blocks' in c ? c.blocks : undefined) ?? []).map((b) => b.src).join(' ')).join(' ').slice(0, 20000) }, { kind: 'text', px: 40, text: 'a' }, { kind: 'title', px: 40, text: 'a' }]);
      const out = { checked: 0, bad: [] as string[], none: [] as number[], maxParts: 0, tallBlocks: [] as string[] };
      for (const size of ['portrait', 'square'] as const) for (const c of cs) {
        if ('surahs' in c && c.surahs) {
          for (const s of c.surahs) { const card = { lang: 'ar' as const, what: 'x', t1: 'a', t2: 'b', t3: 'c', body: { kind: 'blocks' as const, blocks: s.blocks as never }, sources: ['s1', 's2'] }; const o = I.options(card, size); if (o.none) out.none.push(c.id); if (o.blocksPx === null) out.tallBlocks.push(`${size}:${c.id}`); }
          out.checked++; continue;
        }
        const b = c.blocks[0];
        const card = { lang: 'ar' as const, what: 'x', t1: 'a', t2: 'b', body: { kind: 'flow' as const, font: b.font as 'text' | 'quran', src: b.src }, sources: ['s1'] };
        const o = I.options(card, size); const p = o.plan!;
        if (o.none) { out.none.push(c.id); continue; }
        const lines = p.fixed ? L.slices(b.src, p.fixed.lines) : p.several ? p.several.split.parts.flatMap((q) => L.slices(b.src, q.lines)) : L.slices(b.src, p.tall!.lines);
        if (p.several) out.maxParts = Math.max(out.maxParts, p.several.split.parts.length);
        if (!L.checkDrawn(b.src, lines)) out.bad.push(`${size}:${c.id}`);
        out.checked++;
      }
      return out;
    }, cards);
    test.info().annotations.push({ type: 'duas items', description: JSON.stringify({ ...r, bad: r.bad.length }) });
    expect(r.bad).toEqual([]);
    expect(r.maxParts).toBeLessThanOrEqual(4);
    expect(r.none, 'every shown item has an image').toEqual([]);
    test.info().annotations.push({ type: 'duas items without an image', description: JSON.stringify(r.none) });
    console.log('V55-03 duas (counts and ids only):', JSON.stringify(r));
  }
  await page.context().close();
});

test('V55-04 (SP-3, SP-10, SP-11): duas: one Share opens the sheet, image first, text share kept; items 70, 76, 99 one surah per image', async ({ browser }) => {
  test.skip(!view || !view.items.some((x) => x.surahs), 'needs the reviewed duas mapping');
  const it = view!.items.find((x) => x.shown === 'text' && x.repeat > 1)!;
  const { page } = await open(browser, `/duas/${it.chapter}/`, { lang: 'ar' });
  await page.locator(`[data-du-item="${it.id}"] [data-du-share]`).click();
  await ready(page);
  await expect(sheet(page).locator('[data-share-go]')).toHaveText(t('ar', 'shareImageBtn'));
  await expect(sheet(page).locator('[data-share-text]')).toHaveText(t('ar', 'shareTextBtn'));
  await expect(sheet(page)).toHaveAttribute('data-share-names', new RegExp(`^rifq-hisn-${it.id}(-1of\\d)?\\.png`));
  await sheet(page).locator('[data-share-go]').click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __shared: unknown[] }).__shared.length)).toBe(1);
  await sheet(page).locator('[data-share-close]').click();
  for (const id of [70, 76, 99]) {
    const x = view!.items.find((y) => y.id === id)!;
    await page.goto(`/duas/${x.chapter}/`);
    await hydrated(page);
    await page.locator(`[data-du-item="${id}"] [data-du-share]`).click();
    await ready(page);
    await expect(sheet(page)).toHaveAttribute('data-share-parts', '3');
    await expect(sheet(page)).toHaveAttribute('data-share-names', new RegExp(`^${[1, 2, 3].map((i) => `rifq-hisn-${id}-${i}of3(-tall)?\\.png`).join(' ')}$`));
    await expect(sheet(page)).toHaveAttribute('data-share-check', 'ok');
    await sheet(page).locator('[data-share-close]').click();
  }
  await page.context().close();
});

for (const lang of LANGS) {
  test(`V55-05 (SP-5, SP-6, SP-14): prayer times: the Home widget's share button and the Daily button; the file name has the date, never the place; ${lang}`, async ({ browser }) => {
    const { page } = await open(browser, home(lang), { lang, items: [['rifq.prayer', PRAYER]] });
    const b = page.locator('[data-pr-widget] [data-pr-share]');
    test.skip(!(await b.count()), 'no prayer times in this build');
    await expect(b).toHaveAttribute('aria-label', t(lang, 'prayerShareSr'));
    const bb = (await b.boundingBox())!;
    expect(bb.height).toBeGreaterThanOrEqual(44);
    expect(bb.width).toBeGreaterThanOrEqual(44);
    await b.click();
    await expect(page).toHaveURL(new RegExp(`${home(lang)}$`), { timeout: 2000 });
    await ready(page);
    await expect(sheet(page)).toHaveAttribute('data-share-names', /^rifq-prayer-\d{4}-\d{2}-\d{2}\.png$/);
    await sheet(page).locator('[data-share-close]').click();
    await page.goto(`${home(lang)}daily/`);
    await hydrated(page);
    await page.locator('[data-pr-daily] [data-pr-share]').click();
    await ready(page);
    expect(await imgSize(page)).toEqual([1080, 1350]);
    await page.context().close();
  });
}

for (const lang of LANGS) {
  test(`V55-06 (D-513): the basmala: on every surah but 1 and 9, before ayah 1, equal to the head of 1:1; not an ayah (rows, numbers, place, bookmarks, copy, panels unchanged); ${lang}`, async ({ browser }) => {
    const { page } = await open(browser, `${home(lang)}2/`, { lang });
    const b = page.locator('[data-basmala]');
    await expect(b).toHaveCount(1);
    expect(utf8(await b.evaluate((e) => e.textContent ?? '')).equals(utf8(B11))).toBe(true);
    expect(await b.evaluate((e) => !!(e.compareDocumentPosition(document.querySelector('ol.ayat')!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
    expect(await b.evaluate((e) => getComputedStyle(e).textAlign)).toBe('center');
    await expect(b).not.toHaveAttribute('aria-hidden', 'true');
    await expect(page.locator('p.ayah[data-r]')).toHaveCount(surahs[1].items.length);
    await expect(page.locator('li.ayah-row').first()).toHaveAttribute('data-a', '1');
    expect(utf8((await page.locator('p.ayah[data-r="2:1"]').evaluate((e) => e.textContent)) ?? '').equals(sliceOf(2, 1))).toBe(true);
    // The reading place: at the top of the surah (the basmala in view) the place saved is 2:1.
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior }));
    await expect.poll(async () => page.evaluate(() => { try { return JSON.parse(localStorage.getItem('rifq.saves') ?? '{}').l ?? null; } catch { return null; } }), { timeout: 8000 }).toEqual([2, 1]);
    // A tap on the basmala opens nothing.
    await b.click();
    await expect(page.locator('dialog[data-ayah-panel]')).toHaveJSProperty('open', false);
    // Bookmark and copy reference on ayah 1 work as before.
    await openAyah(page, 1);
    await expect(page.locator('dialog[data-ayah-panel] [data-act-ref]')).toHaveText('2:1');
    await page.locator('dialog[data-ayah-panel] [data-act-close]').click();
    for (const s of [1, 9]) { await page.goto(`${home(lang)}${s}/`); await expect(page.locator('[data-basmala]'), `surah ${s}`).toHaveCount(0); }
    for (const s of [8, 10, 114]) { await page.goto(`${home(lang)}${s}/`); await expect(page.locator('[data-basmala]'), `surah ${s}`).toHaveCount(1); }
    await noOverflow(page);
    await page.context().close();
  });
}

test('V55-07 (D-513): page mode: the basmala under each surah title but 1 and 9, no layout shift, the large-text rules hold', async ({ browser }) => {
  test.skip(RELEASE, 'page mode is in development builds only');
  const { page } = await open(browser, '/page/2/', { lang: 'ar' });
  await expect(page.locator('[data-mp-title="2"] + [data-basmala]')).toHaveCount(1);
  expect(utf8(await page.locator('[data-basmala]').evaluate((e) => e.textContent ?? '')).equals(utf8(B11))).toBe(true);
  for (const [p, n] of [[1, 0], [187, 0], [604, 3]] as const) {
    await page.goto(`/page/${p}/`);
    await expect(page.locator('[data-basmala]'), `page ${p}`).toHaveCount(n);
  }
  // Layout shift on load of a page with a surah start.
  const ctx = page.context();
  await ctx.addInitScript(() => { const w = window as unknown as { __cls: number }; w.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) w.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); });
  await page.goto('/page/106/');
  await hydrated(page);
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBeLessThanOrEqual(0.05);
  await noOverflow(page);
  await ctx.close();
});

for (const lang of LANGS) {
  test(`V55-08 (D-483 A, FIND-GG, release and development): the Home duas card follows the duas in the build; no D-492 pair; the Sources link is a 44 px target; ${lang}`, async ({ browser }) => {
    const { page } = await open(browser, home(lang), { lang });
    const has = existsSync(join(BUILD, 'site', 'duas'));
    if (RELEASE) {
      await expect(page.locator('[data-home-duas] a[data-du-home-link]')).toHaveCount(has ? 1 : 0);
      if (has) { await expect(page.locator('[data-home-duas] a')).toHaveAttribute('href', `${home(lang)}duas/`); await expect(page.locator('[data-home-duas] svg.hi-duas')).toHaveCount(1); }
    } else await expect(page.locator('[data-home-duas]')).toHaveCount(0);
    await expect(page.locator('[data-du-home-pair]')).toHaveCount(0);
    await page.goto(`${home(lang)}settings/`);
    await hydrated(page);
    const l = page.locator('a[data-set-sources-link]');
    const bb = (await l.boundingBox())!;
    expect(bb.height).toBeGreaterThanOrEqual(44);
    expect(await l.evaluate((e) => getComputedStyle(e).borderTopStyle)).toBe('solid');
    await page.context().close();
  });
}

// A release build whose duas are approved (kit v55 test: a release fixture built with a TEST approval
// file that never ships): the dua of the day shows, and no page carries the unapproved notice.
for (const lang of LANGS) {
  test(`V55-09 (D-483 A, D-437, D-435): approved duas in a release: the static Home card, the dua of the day, no unapproved notice; ${lang}`, async ({ browser }) => {
    test.skip(!RELEASE || !existsSync(join(BUILD, 'site', 'duas')), 'needs a release build with approved duas');
    const { page } = await open(browser, home(lang), { lang });
    await expect(page.locator('[data-home-duas] a[data-du-home-link]')).toHaveAttribute('href', `${home(lang)}duas/`);
    await expect(page.locator('[data-du-dod]')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.getAttribute('data-dod'))).toMatch(/^\d+$/);
    await expect(page.locator('[data-du-dev-note], [data-dev-banner]')).toHaveCount(0);
    // Without JavaScript the card is still there (static HTML).
    const ctx2 = await browser.newContext({ baseURL: 'http://127.0.0.1:8812', javaScriptEnabled: false });
    const p2 = await ctx2.newPage();
    await p2.goto(home(lang));
    await expect(p2.locator('[data-home-duas] a[data-du-home-link]')).toHaveCount(1);
    await ctx2.close();
    for (const p of ['duas/', 'duas/1/', 'duas/quran/', 'privacy/']) {
      await page.goto(`${home(lang)}${p}`);
      await expect(page.locator('[data-du-dev-note], [data-dev-banner]'), p).toHaveCount(0);
    }
    expect((await page.request.get('/dev/duas-check/')).status()).toBe(404);
    expect((await page.request.get('/dev/duas-audio-check/')).status()).toBe(404);
    await page.context().close();
  });
}
