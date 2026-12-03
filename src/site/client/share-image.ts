// Kit v55 (D-505 to D-509, SP-2 to SP-15): the share image, drawn on the device with Canvas 2D and
// made into PNG files. Nothing is fetched or sent. The card is always the light palette (fixed
// constants, never the page's theme variables). The religious text is drawn only as slices of the
// source string the caller gives (the ayah element's text, the item's text), cut between words by
// src/core/share-layout.ts; before anything is drawn the cut is checked (checkDrawn), and if the
// check fails nothing is made (no share). Fonts are loaded first; with a font missing nothing is
// drawn (Quran text in a fallback font is not acceptable).
import { BRAND } from '../../core/brand.ts';
import { t, type Lang } from '../../core/strings.ts';
import type { IconPath } from '../../core/prayer-icons.ts';
import { balancedSplit, breakLines, checkDrawn, planText, shareFileName, slices, tokens, type Plan, type Range } from '../../core/share-layout.ts';

// SP-8 palette (D-102 light tokens), fixed.
export const C = { cream: '#F7F4EC', gold: '#C9A64B', green: '#174D3C', ink: '#17372F', muted: '#4E6159', white: '#FFFFFF', line: '#E2DCCB', row: '#EFEADD' };
export const W = 1080, MAX_TALL = 4096, MAX_PARTS = 4;
const QF = '"Noto Naskh Arabic"', TF = 'Tajawal';
const font = (kind: 'quran' | 'text' | 'title', px: number) => (kind === 'quran' ? `${px}px ${QF}` : kind === 'title' ? `700 ${px}px ${TF}` : `${px}px ${TF}`);
export const QURAN = { max: 64, min: 44, lh: 2 }, TEXT = { max: 48, min: 40, lh: 1.9 };
type Size = 'portrait' | 'square';
const G = (size: Size) => size === 'portrait'
  ? { H: 1350, top: 84, side: 80, bottom: 70, gap: 34, t1: 46, footPad: 26 }
  : { H: 1080, top: 66, side: 80, bottom: 56, gap: 26, t1: 42, footPad: 20 };
const BOX_X = 80, BOX_W = W - 160, BOX_PAD_V = 48, BOX_PAD_H = 56, TEXT_W = BOX_W - 4 - 2 * BOX_PAD_H, IN_GAP = 22;

export type Block = { font: 'quran' | 'text' | 'title'; src: string; dir?: 'rtl' | 'ltr' };
// The icon paths come with the rows (from the prayer code, journey builds only), so this module
// carries no prayer data in builds without prayer times.
export type PrayerRow = { icon: IconPath[]; name: string; time: string };
export type Card = {
  lang: Lang; what: string; // what: the file name part (ASCII), e.g. "2-255", "hisn-254", "prayer-2026-12-03"
  t1: string; t2: string; t3?: string;
  body: { kind: 'flow'; font: 'quran' | 'text'; src: string }
    | { kind: 'blocks'; blocks: Block[] }
    | { kind: 'prayer'; rows: PrayerRow[]; note?: string };
  pill?: string; refs?: string; sources: string[];
};
export class ShareError extends Error {}

let mctx: CanvasRenderingContext2D | null = null;
function measureCtx(): CanvasRenderingContext2D {
  if (!mctx) { const c = document.createElement('canvas'); c.width = 4; c.height = 4; mctx = c.getContext('2d'); }
  if (!mctx) throw new ShareError('canvas');
  return mctx;
}
const measurer = (spec: string, dir: 'rtl' | 'ltr' = 'rtl') => (s: string) => { const c = measureCtx(); c.font = spec; c.direction = dir; return c.measureText(s).width; };

