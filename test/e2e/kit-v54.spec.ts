// Kit v54 in the browser: UX review stage 2 (D-474 ayah marked above the panel, D-476 Settings groups
// and the Sources sub-page, D-478 one privacy sentence per page, D-479 Saved rows and Manage data),
// D-487/FIND-FY (no decision IDs on Sources), FIND-FZ (Saved at 200%), D-491 (no dev banner), the Home
// icons (D-493 to D-497), the tagging control (D-492 A), items 70, 76 and 99 shown as surahs (D-498 to
// D-502) and the tadabbur wording (D-504 B). No Arabic, no item text and no Quran text in this file;
// texts are compared with the build's own view and RIFQ's file, never printed.
import type { Browser, Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect, hydrated, noOverflow, openAyah, ROOT_200, BUILD, src, surahs, sliceOf, utf8 } from './helpers.ts';
import { t, type Lang } from '../../src/core/strings.ts';
import { DECISION_ID } from '../../src/core/decision-ids.ts';
import { splitAyahNumber } from '../../src/core/ayah-number.ts';
import type { DuasView } from '../../scripts/duas-build.ts';

const LANGS: Lang[] = ['ar', 'en'];
const home = (l: Lang) => (l === 'ar' ? '/' : '/en/');
const VIEW_PATH = join(BUILD, 'duas-view.json');
const view: DuasView | null = existsSync(VIEW_PATH) ? JSON.parse(readFileSync(VIEW_PATH, 'utf8')) : null;
const SAVES = JSON.stringify({ v: 1, b: [[2, 255], [18, 10], [36, 1]], l: [2, 25] });
const RECENT = JSON.stringify({ v: 1, s: [2, 18, 36] });

async function open(browser: Browser, path: string, o: { lang: Lang; w?: number; big?: boolean; items?: [string, string][]; motion?: 'reduce' | 'no-preference' }): Promise<Page> {
  const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:8812', viewport: { width: o.w ?? 390, height: 844 }, locale: o.lang, timezoneId: 'Asia/Riyadh', reducedMotion: o.motion ?? 'reduce', permissions: ['clipboard-read', 'clipboard-write'], acceptDownloads: true });
  const items: [string, string][] = [['rifq.tips', '1p'], ...(o.items ?? [])];
  await ctx.addInitScript((it) => { try { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); for (const [k, v] of it) localStorage.setItem(k, v); } } catch { /* blocked */ } }, items);
  if (o.big) await ctx.addInitScript(ROOT_200);
  const page = await ctx.newPage();
  await page.goto(path);
  await hydrated(page);
  return page;
}

