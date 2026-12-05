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
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadSource, readRecord } from '../src/core/source-adapter.ts';
import { splitAyahNumber } from '../src/core/ayah-number.ts';
import { AH_FORMAT, AH_TEXT_WIDTH, AH_LINE_HEIGHT, AH_FONT_PX, seededOrder, type AyahHourList } from '../src/core/ayah-hour.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');
const arg = (k: string) => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? process.argv[i + 1] : undefined; };

export const FONT_FILES = ['public/fonts/noto-naskh-arabic/NotoNaskhArabic-Regular.woff2', 'public/fonts/scheherazade-new/ScheherazadeNew-Regular.woff2'];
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
body{margin:0}
blockquote{margin:0;width:${AH_TEXT_WIDTH}px;font-family:"Noto Naskh Arabic","Scheherazade New",serif;font-size:${AH_FONT_PX}px;line-height:${AH_LINE_HEIGHT};overflow-wrap:anywhere}
.ayah{display:inline;margin:0;font:inherit;line-height:inherit}
${numberCss()}
</style></head><body><blockquote id="q" lang="ar" dir="rtl"></blockquote></body></html>`;
  const { chromium } = await import('playwright');
  const engines: { name: string; version: string; lines: number[]; bad: number }[] = [];
  for (const [name, type] of [['chromium', chromium]] as const) {
    let b;
    try { b = await type.launch(); } catch (e) { console.log(JSON.stringify({ engine: name, skipped: String((e as Error).message).slice(0, 120) })); continue; }
    const page = await b.newPage({ viewport: { width: 390, height: 844 } });
    await page.setContent(html);
    await page.evaluate(() => document.fonts.ready);
    const items = src.list.map((a) => { const x = splitAyahNumber(a.aya_text); return x ? [x.head, x.no, x.mark ? 1 : 0] as const : [a.aya_text, '', 0] as const; });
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
    engines.push({ name, version: b.version(), lines, bad });
    await b.close();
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
  const list: AyahHourList = {
    format: AH_FORMAT, v: 1, source: rec.sha256 ?? '', seed,
    settings: { width: 390, textWidth: AH_TEXT_WIDTH, fontPx: AH_FONT_PX, lineHeight: AH_LINE_HEIGHT, fonts, numberCss: sha(numberCss()), engines: engines.map((e) => ({ name: e.name, version: e.version, heightVsBoxes: e.bad })) },
    rules: { maxLines: 3, oneWordLeftOut: oneWord, leftOut11: true },
    items: pool, order: seededOrder(pool.length, seed),
  };
  writeFileSync(out, JSON.stringify(list));
  const per = [1, 2, 3].map((k) => pool.filter((x) => x.lines === k).length);
  console.log(JSON.stringify({ out, n: pool.length, perLines: per, oneWordLeftOut: oneWord, engines: list.settings.engines, sha256: sha(readFileSync(out)) }));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e); process.exitCode = 1; });
