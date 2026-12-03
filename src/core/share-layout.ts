// Kit v55 (D-505 to D-509, SP-9, SP-15): the line breaking and splitting of share images, with no
// drawing (src/site/client/share-image.ts draws). A text is broken only between words, at runs of
// ASCII white space (U+0020, tab, CR, LF): never inside a word and never at the no-break space that
// keeps the ayah sign with the last word. Every line is a slice of the source, so the drawn text is
// the source exactly, minus only the white space where a line or an image ends (checkDrawn). The
// widths come from the caller's measure function (canvas measureText in the browser, a made-up one
// in the unit tests). No Arabic here.

export type Measure = (s: string) => number;
export type Range = [number, number]; // [start, end) in the source
export type Tok = Range;
const SEP = /[ \t\r\n]+/g;
const SEP_ONLY = /^[ \t\r\n]+$/;

export function tokens(src: string): Tok[] {
  const out: Tok[] = [];
  let p = 0;
  for (const m of src.matchAll(SEP)) { if (m.index! > p) out.push([p, m.index!]); p = m.index! + m[0].length; }
  if (p < src.length) out.push([p, src.length]);
  return out;
}

// Greedy breaking of tokens i0..i1-1. A line takes the next word while the slice still fits the
// width; a single word wider than the width stands alone (over: true).
export function breakLines(src: string, toks: Tok[], i0: number, i1: number, measure: Measure, width: number): { lines: Range[]; words: number[]; over: boolean } {
  const lines: Range[] = [], words: number[] = [];
  let over = false;
  let i = i0;
  while (i < i1) {
    let j = i + 1;
    if (measure(src.slice(toks[i][0], toks[i][1])) > width) over = true;
    while (j < i1 && measure(src.slice(toks[i][0], toks[j][1])) <= width) j++;
    lines.push([toks[i][0], toks[j - 1][1]]);
    words.push(j - i);
    i = j;
  }
  return { lines, words, over };
}

// The runtime guard and the test (D-508 "byte check"): the drawn lines, in order, are the source
// with only white space taken out between lines (and at the two ends). Nothing added, dropped,
// changed or reordered; every break is at white space.
export function checkDrawn(src: string, lines: string[]): boolean {
  let p = 0;
  for (let k = 0; k < lines.length; k++) {
    const l = lines[k];
    if (!l || /^[ \t\r\n]|[ \t\r\n]$/.test(l)) return false;
    const at = src.indexOf(l, p);
    if (at < 0) return false;
    const gap = src.slice(p, at);
    if (k === 0 ? gap !== '' && !SEP_ONLY.test(gap) : !SEP_ONLY.test(gap)) return false;
    p = at + l.length;
  }
  const tail = src.slice(p);
  return lines.length > 0 && (tail === '' || SEP_ONLY.test(tail));
}

export type Fit = { size: number; lines: Range[] };
// The largest size (max down to min in steps) whose lines fit maxLines(size) with no word wider
// than the width; null when even the smallest does not.
export function fit(src: string, measureAt: (size: number) => Measure, sizes: number[], width: number, maxLines: (size: number) => number): Fit | null {
  const toks = tokens(src);
  for (const size of sizes) {
    const r = breakLines(src, toks, 0, toks.length, measureAt(size), width);
    if (!r.over && r.lines.length <= maxLines(size)) return { size, lines: r.lines };
  }
  return null;
}
export const sizesFrom = (max: number, min: number, step = 2) => { const out: number[] = []; for (let s = max; s >= min; s -= step) out.push(s); return out; };