// Fonts first (builder note 2): each face used is loaded for the very text to draw, then checked.
export async function loadFonts(texts: { kind: 'quran' | 'text' | 'title'; px: number; text: string }[], ui = 'a') {
  const f = (document as Document & { fonts?: FontFaceSet }).fonts;
  if (!f) throw new ShareError('fonts');
  const specs = new Map<string, string>();
  for (const x of texts) specs.set(font(x.kind, x.px), (specs.get(font(x.kind, x.px)) ?? '') + x.text);
  specs.set(`500 31px ${TF}`, ui); specs.set(`700 50px ${TF}`, ui);
  await Promise.all([...specs].map(([s, txt]) => f.load(s, txt || 'a').catch(() => [])));
  await f.ready;
  for (const [s, txt] of specs) if (!f.check(s, txt || 'a')) throw new ShareError('fonts');
}

// Kit v55.1 (QA v55 FIND-GT): the plan measures text with canvas measureText, so every face a card
// uses (the body faces and the three interface weights) is loaded for the card's own text, and
// checked, before the plan is made: make() and the sheet's render() call this first.
export async function cardFonts(card: Card) {
  const ui = [card.t1, card.t2, card.t3 ?? '', card.pill ?? '', card.refs ?? '', ...card.sources].join(' ') || 'a';
  const b = card.body;
  const body: { kind: 'quran' | 'text' | 'title'; px: number; text: string }[] = b.kind === 'flow' ? [{ kind: b.font, px: flowSpec(b).max, text: b.src }]
    : b.kind === 'blocks' ? b.blocks.map((x) => ({ kind: x.font, px: x.font === 'text' ? TEXT.max : QURAN.max, text: x.src }))
    : [{ kind: 'text', px: 42, text: b.rows.map((r) => r.name + r.time).join('') + (b.note ?? '') }, { kind: 'title', px: 46, text: b.rows.map((r) => r.time).join('') }];
  await loadFonts([...body, { kind: 'text', px: TEXT.max, text: ui }, { kind: 'title', px: 46, text: ui }], ui);
}

// Lines of plain interface text (head, sources, refs) within a width, cut at spaces.
function wrap(text: string, spec: string, width: number): string[] {
  if (!text) return [];
  const toks = tokens(text);
  if (!toks.length) return [];
  return slices(text, breakLines(text, toks, 0, toks.length, measurer(spec), width).lines);
}

type Head = { lines: { text: string; spec: string; h: number; mt: number; color: string }[]; h: number };
function head(card: Card, size: Size, t3?: string): Head {
  const g = G(size);
  const fitPx = (text: string, w: string, px: number) => { let p = px; while (p > 20 && measurer(`${w} ${p}px ${TF}`)(text) > BOX_W) p -= 2; return `${w} ${p}px ${TF}`; };
  const lines = [{ text: card.t1, spec: fitPx(card.t1, '700', g.t1), h: g.t1 * 1.3, mt: 0, color: C.green }, { text: card.t2, spec: fitPx(card.t2, '500', 31), h: 31 * 1.3, mt: 6, color: C.muted }];
  if (t3) lines.push({ text: t3, spec: fitPx(t3, '400', 28), h: 28 * 1.3, mt: 4, color: C.ink });
  return { lines, h: lines.reduce((n, l) => n + l.h + l.mt, 0) };
}
function footer(card: Card, size: Size) {
  const src = card.sources.flatMap((s) => wrap(s, `25px ${TF}`, 640));
  return { src, h: 2 + G(size).footPad + Math.max(76, src.length * 25 * 1.45) };
}
function extras(card: Card) {
  const refs = card.refs ? wrap(card.refs, `28px ${TF}`, TEXT_W) : [];
  const pillH = card.pill ? 34 * 1.3 + 12 + 6 : 0;
  const refsH = refs.length * 28 * 1.45;
  const n = (card.pill ? 1 : 0) + (refs.length ? 1 : 0);
  return { refs, pillH, refsH, h: pillH + refsH + n * IN_GAP };
}
// The text height available in the box of a fixed-size image.
function boxInner(card: Card, size: Size, t3?: string) {
  const g = G(size);
  return g.H - g.top - head(card, size, t3).h - g.gap - g.gap - footer(card, size).h - g.bottom - 4 - 2 * BOX_PAD_V - extras(card).h;
}

