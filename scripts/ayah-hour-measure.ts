// Kit v57 (D-579, D-583, D-585 B, D-586 changed, D-584, D-592): measures every ayah of the approved
// Quran file in the ayah-of-the-hour card's text box and writes the private pool list (refs and line
// counts only, never text). Run it outside the build, before a build, whenever the Quran file, the font
// files, the card layout or the text sizes change; the build refuses a list made for other inputs.
//
//   node scripts/ayah-hour-measure.ts --record <source-record.json> --out <ayah-hour-list.json> [--seed N]
//
// The box: 390 px viewport, gutter 1rem each side, card border 1 px and padding 1rem each side (the
// D-593 tokens), so the text is 324 px wide; the reader's ayah style (Noto Naskh Arabic, 1.5 rem =
// 24 px, line-height 2.2), the ayah with its no-break space and number in the reader's markup (the
// .ayah-no rules are read from global.css by program). Lines = rendered height / line height, rounded,
// checked against the count of line boxes from Range.getClientRects().
// Engines: every engine Playwright can launch here; an ayah is in the pool only if it is <= 3 lines
// in every engine measured. The list records which engines were used.
// Pool rules (program only, no hand list): <= 3 lines; not one-word ayat (D-585 B: one token in the
// emlaey form); not 1:1 (D-586 as changed). The order is a seeded shuffle (D-584 A), seed recorded.
// Kit v57.1 (QA v57 FIND-HZ): every font face of the page (the Quran font, its fallback and all Tajawal
// faces) is loaded explicitly with FontFace.load() and checked 'loaded' before anything is measured;
// document.fonts.ready alone resolved at once on the empty page, so v57 measured its first 500 ayat in
// the fallback serif. The run stops if a face is not loaded.
// Kit v57.1 (D-678 A, QA FIND-IB): the reserve. The card keeps room for the longest pool ayah at the
// reader's text size and screen width. Line breaking depends on the box width measured in the ayah's
// own font size (em), so every pool ayah is laid out at widths from RESERVE_FROM to RESERVE_TO em
// (RESERVE_STEP apart) at each real ayah size in px (text sizes 1.25 to 2.5 rem, at root 16 and 32 px),
// and the list records, per width, the most lines any pool ayah takes at any of those sizes. The build
// turns it into container queries on the card (Home.astro): from width w (em) up, room for L lines.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadSource, readRecord } from '../src/core/source-adapter.ts';
import { splitAyahNumber } from '../src/core/ayah-number.ts';
import { AH_FORMAT, AH_TEXT_WIDTH, AH_LINE_HEIGHT, AH_FONT_PX, AH_RESERVE, reserveSteps, seededOrder, type AyahHourList } from '../src/core/ayah-hour.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');
const arg = (k: string) => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? process.argv[i + 1] : undefined; };

