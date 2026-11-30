// RQ-012 v1.0 (kit v47): the notes' Export, Import and Clear all notes, one component used in Saved
// and in Settings (builder brief 2.5, 2.6): the file is made and read on the device only (AC24, AC30),
// the import counts are shown and confirmed first (D-361 A, AC33), and Clear asks first (AC38).
// Results show in the status line under the buttons and are announced once.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { t, type Lang } from '../../core/strings.ts';
import { exportFile, exportName, IMPORT_MAX_BYTES, importCounts, localDay, NOTES_MAX, rawName, readFile, type ImportCounts, type Note } from '../../core/notes.ts';
import { clearNotes, importNotes, markExported, NOTES_EVENT, offerFile, rawStored, readNotes, type Loaded } from '../client/notes.ts';
import { fillNodes, Modal, N } from './JourneyParts.tsx';

export function useNotes(): Loaded | null {
  const [st, setSt] = useState<Loaded | null>(null);
  useEffect(() => {
    const read = () => setSt(readNotes());
    read();
    addEventListener('storage', read);
    document.addEventListener(NOTES_EVENT, read);
    const vis = () => { if (document.visibilityState === 'visible') read(); };
    document.addEventListener('visibilitychange', vis);
    return () => { removeEventListener('storage', read); document.removeEventListener(NOTES_EVENT, read); document.removeEventListener('visibilitychange', vis); };
  }, []);
  return st;
}
const exportIcon = <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 15V4M8 8l4-4 4 4M5 14v6h14v-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const importIcon = <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 4v11M8 11l4 4 4-4M5 14v6h14v-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>;