// ----- what can be made for a card: the plan -----
export type Made = { files: File[]; urls: string[]; parts: number; mode: 'fixed' | 'several' | 'tall'; size: Size; lines: number[]; px: number; check: true };
export type Options = { plan: Plan | null; several: boolean; tall: boolean; needsChoice: boolean; blocksPx: number | null; blocksTall?: number; none: boolean };
const flowSpec = (b: { font: 'quran' | 'text' }) => (b.font === 'quran' ? QURAN : TEXT);
export function options(card: Card, size: Size): Options {
  if (card.body.kind === 'prayer') return { plan: null, several: false, tall: false, needsChoice: false, blocksPx: null, none: false };
  if (card.body.kind === 'blocks') {
    const px = blocksFit(card, size);
    if (px !== null) return { plan: null, several: false, tall: false, needsChoice: false, blocksPx: px, none: false };
    // A surah that does not fit the chosen size even at the smallest text: one taller image at the
    // same width, the text at the normal size (SP-15), up to 1080 by 4096.
    const h = blocksTallHeight(card);
    return { plan: null, several: false, tall: h <= MAX_TALL, needsChoice: false, blocksPx: null, blocksTall: h, none: h > MAX_TALL };
  }
  const b = card.body, sp = flowSpec(b);
  // The head of a split image carries "image i of n" (t3), so its box is measured with that line.
  const partLine = t(card.lang, 'sharePartOf', { i: 1, n: 4 });
  const pg = G('portrait');
  const plan = planText({
    src: b.src, measureAt: (px) => measurer(font(b.font, px)), width: TEXT_W, max: sp.max, min: sp.min, lineHeight: sp.lh,
    boxInner: boxInner(card, size, card.t3),
    tallHeight: (lines, px) => pg.top + head(card, 'portrait', card.t3).h + pg.gap + (4 + 2 * BOX_PAD_V + extras(card).h + lines * px * sp.lh) + pg.gap + footer(card, 'portrait').h + pg.bottom,
    maxTall: MAX_TALL, maxParts: MAX_PARTS,
  });
  // A split image's box is smaller (the extra head line): split again with that height.
  if (!plan.fixed) {
    // The repeat count and the ayat line are drawn on the last image only (FIND-GR).
    const innerLast = boxInner(card, size, partLine), innerOther = boxInner({ ...card, pill: undefined, refs: undefined }, size, partLine);
    const maxL = (k: number, n: number) => Math.floor((k === n - 1 ? innerLast : innerOther) / (sp.min * sp.lh) + 1e-6);
    plan.several = null;
    for (let n = 2; n <= MAX_PARTS && !plan.several; n++) { const s = balancedSplit(b.src, measurer(font(b.font, sp.min)), TEXT_W, maxL, n); if (s) plan.several = { size: sp.min, split: s }; }
  }
  const several = !!plan.several, tall = !!plan.tall;
  return { plan, several, tall, needsChoice: !plan.fixed && several && tall, blocksPx: null, none: !plan.fixed && !several && !tall };
}
// Blocks (items 70, 76 and 99, one surah per image, SP-11): one size for the Quran blocks, from 64
// down to 44; the interface-font blocks at three quarters of it (40 at least); the title at 40.
function blockLines(b: Block, px: number) {
  const spec = b.font === 'title' ? font('title', 40) : b.font === 'quran' ? font('quran', px) : font('text', Math.max(40, Math.round(px * 0.75)));
  const lh = b.font === 'quran' ? QURAN.lh : b.font === 'title' ? 1.3 : TEXT.lh;
  const fs = b.font === 'title' ? 40 : b.font === 'quran' ? px : Math.max(40, Math.round(px * 0.75));
  const toks = tokens(b.src);
  const r = breakLines(b.src, toks, 0, toks.length, measurer(spec, b.dir ?? 'rtl'), TEXT_W);
  return { spec, lh, fs, lines: r.lines, over: r.over, h: r.lines.length * fs * lh };
}
const blocksH = (card: Card, px: number) => { if (card.body.kind !== 'blocks') return 0; const ls = card.body.blocks.map((b) => blockLines(b, px)); return ls.reduce((n, l) => n + l.h, 0) + (ls.length - 1) * IN_GAP; };
function blocksTallHeight(card: Card) {
  const pg = G('portrait');
  return Math.ceil(pg.top + head(card, 'portrait', card.t3).h + pg.gap + (4 + 2 * BOX_PAD_V + extras(card).h + blocksH(card, QURAN.max)) + pg.gap + footer(card, 'portrait').h + pg.bottom);
}
function blocksFit(card: Card, size: Size): number | null {
  if (card.body.kind !== 'blocks') return null;
  const avail = boxInner(card, size, card.t3);
  for (let px = QURAN.max; px >= QURAN.min; px -= 2) {
    const ls = card.body.blocks.map((b) => blockLines(b, px));
    const h = ls.reduce((n, l) => n + l.h, 0) + (ls.length - 1) * IN_GAP;
    if (!ls.some((l) => l.over) && h <= avail) return px;
  }
  return null;
}

