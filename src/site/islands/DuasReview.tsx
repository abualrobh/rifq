// Kit v52 (D-468 B): the interactive review on the development page /dev/duas-check/ (development
// builds with the duas only; the page is behind the test site's password). For each item the choices
// allowed for its class (core/duas-review.ts), a reference where several candidates exist, and an
// optional note; for each chapter title optional typed fixes in Arabic and English. Choices stay on
// this device (rifq.duasReview; kept in memory with a warning when storage is blocked). Export gives
// a decisions file with ids, choices, references, notes and typed title fixes only, as a download and
// on the clipboard; nothing is sent anywhere. The item cards are static HTML; this island draws its
// controls into each card's slot (portals), so the texts are not repeated in its props.
// Developer text in English (not in B-09); OK and Remove also in Arabic (D-468 B).
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { STRINGS } from '../../core/strings.ts';
import { checkDecisions, choicesFor, DECISIONS_FORMAT, DECISIONS_V, needsRef, REVIEW_KEY, TAGS, type Choice, type Decisions, type ReviewItem, type Tag } from '../../core/duas-review.ts';

type Entry = { choice?: Choice; ref?: string; note?: string };
// Kit v54 (D-492 A): tags, each chapter's tag (dua or dhikr), kept in the same review state (a state
// saved before kit v54 has none and is still read).
type Saved = { v: 1; data: string; items: Record<string, Entry>; titles: Record<string, string>; tags?: Record<string, Tag> };
type Props = { items: ReviewItem[]; chapters: number[]; data: string; commit: string; overridden?: number[] };
const TAG_LABEL: Record<Tag, string> = { dua: `${STRINGS.ar.duasCardDuas} · ${STRINGS.en.duasCardDuas}`, dhikr: `${STRINGS.ar.duasCardAdhkar} · ${STRINGS.en.duasCardAdhkar}` };

const both = (k: 'devReviewOk' | 'devReviewRemove') => `${STRINGS.ar[k]} · ${STRINGS.en[k]}`;
function label(c: Choice, it: ReviewItem): string {
  if (c === 'ok') return it.cls === 'Q' ? `${both('devReviewOk')} (shown from RIFQ's Quran text)` : both('devReviewOk');
  if (c === 'remove') return both('devReviewRemove');
  if (c === 'whole') return "Whole ayah (from RIFQ's Quran text)";
  if (c === 'printed') return 'As printed in the book';
  return 'As printed in the book (needs a D-157 exception)';
}
const done = (it: ReviewItem, e: Entry | undefined) => !!e?.choice && choicesFor(it.cls, it.held).includes(e.choice) && (!needsRef(it.cls, e.choice) || it.refs.length <= 1 || (!!e.ref && it.refs.includes(e.ref)));

function readSaved(data: string): { s: Saved | null; warn: string } {
  let raw: string | null;
  try { raw = localStorage.getItem(REVIEW_KEY); } catch { return { s: null, warn: 'Storage is blocked on this device: your choices are kept only while this page stays open. Export before you leave.' }; }
  if (raw === null) return { s: null, warn: '' };
  try {
    const s = JSON.parse(raw) as Saved;
    if (!s || s.v !== 1 || typeof s.items !== 'object' || typeof s.titles !== 'object' || (s.tags !== undefined && typeof s.tags !== 'object')) throw new Error('shape');
    if (s.data !== data) return { s: null, warn: 'Choices saved on this device are for other data files (a different data SHA-256): they are not loaded. Choices you make now replace them.' };
    return { s, warn: '' };
  } catch { return { s: null, warn: 'The choices saved on this device could not be read: they are not loaded. Choices you make now replace them.' }; }
}

