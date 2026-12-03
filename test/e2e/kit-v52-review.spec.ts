// Kit v52 (D-468 B) in the browser: the review on /dev/duas-check/ (development builds with the real
// draft data only). Choices per class, a reference where several candidates exist, notes, typed title
// fixes, persistence across reload, the "undecided only" filter, mark-all with its confirm step, and
// the export (download and clipboard, a text-free JSON shape, no network request). Held items show no
// source text. No Arabic, no item text and no Quran text in this file; nothing is printed.
import type { Browser, Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect, noOverflow, BUILD } from './helpers.ts';
import { STRINGS, type Lang } from '../../src/core/strings.ts';
import { refText } from '../../src/core/duas.ts';
import type { DuasView } from '../../scripts/duas-build.ts';

const VIEW_PATH = join(BUILD, 'duas-view.json');
const view: DuasView | null = existsSync(VIEW_PATH) ? JSON.parse(readFileSync(VIEW_PATH, 'utf8')) : null;
const REAL = !!view && view.items.length === 267;
// Kit v54 (D-498, D-502): items decided in the decision log count as decided from the start and take no choice.
const OV = view ? view.items.filter((x) => x.surahs || [70, 76, 99].includes(x.id)).length : 0;
const PAGE = '/dev/duas-check/';
const OK = `${STRINGS.ar.devReviewOk} · ${STRINGS.en.devReviewOk}`;
const RM = `${STRINGS.ar.devReviewRemove} · ${STRINGS.en.devReviewRemove}`;

async function open(browser: Browser, o: { lang: Lang; w: number; blocked?: boolean }): Promise<Page> {
  const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:8812', viewport: { width: o.w, height: 900 }, locale: o.lang, permissions: ['clipboard-read', 'clipboard-write'], acceptDownloads: true });
  await ctx.addInitScript(() => { try { localStorage.setItem('rifq.tips', '1p'); } catch { /* blocked */ } });
  if (o.blocked) await ctx.addInitScript(() => { Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('blocked', 'SecurityError'); } }); });
  const page = await ctx.newPage();
  await page.goto(PAGE);
  await expect(page.locator('[data-rv-progress]')).toBeVisible();
  await expect(page.locator('[data-rv-choice]').first()).toBeVisible({ timeout: 15000 }).catch(() => undefined);
  return page;
}
const card = (page: Page, id: number) => page.locator(`[data-du-check="${id}"]`);
async function choose(page: Page, id: number, c: string) {
  const d = card(page, id).locator('xpath=ancestor::details');
  if (!(await d.evaluate((x) => (x as HTMLDetailsElement).open))) await d.locator('summary').click();
  await card(page, id).locator(`[data-rv-choice="${c}"]`).click();
  await expect(card(page, id).locator(`[data-rv-choice="${c}"]`)).toHaveAttribute('aria-pressed', 'true');
}
const progress = async (page: Page) => Number((await page.locator('[data-rv-progress] strong').innerText()).trim());