// ----- drawing -----
function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
type Drawn = { canvas: HTMLCanvasElement; lines: string[] };
function frame(card: Card, size: Size, H: number, t3: string | undefined, innerH: number, drawInner: (c: CanvasRenderingContext2D, top: number, h: number) => void): HTMLCanvasElement {
  const g = G(size);
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  if (!c) throw new ShareError('canvas');
  const dir = card.lang === 'ar' ? 'rtl' : 'ltr';
  c.fillStyle = C.cream; c.fillRect(0, 0, W, H);
  c.strokeStyle = C.gold; c.lineWidth = 2; roundRect(c, 30, 30, W - 60, H - 60, 44); c.stroke();
  // Head, centred.
  const hd = head(card, size, t3);
  let y = g.top;
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.direction = dir;
  for (const l of hd.lines) { y += l.mt; c.font = l.spec; c.fillStyle = l.color; c.fillText(l.text, W / 2, y + l.h / 2); y += l.h; }
  y += g.gap;
  // Footer from the bottom.
  const ft = footer(card, size);
  const fy = H - g.bottom - ft.h;
  const boxH = innerH > 0 ? innerH : fy - g.gap - y;
  c.fillStyle = C.white; c.strokeStyle = C.line; c.lineWidth = 2; roundRect(c, BOX_X + 1, y + 1, BOX_W - 2, boxH - 2, 40); c.fill(); c.stroke();
  drawInner(c, y + 2 + BOX_PAD_V, boxH - 4 - 2 * BOX_PAD_V);
  c.strokeStyle = C.line; c.lineWidth = 2; c.beginPath(); c.moveTo(80, fy + 1); c.lineTo(W - 80, fy + 1); c.stroke();
  const fTop = fy + 2 + g.footPad, fH = ft.h - 2 - g.footPad;
  // Brand block at the start (SP-13): the mark and the name from the one brand constant.
  const startX = dir === 'rtl' ? W - 80 : 80;
  const s = 76 / BRAND.viewBox;
  const mx = dir === 'rtl' ? startX - 76 : startX;
  c.save(); c.translate(mx, fTop + (Math.min(fH, 76) - 76) / 2 + (fH > 76 ? (fH - 76) / 2 : 0)); c.scale(s, s); c.lineWidth = BRAND.stroke; c.lineCap = 'round';
  c.strokeStyle = C.gold; c.stroke(new Path2D(BRAND.outer)); c.strokeStyle = C.green; c.stroke(new Path2D(BRAND.inner)); c.restore();
  c.font = `700 50px ${TF}`; c.fillStyle = C.green; c.textAlign = 'start'; c.direction = dir;
  const nameX = dir === 'rtl' ? startX - 76 - 14 : startX + 76 + 14;
  c.fillText(t(card.lang, BRAND.nameKey), nameX, fTop + fH / 2);
  // Sources at the end.
  c.font = `25px ${TF}`; c.fillStyle = C.muted; c.textAlign = 'end';
  const endX = dir === 'rtl' ? 80 : W - 80;
  const sh = ft.src.length * 25 * 1.45;
  ft.src.forEach((l, i) => c.fillText(l, endX, fTop + (fH - sh) / 2 + (i + 0.5) * 25 * 1.45));
  return cv;
}
function drawExtras(c: CanvasRenderingContext2D, card: Card, y: number): number {
  const ex = extras(card);
  if (card.pill) {
    c.font = `700 34px ${TF}`; const w = measurer(`700 34px ${TF}`, card.lang === 'ar' ? 'rtl' : 'ltr')(card.pill) + 60, h = 34 * 1.3 + 12;
    c.strokeStyle = C.green; c.lineWidth = 3; roundRect(c, W / 2 - w / 2, y + 3, w, h, h / 2); c.stroke();
    c.fillStyle = C.green; c.textAlign = 'center'; c.direction = card.lang === 'ar' ? 'rtl' : 'ltr'; c.fillText(card.pill, W / 2, y + 3 + h / 2);
    y += ex.pillH + IN_GAP;
  }
  if (ex.refs.length) {
    c.font = `28px ${TF}`; c.fillStyle = C.muted; c.textAlign = 'center'; c.direction = card.lang === 'ar' ? 'rtl' : 'ltr';
    ex.refs.forEach((l, i) => c.fillText(l, W / 2, y + (i + 0.5) * 28 * 1.45));
    y += ex.refsH + IN_GAP;
  }
  return y;
}
// Lines centred in the box, each its own fillText (right to left for Arabic text).
function drawLines(c: CanvasRenderingContext2D, lines: string[], spec: string, px: number, lh: number, y: number, color = C.ink, dir: 'rtl' | 'ltr' = 'rtl') {
  c.font = spec; c.fillStyle = color; c.textAlign = 'center'; c.textBaseline = 'middle'; c.direction = dir;
  lines.forEach((l, i) => c.fillText(l, W / 2, y + (i + 0.5) * px * lh));
  return y + lines.length * px * lh;
}