// D-508: n images (2 to 4) at one size, cut between words, each within maxLines. Among the cuts
// near the even split, the best has (1) the fewest images whose last line is a single word, then
// (2) the most even character counts. Null when no cut fits.
export type Split = { parts: { range: Range; lines: Range[] }[] };
// maxLines may differ for the last image (kit v55.1, QA v55 FIND-GR: the repeat count and the ayat line
// go on the last image only, so the other images have room for more lines).
export function balancedSplit(src: string, measure: Measure, width: number, maxLines: number | ((k: number, n: number) => number), n: number): Split | null {
  const maxOf = typeof maxLines === 'number' ? () => maxLines : maxLines;
  const toks = tokens(src);
  const N = toks.length;
  if (N < n) return null;
  const cache = new Map<string, ReturnType<typeof breakLines>>();
  const lay = (i0: number, i1: number) => { const k = `${i0}:${i1}`; let r = cache.get(k); if (!r) { r = breakLines(src, toks, i0, i1, measure, width); cache.set(k, r); } return r; };
  const len = (i0: number, i1: number) => toks[i1 - 1][1] - toks[i0][0];
  const total = len(0, N);
  // The ideal cut after token index c_k: where the cumulative length passes k/n of the total.
  const ideal: number[] = [];
  for (let k = 1; k < n; k++) { let c = 1; while (c < N && len(0, c) < (total * k) / n) c++; ideal.push(c); }
  const W = n === 2 ? 20 : n === 3 ? 12 : 7;
  let best: { score: number; cuts: number[] } | null = null;
  const tryCuts = (cuts: number[]) => {
    const b = [0, ...cuts, N];
    let lonely = 0, mx = 0, mn = Infinity;
    for (let k = 0; k < n; k++) {
      if (b[k + 1] <= b[k]) return;
      const r = lay(b[k], b[k + 1]);
      if (r.over || r.lines.length > maxOf(k, n)) return;
      if (r.words[r.words.length - 1] === 1 && b[k + 1] - b[k] > 1) lonely++;
      const l = len(b[k], b[k + 1]); mx = Math.max(mx, l); mn = Math.min(mn, l);
    }
    const score = lonely * 1e7 + (mx - mn);
    if (!best || score < best.score) best = { score, cuts: [...cuts] };
  };
  const rec = (k: number, prev: number, cuts: number[]) => {
    if (k === n - 1) { tryCuts(cuts); return; }
    for (let c = Math.max(prev + 1, ideal[k] - W); c <= Math.min(N - (n - 1 - k), ideal[k] + W); c++) rec(k + 1, c, [...cuts, c]);
  };
  rec(0, 0, []);
  if (!best) return null;
  const b = [0, ...(best as { cuts: number[] }).cuts, N];
  return { parts: Array.from({ length: n }, (_, k) => ({ range: [toks[b[k]][0], toks[b[k + 1] - 1][1]] as Range, lines: lay(b[k], b[k + 1]).lines })) };
}

// SP-9 / SP-15 / D-508: what a share of one text can be.
//  fixed: fits one image of the chosen size (shrunk up to the minimum);
//  several: 2 to 4 balanced images at the minimum size (null when 4 are not enough);
//  tall: one image at the normal size whose height grows, only up to maxTall.
export type PlanIn = {
  src: string; measureAt: (size: number) => Measure; width: number;
  max: number; min: number; lineHeight: number;
  boxInner: number; // text height available in a fixed image
  tallHeight: (lines: number, size: number) => number; // the whole image's height for a tall image
  maxTall: number; maxParts: number;
};
export type Plan = { fixed: Fit | null; several: { size: number; split: Split } | null; tall: { size: number; lines: Range[]; height: number } | null };
export function planText(o: PlanIn): Plan {
  const maxLines = (size: number) => Math.floor(o.boxInner / (size * o.lineHeight) + 1e-6);
  const fixed = fit(o.src, o.measureAt, sizesFrom(o.max, o.min), o.width, maxLines);
  if (fixed) return { fixed, several: null, tall: null };
  let several: Plan['several'] = null;
  for (let n = 2; n <= o.maxParts && !several; n++) { const s = balancedSplit(o.src, o.measureAt(o.min), o.width, maxLines(o.min), n); if (s) several = { size: o.min, split: s }; }
  const toks = tokens(o.src);
  const r = breakLines(o.src, toks, 0, toks.length, o.measureAt(o.max), o.width);
  const h = o.tallHeight(r.lines.length, o.max);
  const tall = !r.over && h <= o.maxTall ? { size: o.max, lines: r.lines, height: Math.ceil(h) } : null;
  return { fixed: null, several, tall };
}
export const slices = (src: string, lines: Range[]) => lines.map(([a, b]) => src.slice(a, b));

// SP-14: ASCII file names from the brand slug; never a city or personal data.
export function shareFileName(slug: string, what: string, o: { square?: boolean; part?: [number, number]; tall?: boolean } = {}): string {
  const base = `${slug}-${what}`.replace(/[^A-Za-z0-9-]+/g, '-');
  return `${base}${o.tall ? '-tall' : ''}${o.part ? `-${o.part[0]}of${o.part[1]}` : ''}${o.square && !o.tall ? '-sq' : ''}.png`;
}
