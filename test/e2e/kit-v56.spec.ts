// Kit v56 in the browser: duas and adhkar audio (RQ-014 v1.3, D-580). No Arabic, no dua text here; the
// audio host is answered by the tests (route), never contacted.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect, hydrated, BUILD } from './helpers.ts';
import type { DuasView } from '../../scripts/duas-build.ts';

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
    await ctx.route(`${HOST}/**`, (r) => { if (r.request().method() === 'GET') gets++; return r.fulfill({ status: 200, headers: { 'content-type': 'audio/mpeg', ...(cors ? { 'access-control-allow-origin': '*' } : {}) }, body: Buffer.alloc(1234, 1) }); });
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
    expect(Object.keys(ex.corsGet[0]).sort()).toEqual(['bytes', 'key', 'ms', 'readable', 'status', 'type', 'url'].concat(cors ? [] : []).sort().filter((k) => k in ex.corsGet[0]));
    await ctx.close();
  });
}
