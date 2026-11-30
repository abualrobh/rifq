// RQ-012 v1.0 (D-378, kit v47): Tadabbur notes, the reader's own private notes on ayat, on this
// device only (D-307 A, D-358 A). Pure functions shared by the reader's note sheet, Saved, Settings
// and the unit tests: the stored value `rifq.notes`, the checks of a Valid entry, the merge before
// every write (AC49), the export file (D-359 A) and the import counts and merge (D-361 A).
// Notes hold references and the reader's text only, never Quran text (A3). Nothing here is sent.
export const NOTES_KEY = 'rifq.notes';
export const NOTES_VERSION = 1;
export const NOTE_MAX = 2000; // L (D-357 B)
export const NOTES_MAX = 500; // M (D-357 B)
export const NOTE_COUNTER_FROM = NOTE_MAX - 200; // AC6
export const IMPORT_MAX_BYTES = 4 * 1024 * 1024; // AC30
export const FILE_FORMAT = 'rifq-notes';

export type Note = { s: number; a: number; text: string; edited: string };
// The parsed value. `hidden`: stored entries that fail the checks other than the reference (AC46,
// P-12), kept exactly as stored. `badRef`: notes whose reference is not in the build's source (AC19).
export type Notes = { notes: Note[]; hidden: unknown[]; x: string | null };
export type ReadNotes = { kind: 'ok'; v: Notes } | { kind: 'bad'; raw: string };

export const key = (s: number, a: number) => `${s}:${a}`;
export const chars = (t: string) => [...t].length; // A5: code points as typed
export const trimNote = (t: string) => t.replace(/^[\s ]+|[\s ]+$/gu, '');
export const isEmptyText = (t: string) => trimNote(t) === '';
// UTC to the minute (Definitions: Edited time).
export const minuteUtc = (d: Date) => d.toISOString().slice(0, 16) + 'Z';
const TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})Z$/;
export function timeOk(s: unknown, now: Date): s is string {
  if (typeof s !== 'string') return false;
  const m = TIME.exec(s);
  if (!m) return false;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  const d = new Date(t);
  if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3] || +m[4] > 23 || +m[5] > 59) return false;
  return t <= now.getTime() + 86400000; // not more than 1 day after the device time
}
const timeVal = (s: string) => Date.parse(s.replace('Z', ':00Z'));
// No control characters other than line break and tab.
const BAD_CTRL = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/;
export function textOk(t: unknown): t is string {
  return typeof t === 'string' && !isEmptyText(t) && chars(trimNote(t)) <= NOTE_MAX && !BAD_CTRL.test(t);
}
export const refOk = (counts: readonly number[], s: unknown, a: unknown) =>
  Number.isInteger(s) && (s as number) >= 1 && (s as number) <= 114 && (s as number) < counts.length && Number.isInteger(a) && (a as number) >= 1 && (a as number) <= counts[s as number];
const byQuran = (x: Note, y: Note) => x.s - y.s || x.a - y.a;
const later = (x: string, y: string) => timeVal(x) > timeVal(y);

// ---------- the stored value ----------
// {"v":1,"n":[[s,a,"text","YYYY-MM-DDTHH:MMZ"],...],"x":"YYYY-MM-DD"|null}
export function parseNotes(raw: string | null, now: Date): ReadNotes {
  if (raw === null) return { kind: 'ok', v: { notes: [], hidden: [], x: null } };
  let v: any;
  try { v = JSON.parse(raw); } catch { return { kind: 'bad', raw }; }
  if (!v || typeof v !== 'object' || Array.isArray(v) || v.v !== NOTES_VERSION || !Array.isArray(v.n) || !(v.x === null || v.x === undefined || (typeof v.x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.x)))) return { kind: 'bad', raw };
  const notes: Note[] = [], hidden: unknown[] = [];
  const seen = new Set<string>();
  for (const e of v.n) {
    // The reference is checked only for being whole numbers here; AC19 shows a note on a reference
    // not in the source with badRef, so it stays a note.
    const ok = Array.isArray(e) && e.length === 4 && Number.isInteger(e[0]) && Number.isInteger(e[1]) && textOk(e[2]) && timeOk(e[3], now) && !seen.has(key(e[0], e[1]));
    if (!ok) { hidden.push(e); continue; }
    seen.add(key(e[0], e[1]));
    notes.push({ s: e[0], a: e[1], text: e[2], edited: e[3] });
  }
  notes.sort(byQuran);
  return { kind: 'ok', v: { notes, hidden, x: v.x ?? null } };
}
export function serializeNotes(v: Notes): string {
  return JSON.stringify({ v: NOTES_VERSION, n: [...[...v.notes].sort(byQuran).map((n) => [n.s, n.a, n.text, n.edited]), ...v.hidden], x: v.x });
}
export const findNote = (v: Notes, s: number, a: number) => v.notes.find((n) => n.s === s && n.a === a) ?? null;