const toBlob = (cv: HTMLCanvasElement) => new Promise<Blob>((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new ShareError('png'))), 'image/png'));

// Makes the files. long: 'several' or 'one' (D-507), used only when the plan needs the choice.
export async function make(card: Card, size: Size, long: 'several' | 'one'): Promise<Made> {
  await cardFonts(card);
  const o = options(card, size);
  if (o.none) throw new ShareError('too long');
  const ex = () => extras(card);
  const canvases: Drawn[] = [];
  let mode: Made['mode'] = 'fixed', px = 0;
  if (card.body.kind === 'flow') {
    const b = card.body, sp = flowSpec(b), plan = o.plan!;
    const useTall = !plan.fixed && (long === 'one' ? plan.tall : !plan.several && plan.tall);
    if (plan.fixed) {
      px = plan.fixed.size;
      const lines = slices(b.src, plan.fixed.lines);
      if (!checkDrawn(b.src, lines)) throw new ShareError('check');
      await loadFonts([{ kind: b.font, px, text: b.src }]);
      canvases.push({ lines, canvas: frame(card, size, G(size).H, card.t3, 0, (c, top, h) => { const y = drawExtras(c, card, top); const th = lines.length * px * sp.lh; drawLines(c, lines, font(b.font, px), px, sp.lh, y + (top + h - y - th) / 2); }) });
    } else if (useTall && plan.tall) {
      mode = 'tall'; px = plan.tall.size;
      const lines = slices(b.src, plan.tall.lines);
      if (!checkDrawn(b.src, lines)) throw new ShareError('check');
      await loadFonts([{ kind: b.font, px, text: b.src }]);
      const innerH = 4 + 2 * BOX_PAD_V + ex().h + lines.length * px * sp.lh;
      canvases.push({ lines, canvas: frame(card, 'portrait', plan.tall.height, card.t3, innerH, (c, top) => { const y = drawExtras(c, card, top); drawLines(c, lines, font(b.font, px), px, sp.lh, y); }) });
    } else if (plan.several) {
      mode = 'several'; px = plan.several.size;
      const parts = plan.several.split.parts.map((p) => slices(b.src, p.lines));
      // D-508 byte check: all lines of all images, in order, are the source.
      if (!checkDrawn(b.src, parts.flat())) throw new ShareError('check');
      await loadFonts([{ kind: b.font, px, text: b.src }]);
      const n = parts.length;
      parts.forEach((lines, i) => {
        const t3 = t(card.lang, 'sharePartOf', { i: i + 1, n });
        canvases.push({ lines, canvas: frame({ ...card, pill: i === n - 1 ? card.pill : undefined, refs: i === n - 1 ? card.refs : undefined }, size, G(size).H, t3, 0, (c, top, h) => {
          const cc = { ...card, pill: i === n - 1 ? card.pill : undefined, refs: i === n - 1 ? card.refs : undefined };
          const y = drawExtras(c, cc, top); const th = lines.length * px * sp.lh; drawLines(c, lines, font(b.font, px), px, sp.lh, y + (top + h - y - th) / 2);
        }) });
      });
    } else throw new ShareError('too long');
  } else if (card.body.kind === 'blocks') {
    const tallB = o.blocksPx === null;
    px = tallB ? QURAN.max : o.blocksPx!;
    if (tallB) mode = 'tall';
    const ls = card.body.blocks.map((b) => ({ b, l: blockLines(b, px) }));
    const all: string[] = [];
    for (const { b, l } of ls) { const lines = slices(b.src, l.lines); if (!checkDrawn(b.src, lines)) throw new ShareError('check'); all.push(...lines); }
    await loadFonts(ls.map(({ b, l }) => ({ kind: b.font, px: l.fs, text: b.src })));
    const innerB = tallB ? 4 + 2 * BOX_PAD_V + ex().h + blocksH(card, px) : 0;
    canvases.push({ lines: all, canvas: frame(card, tallB ? 'portrait' : size, tallB ? o.blocksTall! : G(size).H, card.t3, innerB, (c, top, h) => {
      let y = drawExtras(c, card, top);
      const th = ls.reduce((n, x) => n + x.l.h, 0) + (ls.length - 1) * IN_GAP;
      y += (top + h - y - th) / 2;
      for (const { b, l } of ls) { y = drawLines(c, slices(b.src, l.lines), l.spec, l.fs, l.lh, y, b.font === 'title' ? C.green : C.ink, b.dir ?? 'rtl') + IN_GAP; }
    }) });
  } else {
    const rows = card.body.rows, note = card.body.note;
    await loadFonts([{ kind: 'text', px: 42, text: rows.map((r) => r.name + r.time).join('') }, { kind: 'title', px: 46, text: rows.map((r) => r.time).join('') }]);
    canvases.push({ lines: [], canvas: frame(card, size, G(size).H, card.t3, 0, (c, top, h) => drawPrayer(c, card, rows, note, size, top, h)) });
  }
  const files: File[] = [], urls: string[] = [];
  for (let i = 0; i < canvases.length; i++) {
    const blob = await toBlob(canvases[i].canvas);
    const name = shareFileName(BRAND.slug, card.what, { square: size === 'square', tall: mode === 'tall', part: canvases.length > 1 ? [i + 1, canvases.length] : undefined });
    files.push(new File([blob], name, { type: 'image/png' }));
    urls.push(URL.createObjectURL(blob));
  }
  return { files, urls, parts: canvases.length, mode, size: mode === 'tall' ? 'portrait' : size, lines: canvases.map((d) => d.lines.length), px, check: true };
}

