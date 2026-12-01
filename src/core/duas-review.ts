// Kit v52 (D-468 B): the interactive review on the development page /dev/duas-check/. The choices
// allowed per item, the decisions file the page exports (no item or Quran text in it: ids, choices,
// references, Hamzeh's own notes and his typed title fixes), and its check. Shared by the page
// (islands/DuasReview.tsx) and the converter (scripts/duas.ts --from-decisions). No Arabic here.
import type { Match } from './duas.ts';

export const REVIEW_KEY = 'rifq.duasReview';
export const DECISIONS_FORMAT = 'rifq-duas-decisions';
// ok: shown as it is (N, M), or a Q item shown from RIFQ's Quran text. whole: a P item shown as its
// whole ayah (or ayat) from RIFQ's Quran text. printed: shown as printed in the book (P, X).
// printed-d157: as printed, for an item held under D-157 (needs a D-157 exception). remove: left out.
export type Choice = 'ok' | 'whole' | 'printed' | 'printed-d157' | 'remove';
export const CHOICES: readonly Choice[] = ['ok', 'whole', 'printed', 'printed-d157', 'remove'];
export function choicesFor(cls: Match['cls'], held: boolean): Choice[] {
  if (held) return ['printed-d157', 'remove'];
  if (cls === 'P') return ['whole', 'printed', 'remove'];
  if (cls === 'X') return ['printed', 'remove'];
  return ['ok', 'remove']; // N, M, Q
}
// A reference must be chosen when the choice shows RIFQ's ayat and there is more than one candidate.
export const needsRef = (cls: Match['cls'], c: Choice) => (cls === 'Q' && c === 'ok') || (cls === 'P' && c === 'whole');

export type ItemDecision = { id: number; choice: Choice; ref?: string; note?: string };
export type TitleFix = { chapter: number; lang: 'ar' | 'en'; text: string };
export type Decisions = { format: typeof DECISIONS_FORMAT; v: 1; commit: string; data: string; created: string; items: ItemDecision[]; titles: TitleFix[] };
export type ReviewItem = { id: number; cls: Match['cls']; refs: string[]; held: boolean };

// Every problem, by kind, with the ids (never any text). An empty list means the file can be used.
export function checkDecisions(x: unknown, items: ReviewItem[], chapters: number[], dataSha: string): string[] {
  const errs: string[] = [];
  const d = x as Partial<Decisions> | null;
  if (!d || typeof d !== 'object' || d.format !== DECISIONS_FORMAT || d.v !== 1) return ['not a decisions file (format, v)'];
  if (d.data !== dataSha) errs.push('data SHA-256 differs from the files being built');
  if (!Array.isArray(d.items) || !Array.isArray(d.titles)) return [...errs, 'items or titles missing'];
  const byId = new Map(items.map((i) => [i.id, i]));
  const seen = new Map<number, number>();
  const bad: Record<string, number[]> = { 'unknown id': [], 'twice': [], 'choice not allowed for the class': [], 'reference missing (several candidates)': [], 'reference not a candidate': [], 'note not text': [] };
  for (const e of d.items) {
    const it = byId.get(Number(e?.id));
    if (!it) { bad['unknown id'].push(Number(e?.id)); continue; }
    seen.set(it.id, (seen.get(it.id) ?? 0) + 1);
    if (!choicesFor(it.cls, it.held).includes(e.choice)) { bad['choice not allowed for the class'].push(it.id); continue; }
    if (needsRef(it.cls, e.choice)) {
      if (e.ref === undefined ? it.refs.length > 1 : !it.refs.includes(e.ref)) bad[e.ref === undefined ? 'reference missing (several candidates)' : 'reference not a candidate'].push(it.id);
    } else if (e.ref !== undefined) bad['reference not a candidate'].push(it.id);
    if (e.note !== undefined && typeof e.note !== 'string') bad['note not text'].push(it.id);
  }
  for (const [id, n] of seen) if (n > 1) bad['twice'].push(id);
  const missing = items.filter((i) => !seen.has(i.id)).map((i) => i.id);
  if (missing.length) bad['undecided'] = missing;
  const tb: number[] = [];
  const tk = new Set<string>();
  for (const t of d.titles) {
    const k = `${t?.chapter}-${t?.lang}`;
    if (!chapters.includes(Number(t?.chapter)) || (t.lang !== 'ar' && t.lang !== 'en') || typeof t.text !== 'string' || !t.text.trim() || tk.has(k)) tb.push(Number(t?.chapter));
    tk.add(k);
  }
  if (tb.length) bad['title fix not valid (chapter, language, empty or twice)'] = tb;
  for (const [k, ids] of Object.entries(bad)) if (ids.length) errs.push(`${k}: ${[...new Set(ids)].sort((a, b) => a - b).join(', ')}`);
  return errs;
}

// The review sheet's decision words (scripts/duas.ts fromReview) for one item's choice.
export function sheetDecision(it: ReviewItem, e: ItemDecision): string {
  if (e.choice === 'remove') return 'leave out';
  if (e.choice === 'printed') return 'show as n';
  if (e.choice === 'printed-d157') return 'show as printed, d-157 exception';
  if (needsRef(it.cls, e.choice)) return `reference is ${e.ref ?? it.refs[0]}`;
  return 'ok';
}
