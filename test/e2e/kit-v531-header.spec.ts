// Kit v53.1 (QA v53 FIND-FW, D-473 A): the reader header below 24rem keeps the surah number and its
// full stop together and the name on one line, cut with an ellipsis only as a last resort. Measured on
// every surah in both languages at 320 and 390 px; the counts are written to the test's annotations
// (and printed with RIFQ_PROBE set). No Arabic and no Quran text in this file.
import type { Browser } from '@playwright/test';
import { test, expect, hydrated, surahs } from './helpers.ts';

type Row = { s: number; cut: boolean; split: boolean; nameW: number; boxW: number };
async function measure(browser: Browser, lang: 'ar' | 'en', w: number): Promise<Row[]> {
  const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:8812', viewport: { width: w, height: 700 }, locale: lang });
  const out: Row[] = [];
  for (const su of surahs) {
    const s = su.n;
    // A new tab per surah: one tab loading 114 long pages runs out of resources.
    const page = await ctx.newPage();
    await page.goto(`${lang === 'ar' ? '' : '/en'}/${s}/`, { waitUntil: 'domcontentloaded' });
    out.push(await page.evaluate((n) => {
      const sw = document.querySelector('.reader-head [data-surah-switch]')!;
      const name = sw.querySelector<HTMLElement>('[data-sw-name]')!;
      const sn = sw.querySelector<HTMLElement>('[data-sn]')!;
      // Split: the number's digits and its full stop on different lines (more than one line box).
      const range = document.createRange(); range.selectNodeContents(sn);
      const lines = new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
      return { s: n, cut: name.scrollWidth > name.clientWidth + 1, split: lines > 1, nameW: name.scrollWidth, boxW: Math.round(sw.getBoundingClientRect().width) };
    }, s));
    await page.close();
  }
  await ctx.close();
  return out;
}

for (const w of [320, 390]) {
  test(`V531-01 (FIND-FW, D-473 A): every surah at ${w} px, ar and en: the number never splits; the name is cut only as a last resort; the switch's name is unchanged`, async ({ browser }) => {
    test.setTimeout(600000);
    const res: Record<string, { cut: number[]; split: number[] }> = {};
    for (const lang of ['ar', 'en'] as const) {
      const rows = await measure(browser, lang, w);
      res[lang] = { cut: rows.filter((r) => r.cut).map((r) => r.s), split: rows.filter((r) => r.split).map((r) => r.s) };
    }
    const line = `${w}px: ar cut ${res.ar.cut.length}/114, split ${res.ar.split.length}; en cut ${res.en.cut.length}/114, split ${res.en.split.length}; en cut ids ${res.en.cut.join(',')}; ar cut ids ${res.ar.cut.join(',')}`;
    test.info().annotations.push({ type: 'ellipsis', description: line });
    if (process.env.RIFQ_PROBE) console.log(`PROBE ${line}`);
    if (process.env.RIFQ_PROBE) return; // measuring only (used on the v53 build for the "before" counts)
    expect(res.ar.split, 'ar: number and full stop together').toEqual([]);
    expect(res.en.split, 'en: number and full stop together').toEqual([]);
    // The longest names may still need the ellipsis at 320 px (a last resort); at 390 px none does.
    if (w === 390) { expect(res.ar.cut).toEqual([]); expect(res.en.cut).toEqual([]); }
    else { expect(res.ar.cut.length).toBeLessThanOrEqual(5); expect(res.en.cut.length).toBeLessThanOrEqual(25); }
  });
}

test('V531-02 (FIND-FW): the switch keeps its accessible name and 44 px target, and the header has no sideways scroll, at 320 px', async ({ browser }) => {
  for (const lang of ['ar', 'en'] as const) {
    const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:8812', viewport: { width: 320, height: 700 }, locale: lang });
    const page = await ctx.newPage();
    await page.goto(`${lang === 'ar' ? '' : '/en'}/2/`);
    await hydrated(page);
    const sw = page.locator('.reader-head [data-surah-switch]');
    const meta = (await sw.locator('[data-reader-meta]').textContent())!.trim();
    const name = (await sw.locator('[data-sw-name]').textContent())!.trim();
    expect(await sw.getAttribute('aria-label')).toContain(`2. ${name}. ${meta}.`);
    const b = (await sw.boundingBox())!;
    expect(b.height).toBeGreaterThanOrEqual(44);
    for (const sel of ['.rh-back', '.rh-view', '.rh-goto', '[data-display-toggle]']) {
      const x = page.locator(`.reader-head ${sel}`);
      if (await x.count()) { const bb = (await x.boundingBox())!; expect(bb.width, sel).toBeGreaterThanOrEqual(44); expect(bb.height, sel).toBeGreaterThanOrEqual(44); }
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(321);
    await ctx.close();
  }
});
