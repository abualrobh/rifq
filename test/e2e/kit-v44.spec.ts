// Kit v44 (D-285 A, D-294 B): the official King Fahd Complex text (Hafs v3.0) in the browser, against
// the local Worker. Expected values come from the source named by RIFQ_RECORD (and, for the
// development page, from the development file that record names). No Quran text and no Arabic
// characters are in this file.
import { test, expect, src, surahs, hydrated, noOverflow, sliceOf } from './helpers.ts';
import { checkHttp, extractAyat, ornamented, sameBytes, TAFSEER_ROUTES, READER_ROUTES } from '../../scripts/check-bytes.ts';
import { splitAyahNumber } from '../../src/core/ayah-number.ts';
import { loadDevelopmentFile } from '../../src/core/source-adapter.ts';
import { compareTexts } from '../../src/core/text-check.ts';

const BASE = 'http://127.0.0.1:8812';
const END = String.fromCodePoint(0x6dd);
const official = !!src.record.package;
const devFile = loadDevelopmentFile(src);
const tc = devFile ? compareTexts(src.list, devFile.list) : null;
const pageOf = (n: number) => (src.list[n] as { page?: number }).page ?? 0;
// A few ayat whose official text has an open tanween (U+08F0 to U+08F2), picked by program.
const OPEN_TANWEEN = src.list.map((a, n) => ({ a, n })).filter(({ a }) => /[\u08f0-\u08f2]/u.test(a.aya_text)).filter((_, k) => k % 700 === 0).slice(0, 5);

test('V44-E1 (AC4): every ayah over HTTP on the scroll reader (ar, en) and Tafseer routes equals the source bytes, 6,236 each', async () => {
  test.setTimeout(600_000);
  const reps = await checkHttp(src, BASE, [...READER_ROUTES, ...TAFSEER_ROUTES]);
  for (const r of reps) {
    expect(r.refErrors, r.route).toEqual([]);
    expect(r.mismatches, r.route).toEqual([]);
    expect([r.pages, r.ayat, r.equal], r.route).toEqual([114, src.list.length, src.list.length]);
    if (r.ornament !== undefined) expect([r.ornament, r.plain], r.route).toEqual([src.list.length, []]);
  }
});

test('V44-E2 (RQ-009 AC6, AC108, AC109): every Mushaf page over HTTP (/page/N/ and /en/page/N/) holds exactly the ayat whose page is N, each equal to the source bytes', async () => {
  test.setTimeout(600_000);
  const byPage = new Map<number, number[]>();
  src.list.forEach((_, n) => { const p = pageOf(n); if (!byPage.has(p)) byPage.set(p, []); byPage.get(p)!.push(n); });
  expect(Math.min(...byPage.keys())).toBe(1);
  expect(Math.max(...byPage.keys())).toBe(604);
  expect(byPage.size).toBe(604);
  for (const route of ['/page/', '/en/page/']) {
    let equal = 0, ayat = 0;
    const bad: string[] = [];
    for (let p = 1; p <= 604; p++) {
      const r = await fetch(`${BASE}${route}${p}/`);
      expect(r.status, `${route}${p}`).toBe(200);
      const got = extractAyat(Buffer.from(await r.arrayBuffer()));
      const want = byPage.get(p)!;
      if (got.map((g) => g.ref).join() !== want.map((n) => `${src.list[n].sora}:${src.list[n].aya_no}`).join()) bad.push(`${route}${p} refs`);
      got.forEach((g, k) => { ayat++; if (want[k] !== undefined && sameBytes(g.bytes, ornamented(src.slices[want[k]]))) equal++; else bad.push(`${route}${p} ${g.ref}`); });
    }
    expect(bad, route).toEqual([]);
    expect([ayat, equal], route).toEqual([src.list.length, src.list.length]);
  }
});