type Props = { lang: Lang; st: Loaded; counts: readonly number[]; where: 'saved' | 'settings'; onCleared: () => void };
export default function NotesData({ lang, st, counts, where, onCleared }: Props) {
  const [status, setStatus] = useState<{ node: ReactNode; alert: boolean } | null>(null);
  const [ask, setAsk] = useState<null | { kind: 'clear' } | { kind: 'import'; c: ImportCounts; valid: Note[] }>(null);
  const file = useRef<HTMLInputElement>(null);
  const imp = useRef<HTMLButtonElement>(null);
  const say = (node: ReactNode, alert = false) => { setStatus(null); requestAnimationFrame(() => setStatus({ node, alert })); };
  if (st.blocked) return null; // AC43: import is not offered; the section shows notesBlocked
  const bad = st.kind === 'bad';
  const has = !bad && st.v.notes.length > 0;

  function doExport() {
    if (st.blocked || st.kind !== 'ok') return;
    const now = new Date();
    if (!offerFile(exportName(now), 'application/json', exportFile(st.v, now))) return;
    markExported(localDay(now));
    say(t(lang, 'notesExported'));
  }
  function doRaw() { // AC45, P-11: the stored text unchanged
    const raw = rawStored();
    if (raw !== null) offerFile(rawName(new Date()), 'text/plain', raw);
  }
  async function onFile(f: File | undefined) {
    if (!f) return; // AC29: no file, no change
    if (f.size > IMPORT_MAX_BYTES) { say(t(lang, 'importTooBig'), true); return; } // AC30
    let text = '';
    try { text = await f.text(); } catch { say(t(lang, 'importNotNotes'), true); return; }
    const r = readFile(text, counts, new Date());
    if (r.kind === 'not-notes') { say(t(lang, 'importNotNotes'), true); return; }
    if (r.kind === 'newer') { say(t(lang, 'importNewerVersion'), true); return; }
    const now = readNotes();
    if (now.blocked || now.kind !== 'ok') return;
    setAsk({ kind: 'import', c: importCounts(now.v, r.valid, r.skipped), valid: r.valid });
  }
  function confirmImport(valid: Note[]) {
    setAsk(null);
    const r = importNotes(valid);
    if (r.w !== 'ok') { say(t(lang, r.w === 'full' ? 'notesFull' : 'notesBlocked'), true); return; }
    say(<>{fillNodes(lang, 'importDone', { added: <N n={r.added} />, replaced: <N n={r.replaced} /> })}{r.left > 0 ? <>{' '}{fillNodes(lang, 'importLimit', { n: <N n={r.left} />, max: <N n={NOTES_MAX} /> })}</> : null}</>);
  }
  const back = () => requestAnimationFrame(() => imp.current?.focus({ preventScroll: true }));
  const line = (k: 'importNew' | 'importSame' | 'importReplace' | 'importKeep' | 'importSkipped', n: number) =>
    <li key={k} className={n ? undefined : 'nts-zero'} data-nt-count-line={k}>{fillNodes(lang, k, { n: <N n={n} /> })}</li>;
  return (
    <div className="nts-data" data-nt-data={where}>
      <p className="btns nts-btns">
        {has && <button type="button" className="btn" data-nt-export onClick={doExport}>{exportIcon}<span>{t(lang, 'notesExport')}</span></button>}
        {bad && <button type="button" className="btn" data-nt-export-raw onClick={doRaw}><span>{t(lang, 'notesExportRaw')}</span></button>}
        {!bad && <button ref={imp} type="button" className="btn" data-nt-import onClick={() => file.current?.click()}>{importIcon}<span>{t(lang, 'notesImport')}</span></button>}
        {(has || bad) && <button type="button" className="btn" data-nt-clear onClick={() => setAsk({ kind: 'clear' })}>{t(lang, 'notesClear')}</button>}
      </p>
      <input ref={file} type="file" accept=".json,application/json" className="sr-only" tabIndex={-1} aria-hidden="true" data-nt-file
        onChange={(e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ''; void onFile(f); }} />
      <p className={status?.alert ? 'msg alert' : 'msg'} role="status" aria-live="polite" data-nt-data-status>{status?.node ?? null}</p>
      {ask?.kind === 'import' && (ask.c.add.length + ask.c.replace.length > 0
        ? <Modal labelId="nt-import-h" onClose={() => { setAsk(null); back(); }} data="note-import">
            <h2 id="nt-import-h" tabIndex={-1} data-dlg-h>{t(lang, 'importTitle')}</h2>
            <ul className="nts-counts">{line('importNew', ask.c.add.length)}{line('importSame', ask.c.same)}{line('importReplace', ask.c.replace.length)}{line('importKeep', ask.c.keep)}{line('importSkipped', ask.c.skipped)}</ul>
            <p className="jn-actions">
              <button type="button" className="btn primary" data-nt-import-confirm onClick={() => { confirmImport(ask.valid); back(); }}>{t(lang, 'importConfirm')}</button>
              <button type="button" className="btn" data-nt-import-cancel onClick={() => { setAsk(null); back(); }}>{t(lang, 'cancel')}</button>
            </p>
          </Modal>
        : <Modal labelId="nt-nothing" onClose={() => { setAsk(null); back(); }} data="note-nothing">
            <p id="nt-nothing" tabIndex={-1} data-dlg-h>{t(lang, 'importNothing')}</p>
            <p className="jn-actions"><button type="button" className="btn" data-nt-nothing-close onClick={() => { setAsk(null); back(); }}>{t(lang, 'close')}</button></p>
          </Modal>)}
      {ask?.kind === 'clear' && <Modal labelId="nt-clear-h" onClose={() => setAsk(null)} data="note-clear">
        <h2 id="nt-clear-h" tabIndex={-1} data-dlg-h>{t(lang, 'notesClearTitle')}</h2>
        <p>{t(lang, 'notesClearBody')}</p>
        <p className="jn-actions">
          <button type="button" className="btn danger" data-nt-clear-confirm onClick={() => {
            setAsk(null);
            if (clearNotes()) { say(t(lang, 'notesCleared')); onCleared(); } else say(t(lang, 'notesBlocked'), true);
          }}>{t(lang, 'notesClearConfirm')}</button>
          {has && <button type="button" className="btn" data-nt-clear-export onClick={doExport}>{t(lang, 'notesExport')}</button>}
          <button type="button" className="btn" data-nt-clear-cancel onClick={() => setAsk(null)}>{t(lang, 'cancel')}</button>
        </p>
      </Modal>}
    </div>
  );
}
