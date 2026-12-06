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
import { duasChapterPath, t, type Lang } from '../../src/core/strings.ts';
import { basmalaHead, hasBasmala } from '../../src/core/ayah-number.ts';
import type { DuasView } from '../../scripts/duas-build.ts';

const LANGS: Lang[] = ['ar', 'en'];
const home = (l: Lang) => (l === 'ar' ? '/' : '/en/');
const VIEW_PATH = join(BUILD, 'duas-view.json');
const view: DuasView | null = existsSync(VIEW_PATH) ? JSON.parse(readFileSync(VIEW_PATH, 'utf8')) : null;
const CFG = existsSync(join(BUILD, 'worker-config.json')) ? JSON.parse(readFileSync(join(BUILD, 'worker-config.json'), 'utf8')) : {};
const RELEASE = CFG.dev === false;
// Page mode is built exactly when the build is not a release (scripts/build.ts pagesOn).
const PAGES = CFG.dev !== false;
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

test('V55-03 (D-508 byte check, every ayah, both sizes): the drawn lines, joined back, are RIFQ\'s file; at most 4 images; one image at most 1080x4096', async ({ browser }) => {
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
  await page.context().close();
});

// Kit v55.1 (QA v55 FIND-GR): the duas byte check measures the real cards, as the Share button makes
// them on the chapter page (hisnCards: the hisn number head, the chapter title, the repeat pill, the
// refs line, both source lines), with the product's own code, for every shown item, both sizes, both
// languages. Every item has an image at both sizes; each flow card's lines joined back are the item's
// text; the surahs cards are made in full (make() runs the D-508 check itself). The source check
// (FIND-GS) passes on every unchanged item.
for (const lang of LANGS) {
  test(`V55-03b (D-508 byte check, FIND-GR, FIND-GS): every shown duas item, real cards, both sizes, an image at each; ${lang}`, async ({ browser }) => {
    test.skip(!view, 'needs the duas');
    test.setTimeout(900_000);
    const bundle = buildSync({ stdin: { contents: "import * as I from './src/site/client/share-image.ts'; import * as L from './src/core/share-layout.ts'; import { hisnCards } from './src/site/islands/DuasActions.tsx'; import { verifySource } from './src/site/client/source-check.ts'; (window as any).__rs = { I, L, hisnCards, verifySource };", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'iife', write: false, platform: 'browser', target: 'es2022', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' } }).outputFiles[0].text;
    const chapters = [...new Set(view!.items.filter((x) => x.shown !== 'hidden').map((x) => x.chapter))];
    const { page: first } = await open(browser, home(lang), { lang, w: 1280, bypassCSP: true });
    const tot = { items: 0, cases: 0, cards: 0, none: [] as string[], bad: [] as string[], unverified: [] as number[], maxParts: 0, partsOf: {} as Record<string, number> };
    // Kit v55.2: a fresh page per chapter, closed after, so the images made in one chapter are freed
    // (on a host with little free disk, Chromium's blob store filled up: ERR_INSUFFICIENT_RESOURCES).
    await first.close();
    for (const ch of chapters) {
      const page = await first.context().newPage();
      await page.goto(duasChapterPath(lang, ch));
      await page.addScriptTag({ content: bundle });
      const r = await page.evaluate(async (lang) => {
        type RS = { I: typeof import('../../src/site/client/share-image.ts'); L: typeof import('../../src/core/share-layout.ts'); hisnCards: typeof import('../../src/site/islands/DuasActions.tsx').hisnCards; verifySource: typeof import('../../src/site/client/source-check.ts').verifySource };
        const { I, L, hisnCards, verifySource } = (window as unknown as { __rs: RS }).__rs;
        const out = { items: 0, cases: 0, cards: 0, none: [] as string[], bad: [] as string[], unverified: [] as number[], maxParts: 0, partsOf: {} as Record<string, number> };
        for (const card of document.querySelectorAll<HTMLElement>('[data-du-item]')) {
          const b = card.querySelector<HTMLElement>('[data-du-share]');
          if (!b) continue;
          const id = Number(card.dataset.duItem);
          const used: Element[] = [];
          const cards = hisnCards(lang, card, b, used);
          if (!cards.length) { out.none.push(`${id}:no-card`); continue; }
          if (!(await verifySource(used))) out.unverified.push(id);
          out.items++;
          for (const size of ['portrait', 'square'] as const) {
            out.cases++;
            let parts = 0;
            for (const c of cards) {
              out.cards++;
              await I.cardFonts(c);
              const o = I.options(c, size);
              if (o.none) { out.none.push(`${size}:${id}`); continue; }
              if (c.body.kind === 'flow') {
                const src = c.body.src, p = o.plan!;
                const lines = p.fixed ? L.slices(src, p.fixed.lines) : p.several ? p.several.split.parts.flatMap((q) => L.slices(src, q.lines)) : L.slices(src, p.tall!.lines);
                const ws = (x: string) => x.trim().split(/[ \t\r\n]+/).join(' ');
                if (!L.checkDrawn(src, lines)) out.bad.push(`${size}:${id}`);
                else if (ws(lines.join(' ')) !== ws(src)) out.bad.push(`${size}:${id}:join`);
                parts += p.fixed ? 1 : p.several ? p.several.split.parts.length : 1;
                if (p.tall && p.tall.height > 4096) out.bad.push(`${size}:${id}:tall`);
              } else {
                const m = await I.make(c, size, 'several').catch(() => null);
                if (!m) { out.bad.push(`${size}:${id}:make`); continue; }
                for (const u of m.urls) URL.revokeObjectURL(u);
                parts += m.parts;
              }
            }
            if (cards.length === 1) out.maxParts = Math.max(out.maxParts, parts);
            if (id === 4) out.partsOf[size] = parts;
          }
        }
        return out;
      }, lang);
      tot.items += r.items; tot.cases += r.cases; tot.cards += r.cards; tot.none.push(...r.none); tot.bad.push(...r.bad); tot.unverified.push(...r.unverified);
      tot.maxParts = Math.max(tot.maxParts, r.maxParts); Object.assign(tot.partsOf, r.partsOf);
      await page.close();
    }
    test.info().annotations.push({ type: 'duas items (real cards)', description: JSON.stringify(tot) });
    console.log(`V55-03b ${lang} (counts and ids only):`, JSON.stringify(tot));
    expect(tot.items).toBe(view!.items.filter((x) => x.shown !== 'hidden').length);
    expect(tot.none, 'every shown item has an image at both sizes').toEqual([]);
    expect(tot.bad).toEqual([]);
    expect(tot.unverified).toEqual([]);
    expect(tot.maxParts).toBeLessThanOrEqual(4);
    expect(tot.partsOf.square, 'item 4 square').toBeGreaterThanOrEqual(1);
    await first.context().close();
  });
}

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
    // Kit v57.1 (D-681 B): Today is in the second Home island now; wait for it before deciding.
    await b.first().waitFor({ timeout: 8000 }).catch(() => undefined);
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
  test(`V55-08 (D-483 A, FIND-GG, release and development): the Home duas card follows the duas in the build; the D-492 pair only with tags in a development build; the Sources link is a 44 px target; ${lang}`, async ({ browser }) => {
    const { page } = await open(browser, home(lang), { lang });
    const has = existsSync(join(BUILD, 'site', 'duas'));
    if (RELEASE) {
      await expect(page.locator('[data-home-duas] a[data-du-home-link]')).toHaveCount(has ? 1 : 0);
      if (has) { await expect(page.locator('[data-home-duas] a')).toHaveAttribute('href', `${home(lang)}duas/`); await expect(page.locator('[data-home-duas] svg.hi-duas')).toHaveCount(1); }
    } else await expect(page.locator('[data-home-duas]')).toHaveCount(0);
    // The D-492 pair is a journey-build card (HomeJourney): in a release, never; in a development build,
    // exactly when the tags are built (kit v55.3, D-532 B).
    await expect(page.locator('[data-du-home-pair]')).toHaveCount(!RELEASE && view?.tags ? 1 : 0);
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
    await expect(page.locator('[data-ah-card]')).toBeVisible();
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

// ---------- Kit v55.1 ----------
const PG = (l: Lang, p: number) => `${home(l)}page/${p}/`;
// Changes one code point of an element's first text node (no text is written here: the code point is
// the next one after the element's own first letter).
const TAMPER = (e: Element) => { const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); const n = w.nextNode() as Text; const c = n.data.codePointAt(0)!; n.data = String.fromCodePoint(c + 1) + n.data.slice(String.fromCodePoint(c).length); };

for (const lang of LANGS) {
  test(`V55-10 (QA v55 FIND-GS): translate="no" on the reader and Mushaf ayat and the basmala; a changed ayah text in the page is not drawn or shared (data-share-check="source"), an unchanged one is; ${lang}`, async ({ browser }) => {
    const { page } = await open(browser, `${home(lang)}2/`, { lang });
    expect(await page.locator('p.ayah[data-r]').evaluateAll((es) => es.filter((e) => e.getAttribute('translate') !== 'no' || !/^[0-9a-f]{64}$/.test(e.getAttribute('data-h') ?? '')).length)).toBe(0);
    await expect(page.locator('[data-basmala]')).toHaveAttribute('translate', 'no');
    // Unchanged: shared.
    await openAyah(page, 255);
    await page.locator('dialog[data-ayah-panel] [data-act-share-image]').click();
    await ready(page);
    await expect(sheet(page)).toHaveAttribute('data-share-check', 'ok');
    await sheet(page).locator('[data-share-close]').click();
    // One letter changed in the page: refused, nothing drawn, Share and Save stay off.
    await page.locator('p.ayah[data-r="2:255"]').evaluate(TAMPER);
    await openAyah(page, 255);
    await page.locator('dialog[data-ayah-panel] [data-act-share-image]').click();
    await expect(sheet(page)).toHaveAttribute('data-share-state', 'failed', { timeout: 15000 });
    await expect(sheet(page)).toHaveAttribute('data-share-check', 'source');
    await expect(sheet(page).locator('[data-share-status]')).toHaveText(t(lang, 'shareFailed'));
    await expect(sheet(page).locator('img[data-share-img]')).toHaveCount(0);
    await expect(sheet(page).locator('[data-share-go]')).toBeDisabled();
    await expect(sheet(page).locator('[data-share-save]')).toBeDisabled();
    // The size change does not get past the check.
    await sheet(page).locator('[data-share-size="square"]').check();
    await expect(sheet(page)).toHaveAttribute('data-share-check', 'source');
    await expect(sheet(page)).toHaveAttribute('data-share-state', 'failed');
    expect(await page.evaluate(() => (window as unknown as { __shared: unknown[] }).__shared.length)).toBe(0);
    await sheet(page).locator('[data-share-close]').click();
    // Page mode: the same attributes, where page mode is built. Kit v55.3 (QA v55.2 FIND-HH): decided by
    // the build's own setting (scripts/build.ts: pagesOn = not a release, worker-config.json dev), not
    // by an HTTP status.
    if (!PAGES) { test.info().annotations.push({ type: 'page mode', description: 'not built (release): step skipped' }); await page.context().close(); return; }
    await page.goto(PG(lang, 50));
    await hydrated(page);
    expect(await page.locator('p.ayah[data-r]').evaluateAll((es) => es.length > 0 && es.every((e) => e.getAttribute('translate') === 'no' && /^[0-9a-f]{64}$/.test(e.getAttribute('data-h') ?? '')))).toBe(true);
    await page.context().close();
  });

  test(`V55-11 (QA v55 FIND-GS): duas: the item text, cut text, surah title, basmala and ayat carry translate="no" and the build-time hash; a changed item text is refused, the text share stays; ${lang}`, async ({ browser }) => {
    test.skip(!view, 'needs the duas');
    const it = view!.items.find((x) => x.shown === 'text')!;
    const { page } = await open(browser, duasChapterPath(lang, it.chapter), { lang });
    const bad = await page.locator('[data-du-text], [data-du-cut], [data-du-surah-title], [data-du-q] p.ayah').evaluateAll((es) => es.filter((e) => e.getAttribute('translate') !== 'no' && !e.closest('[translate="no"]')).length + es.filter((e) => !/^[0-9a-f]{64}$/.test(e.getAttribute('data-h') ?? '')).length);
    expect(bad).toBe(0);
    await page.locator(`[data-du-item="${it.id}"] [data-du-text]`).evaluate(TAMPER);
    await page.locator(`[data-du-item="${it.id}"] [data-du-share]`).click();
    await expect(sheet(page)).toHaveAttribute('data-share-state', 'failed', { timeout: 15000 });
    await expect(sheet(page)).toHaveAttribute('data-share-check', 'source');
    await expect(sheet(page).locator('[data-share-text]')).toBeEnabled();
    expect(await page.evaluate(() => (window as unknown as { __shared: unknown[] }).__shared.length)).toBe(0);
    // Items 70, 76, 99 (surahs): every part is checked; unchanged, they are shared.
    const sx = view!.items.find((x) => x.surahs);
    if (sx) {
      await page.goto(duasChapterPath(lang, sx.chapter));
      await hydrated(page);
      const card = page.locator(`[data-du-item="${sx.id}"]`);
      expect(await card.locator('[data-du-surah-title], [data-du-basmala], p.ayah').evaluateAll((es) => es.every((e) => /^[0-9a-f]{64}$/.test(e.getAttribute('data-h') ?? '')))).toBe(true);
      await card.locator('[data-du-share]').click();
      await ready(page);
      await expect(sheet(page)).toHaveAttribute('data-share-check', 'ok');
      await sheet(page).locator('[data-share-close]').click();
      await card.locator('[data-du-basmala]').first().evaluate(TAMPER);
      await card.locator('[data-du-share]').click();
      await expect(sheet(page)).toHaveAttribute('data-share-check', 'source', { timeout: 15000 });
    }
    await page.context().close();
  });
}

test('V55-12 (QA v55 FIND-GT): with the Quran font held back 6 s, the plan waits for it: the lines and images of 2:255, 2:102 and 2:282 equal those made with the font loaded', async ({ browser }) => {
  test.setTimeout(180_000);
  const run = async (slow: boolean) => {
    const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:8812', viewport: { width: 390, height: 844 }, locale: 'ar', reducedMotion: 'reduce' });
    await ctx.addInitScript(() => { try { localStorage.setItem('rifq.tips', '1p'); } catch { /* blocked */ } });
    await ctx.addInitScript(CAPTURE);
    if (slow) await ctx.route(/noto-naskh-arabic/, async (r) => { await new Promise((ok) => setTimeout(ok, 6000)); await r.continue(); });
    const page = await ctx.newPage();
    // Not waiting for the load event (which waits for the font).
    await page.goto('/2/', { waitUntil: 'domcontentloaded' });
    await hydrated(page);
    const out: Record<string, string> = {};
    let early = false;
    for (const a of [255, 102, 282]) {
      await openAyah(page, a);
      if (slow && a === 255) early = !(await page.evaluate(() => document.fonts.check('64px "Noto Naskh Arabic"', String.fromCodePoint(0x628))));
      await page.locator('dialog[data-ayah-panel] [data-act-share-image]').click();
      await ready(page);
      out[a] = `${await sheet(page).getAttribute('data-share-parts')}|${await sheet(page).getAttribute('data-share-lines')}|${await sheet(page).getAttribute('data-share-px')}`;
      await sheet(page).locator('[data-share-close]').click();
    }
    await ctx.close();
    return { out, early };
  };
  const fast = await run(false), slow = await run(true);
  test.info().annotations.push({ type: 'plans', description: JSON.stringify({ fast: fast.out, slow: slow.out, fontNotYetLoadedAtFirstTap: slow.early }) });
  expect(slow.early, 'the first tap came before the Quran font had loaded').toBe(true);
  expect(slow.out).toEqual(fast.out);
});

for (const lang of LANGS) {
  test(`V55-13 (QA v55 FIND-GU, D-520): the duas headings use their own classes (no journey class in a build without the journey), back link and title on one row; the surah blocks of items 70, 76, 99 centred, the reader not; ${lang}`, async ({ browser }) => {
    test.skip(!view, 'needs the duas');
    const { page } = await open(browser, `${home(lang)}duas/`, { lang });
    for (const p of ['duas/', `duas/${view!.chapters[0].id}/`, 'duas/quran/']) {
      await page.goto(`${home(lang)}${p}`);
      await hydrated(page);
      await expect(page.locator('.jn-head, .jn-title'), p).toHaveCount(0);
      const h = page.locator('.du-head');
      await expect(h, p).toHaveCount(1);
      expect(await h.evaluate((e) => getComputedStyle(e).display), p).toBe('flex');
      const [a, t1] = await Promise.all([h.locator('a').first().boundingBox(), h.locator('h1').boundingBox()]);
      expect(Math.abs((a!.y + a!.height / 2) - (t1!.y + t1!.height / 2)), `${p}: back link and title on one row`).toBeLessThan(t1!.height / 2);
      if (RELEASE) expect(await page.evaluate(() => [...document.querySelectorAll('[class]')].filter((e) => /(^|\s)(jn|nts|pry|pw)-/.test(e.getAttribute('class') ?? '')).length), p).toBe(0);
    }
    for (const id of [70, 76, 99]) {
      const x = view!.items.find((y) => y.id === id);
      if (!x?.surahs) continue;
      await page.goto(duasChapterPath(lang, x.chapter));
      const card = page.locator(`[data-du-item="${id}"]`);
      for (const sel of ['[data-du-surah-title]', '[data-du-basmala]', '[data-du-q]']) expect(await card.locator(sel).first().evaluate((e) => getComputedStyle(e).textAlign), `${id} ${sel}`).toBe('center');
    }
    await page.goto(`${home(lang)}2/`);
    expect(await page.locator('p.ayah[data-r="2:1"]').evaluate((e) => getComputedStyle(e).textAlign)).not.toBe('center');
    await page.context().close();
  });

  test(`V55-14 (D-524 A, amends D-521): no item has the "ayat in this text" line (counted by id, every shown item, including 63, 65, 97, 135, 216, 247); ${lang}`, async ({ browser }) => {
    test.skip(!view, 'needs the duas');
    const { page } = await open(browser, home(lang), { lang });
    const withLine: number[] = [], without: number[] = [];
    let pg = page, k = 0;
    for (const ch of [...new Set(view!.items.filter((x) => x.shown !== 'hidden').map((x) => x.chapter))]) {
      // Kit v57: a fresh tab every 30 pages (Chromium ran out of resources after ~100 loads in one tab).
      if (++k % 30 === 0) { const n = await pg.context().newPage(); if (pg !== page) await pg.close(); pg = n; }
      await pg.goto(duasChapterPath(lang, ch));
      const r = await pg.locator('[data-du-item]').evaluateAll((es) => es.map((e) => [Number((e as HTMLElement).dataset.duItem), e.querySelectorAll('.du-ayat').length] as const));
      for (const [id, n] of r) (n ? withLine : without).push(id);
    }
    test.info().annotations.push({ type: 'ayat line', description: JSON.stringify({ with: withLine.length, without: without.length, withIds: withLine }) });
    expect(withLine).toEqual([]);
    expect(without.length).toBe(view!.items.filter((x) => x.shown !== 'hidden').length);
    for (const id of [63, 65, 92, 93, 97, 112, 135, 206, 207, 216, 247]) if (view!.items.some((x) => x.id === id && x.shown !== 'hidden')) expect(without, `item ${id}`).toContain(id);
    await page.context().close();
  });

  test(`V55-15 (V54-H1): Saved: each tadabbur row reads "{surah name} · {ayah}" with a space each side of the dot, as the duas rows; ${lang}`, async ({ browser }) => {
    const { page } = await open(browser, `${home(lang)}saved/`, { lang, items: [['rifq.notes', JSON.stringify({ v: 1, n: [[2, 255, 'n', '2026-12-01T10:00Z'], [18, 10, 'n', '2026-12-01T10:01Z']], x: null })]] });
    test.skip(!(await page.locator('[data-nt-heading]').count()), 'no tadabbur notes in this build');
    const lines = page.locator('[data-nt-ref] [data-nt-ref-line]');
    await expect(lines).toHaveCount(2);
    for (const [s, a] of [[2, 255], [18, 10]]) {
      const r = await page.locator(`[data-nt-row="${s}:${a}"] [data-nt-ref-line]`).evaluate((l) => { const k = [...l.childNodes]; const tr = (k[0] as Element).getClientRects(), nr = (k[2] as Element).getClientRects(); return { n: k.length, name: k[0].textContent, sep: k[1].textContent, num: k[2].textContent, gap: tr.length && nr.length && Math.abs(tr[tr.length - 1].top - nr[0].top) < 4 ? Math.max(nr[0].left - tr[tr.length - 1].right, tr[tr.length - 1].left - nr[0].right) : null }; });
      expect(r).toMatchObject({ n: 3, name: lang === 'ar' ? surahs[s - 1].ar : surahs[s - 1].en, sep: ' · ', num: String(a) });
      if (r.gap !== null) expect(r.gap, 'room for the spaces and the dot').toBeGreaterThan(6);
    }
    await page.context().close();
  });
}

test('V55-16 (D-515, QA FIND-GY): «images saved» after saving 2 images; «image copied» after the copy button', async ({ browser }) => {
  const lang: Lang = 'ar';
  const { page } = await open(browser, `${home(lang)}2/`, { lang });
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://127.0.0.1:8812' });
  await openAyah(page, 282);
  await page.locator('dialog[data-ayah-panel] [data-act-share-image]').click();
  await ready(page);
  await expect(sheet(page)).toHaveAttribute('data-share-parts', '2');
  await sheet(page).locator('[data-share-save]').click();
  await expect(sheet(page).locator('[data-share-status]')).toHaveText(t(lang, 'shareSavedMany'));
  await sheet(page).locator('[data-share-close]').click();
  await openAyah(page, 255);
  await page.locator('dialog[data-ayah-panel] [data-act-share-image]').click();
  await ready(page);
  await sheet(page).locator('[data-share-save]').click();
  await expect(sheet(page).locator('[data-share-status]')).toHaveText(t(lang, 'shareSaved'));
  const copy = sheet(page).locator('[data-share-copy]');
  if (await copy.count()) {
    await copy.click();
    await expect(sheet(page).locator('[data-share-status]')).toHaveText(t(lang, 'shareImageCopied'));
  }
  await page.context().close();
});

// Kit v55.3 (D-532 B, D-533): the tagged and approved duas: the Home pair side by side (development
// builds: D-492, D-494), the two hub lists with the Quranic duas under the duas, no unapproved notice,
// the dua of the day from the pool [4, 101] and its Settings switch; in a release, the D-483 A card.
for (const lang of LANGS) {
  test(`V55-17 (D-532 B, D-533, D-483 A): duas split and approved: Home cards, hub lists, Quranic duas under the duas, no unapproved notice, the dua of the day and its switch; ${lang}`, async ({ browser }) => {
    test.skip(!view || !view.tags || view.draft, 'needs approved duas with the tags');
    const tagged = (g: string) => view!.chapters.filter((c) => view!.tags![c.id] === g && c.shown > 0).length;
    test.info().annotations.push({ type: 'tags', description: JSON.stringify({ dua: Object.values(view!.tags!).filter((x) => x === 'dua').length, dhikr: Object.values(view!.tags!).filter((x) => x === 'dhikr').length, pool: view!.pool }) });
    expect(view!.pool).toEqual([4, 101]);
    const { page } = await open(browser, home(lang), { lang });
    if (!RELEASE) {
      const pair = page.locator('[data-du-home-pair]');
      await expect(pair).toHaveCount(1);
      const a = page.locator('[data-du-home-link="dua"]'), b = page.locator('[data-du-home-link="dhikr"]');
      await expect(a).toHaveAttribute('href', `${home(lang)}duas/#du-duas-h`);
      await expect(b).toHaveAttribute('href', `${home(lang)}duas/#du-adhkar-h`);
      await expect(a).toContainText(t(lang, 'duasCardDuas'));
      await expect(b).toContainText(t(lang, 'duasCardAdhkar'));
      const [ra, rb] = [(await a.boundingBox())!, (await b.boundingBox())!];
      expect(Math.abs(ra.y - rb.y), 'side by side').toBeLessThan(2);
      expect(ra.height).toBeGreaterThanOrEqual(44);
    } else {
      // D-483 A: the static Home card of builds without the journey, one card, unchanged.
      await expect(page.locator('[data-home-duas] a[data-du-home-link]')).toHaveCount(1);
      await expect(page.locator('[data-du-home-pair]')).toHaveCount(0);
    }
    // The dua of the day: one of the pool, shown.
    await expect(page.locator('[data-ah-card]')).toBeVisible();  // kit v57 (D-579, D-589): the top card is the ayah of the hour
    const di = await page.evaluate(() => document.documentElement.getAttribute('data-dod'));
    expect(['0', '1']).toContain(di);
    // The hub: two lists, the Quranic duas card under the duas; kit v57 (D-579): the dua of the day is here.
    await page.goto(`${home(lang)}duas/`);
    expect([4, 101]).toContain(Number(await page.locator(`.du-dod-i[data-dod-i="${di}"] [data-du-item]`).getAttribute('data-du-item')));
    await hydrated(page);
    await expect(page.locator('section[data-du-tag]')).toHaveCount(2);
    await expect(page.locator('#du-duas-h')).toHaveText(t(lang, 'duasCardDuas'));
    await expect(page.locator('#du-adhkar-h')).toHaveText(t(lang, 'duasCardAdhkar'));
    await expect(page.locator('section[data-du-tag="dua"] [data-du-quran-link]')).toHaveCount(1);
    await expect(page.locator('section[data-du-tag="dhikr"] [data-du-quran-link]')).toHaveCount(0);
    await expect(page.locator('section[data-du-tag="dua"] [data-du-list] > li')).toHaveCount(tagged('dua'));
    await expect(page.locator('section[data-du-tag="dhikr"] [data-du-list] > li')).toHaveCount(tagged('dhikr'));
    for (const p of ['duas/', `duas/${view!.chapters[0].id}/`, 'duas/quran/', 'saved/', 'settings/']) {
      await page.goto(`${home(lang)}${p}`);
      await expect(page.locator('[data-du-dev-note]'), p).toHaveCount(0);
    }
    // The Settings switch turns the dua of the day off on the next load, and on again.
    await page.goto(`${home(lang)}settings/`);
    await hydrated(page);
    const sw = page.locator('[data-ah-switch]');
    await expect(sw).toHaveAttribute('aria-checked', 'true');
    await sw.click();
    await expect(sw).toHaveAttribute('aria-checked', 'false');
    await page.goto(home(lang));
    await hydrated(page);
    await expect(page.locator('[data-ah-card]')).toBeHidden();  // kit v57 (D-579, D-589): the top card is the ayah of the hour
    await page.goto(`${home(lang)}settings/`);
    await hydrated(page);
    await page.locator('[data-ah-switch]').click();
    await expect(page.locator('[data-ah-switch]')).toHaveAttribute('aria-checked', 'true');
    await page.goto(home(lang));
    await hydrated(page);
    await expect(page.locator('[data-ah-card]')).toBeVisible();  // kit v57 (D-579, D-589): the top card is the ayah of the hour
    await page.context().close();
  });
}

// Kit v55.4 (V553-H1, Hamzeh on the iPhone): the dua of the day showed only after a refresh. The
// card shows by html[data-dod], which the early script sets on a full load; an in-app page change
// (ClientRouter) gave the root the new page's attributes without it. Now the router runs the early
// script's root function again after each swap. Home reached by the tab bar, by a link and by Back
// shows the card; with the Settings switch off it does not. The other root marks from the device's
// data (rifq-last, rifq-bm, data-bmn, rifq-rc, and in journey builds rifq-jn-*, rifq-pr-*) are back too.
for (const lang of LANGS) {
  test(`V55-18 (V553-H1): the dua of the day after in-app navigation to Home (tab, link, Back), and none with the switch off; the root marks kept; ${lang}`, async ({ browser }) => {
    test.skip(!view || view.draft || !view.pool.length, 'needs approved duas with a pool');
    const { page } = await open(browser, `${home(lang)}2/`, { lang, items: [['rifq.saves', JSON.stringify({ v: 1, b: [[2, 255]], l: [2, 3] })], ['rifq.recent', JSON.stringify({ v: 1, s: [2] })]] });
    // The whole address (a pattern ending in "/" alone would also match /settings/).
    const atHome = new RegExp(`^http://127\\.0\\.0\\.1:8812${home(lang)}$`);
    const shown = () => page.locator('[data-ah-card]');  // kit v57 (D-579, D-589): the top card is the ayah of the hour
    const marks = () => page.evaluate(() => { const d = document.documentElement; return { dod: d.getAttribute('data-dod'), last: d.classList.contains('rifq-last'), bm: d.classList.contains('rifq-bm'), bmn: d.getAttribute('data-bmn'), rc: d.classList.contains('rifq-rc'), jn: [...d.classList].some((c) => c.startsWith('rifq-jn-')), pr: [...d.classList].some((c) => c.startsWith('rifq-pr-')) }; });
    // 1. The Home tab from a reader page (an in-app page change, no reload).
    await page.evaluate(() => { (window as unknown as { __noReload: boolean }).__noReload = true; });
    await page.locator('nav[data-tabbar="bottom"] a[data-tab="home"]').click();
    await expect(page).toHaveURL(atHome);
    expect(await page.evaluate(() => (window as unknown as { __noReload?: boolean }).__noReload), 'an in-app page change, not a load').toBe(true);
    await hydrated(page);
    await expect(shown()).toBeVisible();
    const m = await marks();
    expect(m).toMatchObject({ last: true, bm: true, bmn: '1', rc: true });
    expect(['0', '1']).toContain(m.dod);
    if (!RELEASE) expect(m).toMatchObject({ jn: true, pr: true });
    // 2. Away by the Saved tab, then Back.
    await page.locator('nav[data-tabbar="bottom"] a[data-tab="saved"]').click();
    await expect(page).toHaveURL(new RegExp(`^http://127\\.0\\.0\\.1:8812${home(lang)}saved/$`));
    await hydrated(page);
    await page.goBack();
    await expect(page).toHaveURL(atHome);
    await hydrated(page);
    await expect(shown()).toBeVisible();
    // 3. By a link on another page: the duas hub's back link to Home.
    await page.goto(`${home(lang)}duas/`);
    await hydrated(page);
    await page.evaluate(() => { (window as unknown as { __noReload: boolean }).__noReload = true; });
    await page.locator('a[data-du-back]').click();
    await expect(page).toHaveURL(atHome);
    await hydrated(page);
    await expect(shown()).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __noReload?: boolean }).__noReload)).toBe(true);
    // 4. The switch off (Settings), then Home by the tab: no card; on again: the card.
    await page.locator('nav[data-tabbar="bottom"] a[data-tab="settings"]').click();
    await hydrated(page);
    await expect(page.locator('astro-island:not([ssr]) [data-ah-switch]')).toHaveCount(1);
    await page.locator('[data-ah-switch]').click();
    await expect(page.locator('[data-ah-switch]')).toHaveAttribute('aria-checked', 'false');
    await page.locator('nav[data-tabbar="bottom"] a[data-tab="home"]').click();
    await expect(page).toHaveURL(atHome);
    await hydrated(page);
    await expect(shown()).toBeHidden();
    // Kit v57 (D-589, D-591): the switch now sets data-ah (the ayah of the hour); data-dod stays for the hub.
    expect(await page.evaluate(() => document.documentElement.hasAttribute('data-ah'))).toBe(false);
    await page.locator('nav[data-tabbar="bottom"] a[data-tab="settings"]').click();
    await hydrated(page);
    await expect(page.locator('astro-island:not([ssr]) [data-ah-switch]')).toHaveCount(1);
    await page.locator('[data-ah-switch]').click();
    await page.locator('nav[data-tabbar="bottom"] a[data-tab="home"]').click();
    await hydrated(page);
    await expect(shown()).toBeVisible();
    await page.context().close();
  });
}