for (const lang of ['ar', 'en'] as Lang[]) for (const w of [390, 320, 1280]) {
  test(`V52-04 (D-468 B): choices per class, reference, note, title fix, reload, filter, mark-all, export; ${lang} ${w}px`, async ({ browser }) => {
    test.skip(!REAL, 'needs the draft build from the real files');
    const v = view!;
    const it = (id: number) => v.items.find((x) => x.id === id)!;
    const n = v.items.find((x) => x.cls === 'N' && !x.held && !x.surahs)!, m = v.items.find((x) => x.cls === 'M' && !x.held && !x.surahs)!;
    const p = v.items.find((x) => x.cls === 'P' && x.refs.length > 1)!;
    const page = await open(browser, { lang, w });
    await expect(page.locator('[data-rv-progress]')).toContainText(`${OV} / ${v.items.length}`);
    // The allowed choices per class, each a 44px target at least.
    const allowed = async (id: number) => card(page, id).locator('[data-rv-choice]').evaluateAll((b) => b.map((x) => x.getAttribute('data-rv-choice')));
    expect(await allowed(n.id)).toEqual(['ok', 'remove']);
    expect(await allowed(m.id)).toEqual(['ok', 'remove']);
    expect(await allowed(4)).toEqual(['ok', 'remove']);
    expect(await allowed(p.id)).toEqual(['whole', 'printed', 'remove']);
    expect(await allowed(71)).toEqual(['printed', 'remove']);
    // Kit v54 (D-498, D-502): 70, 76 and 99 are decided in the decision log: no choices, no source text.
    for (const h of [70, 76, 99]) {
      expect(await allowed(h)).toEqual([]);
      await expect(card(page, h).locator('[data-du-src]'), 'no source text on the page').toHaveCount(0);
    }
    await expect(card(page, n.id).locator('[data-rv-choice="ok"]')).toHaveText(OK);
    await expect(card(page, n.id).locator('[data-rv-choice="remove"]')).toHaveText(RM);
    // P items show the short-run flag and every occurrence.
    if (it(245).occurrences && it(245).occurrences!.length > 1) await expect(card(page, 245)).toContainText(`occur ${it(245).occurrences!.length} times`);
    await choose(page, n.id, 'ok');
    const sizes = await card(page, n.id).locator('[data-rv-choice], [data-rv-note]').evaluateAll((b) => b.map((x) => x.getBoundingClientRect().height));
    for (const h of sizes) expect(h).toBeGreaterThanOrEqual(44);
    await choose(page, m.id, 'remove');
    await choose(page, 4, 'ok');
    await choose(page, 71, 'printed');
    // P with several candidates: not decided until a reference is chosen.
    await choose(page, p.id, 'whole');
    await expect(card(page, p.id).locator('[data-rv-state]')).toHaveAttribute('data-rv-state', 'open');
    const ref = refText(p.refs[1]);
    await card(page, p.id).locator(`[data-rv-ref="${ref}"]`).click();
    await expect(card(page, p.id).locator('[data-rv-state]')).toHaveAttribute('data-rv-state', 'decided');
    await card(page, n.id).locator('[data-rv-note]').fill('made-up note');
    const t1 = page.locator('[data-du-title="1"]');
    await page.locator('[data-du-titles] > summary').click();
    await t1.locator('[data-rv-title-en]').fill('Typed English fix');
    expect(await progress(page)).toBe(5 + OV);
    // Reload: the same choices.
    await page.reload();
    await expect.poll(() => progress(page)).toBe(5 + OV);
    await expect(card(page, p.id).locator(`[data-rv-ref="${ref}"]`)).toHaveAttribute('aria-pressed', 'true');
    await expect(card(page, n.id).locator('[data-rv-note]')).toHaveValue('made-up note');
    await expect(page.locator('[data-du-title="1"] [data-rv-title-en]')).toHaveValue('Typed English fix');
    // Undecided only: decided cards are hidden.
    await page.locator('[data-rv-filter]').click();
    await expect(page.locator('[data-rv-filter]')).toHaveAttribute('aria-pressed', 'true');
    await expect(card(page, 4)).toBeHidden();
    await page.locator('[data-rv-filter]').click();
    // Mark all undecided N and M items OK: a confirm step first; Cancel changes nothing.
    const nm = v.items.filter((x) => !x.held && !x.surahs && ![70, 76, 99].includes(x.id) && (x.cls === 'N' || x.cls === 'M') && x.id !== n.id && x.id !== m.id).length;
    await page.locator('[data-rv-all]').click();
    await expect(page.locator('[data-rv-confirm]')).toBeVisible();
    await page.locator('[data-rv-all-no]').click();
    expect(await progress(page)).toBe(5 + OV);
    await page.locator('[data-rv-all]').click();
    await page.locator('[data-rv-all-yes]').click();
    await expect.poll(() => progress(page)).toBe(5 + nm + OV);
    await expect(card(page, m.id).locator('[data-rv-choice="remove"]'), 'a choice already made is kept').toHaveAttribute('aria-pressed', 'true');
    // Export: a download and the clipboard, no request.
    const reqs: string[] = [];
    page.on('request', (r) => { if (!r.url().startsWith('blob:') && !r.url().startsWith('data:')) reqs.push(r.url()); });
    const dl = page.waitForEvent('download');
    await page.locator('[data-rv-export]').click();
    const file = await dl;
    expect(file.suggestedFilename()).toMatch(/^rifq-duas-decisions-\d{4}-\d{2}-\d{2}\.json$/);
    const text = readFileSync((await file.path())!, 'utf8');
    expect(await page.locator('[data-rv-out]').inputValue()).toBe(text);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(text);
    await page.waitForTimeout(300);
    expect(reqs, 'nothing is sent').toEqual([]);
    const j = JSON.parse(text);
    expect(Object.keys(j).sort()).toEqual(['commit', 'created', 'data', 'format', 'items', 'tags', 'titles', 'v']);
    expect(j.format).toBe('rifq-duas-decisions');
    expect(j.v).toBe(2); // kit v54 (D-492 A): format v2 with the chapter tags (none chosen here)
    expect(j.tags).toEqual([]);
    expect(j.data).toBe(v.fingerprints.data);
    expect(j.commit).toMatch(/^[0-9a-f]{7,}$/);
    expect(j.items).toHaveLength(5 + nm);
    for (const e of j.items) for (const k of Object.keys(e)) expect(['id', 'choice', 'ref', 'note']).toContain(k);
    expect(j.items.find((e: { id: number }) => e.id === p.id)).toEqual({ id: p.id, choice: 'whole', ref });
    expect(j.items.find((e: { id: number }) => e.id === 4)).toEqual({ id: 4, choice: 'ok', ref: refText(it(4).refs[0]) });
    expect(j.items.find((e: { id: number }) => e.id === 70), 'kit v54: an overridden item is not exported').toBeUndefined();
    expect(j.items.find((e: { id: number }) => e.id === n.id)).toEqual({ id: n.id, choice: 'ok', note: 'made-up note' });
    expect(j.titles).toEqual([{ chapter: 1, lang: 'en', text: 'Typed English fix' }]);
    // No item text in the file (it is ids, choices, references and what was typed).
    for (const x of v.items) expect(text.includes(x.ar)).toBe(false);
    await expect(page.locator('[data-rv-problems]'), 'still undecided items are listed by id').toContainText('undecided:');
    await noOverflow(page);
    await page.context().close();
  });
}

test('V52-05 (D-468 B): storage blocked: a warning, and choices still work for the open page', async ({ browser }) => {
  test.skip(!REAL, 'needs the draft build from the real files');
  const page = await open(browser, { lang: 'en', w: 390, blocked: true });
  await expect(page.locator('[data-rv-warn]')).toContainText('Storage is blocked');
  await choose(page, 4, 'remove');
  expect(await progress(page)).toBe(1 + OV);
  await page.context().close();
});