export default function DuasReview({ items, chapters, data, commit, overridden = [] }: Props) {
  const [ready, setReady] = useState(false);
  const [entries, setEntries] = useState<Record<string, Entry>>({});
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [tags, setTags] = useState<Record<string, Tag>>({});
  const [warn, setWarn] = useState('');
  const [blocked, setBlocked] = useState(false);
  const [undecided, setUndecided] = useState(false);
  const [confirmAll, setConfirmAll] = useState(false);
  const [out, setOut] = useState('');
  const [copied, setCopied] = useState('');
  const [slots, setSlots] = useState<{ items: Map<number, Element>; titles: Map<number, Element> }>({ items: new Map(), titles: new Map() });

  useEffect(() => {
    const r = readSaved(data);
    if (r.s) { setEntries(r.s.items); setTitles(r.s.titles); setTags(r.s.tags ?? {}); }
    setWarn(r.warn);
    if (r.warn.startsWith('Storage is blocked')) setBlocked(true);
    const it = new Map<number, Element>(), tt = new Map<number, Element>();
    document.querySelectorAll('[data-rv-slot]').forEach((e) => it.set(Number(e.getAttribute('data-rv-slot')), e));
    document.querySelectorAll('[data-rv-title]').forEach((e) => tt.set(Number(e.getAttribute('data-rv-title')), e));
    setSlots({ items: it, titles: tt });
    setReady(true);
  }, [data]);

  // Saved on every change (after the first read).
  useEffect(() => {
    if (!ready || blocked) return;
    try { localStorage.setItem(REVIEW_KEY, JSON.stringify({ v: 1, data, items: entries, titles, tags } satisfies Saved)); }
    catch { setBlocked(true); setWarn('Storage is blocked on this device: your choices are kept only while this page stays open. Export before you leave.'); }
  }, [entries, titles, tags, ready, blocked, data]);

  // Kit v54 (D-498, D-502): items decided in the decision log count as decided; no choice is shown.
  const isDone = (it: ReviewItem, e: Entry | undefined) => overridden.includes(it.id) || done(it, e);
  const decided = useMemo(() => items.filter((it) => isDone(it, entries[it.id])).length, [items, entries]);
  // The cards show whether they are decided (for the "undecided only" filter).
  useEffect(() => {
    if (!ready) return;
    for (const it of items) document.querySelector(`[data-du-check="${it.id}"]`)?.toggleAttribute('data-rv-decided', isDone(it, entries[it.id]));
  }, [entries, items, ready]);
  useEffect(() => { document.body.toggleAttribute('data-rv-undecided', undecided); }, [undecided]);

  const set = (id: number, e: Entry) => setEntries((x) => ({ ...x, [id]: { ...x[id], ...e } }));
  const allNM = items.filter((it) => !it.held && !overridden.includes(it.id) && (it.cls === 'N' || it.cls === 'M') && !entries[it.id]?.choice);
  const markAll = () => { setEntries((x) => { const y = { ...x }; for (const it of allNM) y[it.id] = { ...y[it.id], choice: 'ok' }; return y; }); setConfirmAll(false); };

  const build = (): Decisions => ({
    format: DECISIONS_FORMAT, v: DECISIONS_V, commit, data, created: new Date().toISOString(),
    items: items.filter((it) => entries[it.id]?.choice && !overridden.includes(it.id)).map((it) => {
      const e = entries[it.id]!;
      const ref = needsRef(it.cls, e.choice!) ? (e.ref ?? (it.refs.length === 1 ? it.refs[0] : undefined)) : undefined;
      return { id: it.id, choice: e.choice!, ...(ref ? { ref } : {}), ...(e.note?.trim() ? { note: e.note.trim() } : {}) };
    }),
    tags: chapters.filter((c) => TAGS.includes(tags[c])).map((c) => ({ chapter: c, tag: tags[c] })),
    titles: Object.entries(titles).filter(([, v]) => v.trim()).map(([k, v]) => { const [c, lang] = k.split('-'); return { chapter: Number(c), lang: lang as 'ar' | 'en', text: v.trim() }; }).sort((a, b) => a.chapter - b.chapter || a.lang.localeCompare(b.lang)),
  });
  const doExport = async () => {
    const d = build();
    const text = JSON.stringify(d, null, 1) + '\n';
    setOut(text);
    try {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      a.download = `rifq-duas-decisions-${d.created.slice(0, 10)}.json`;
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch { /* the text box below still has it */ }
    try { await navigator.clipboard.writeText(text); setCopied('Copied to the clipboard.'); }
    catch { setCopied('The clipboard is not available: select the text below and copy it.'); }
  };
  const problems = out ? checkDecisions(JSON.parse(out), items, chapters, data, { overridden }) : [];
  const tagged = chapters.filter((c) => TAGS.includes(tags[c])).length;

  return (
    <section className="du-rv-bar" aria-labelledby="du-rv-h" data-rv>
      <h2 id="du-rv-h">Review (D-468 B)</h2>
      <p>Choose for each item below. Your choices stay on this device until you export them; this page sends nothing anywhere.</p>
      {warn && <p className="msg" role="status" data-rv-warn>{warn}</p>}
      <p data-rv-progress><strong>{decided}</strong> / {items.length} decided</p>
      <p data-rv-tag-progress><strong>{tagged}</strong> / {chapters.length} chapters tagged (D-492 A, in Chapter titles and tags at the end)</p>
      <div className="du-rv-row">
        <button type="button" className="btn" aria-pressed={undecided} onClick={() => setUndecided(!undecided)} data-rv-filter>Undecided only</button>
        {!confirmAll
          ? <button type="button" className="btn" onClick={() => setConfirmAll(true)} disabled={!ready || !allNM.length} data-rv-all>Mark all undecided N and M items OK ({allNM.length})</button>
          : <span className="du-rv-confirm" data-rv-confirm>Mark {allNM.length} items OK? You can change single ones after. <button type="button" className="btn primary" onClick={markAll} data-rv-all-yes>Yes, mark them OK</button> <button type="button" className="btn" onClick={() => setConfirmAll(false)} data-rv-all-no>Cancel</button></span>}
        <button type="button" className="btn primary" onClick={doExport} disabled={!ready} data-rv-export>Export decisions</button>
      </div>
      {out && <>
        <p data-rv-copied>{copied} The file was also offered as a download.</p>
        {problems.length > 0 && <p className="msg" data-rv-problems>Not complete yet (the converter will stop on these): {problems.join('; ')}</p>}
        <textarea className="du-rv-out" readOnly value={out} aria-label="Decisions file" rows={6} data-rv-out />
      </>}
      {ready && items.map((it) => { const el = slots.items.get(it.id); if (!el) return null; const e = entries[it.id] ?? {}; if (overridden.includes(it.id)) return createPortal(<p className="du-rv-state" data-rv-state="override">Decided in the decision log (D-498 or D-502, kit v54): shown as surahs 112 to 114. No choice needed.</p>, el, `i${it.id}`); return createPortal(
        <div className="du-rv-item" role="group" aria-label={`Decision for item ${it.id}`}>
          <div className="du-rv-row">
            {choicesFor(it.cls, it.held).map((c) => <button key={c} type="button" className="btn du-rv-b" aria-pressed={e.choice === c} onClick={() => set(it.id, { choice: c })} data-rv-choice={c}>{label(c, it)}</button>)}
          </div>
          {e.choice && needsRef(it.cls, e.choice) && it.refs.length > 1 && <div className="du-rv-row" role="group" aria-label="Which reference">
            <span>Which reference:</span>
            {it.refs.map((r) => <button key={r} type="button" className="btn du-rv-b" aria-pressed={e.ref === r} onClick={() => set(it.id, { ref: r })} data-rv-ref={r}><bdi dir="ltr">{r}</bdi></button>)}
          </div>}
          <label className="du-rv-note">Note (optional) <input type="text" value={e.note ?? ''} onChange={(ev) => set(it.id, { note: ev.target.value })} data-rv-note /></label>
          <span className="du-rv-state" data-rv-state={done(it, e) ? 'decided' : 'open'}>{done(it, e) ? 'Decided' : 'Not decided'}</span>
        </div>, el, `i${it.id}`); })}
      {ready && chapters.map((c) => { const el = slots.titles.get(c); if (!el) return null; return createPortal(
        <div className="du-rv-row">
          <span className="du-rv-row" role="group" aria-label={`Tag for chapter ${c}`} data-rv-tag-group={c}>
            {TAGS.map((g) => <button key={g} type="button" className="btn du-rv-b" aria-pressed={tags[c] === g} onClick={() => setTags((x) => ({ ...x, [c]: g }))} data-rv-tag={g}>{TAG_LABEL[g]}</button>)}
          </span>
          <label className="du-rv-note">Arabic fix (optional) <input type="text" lang="ar" dir="rtl" value={titles[`${c}-ar`] ?? ''} onChange={(ev) => setTitles((x) => ({ ...x, [`${c}-ar`]: ev.target.value }))} data-rv-title-ar /></label>
          <label className="du-rv-note">English fix (optional) <input type="text" lang="en" value={titles[`${c}-en`] ?? ''} onChange={(ev) => setTitles((x) => ({ ...x, [`${c}-en`]: ev.target.value }))} data-rv-title-en /></label>
        </div>, el, `t${c}`); })}
    </section>
  );
}