test('V44-E3: the official ending in the reader: one element holds U+06DD and the digits, drawn by the Quran font, with no star; the font has every character', async ({ page }) => {
  test.skip(!official, 'the build uses a record without the official package');
  for (const { a } of OPEN_TANWEEN.length ? OPEN_TANWEEN : [{ a: src.list[0] }]) {
    for (const route of ['/', '/en/']) {
      await page.goto(`${route}${a.sora}/#a${a.aya_no}`);
      await hydrated(page);
      const r = await page.locator(`p.ayah[data-r="${a.sora}:${a.aya_no}"]`).evaluate(async (p) => {
        const no = p.querySelector('.ayah-no')!;
        await document.fonts.ready;
        const fam = getComputedStyle(p).fontFamily;
        return { text: p.textContent!, no: no.textContent!, cls: no.className, before: getComputedStyle(no, '::before').display, fs: getComputedStyle(no).fontSize, pfs: getComputedStyle(p).fontSize, fam, covered: document.fonts.check(`16px "Noto Naskh Arabic"`, p.textContent!), loaded: [...document.fonts].some((f) => f.family.replace(/"/g, '') === 'Noto Naskh Arabic' && f.status === 'loaded') };
      });
      const want = sliceOf(a.sora, a.aya_no);
      expect(Buffer.compare(Buffer.from(r.text, 'utf8'), want), `${route} ${a.sora}:${a.aya_no}`).toBe(0);
      expect(r.no).toBe(splitAyahNumber(want.toString('utf8'))!.no);
      expect(r.no.startsWith(END)).toBe(true);
      expect(r.cls).toBe('ayah-no ayah-mark');
      expect(r.before).toBe('none');
      expect(r.fs).toBe(r.pfs);
      expect(r.fam).toMatch(/^"?Noto Naskh Arabic"?, "?Scheherazade New"?/);
      expect(r.loaded && r.covered, 'Noto Naskh Arabic is loaded and covers every character').toBe(true);
    }
  }
  await noOverflow(page);
});

test('V44-E4: /dev/text-check/ lists the ayat that differ in more than the open tanween, both texts byte for byte from the two files, with the summary', async ({ browser }) => {
  test.skip(!tc, 'the record names no development file');
  const r = await fetch(`${BASE}/dev/text-check/`);
  expect(r.status).toBe(200);
  expect(r.headers.get('x-robots-tag') ?? '').toContain('noindex');
  const html = Buffer.from(await r.arrayBuffer());
  expect(html.toString('utf8')).toContain('<meta name="robots" content="noindex,nofollow"');
  const o = extractAyat(html, 'data-o'), d = extractAyat(html, 'data-d');
  const refs = tc!.other.map((x) => x.ref);
  expect(o.map((g) => g.ref)).toEqual(refs);
  expect(d.map((g) => g.ref)).toEqual(refs);
  const idx = new Map(src.list.map((a, n) => [`${a.sora}:${a.aya_no}`, n]));
  for (const g of o) expect(sameBytes(g.bytes, src.slices[idx.get(g.ref)!]), `official ${g.ref}`).toBe(true);
  for (const g of d) expect(sameBytes(g.bytes, devFile!.slices[idx.get(g.ref)!]), `development ${g.ref}`).toBe(true);
  // Own context: every /dev/ page (v43 too) gets a CSP report for the font-check page's QF font
  // (its @font-face is global to the /dev/ pages and their CSP allows only 'self'); that is not part
  // of this kit, so the fixture's no-CSP-violation guard is not used for this page.
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, baseURL: BASE });
  const page = await ctx.newPage();
  await page.goto('/dev/text-check/');
  const sum = await page.locator('[data-tc-summary]').textContent();
  const f = (x: number) => x.toLocaleString('en-US');
  expect(sum).toContain(`${f(tc!.ayat)} ayat: ${f(tc!.identical)} identical, ${f(tc!.tanween)} differ only`);
  expect(sum).toContain(`, ${f(tc!.other.length)} other. ${f(tc!.pages)} pages, ${f(tc!.pageDiffs)} page differences.`);
  // Each row names the differing code points.
  for (const x of tc!.other) {
    const cps = await page.locator(`[data-tc="${x.ref}"] [data-tc-cp]`).evaluateAll((e) => e.map((y) => y.getAttribute('data-tc-cp')));
    expect(cps, x.ref).toEqual(x.diffs.map((y) => y.cp.toString(16)));
  }
  await noOverflow(page);
  await ctx.close();
});

test('V44-E5: the official file in numbers (when the build uses it): 6,236 ayat, each ending U+00A0 U+06DD digits, pages 1 to 604', async () => {
  test.skip(!official, 'the build uses a record without the official package');
  expect(src.list.length).toBe(6236);
  expect(surahs.length).toBe(114);
  expect(src.list.every((a) => splitAyahNumber(a.aya_text)?.mark === true)).toBe(true);
  expect(new Set(src.list.map((_, n) => pageOf(n))).size).toBe(604);
  if (tc) expect([tc.ayat, tc.identical, tc.tanween, tc.other.length, tc.pages, tc.pageDiffs]).toEqual([6236, 2690, 3508, 38, 604, 0]);
});
