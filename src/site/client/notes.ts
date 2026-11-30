// RQ-012 v1.0 (kit v47): the reader's notes in this browser's storage (`rifq.notes`, D-358 A). Every
// change reads the stored value again first and changes only what it must (AC49), so another tab's
// notes are never written back over. Nothing is sent anywhere (AC51).
import { deleteFrom, importInto, NOTES_KEY, parseNotes, saveInto, serializeNotes, type Note, type Notes, type ReadNotes } from '../../core/notes.ts';

type St = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export function notesStorage(): St | null {
  try { const s = window.localStorage; s.getItem(NOTES_KEY); return s; } catch { return null; }
}
export type Loaded = { blocked: true } | ({ blocked: false } & ReadNotes);
export function readNotes(st: St | null = notesStorage()): Loaded {
  if (!st) return { blocked: true };
  try { return { blocked: false, ...parseNotes(st.getItem(NOTES_KEY), new Date()) }; } catch { return { blocked: true }; }
}
export type WriteResult = 'ok' | 'full' | 'blocked' | 'bad';
function write(v: Notes, st: St): WriteResult {
  try { st.setItem(NOTES_KEY, serializeNotes(v)); return 'ok'; } catch (e) {
    const n = (e as { name?: string })?.name ?? '';
    return /quota/i.test(n) || (e as { code?: number })?.code === 22 ? 'full' : 'blocked';
  }
}
export const NOTES_EVENT = 'rifq:notes';
export const announceNotes = () => document.dispatchEvent(new CustomEvent(NOTES_EVENT));
// AC50 (as RQ-011 P-8): persist() once, after the first note is saved; the result is not kept.
function persistOnce() { try { void (navigator.storage as StorageManager | undefined)?.persist?.().catch(() => undefined); } catch { /* nothing */ } }

export type SaveOutcome = WriteResult | 'limit' | 'too-long' | 'empty';
export function saveNote(s: number, a: number, text: string): SaveOutcome {
  const st = notesStorage();
  if (!st) return 'blocked';
  const r = readNotes(st);
  if (r.blocked) return 'blocked';
  if (r.kind === 'bad') return 'bad';
  const x = saveInto(r.v, s, a, text, new Date());
  if (x.kind !== 'saved') return x.kind;
  const w = write(x.v, st);
  if (w === 'ok') { if (x.first) persistOnce(); announceNotes(); }
  return w;
}
export function deleteNote(s: number, a: number, knownEdited: string | null): WriteResult {
  const st = notesStorage();
  if (!st) return 'blocked';
  const r = readNotes(st);
  if (r.blocked) return 'blocked';
  if (r.kind === 'bad') return 'bad';
  const w = write(deleteFrom(r.v, s, a, knownEdited), st);
  if (w === 'ok') announceNotes();
  return w;
}
export function importNotes(valid: Note[]): { w: WriteResult; added: number; replaced: number; left: number } {
  const st = notesStorage();
  if (!st) return { w: 'blocked', added: 0, replaced: 0, left: 0 };
  const r = readNotes(st);
  if (r.blocked) return { w: 'blocked', added: 0, replaced: 0, left: 0 };
  if (r.kind === 'bad') return { w: 'bad', added: 0, replaced: 0, left: 0 };
  const x = importInto(r.v, valid);
  const first = r.v.notes.length === 0 && r.v.hidden.length === 0 && x.v.notes.length > 0;
  const w = write(x.v, st);
  if (w === 'ok') { if (first) persistOnce(); announceNotes(); }
  return { w, added: x.added, replaced: x.replaced, left: x.left };
}
// AC26: the export date (local date), stored after the file was offered.
export function markExported(day: string): WriteResult {
  const st = notesStorage();
  if (!st) return 'blocked';
  const r = readNotes(st);
  if (r.blocked) return 'blocked';
  if (r.kind === 'bad') return 'bad';
  const w = write({ ...r.v, x: day }, st);
  if (w === 'ok') announceNotes();
  return w;
}
// AC38: Clear all notes removes the key (with the last export date); no other key is touched (AC39).
export function clearNotes(): boolean {
  const st = notesStorage();
  if (!st) return false;
  try { st.removeItem(NOTES_KEY); announceNotes(); return true; } catch { return false; }
}
// Clear all bookmarks' done message (AC41): whether notes exist (read only).
export function notesExist(): boolean {
  const r = readNotes();
  return !r.blocked && (r.kind === 'bad' || r.v.notes.length > 0 || r.v.hidden.length > 0);
}
// AC24, P-11: the file is made on the device and offered with a download link (Open question 1:
// whether iPhone needs the share sheet instead is a kit test). No request is made.
export function offerFile(name: string, type: string, text: string): boolean {
  try {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement('a');
    a.href = url; a.download = name; a.rel = 'noopener'; a.style.display = 'none';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    return true;
  } catch { return false; }
}
export const rawStored = (): string | null => { try { return localStorage.getItem(NOTES_KEY); } catch { return null; } };