export const FONT_FILES = ['public/fonts/noto-naskh-arabic/NotoNaskhArabic-Regular.woff2', 'public/fonts/scheherazade-new/ScheherazadeNew-Regular.woff2'];
// Kit v57.1: the interface font's faces, as global.css declares them (read by program), loaded too.
export function tajawalFaces(): string[] {
  const css = readFileSync(join(ROOT, 'src/site/styles/global.css'), 'utf8');
  return css.split('\n').filter((l) => /^@font-face \{ font-family: "Tajawal";/.test(l));
}
// The .ayah-no and .ayah-mark rules of global.css that change the number's size (by program).
export function numberCss(): string {
  const css = readFileSync(join(ROOT, 'src/site/styles/global.css'), 'utf8');
  const rules = css.split('\n').filter((l) => /^\.ayah-no(\.ayah-mark)? \{/.test(l));
  return rules.join('\n');
}

async function main() {
  const record = resolve(arg('record') ?? '');
  const out = resolve(arg('out') ?? '');
  if (!existsSync(record) || !arg('out')) throw new Error('usage: --record <file> --out <file> [--seed N]');
  const seed = Number(arg('seed') ?? 20261205);
  const src = loadSource(record);
  const rec = readRecord(record);
  const fonts = Object.fromEntries(FONT_FILES.map((f) => [f, sha(readFileSync(join(ROOT, f)))]));
  const fontUrl = (f: string) => `data:font/woff2;base64,${readFileSync(join(ROOT, f)).toString('base64')}`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:"Noto Naskh Arabic";src:url(${fontUrl(FONT_FILES[0])}) format("woff2");}
@font-face{font-family:"Scheherazade New";src:url(${fontUrl(FONT_FILES[1])}) format("woff2");}
${tajawalFaces().map((l) => l.replace(/url\("\/(fonts\/[^"]+)"\)/, (_, f) => `url(${fontUrl('public/' + f)})`)).join('\n')}
body{margin:0;font-family:"Tajawal",system-ui,sans-serif}
.sw{display:block;margin:0;font-size:inherit;font-family:"Noto Naskh Arabic","Scheherazade New",serif;line-height:${AH_LINE_HEIGHT};overflow-wrap:anywhere;width:calc(var(--w) * 1em)}
blockquote{margin:0;width:${AH_TEXT_WIDTH}px;font-family:"Noto Naskh Arabic","Scheherazade New",serif;font-size:${AH_FONT_PX}px;line-height:${AH_LINE_HEIGHT};overflow-wrap:anywhere}
.ayah{display:inline;margin:0;font:inherit;line-height:inherit}
${numberCss()}
</style></head><body><blockquote id="q" lang="ar" dir="rtl"></blockquote><div id="sweep" lang="ar" dir="rtl"></div></body></html>`;
  const { chromium } = await import('playwright');
  const engines: { name: string; version: string; lines: number[]; bad: number; faces: number; page: import('playwright').Page }[] = [];
  let items: (readonly [string, string, number])[] = [];
  for (const [name, type] of [['chromium', chromium]] as const) {
    let b;
    try { b = await type.launch(); } catch (e) { console.log(JSON.stringify({ engine: name, skipped: String((e as Error).message).slice(0, 120) })); continue; }
    const page = await b.newPage({ viewport: { width: 390, height: 844 } });
    await page.setContent(html);
    // FIND-HZ: load every face explicitly and check it (a face not used yet is not loaded by fonts.ready).
    const faces = await page.evaluate(async () => {
      const all = [...document.fonts];
      await Promise.all(all.map((f) => f.load().catch(() => null)));
      await document.fonts.ready;
      return all.map((f) => ({ family: f.family.replace(/"/g, ''), weight: f.weight, status: f.status }));
    });
    const notLoaded = faces.filter((f) => f.status !== 'loaded');
    console.log(JSON.stringify({ engine: name, faces: faces.length, loaded: faces.length - notLoaded.length, families: [...new Set(faces.map((f) => f.family))] }));
    if (faces.length < 8 || notLoaded.length) throw new Error(`fonts not loaded: ${JSON.stringify(notLoaded)} of ${faces.length}`);
    // The face actually used for the ayah box must be the Quran font (not a fallback).
    const used = await page.evaluate(() => document.fonts.check('24px "Noto Naskh Arabic"', '\u0628'));
    if (!used) throw new Error('Noto Naskh Arabic not available after load');
    items = src.list.map((a) => { const x = splitAyahNumber(a.aya_text); return x ? [x.head, x.no, x.mark ? 1 : 0] as const : [a.aya_text, '', 0] as const; });
    const lines: number[] = [];
    let bad = 0;
    for (let i = 0; i < items.length; i += 500) {
      const r = await page.evaluate(({ chunk, lh }) => {
        const q = document.getElementById('q')!;
        return chunk.map(([head, no, mark]) => {
          q.textContent = '';
          const p = document.createElement('p'); p.className = 'ayah';
          p.append(head);
          if (no) { const s = document.createElement('span'); s.className = mark ? 'ayah-no ayah-mark' : 'ayah-no'; s.textContent = no; p.append(s); }
          q.append(p);
          const byHeight = Math.round(q.getBoundingClientRect().height / lh);
          const rg = document.createRange(); rg.selectNodeContents(p);
          const tops = new Set([...rg.getClientRects()].map((x) => Math.round(x.top / (lh / 2))));
          return [byHeight, tops.size];
        });
      }, { chunk: items.slice(i, i + 500) as unknown as [string, string, number][], lh: AH_FONT_PX * AH_LINE_HEIGHT });
      for (const [h, t] of r) { lines.push(h); if (h !== t) bad++; }
    }
    engines.push({ name, version: b.version(), lines, bad, faces: faces.length, page });
  }
  if (!engines.length) throw new Error('no engine could be launched');
  const pool: { s: number; a: number; lines: number }[] = [];
  let oneWord = 0;
  src.list.forEach((a, n) => {
    const l = Math.max(...engines.map((e) => e.lines[n]));
    if (l > 3) return;
    if (a.sora === 1 && a.aya_no === 1) return; // D-586 (changed): 1:1 is left out
    if ((a.aya_text_emlaey ?? '').trim().split(/\s+/).filter(Boolean).length === 1) { oneWord++; return; } // D-585 B
    pool.push({ s: a.sora, a: a.aya_no, lines: l });
  });
  // D-678 A: the reserve sweep, every pool ayah at once (one layout per width and size).
  const at = new Map(src.list.map((a, i) => [`${a.sora}:${a.aya_no}`, i]));
  const poolItems = pool.map((p) => items[at.get(`${p.s}:${p.a}`)!]);
  const widths: number[] = [];
  for (let w = AH_RESERVE.from; w <= AH_RESERVE.to + 1e-9; w += AH_RESERVE.step) widths.push(Math.round(w * 100) / 100);
  const perEngine: { name: string; max: number[]; perSize: Record<string, number[]>; rises: number; atPool: number }[] = [];
  for (const e of engines) {
    await e.page.evaluate((chunk) => {
      const sw = document.getElementById('sweep')!;
      sw.textContent = '';
      for (const [head, no, mark] of chunk) {
        const q = document.createElement('blockquote'); q.className = 'sw';
        const p = document.createElement('p'); p.className = 'ayah';
        p.append(head);
        if (no) { const s = document.createElement('span'); s.className = mark ? 'ayah-no ayah-mark' : 'ayah-no'; s.textContent = no; p.append(s); }
        q.append(p); sw.append(q);
      }
    }, poolItems as unknown as [string, string, number][]);
    const perSize: Record<string, number[]> = {};
    let rises = 0;
    for (const px of AH_RESERVE.sizesPx) {
      const r = await e.page.evaluate(({ widths, px, lh }) => {
        const sw = document.getElementById('sweep')!;
        sw.style.fontSize = `${px}px`;
        const qs = [...sw.children] as HTMLElement[];
        const max: number[] = []; let prev: number[] | null = null; let rises = 0;
        for (const w of widths) {
          sw.style.setProperty('--w', String(w));
          const ls = qs.map((q) => Math.round(q.getBoundingClientRect().height / (px * lh)));
          if (prev) for (let i = 0; i < ls.length; i++) if (ls[i] > prev[i]) rises++;
          prev = ls;
          max.push(Math.max(...ls));
        }
        return { max, rises };
      }, { widths, px, lh: AH_LINE_HEIGHT });
      perSize[String(px)] = r.max; rises += r.rises;
    }
    const max = widths.map((_, i) => Math.max(...Object.values(perSize).map((m) => m[i])));
    const atPool = max[widths.findIndex((w) => Math.abs(w - AH_TEXT_WIDTH / AH_FONT_PX) < 1e-9)] ?? -1;
    perEngine.push({ name: e.name, max, perSize, rises, atPool });
    await e.page.context().browser()?.close();
  }
  if (process.env.RIFQ_AH_DEBUG) writeFileSync(process.env.RIFQ_AH_DEBUG, JSON.stringify({ widths, perEngine: perEngine.map((x) => ({ name: x.name, perSize: x.perSize })) }));
  const maxAll = widths.map((_, i) => Math.max(...perEngine.map((x) => x.max[i])));
  // Per size: how far the sizes differ from each other at the same width in em (scale check).
  const sizeSpread = Math.max(...widths.map((_, i) => { const v = perEngine.flatMap((x) => Object.values(x.perSize).map((m) => m[i])); return Math.max(...v) - Math.min(...v); }));
  const steps = reserveSteps(widths, maxAll);
  const reserve = { from: AH_RESERVE.from, to: AH_RESERVE.to, step: AH_RESERVE.step, sizesPx: AH_RESERVE.sizesPx, steps, rises: perEngine.reduce((n, x) => n + x.rises, 0), sizeSpread, atPoolWidth: perEngine.map((x) => x.atPool) };
  const list: AyahHourList = {
    format: AH_FORMAT, v: 1, source: rec.sha256 ?? '', seed,
    settings: { width: 390, textWidth: AH_TEXT_WIDTH, fontPx: AH_FONT_PX, lineHeight: AH_LINE_HEIGHT, fonts, numberCss: sha(numberCss()), engines: engines.map((e) => ({ name: e.name, version: e.version, heightVsBoxes: e.bad, faces: e.faces })) },
    rules: { maxLines: 3, oneWordLeftOut: oneWord, leftOut11: true },
    items: pool, order: seededOrder(pool.length, seed), reserve,
  };
  writeFileSync(out, JSON.stringify(list));
  const per = [1, 2, 3].map((k) => pool.filter((x) => x.lines === k).length);
  console.log(JSON.stringify({ out, n: pool.length, perLines: per, oneWordLeftOut: oneWord, engines: list.settings.engines, reserve: { steps: reserve.steps.length, first: reserve.steps[0], last: reserve.steps.at(-1), rises: reserve.rises, sizeSpread: reserve.sizeSpread, atPoolWidth: reserve.atPoolWidth }, sha256: sha(readFileSync(out)) }));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e); process.exitCode = 1; });
