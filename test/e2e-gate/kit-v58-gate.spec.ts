// Kit v58 (RQ-015, D-665): with the gate on, the Atlas pages and the review page /dev/atlas-check/ are
// behind the password; the review page is noindex and private, like the other /dev/ pages. Skipped in
// a kit without the Atlas.
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test, expect } from '../e2e/helpers.ts';

const DIR = resolve(process.env.RIFQ_GATE_DIR ?? process.env.RIFQ_BUILD ?? '.');
const ATLAS = existsSync(join(DIR, 'site', 'atlas', 'index.html'));

test('V58-G1: /atlas/, a place, a prophet and /dev/atlas-check/ need the password; signed in they open', async ({ page, baseURL }) => {
  test.skip(!ATLAS, 'a kit without the Atlas');
  for (const p of ['/atlas/', '/atlas/places/', '/atlas/places/22/', '/en/atlas/prophets/1/', '/dev/atlas-check/']) {
    const no = await fetch(baseURL + p, { redirect: 'manual' });
    expect(no.status, p).toBe(401);
    await no.arrayBuffer();
    const r = await page.request.get(p);
    expect(r.status(), p).toBe(200);
  }
  const r = await page.request.get('/dev/atlas-check/');
  expect(r.headers()['x-robots-tag']).toBe('noindex, nofollow');
  expect(r.headers()['cache-control']).toBe('private, no-store');
});