for (const lang of LANGS) {
  test(`V54-01 (D-474 A): the ayah the panel acts on is marked and shown just above the panel; a long one at the top; the mark goes when it closes; ${lang}`, async ({ browser }) => {
    const page = await open(browser, `${home(lang)}2/`, { lang });
    for (const a of [12, 282]) {
      await page.locator(`li#a${a}`).scrollIntoViewIfNeeded();
      await page.evaluate((x) => { const r = document.getElementById(`a${x}`)!.getBoundingClientRect(); window.scrollBy({ top: r.top - innerHeight + 80, behavior: 'instant' as ScrollBehavior }); }, a);
      await openAyah(page, a);
      const row = page.locator(`li#a${a}`);
      await expect(row).toHaveClass(/ayah-chosen/);
      await expect.poll(async () => page.evaluate((x) => {
        const r = document.getElementById(`a${x}`)!.getBoundingClientRect();
        const s = document.querySelector('dialog[data-ayah-panel]')!.getBoundingClientRect();
        const hb = (document.querySelector('header.site-header') as HTMLElement | null)?.getBoundingClientRect().bottom ?? 0;
        return r.height > s.top - 8 - (hb + 8) ? Math.abs(r.top - (hb + 8)) <= 2 : r.bottom <= s.top - 6 && r.top >= hb;
      }, a), { timeout: 4000 }).toBe(true);
      await page.locator('dialog[data-ayah-panel] [data-act-close]').click();
      await expect(row).not.toHaveClass(/ayah-chosen/);
    }
    await page.context().close();
  });

  test(`V54-02 (D-476 A, D-487 A, FIND-FY): Settings in groups with a jump list; Sources is a sub-page, technical details closed, no decision IDs in text or labels; ${lang}`, async ({ browser }) => {
    const page = await open(browser, `${home(lang)}settings/`, { lang });
    const groups = await page.locator('.settings-screen h2.set-group-h').allTextContents();
    // Kit v57 (D-602 A): the Journey group after Appearance in builds with the journey.
    expect(groups.filter((g) => g !== t(lang, 'journeyTitle'))).toEqual([t(lang, 'groupReading'), t(lang, 'appearance'), t(lang, 'groupData'), t(lang, 'sourcesTitle')]);
    for (const a of await page.locator('nav[data-set-jump] a').all()) {
      const id = (await a.getAttribute('href'))!.slice(1);
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
    expect((await page.locator('a[data-set-sources-link]').boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.locator('a[data-set-sources-link]').click();
    await expect(page).toHaveURL(new RegExp(`${home(lang)}settings/sources/$`));
    await expect(page.locator('h1')).toHaveText(t(lang, 'sourcesTitle'));
    await expect(page.locator('[data-src-tech]')).toHaveJSProperty('open', false);
    await expect(page.locator('[data-source-edition]')).toBeHidden();
    await page.locator('[data-src-tech] > summary').click();
    await expect(page.locator('[data-source-edition]')).toBeVisible();
    const ids = await page.evaluate((re) => {
      const r = new RegExp(re, 'g');
      const c = document.body.cloneNode(true) as HTMLElement;
      c.querySelectorAll('script, style').forEach((e) => e.remove());
      const attrs = [...document.querySelectorAll('[aria-label], [title], [placeholder], [alt]')].flatMap((e) => ['aria-label', 'title', 'placeholder', 'alt'].map((k) => e.getAttribute(k) ?? ''));
      return [...(c.textContent ?? '').matchAll(r), ...attrs.join(' ').matchAll(r)].map((m) => m[0]);
    }, DECISION_ID.source);
    expect(ids).toEqual([]);
    await page.locator('a[data-src-back]').click();
    await expect(page).toHaveURL(new RegExp(`${home(lang)}settings/$`));
    await noOverflow(page);
    await page.context().close();
  });

  test(`V54-03 (D-478 A): the privacy sentence appears at most once on a page (Home, Saved, a reader page with the panel open, Settings); ${lang}`, async ({ browser }) => {
    const page = await open(browser, home(lang), { lang, items: [['rifq.saves', SAVES], ['rifq.recent', RECENT]] });
    const sentences = (['bookmarksNote', 'notesDeviceOnly', 'bookmarkDeviceOnly'] as const).map((k) => t(lang, k));
    const count = () => page.evaluate((ss) => [...document.querySelectorAll('main *')].filter((e) => e.children.length === 0 || [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())).filter((e) => ss.some((s) => (e.textContent ?? '').includes(s)) && !(e as HTMLElement).closest('[hidden], [aria-hidden="true"]')).length, sentences);
    expect(await count(), 'Home').toBe(0);
    await page.goto(`${home(lang)}saved/`);
    await hydrated(page);
    expect(await count(), 'Saved').toBe(1);
    await expect(page.locator('[data-saved-privacy]')).toHaveText(t(lang, 'bookmarksNote'));
    await page.goto(`${home(lang)}2/`);
    await hydrated(page);
    await openAyah(page, 255);
    expect(await count(), 'reader with the panel').toBeLessThanOrEqual(1);
    await page.goto(`${home(lang)}settings/`);
    await hydrated(page);
    expect(await count(), 'Settings').toBeLessThanOrEqual(1);
    await page.context().close();
  });

  test(`V54-04 (D-479 A, D-504 B): Saved rows are links; Remove is under the options button; no clear actions on Saved (they are in Settings); ${lang}`, async ({ browser }) => {
    const page = await open(browser, `${home(lang)}saved/`, { lang, items: [['rifq.saves', SAVES]] });
    const rows = page.locator('[data-bookmarks] > li');
    await expect(rows).toHaveCount(3);
    await expect(rows.first().locator('a[data-bm-link]')).toHaveAttribute('href', `${home(lang)}2/#a255`);
    await expect(page.locator('[data-bm-remove]').locator('visible=true')).toHaveCount(0);
    const more = rows.first().locator('[data-bm-more]');
    await expect(more).toHaveAttribute('aria-expanded', 'false');
    expect((await more.boundingBox())!.width).toBeGreaterThanOrEqual(44);
    await more.click();
    await expect(more).toHaveAttribute('aria-expanded', 'true');
    await expect(rows.first().locator('[data-bm-remove]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(more).toHaveAttribute('aria-expanded', 'false');
    await more.click();
    await rows.first().locator('[data-bm-remove]').click();
    await expect(rows).toHaveCount(2);
    // Kit v55.2/v55.3 (D-527 A, D-526 A): both clear actions are in Settings; Saved has no Manage data part.
    await expect(page.locator('[data-saved-manage], [data-clear], [data-clear-last]')).toHaveCount(0);
    const notes = page.locator('[data-saved-notes] h2');
    if (await notes.count()) await expect(notes).toContainText(t(lang, 'notesHeadingPlain'));
    await noOverflow(page);
    await page.context().close();
  });

  test(`V54-05 (FIND-FZ): at 200% text the Home Saved rows keep one line with an ellipsis (their room is kept); ${lang}`, async ({ browser }) => {
    const page = await open(browser, home(lang), { lang, big: true, items: [['rifq.saves', SAVES]] });
    const titles = page.locator('.home-saved-sec .bm-row-title');
    // Kit v57.1 (D-681 B): Saved is in the second Home island now; wait for it before deciding.
    await titles.first().waitFor({ timeout: 8000 }).catch(() => undefined);
    if (!(await titles.count())) test.skip(true, 'no Saved rows on Home in this build');
    const st = await titles.first().evaluate((e) => [getComputedStyle(e).whiteSpace, getComputedStyle(e).textOverflow, getComputedStyle(e).overflow]);
    expect(st).toEqual(['nowrap', 'ellipsis', 'hidden']);
    await noOverflow(page);
    await page.context().close();
  });

  test(`V54-06 (D-491 A): no development banner on any page or in the Worker's page; ${lang}`, async ({ browser }) => {
    const page = await open(browser, home(lang), { lang });
    for (const p of ['', '2/', 'surahs/', 'search/', 'saved/', 'settings/', 'settings/sources/', 'privacy/', 'page/50/']) {
      await page.goto(`${home(lang)}${p}`);
      await expect(page.locator('[data-dev-banner], p.banner:not(.du-dev-note)'), p).toHaveCount(0);
    }
    const r = await page.request.post('/api/search', { form: { q: 'x', lang }, headers: { origin: 'http://127.0.0.1:8812' } });
    if (r.status() === 200) expect(await r.text()).not.toMatch(/class="banner"/);
    await page.context().close();
  });

  test(`V54-07 (D-493 to D-497): Home icons: 1.5rem line icons in the text colour, kept from screen readers, on the cards; none on Saved; ${lang}`, async ({ browser }) => {
    const page = await open(browser, home(lang), { lang, items: [['rifq.saves', SAVES], ['rifq.recent', RECENT]] });
    const icons = page.locator('.home svg.hi').locator('visible=true');
    // Continue, recently read, all surahs and juz in every build; journey and duas where built (kit v55: release builds have 4).
    const release = existsSync(join(BUILD, 'worker-config.json')) && JSON.parse(readFileSync(join(BUILD, 'worker-config.json'), 'utf8')).dev === false;
    // Kit v55.2 (QA v55.1 FIND-HE): the Home island draws the Continue and Recent cards after it has read
    // the device, so the count waits for them.
    await expect.poll(() => icons.count(), { timeout: 10_000 }).toBeGreaterThanOrEqual(release ? 4 : 5);
    for (const ic of await icons.all()) {
      await expect(ic).toHaveAttribute('aria-hidden', 'true');
      await expect(ic).toHaveAttribute('viewBox', '0 0 24 24');
      const b = (await ic.boundingBox())!;
      expect(Math.round(b.width)).toBe(24);
      expect(await ic.evaluate((e) => getComputedStyle(e).stroke === getComputedStyle(e.parentElement!).color)).toBe(true);
    }
    await expect(page.locator('[data-continue] .cc-kicker svg.hi-continue')).toHaveCount(1);
    await expect(page.locator('[data-recent] h2 svg.hi-recent')).toHaveCount(1);
    await expect(page.locator('[data-all-surahs] svg.hi-surahs')).toHaveCount(1);
    await expect(page.locator('[data-home-juz-row] svg.hi-juz')).toHaveCount(1);
    await expect(page.locator('[data-my-saved] h2 svg')).toHaveCount(0);
    if (await page.locator('[data-jn-card]').count()) await expect(page.locator('[data-jn-card] svg.hi-journey')).toHaveCount(1);
    if (await page.locator('[data-du-home-link]').count()) {
      // D-492: without a tags file one duas card with the duas icon, no pair, no adhkar icon; with the
      // tags (kit v55.3, D-532 B) in a build with the journey, the pair: the duas and the adhkar icons.
      if (view?.tags && !release) {
        await expect(page.locator('[data-du-home-pair]')).toHaveCount(1);
        await expect(page.locator('[data-du-home-link="dua"] svg.hi-duas')).toHaveCount(1);
        await expect(page.locator('[data-du-home-link="dhikr"] svg.hi-adhkar')).toHaveCount(1);
      } else {
        await expect(page.locator('[data-du-home-pair]')).toHaveCount(0);
        await expect(page.locator('[data-du-home-link] svg.hi-duas')).toHaveCount(1);
        await expect(page.locator('.home svg.hi-adhkar')).toHaveCount(0);
      }
    }
    if (await page.locator('[data-du-dod]').locator('visible=true').count()) await expect(page.locator('#du-dod-h svg.hi-duas')).toHaveCount(1);
    // The start card (nothing saved) carries the same icon.
    await page.evaluate(() => { localStorage.removeItem('rifq.saves'); });
    await page.reload();
    await hydrated(page);
    await expect(page.locator('[data-home-start] .cc-kicker svg.hi-continue')).toHaveCount(1);
    await page.context().close();
  });
}

// ----- D-498 to D-502: items 70, 76 and 99 (development builds with the reviewed mapping) -----
const sx = (id: number) => view?.items.find((x) => x.id === id)?.surahs ?? null;
const SURAHS = !!view && [70, 76, 99].every((id) => sx(id));
for (const lang of LANGS) {
  test(`V54-08 (D-498 to D-502): items 70, 76 and 99 show surahs 112 to 114, each under its title with the basmala from RIFQ's text, the cut text in the interface font; not in the dua-of-the-day pool; ${lang}`, async ({ browser }) => {
    test.skip(!SURAHS, 'no reviewed mapping with the surahs items in this build');
    const b1 = src.list.find((x) => x.sora === 1 && x.aya_no === 1)!;
    const basm = splitAyahNumber(b1.aya_text)?.head ?? b1.aya_text;
    const page = await open(browser, home(lang), { lang });
    for (const id of [70, 76, 99]) {
      const it = view!.items.find((x) => x.id === id)!;
      await page.goto(`${home(lang)}duas/${it.chapter}/`);
      const card = page.locator(`article[data-du-item="${id}"]`);
      await expect(card).toHaveAttribute('data-du-kind', 'surahs');
      await expect(card.locator('[data-du-text]')).toHaveCount(0);
      const secs = card.locator('[data-du-surah]');
      expect(await secs.evaluateAll((es) => es.map((e) => e.getAttribute('data-du-surah')))).toEqual(['112', '113', '114']);
      for (const s of [112, 113, 114]) {
        const sec = card.locator(`[data-du-surah="${s}"]`);
        await expect(sec.locator('[data-du-surah-title]')).toHaveText(lang === 'ar' ? surahs[s - 1].ar : surahs[s - 1].en);
        expect(await sec.locator('[data-du-basmala]').evaluate((e) => e.textContent)).toBe(basm);
        const ay = sec.locator('p.ayah');
        await expect(ay).toHaveCount(surahs[s - 1].items.length);
        for (const [k, p] of (await ay.all()).entries()) expect(utf8((await p.evaluate((e) => e.textContent)) ?? '').equals(sliceOf(s, k + 1)), `${s}:${k + 1}`).toBe(true);
        // The basmala is drawn above the ayat, in the Quran font, as one block.
        expect(await sec.locator('[data-du-basmala]').evaluate((e) => getComputedStyle(e).fontFamily === getComputedStyle(e.parentElement!.querySelector('p.ayah')!).fontFamily)).toBe(true);
      }
      const want = sx(id)!;
      const before = card.locator(`[data-du-cut="${id}:before"]`), after = card.locator(`[data-du-cut="${id}:after"]`);
      await expect(before).toHaveCount(want.before === null ? 0 : 1);
      await expect(after).toHaveCount(want.after === null ? 0 : 1);
      if (want.before !== null) expect(await before.evaluate((e) => e.textContent)).toBe(want.before);
      if (want.after !== null) expect(await after.evaluate((e) => e.textContent)).toBe(want.after);
      if (want.after !== null) expect(await after.evaluate((e) => getComputedStyle(e).fontFamily !== getComputedStyle(e.closest('article')!.querySelector('p.ayah')!).fontFamily)).toBe(true);
      // Order: the text above, the three surahs, the text below.
      expect(await card.evaluate((c) => [...c.querySelectorAll('[data-du-cut], [data-du-surah]')].map((e) => e.getAttribute('data-du-cut')?.split(':')[1] ?? e.getAttribute('data-du-surah')))).toEqual([...(want.before !== null ? ['before'] : []), '112', '113', '114', ...(want.after !== null ? ['after'] : [])]);
      await noOverflow(page);
    }
    expect(view!.pool.some((id) => [70, 76, 99].includes(id))).toBe(false);
    await page.goto(home(lang));
    const dod = await page.locator('.du-dod-i [data-du-item]').evaluateAll((es) => es.map((e) => Number(e.getAttribute('data-du-item'))));
    expect(dod.filter((id) => [70, 76, 99].includes(id))).toEqual([]);
    await page.context().close();
  });
}

test('V54-09 (D-492 A): /dev/duas-check/ tags each chapter dua or dhikr, keeps the tags on the device and exports them (v2, chapter ids and tags only); overridden items need no choice', async ({ browser }) => {
  test.skip(!view || view.chapters.length !== 132, 'needs the real duas data');
  const page = await open(browser, '/dev/duas-check/', { lang: 'en', w: 1280 });
  await expect(page.locator('[data-rv-tag-progress] strong')).toHaveText('0');
  await page.locator('[data-du-titles] > summary').click();
  await expect(page.locator('[data-rv-tag-group]')).toHaveCount(132);
  await page.locator('[data-rv-tag-group="1"] [data-rv-tag="dua"]').click();
  await page.locator('[data-rv-tag-group="2"] [data-rv-tag="dhikr"]').click();
  await expect(page.locator('[data-rv-tag-group="1"] [data-rv-tag="dua"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-rv-tag-progress] strong')).toHaveText('2');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('rifq.duasReview') ?? '{}').tags)).toEqual({ 1: 'dua', 2: 'dhikr' });
  await page.reload();
  await hydrated(page);
  await expect(page.locator('[data-rv-tag-progress] strong')).toHaveText('2');
  await page.locator('[data-rv-export]').click();
  const out = JSON.parse(await page.locator('[data-rv-out]').inputValue());
  expect(out.v).toBe(2);
  expect(out.tags).toEqual([{ chapter: 1, tag: 'dua' }, { chapter: 2, tag: 'dhikr' }]);
  expect(out.items.some((e: { id: number }) => [70, 76, 99].includes(e.id))).toBe(false);
  // Problems list: untagged chapters are not a problem here (only when the split is built).
  expect(await page.locator('[data-rv-problems]').textContent().catch(() => '')).not.toMatch(/tagged/);
  if (SURAHS) for (const id of [70, 76, 99]) await expect(page.locator(`[data-du-check="${id}"][data-du-surahs-item]`)).toHaveCount(1);
  await page.context().close();
});

test('V54-10 (D-504 B): the ayah panel button and the Saved heading say tadabbur / reflections', async ({ browser }) => {
  for (const lang of LANGS) {
    const page = await open(browser, `${home(lang)}2/`, { lang });
    await openAyah(page, 255);
    const b = page.locator('dialog[data-ayah-panel] [data-act-note-btn]');
    if (await b.count()) await expect(b).toHaveText(t(lang, 'noteAdd'));
    await page.context().close();
  }
});

// ----- D-510 A: the audio link check page, with a made-up local audio fixture -----
// No request leaves the test machine: every request to another host is answered here, a short
// made-up WAV tone for even ids and 404 for odd ids. No real audio file is used or stored.
function wav(seconds = 1, rate = 8000): Buffer {
  const n = seconds * rate, b = Buffer.alloc(44 + n);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40);
  for (let i = 0; i < n; i++) b[44 + i] = 128 + Math.round(40 * Math.sin(i / 4));
  return b;
}
test('V54-11 (D-510 A): /dev/duas-audio-check/ tests links after a tap, a few at a time, reports play, https, duration, type and size, duplicates, and exports ids, URLs and results only', async ({ browser }) => {
  test.skip(!view?.audio?.length, 'needs the duas with their audio links (development build)');
  const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:8812', viewport: { width: 1280, height: 900 }, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
  let outside = 0, inFlight = 0, maxFlight = 0;
  const tone = wav();
  await ctx.route((u) => !/^http:\/\/127\.0\.0\.1:/.test(u.href), async (route) => {
    outside++;
    const id = Number(/(\d+)\D*$/.exec(new URL(route.request().url()).pathname)?.[1] ?? 1);
    const cors = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-length, content-type' };
    if (route.request().method() === 'HEAD') return route.fulfill({ status: id % 2 ? 404 : 200, headers: { ...cors, 'content-type': 'audio/wav', 'content-length': String(tone.length) } });
    inFlight++; maxFlight = Math.max(maxFlight, inFlight);
    await new Promise((r) => setTimeout(r, 150));
    inFlight--;
    return id % 2 ? route.fulfill({ status: 404, headers: cors, body: '' }) : route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'audio/wav' }, body: tone });
  });
  const page = await ctx.newPage();
  const res = await page.goto('/dev/duas-audio-check/');
  const csp = res!.headers()['content-security-policy'] ?? '';
  const origins = [...new Set(view!.audio!.map((l) => new URL(l.url).host))];
  // Kit v55.3 (D-528 A): the links are https, and the page allows the host over https only.
  expect(view!.audio!.every((l) => l.url.startsWith('https://')), 'every link over https').toBe(true);
  for (const h of origins) { expect(csp).toContain(`media-src`); expect(csp).not.toContain(`http://${h}`); expect(csp).toContain(`https://${h}`); }
  // Kit v55.3 (D-529 A): a link with no file name has no Test button and is not in Test all.
  const nofile = view!.audio!.filter((l) => /\/\.[A-Za-z0-9]+$|\/$/.test(new URL(l.url).pathname));
  for (const l of nofile) { const k = `${l.kind === 'chapter' ? 'c' : 'i'}${l.id}`; await expect(page.locator(`[data-da-row="${k}"] [data-da-test]`)).toHaveCount(0); await expect(page.locator(`[data-da-row="${k}"] [data-da-no-file]`)).toHaveCount(1); }
  await expect(page.locator('[data-da-all]')).toContainText(`(${view!.audio!.length - nofile.length})`);
  test.info().annotations.push({ type: 'no file name', description: JSON.stringify(nofile.map((l) => `${l.kind}:${l.id}`)) });
  await hydrated(page);
  expect(outside, 'nothing is requested before a tap').toBe(0);
  await expect(page.locator('[data-da-n="links"]')).toHaveText(String(view!.audio!.length));
  // Duplicates as the page counts them equal the data's (host and path; scheme ignored).
  const keys = view!.audio!.map((l) => { const u = new URL(l.url); return u.host + u.pathname + u.search; });
  await expect(page.locator('[data-da-n="duplicates"]')).toHaveText(String(keys.length - new Set(keys).size));
  // Six chapter rows, one by one through Test.
  await page.locator('[data-da-only]').selectOption('chapter');
  const rows = page.locator('[data-da-row^="c"]');
  for (let i = 0; i < 6; i++) await rows.nth(i).locator('[data-da-test]').click();
  await expect.poll(() => page.locator('[data-da-n="tried"]').textContent(), { timeout: 30000 }).toBe('6');
  expect(maxFlight, 'at most a few at a time').toBeLessThanOrEqual(3);
  for (let i = 0; i < 6; i++) {
    const row = rows.nth(i);
    const id = Number((await row.getAttribute('data-da-row'))!.slice(1));
    const link = view!.audio!.find((l) => l.kind === 'chapter' && l.id === id)!;
    const fid = Number(/(\d+)\D*$/.exec(new URL(link.url).pathname)?.[1] ?? 1);
    await expect(row.locator('[data-da-scheme]')).toHaveText(new URL(link.url).protocol.replace(':', ''));
    if (fid % 2 === 0) { await expect(row.locator('[data-da-play] [data-r]')).toHaveAttribute('data-r', 'ok'); expect(Number(await row.locator('[data-da-duration]').textContent())).toBeCloseTo(1, 0); await expect(row.locator('[data-da-type]')).toContainText('audio/wav'); }
    else await expect(row.locator('[data-da-play] [data-r]')).toHaveAttribute('data-r', /^error-|timeout/);
  }
  await page.locator('[data-da-export]').click();
  const ex = JSON.parse(await page.locator('[data-da-out]').inputValue());
  expect(ex.format).toBe('rifq-duas-audio-check');
  expect(ex.links).toHaveLength(view!.audio!.length);
  expect(ex.links.filter((x: { result: unknown }) => x.result).length).toBe(6);
  expect(Object.keys(ex.links[0]).filter((k) => k !== 'given').sort()).toEqual(['duplicateOf', 'host', 'id', 'kind', 'path', 'result', 'scheme', 'url']);
  // The check page only: other pages keep their policy (no hisnmuslim host).
  // Kit v56 (D-600 B): a build with --duas-audio adds the host to media-src on every page and to
  // connect-src on the duas pages; then only the other pages' connect-src is checked here.
  const withAudio = existsSync(join(BUILD, 'duas-audio-map.json'));
  for (const p of withAudio ? ['/dev/duas-check/', '/'] : ['/dev/duas-check/', '/', '/duas/']) {
    const r = await page.request.get(p);
    const pol = r.headers()['content-security-policy'] ?? '';
    for (const h of origins) expect(withAudio ? (/connect-src [^;]*/.exec(pol)?.[0] ?? '') : pol, p).not.toContain(h);
  }
  await ctx.close();
});