// ---------- changes, each made on a fresh read of the stored value (AC49) ----------
export type SaveResult = { kind: 'saved'; v: Notes; first: boolean } | { kind: 'limit' } | { kind: 'too-long' } | { kind: 'empty' };
// AC7, AC8: one note per ayah (P-2). The new edited time is now. `first`: no note was stored before
// (AC50: persist() once).
export function saveInto(stored: Notes, s: number, a: number, text: string, now: Date): SaveResult {
  const t = trimNote(text);
  if (t === '') return { kind: 'empty' };
  if (chars(t) > NOTE_MAX || BAD_CTRL.test(t)) return { kind: 'too-long' };
  const old = findNote(stored, s, a);
  if (!old && stored.notes.length >= NOTES_MAX) return { kind: 'limit' };
  const note: Note = { s, a, text: t, edited: minuteUtc(now) };
  const notes = stored.notes.filter((n) => n !== old).concat(note).sort(byQuran);
  return { kind: 'saved', v: { ...stored, notes }, first: stored.notes.length === 0 && stored.hidden.length === 0 };
}
// AC49: a note deleted in this tab is removed only if the stored note's edited time is not later
// than the deleted note's.
export function deleteFrom(stored: Notes, s: number, a: number, knownEdited: string | null): Notes {
  const cur = findNote(stored, s, a);
  if (!cur) return stored;
  if (knownEdited && later(cur.edited, knownEdited)) return stored;
  return { ...stored, notes: stored.notes.filter((n) => n !== cur) };
}

// ---------- export (D-359 A, AC24 to AC27) ----------
export function exportFile(v: Notes, now: Date): string {
  const notes = [...v.notes].sort(byQuran).map((n) => ({ s: n.s, a: n.a, text: n.text, edited: n.edited }));
  return JSON.stringify({ format: FILE_FORMAT, version: 1, exported: minuteUtc(now), count: notes.length, notes });
}
const pad = (n: number) => String(n).padStart(2, '0');
export const localDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const exportName = (d: Date) => `rifq-notes-${localDay(d)}.json`; // P-9, local date
export const rawName = (d: Date) => `rifq-notes-raw-${localDay(d)}.txt`; // P-11

// ---------- import (D-361 A, AC29 to AC37) ----------
export type FileCheck = { kind: 'not-notes' } | { kind: 'newer' } | { kind: 'ok'; valid: Note[]; skipped: number };
export function readFile(text: string, counts: readonly number[], now: Date): FileCheck {
  let v: any;
  try { v = JSON.parse(text); } catch { return { kind: 'not-notes' }; }
  if (!v || typeof v !== 'object' || Array.isArray(v) || v.format !== FILE_FORMAT) return { kind: 'not-notes' };
  if (typeof v.version === 'number' && Number.isInteger(v.version) && v.version > 1) return { kind: 'newer' };
  if (v.version !== 1 || !Array.isArray(v.notes)) return { kind: 'not-notes' };
  let skipped = 0;
  const byRef = new Map<string, Note>();
  for (const e of v.notes) {
    const ok = e && typeof e === 'object' && refOk(counts, e.s, e.a) && textOk(e.text) && timeOk(e.edited, now);
    if (!ok) { skipped++; continue; }
    const n: Note = { s: e.s, a: e.a, text: trimNote(e.text), edited: e.edited };
    const k = key(n.s, n.a), had = byRef.get(k);
    if (had) { skipped++; if (later(n.edited, had.edited)) byRef.set(k, n); } else byRef.set(k, n);
  }
  return { kind: 'ok', valid: [...byRef.values()].sort(byQuran), skipped };
}
export type ImportCounts = { add: Note[]; same: number; replace: Note[]; keep: number; skipped: number };
export function importCounts(device: Notes, valid: Note[], skipped: number): ImportCounts {
  const out: ImportCounts = { add: [], same: 0, replace: [], keep: 0, skipped };
  for (const n of valid) {
    const d = findNote(device, n.s, n.a);
    if (!d) out.add.push(n);
    else if (d.text === n.text) out.same++;
    else if (later(n.edited, d.edited)) out.replace.push(n);
    else out.keep++;
  }
  return out;
}
// AC34: new notes in Quran order until M; replaced notes take the file's text and edited time; no
// device note is deleted. Worked out again on the fresh stored value.
export function importInto(stored: Notes, valid: Note[]): { v: Notes; added: number; replaced: number; left: number } {
  const c = importCounts(stored, valid, 0);
  const room = Math.max(0, NOTES_MAX - stored.notes.length);
  const add = c.add.slice(0, room);
  const repl = new Map(c.replace.map((n) => [key(n.s, n.a), n]));
  const notes = stored.notes.map((n) => repl.get(key(n.s, n.a)) ?? n).concat(add).sort(byQuran);
  return { v: { ...stored, notes }, added: add.length, replaced: c.replace.length, left: c.add.length - add.length };
}
// AC18: newest edited first; ties in Quran order.
export const listOrder = (notes: readonly Note[]) => [...notes].sort((x, y) => timeVal(y.edited) - timeVal(x.edited) || byQuran(x, y));
