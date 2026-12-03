// Kit v55.2 (v55.1 test-site bug, iPhone, version 2b97852d): the prayer-times share image. The image is
// made with the product's own code (bundled from the source) for Riyadh, then read back as pixels:
//  - every time value lies inside the white inner card (no ink between the card's edge and the image's
//    edge, so nothing is clipped);
//  - the six rows fill the card: no empty band above or below them wider than the card's padding
//    and a little more (100 px), and they span at least 75% of the card's inner height.
// Arabic and English, portrait and square. No Arabic in this file.
import { buildSync } from 'esbuild';
import { test, expect } from './helpers.ts';

const PRAYER = { v: 1, p: { k: 'l', lat: 24.71, lon: 46.68, tz: 'Asia/Riyadh' }, m: 'UmmAlQura', h: false, r: true, f: 24 };
const bundle = () => buildSync({ stdin: { contents: "import * as I from './src/site/client/share-image.ts'; import { prayerShareCard } from './src/site/islands/PrayerCard.tsx'; (window as any).__ps = { I, prayerShareCard };", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'iife', write: false, platform: 'browser', target: 'es2022', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' } }).outputFiles[0].text;

for (const lang of ['ar', 'en'] as const) for (const size of ['portrait', 'square'] as const) {
  test(`V552-01 (prayer share image): the times inside the card, the rows filling it; ${lang} ${size}`, async ({ browser }) => {
    const ctx = await browser.newContext({ bypassCSP: true, baseURL: 'http://127.0.0.1:8812', locale: lang, timezoneId: 'Asia/Riyadh' });
    const page = await ctx.newPage();
    await page.goto(lang === 'ar' ? '/' : '/en/');
    await page.addScriptTag({ content: bundle() });
    const r = await page.evaluate(async ({ lang, size, s }) => {
      type PS = { I: typeof import('../../src/site/client/share-image.ts'); prayerShareCard: typeof import('../../src/site/islands/PrayerCard.tsx').prayerShareCard };
      const { I, prayerShareCard } = (window as unknown as { __ps: PS }).__ps;
      const card = prayerShareCard(lang, s as never, new Date('2026-12-03T09:00:00Z'))!;
      const m = await I.make(card, size, 'several');
      const bmp = await createImageBitmap(m.files[0]);
      const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height;
      const c = cv.getContext('2d')!; c.drawImage(bmp, 0, 0);
      const { data, width, height } = c.getImageData(0, 0, bmp.width, bmp.height);
      const px = (x: number, y: number) => { const i = (y * width + x) * 4; return [data[i], data[i + 1], data[i + 2]]; };
      const white = (x: number, y: number) => { const [r, g, b] = px(x, y); return r === 255 && g === 255 && b === 255; };
      const ink = (x: number, y: number) => { const [r, g, b] = px(x, y); return 0.299 * r + 0.587 * g + 0.114 * b < 110; };
      // The inner card: the longest run of pure white down a column just inside its edge (the row
      // lines and tiles do not reach it), then its left and right edges along a row just under its top.
      const xc = Math.round(width * 0.085);
      let best = [0, 0], start = -1;
      for (let y = 0; y <= height; y++) { const w = y < height && white(xc, y); if (w && start < 0) start = y; if (!w && start >= 0) { if (y - start > best[1] - best[0]) best = [start, y]; start = -1; } }
      const [top, bottom] = best;
      let left = xc, right = xc;
      while (left > 0 && white(left - 1, top + 4)) left--;
      while (right < width - 1 && white(right + 1, top + 4)) right++;
      // Ink outside the card at the card's height (a clipped or overflowing time).
      let outside = 0;
      for (let y = top; y < bottom; y++) for (let x = 0; x < width; x++) if ((x < left - 4 || x > right + 4) && ink(x, y)) outside++;
      // What is drawn inside the card (icons, text, row lines, tiles): its first and last pixel rows.
      let first = -1, last = -1;
      for (let y = top + 4; y < bottom - 4; y++) { let any = false; for (let x = left + 4; x < right - 4 && !any; x++) any = !white(x, y); if (any) { if (first < 0) first = y; last = y; } }
      return { w: width, h: height, card: [left, top, right, bottom], outside, ink: [first, last], fill: (last - first) / (bottom - top), bandTop: first - top, bandBottom: bottom - last };
    }, { lang, size, s: PRAYER });
    test.info().annotations.push({ type: 'geometry', description: JSON.stringify(r) });
    expect(r.outside, 'no ink outside the inner card (times clipped or overflowing)').toBe(0);
    // The card keeps its padding (48 px) and no wider empty band above or below the rows.
    expect(r.bandTop, 'empty band above the rows').toBeLessThanOrEqual(100);
    expect(r.bandBottom, 'empty band below the rows').toBeLessThanOrEqual(100);
    expect(r.fill, 'the rows fill the inner card').toBeGreaterThanOrEqual(0.75);
    await ctx.close();
  });
}
