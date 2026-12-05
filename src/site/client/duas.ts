// RQ-014 (kit v51, D-451 A): saved duas and adhkar that are not Quranic, on this device only, under
// rifq.duas: a format version and item ids, nothing else (no text), at most 500 (AC40). Quranic items
// are saved as ordinary ayah bookmarks in rifq.saves (AC39). Share (D-438): Web Share with text only,
// then the clipboard, then the copy dialog (AC47, AC48). Nothing is sent or stored about sharing.
export const DUAS_KEY = 'rifq.duas';
export const DUAS_MAX = 500;
export const DUAS_EVENT = 'rifq:duas';
export type DuasRead = { blocked: boolean; bad: boolean; ids: number[] };
const store = (): Storage | null => { try { return window.localStorage; } catch { return null; } };
export function readDuas(): DuasRead {
  const st = store();
  if (!st) return { blocked: true, bad: false, ids: [] };
  let raw: string | null;
  try { raw = st.getItem(DUAS_KEY); } catch { return { blocked: true, bad: false, ids: [] }; }
  if (raw === null) return { blocked: false, bad: false, ids: [] };
  try {
    const v = JSON.parse(raw);
    if (!v || v.v !== 1 || !Array.isArray(v.ids) || !v.ids.every((x: unknown) => Number.isInteger(x) && (x as number) > 0)) return { blocked: false, bad: true, ids: [] };
    return { blocked: false, bad: false, ids: [...new Set(v.ids as number[])].sort((a, b) => a - b) };
  } catch { return { blocked: false, bad: true, ids: [] }; }
}
export type DuasWrite = 'ok' | 'limit' | 'blocked' | 'full' | 'bad';
function write(ids: number[]): DuasWrite {
  const st = store();
  if (!st) return 'blocked';
  try { st.setItem(DUAS_KEY, JSON.stringify({ v: 1, ids })); } catch (e) { return (e as Error)?.name === 'QuotaExceededError' ? 'full' : 'blocked'; }
  document.dispatchEvent(new Event(DUAS_EVENT));
  return 'ok';
}
export function toggleDua(id: number, on: boolean): DuasWrite {
  const r = readDuas();
  if (r.blocked) return 'blocked';
  if (r.bad) return 'bad';
  if (on) { if (r.ids.includes(id)) return 'ok'; if (r.ids.length >= DUAS_MAX) return 'limit'; return write([...r.ids, id].sort((a, b) => a - b)); }
  return write(r.ids.filter((x) => x !== id));
}
export function clearDuas(): boolean {
  const st = store();
  if (!st) return false;
  try { st.removeItem(DUAS_KEY); } catch { return false; }
  document.dispatchEvent(new Event(DUAS_EVENT));
  return true;
}
// The share text: the lines joined by U+000A (RQ-014 "Share").
export function shareText(lines: string[]): string { return lines.join('\n'); }
export type ShareResult = 'shared' | 'cancelled' | 'copied' | 'dialog';
export async function shareOrCopy(text: string): Promise<ShareResult> {
  const nav = navigator as Navigator & { share?: (d: { text: string }) => Promise<void> };
  if (typeof nav.share === 'function') {
    try { await nav.share({ text }); return 'shared'; } catch (e) { if ((e as Error)?.name === 'AbortError') return 'cancelled'; }
  }
  try { if (nav.clipboard?.writeText) { await nav.clipboard.writeText(text); return 'copied'; } } catch { /* falls through to the dialog */ }
  return 'dialog';
}

// Kit v57: the switch's value moved to client/top-card.ts (it now turns the ayah of the hour on and off, D-589).
export { readDod, writeDod } from './top-card.ts';
