// Kit v58 (RQ-015 RV2, D-665 A): the review choices of /dev/atlas-check/, kept on this device only
// (localStorage, survive reload) and exported as atlas-decisions-YYYY-MM-DD.json: ids, references,
// keep/remove, the forms approval (each list's fingerprint) and the candidates fingerprint. No text.
import { DECISIONS_FORMAT, hasArabic, type Decisions } from '../../core/atlas.ts';

const KEY = 'rifq.atlasReview';
type State = { data: string; ayat: Record<string, boolean>; forms: Record<string, string>; places: boolean };

function root() { return document.querySelector<HTMLElement>('[data-at-check]'); }
function load(data: string): State {
  try { const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as State | null; if (s && s.data === data) return s; } catch { /* none */ }
  return { data, ayat: {}, forms: {}, places: false };
}
function save(s: State) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* not stored */ } }

function paint(s: State) {
  const r = root();
  if (!r) return;
  for (const li of r.querySelectorAll<HTMLElement>('[data-ar-hit]')) {
    const k = s.ayat[li.dataset.arHit ?? ''];
    li.querySelector<HTMLInputElement>('[data-ar-keep]')!.checked = k === true;
    li.querySelector<HTMLInputElement>('[data-ar-remove]')!.checked = k === false;
    li.dataset.choice = k === undefined ? '' : k ? 'keep' : 'remove';
  }
  for (const c of r.querySelectorAll<HTMLInputElement>('[data-ar-forms]')) c.checked = s.forms[c.dataset.arForms ?? ''] === c.dataset.sha;
  const pl = r.querySelector<HTMLInputElement>('[data-ar-places]');
  if (pl) pl.checked = s.places;
  const total = Number(r.dataset.total ?? 0);
  const done = Object.keys(s.ayat).length;
  const st = r.querySelector('[data-ar-status]');
  if (st) st.textContent = `Decided: ${done} of ${total}`;
  for (const d of r.querySelectorAll<HTMLElement>('[data-ar-prophet]')) {
    const id = d.dataset.arProphet;
    const hits = [...d.querySelectorAll<HTMLElement>('[data-ar-hit]')].map((x) => s.ayat[x.dataset.arHit ?? '']);
    const c = d.querySelector(`[data-ar-count="${id}"]`);
    if (c) c.textContent = `${hits.length} ayat · kept ${hits.filter((x) => x === true).length} · removed ${hits.filter((x) => x === false).length}`;
  }
}

export function decisionsOf(s: State, date: string): Decisions {
  const r = root()!;
  const ayat = [...r.querySelectorAll<HTMLElement>('[data-ar-hit]')].map((li) => li.dataset.arHit ?? '').filter((k) => k in s.ayat).map((k) => { const [id, ss, a] = k.split(':').map(Number); return { id, s: ss, a, keep: s.ayat[k] }; });
  const forms = [...r.querySelectorAll<HTMLInputElement>('[data-ar-forms]')].map((c) => ({ id: Number(c.dataset.arForms), approved: s.forms[c.dataset.arForms ?? ''] === c.dataset.sha, forms: c.dataset.sha ?? '' }));
  return { format: DECISIONS_FORMAT, v: 1, date, data: s.data, forms, ayat, places: { confirmed: s.places } };
}

function init() {
  const r = root();
  if (!r || r.dataset.wired) return;
  r.dataset.wired = '1';
  const s = load(r.dataset.data ?? '');
  paint(s);
  r.addEventListener('change', (e) => {
    const el = e.target as HTMLInputElement;
    const hit = el.closest<HTMLElement>('[data-ar-hit]');
    if (hit && (el.hasAttribute('data-ar-keep') || el.hasAttribute('data-ar-remove'))) s.ayat[hit.dataset.arHit ?? ''] = el.hasAttribute('data-ar-keep');
    if (el.hasAttribute('data-ar-forms')) { if (el.checked) s.forms[el.dataset.arForms ?? ''] = el.dataset.sha ?? ''; else delete s.forms[el.dataset.arForms ?? '']; }
    if (el.hasAttribute('data-ar-places')) s.places = el.checked;
    save(s); paint(s);
  });
  r.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button');
    if (!b) return;
    if (b.hasAttribute('data-ar-keep-all')) { for (const li of r.querySelectorAll<HTMLElement>('[data-ar-hit]')) { const k = li.dataset.arHit ?? ''; if (!(k in s.ayat)) s.ayat[k] = true; } save(s); paint(s); }
    if (b.hasAttribute('data-ar-clear')) { s.ayat = {}; s.forms = {}; s.places = false; save(s); paint(s); }
    if (b.hasAttribute('data-ar-export')) {
      const d = new Date();
      const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const body = JSON.stringify(decisionsOf(s, date), null, 1);
      if (hasArabic(body)) return; // RV2: never (ids, references and hashes only)
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([body], { type: 'application/json' }));
      a.download = `atlas-decisions-${date}.json`;
      a.dataset.arDownload = '';
      document.body.append(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    }
  });
}
if (typeof document !== 'undefined') { init(); document.addEventListener('astro:page-load', init); }