function drawPrayer(c: CanvasRenderingContext2D, card: Card, rows: PrayerRow[], note: string | undefined, size: Size, top: number, h: number) {
  const dir = card.lang === 'ar' ? 'rtl' : 'ltr';
  const icon = (paths: IconPath[], x: number, y: number, s: number) => {
    c.save(); c.translate(x, y); c.scale(s / 24, s / 24); c.strokeStyle = C.green; c.lineWidth = 1.75; c.lineCap = 'round'; c.lineJoin = 'round';
    for (const p of paths) { c.setLineDash(p.dash ? p.dash.split(' ').map(Number) : []); c.stroke(new Path2D(p.d)); }
    c.restore(); c.setLineDash([]);
  };
  const noteH = note ? 30 * 1.45 + IN_GAP : 0;
  if (size === 'portrait') {
    // Kit v55.2 (v55.1 test-site bug): the rows share the card's whole height (they were capped at
    // 96 px and centred, which left a wide empty band above and below them); at most 150 px each.
    const rowH = Math.min(150, (h - noteH) / rows.length);
    const y0 = top + (h - noteH - rowH * rows.length) / 2;
    rows.forEach((r, i) => {
      const y = y0 + i * rowH, cy = y + rowH / 2;
      const left = 80 + 2 + BOX_PAD_H, right = W - 80 - 2 - BOX_PAD_H;
      const ix = dir === 'rtl' ? right - 56 : left;
      icon(r.icon, ix, cy - 28, 56);
      c.font = `500 42px ${TF}`; c.fillStyle = C.ink; c.textBaseline = 'middle'; c.direction = dir; c.textAlign = 'start';
      c.fillText(r.name, dir === 'rtl' ? right - 80 : left + 80, cy);
      // Kit v55.2 (v55.1 test-site bug): the time is laid out left to right at the far side from the
      // name, so its alignment is a physical side: its left edge on the card's left padding in Arabic,
      // its right edge on the right padding in English. ('end' with direction 'ltr' put its RIGHT edge
      // on the left padding in Arabic, so the time ran out of the card and was cut at the image edge.)
      c.font = `700 46px ${TF}`; c.direction = 'ltr'; c.textAlign = dir === 'rtl' ? 'left' : 'right';
      c.fillText(r.time, dir === 'rtl' ? left : right, cy);
      c.direction = dir;
      if (i < rows.length - 1) { c.strokeStyle = C.row; c.lineWidth = 2; c.beginPath(); c.moveTo(left, y + rowH); c.lineTo(right, y + rowH); c.stroke(); }
    });
  } else {
    // Kit v55.2: the two rows of tiles share the card's whole height (they were capped at 200 px);
    // the icon, name and time (158 px together) are centred in each tile.
    const gap = 20, tw = (TEXT_W - 2 * gap) / 3, th = Math.min(300, (h - noteH - gap) / 2), pad = Math.max(22, (th - 158) / 2);
    const y0 = top + (h - noteH - (2 * th + gap)) / 2;
    rows.forEach((r, i) => {
      const col = i % 3, row = Math.floor(i / 3);
      const visual = dir === 'rtl' ? 2 - col : col;
      const x = 80 + 2 + BOX_PAD_H + visual * (tw + gap), y = y0 + row * (th + gap);
      c.fillStyle = C.cream; c.strokeStyle = C.line; c.lineWidth = 2; roundRect(c, x, y, tw, th, 26); c.fill(); c.stroke();
      icon(r.icon, x + tw / 2 - 26, y + pad, 52);
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = C.ink;
      c.font = `500 36px ${TF}`; c.direction = dir; c.fillText(r.name, x + tw / 2, y + pad + 52 + 34);
      c.font = `700 40px ${TF}`; c.direction = 'ltr'; c.fillText(r.time, x + tw / 2, y + pad + 52 + 34 + 52);
      c.direction = dir;
    });
  }
  if (note) { c.font = `30px ${TF}`; c.fillStyle = C.muted; c.textAlign = 'center'; c.direction = dir; c.fillText(note, W / 2, top + h - 30 * 1.45 / 2); }
}
export type { Range };
