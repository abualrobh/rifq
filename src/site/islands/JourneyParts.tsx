// RQ-011 v1.1 (D-343 A, kit v45): parts shared by the journey page, the Home card, Settings and the
// reader: labels with plural forms and dates, the modal dialog frame (RQ-008 AC33, AC34: focus
// inside, Tab stays inside, Esc closes, the page behind is inert, focus returns), and the
// congratulation dialog (AC93 to AC99, AC112; P-21: no icon, no image, no animation).
import { useEffect, useRef, type ReactNode } from 'react';
import { STRINGS, t, type Key, type Lang } from '../../core/strings.ts';
import { pluralOf } from '../../core/journey.ts';
import { dateParts, readDateSettings } from '../../core/journey-dates.ts';
import { closeModal, openModal, trap } from '../client/modal.ts';
import { readJourney, writeJourney, announce } from '../client/journey.ts';

export const plural = (lang: Lang, base: 'daysN' | 'aheadBy', n: number) => t(lang, `${base}_${pluralOf(lang, n)}` as Key, { n });
export function dateSettings() {
  try { return readDateSettings(JSON.parse(localStorage.getItem('rifq.settings') ?? '{}')); } catch { return readDateSettings({}); }
}
// AC49, AC100 to AC104: a stored date in the chosen calendar, each part isolated (bdi).
export function DateShown({ lang, d }: { lang: Lang; d: string }) {
  const { cal, adj } = dateSettings();
  let parts: string[];
  try { parts = dateParts(lang, d, cal, adj, new Date().getFullYear()); } catch { parts = [d]; }
  return parts.length === 2
    ? <span className="jn-date" data-date={d}><bdi>{parts[0]}</bdi>{' · '}<bdi>{parts[1]}</bdi></span>
    : <span className="jn-date" data-date={d}><bdi>{parts[0]}</bdi></span>;
}
// A plain number isolated in bdi (AC60).
export const N = ({ n }: { n: number | string }) => <bdi dir="ltr">{n}</bdi>;
// A string with {x} slots filled by nodes.
export function fillNodes(lang: Lang, key: Key, vars: Record<string, ReactNode>): ReactNode[] {
  const out: ReactNode[] = [];
  STRINGS[lang][key].split(/(\{\w+\})/).forEach((part, i) => {
    const m = /^\{(\w+)\}$/.exec(part);
    out.push(m ? <span key={i}>{vars[m[1]] ?? ''}</span> : part);
  });
  return out;
}

// The modal frame. `onClose` runs on Esc, the close buttons and the backdrop.
export function Modal({ label, labelId, onClose, children, className = '', data }: { label?: string; labelId: string; onClose: () => void; children: ReactNode; className?: string; data?: string }) {
  const d = useRef<HTMLDialogElement>(null);
  const back = useRef<Element | null>(null);
  useEffect(() => {
    back.current = document.activeElement;
    openModal(d.current, '[data-dlg-h]');
    const box = d.current;
    return () => {
      closeModal(box);
      const b = back.current as HTMLElement | null;
      if (b && b.isConnected && typeof b.focus === 'function') b.focus({ preventScroll: true });
      else document.querySelector<HTMLElement>('h1')?.focus?.({ preventScroll: true });
    };
  }, []);
  return (
    <dialog ref={d} className={`jn-dlg ${className}`} aria-labelledby={labelId} aria-label={label} data-jn-dialog={data}
      onCancel={(e) => { e.preventDefault(); onClose(); }} onKeyDown={trap}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      {children}
    </dialog>
  );
}

// AC93, AC95: due once per completion, on this device; "shown" is stored before the dialog shows.
export function congratsDue(): boolean {
  const r = readJourney();
  return !r.blocked && r.kind === 'ok' && !!r.j.f && !r.j.sh;
}
export function markShown(): boolean {
  const r = readJourney();
  if (r.blocked || r.kind !== 'ok' || !r.j.f || r.j.sh) return false;
  const j = { ...r.j, sh: true };
  const w = writeJourney(j);
  if (w === 'blocked') return false;
  announce();
  return true; // AC99: with storage full the dialog may show for this page
}
export const congratsKey = (c: number | null): Key => (`khatmaCongrats${c === 2 || c === 3 ? c : 1}` as Key);
// AC96, AC98: the phrase in Arabic (lang="ar", interface font), and in the English interface its
// English text under it.
export function Phrase({ lang, c }: { lang: Lang; c: number | null }) {
  const k = congratsKey(c);
  return (
    <div className="jn-phrase" data-jn-phrase={c ?? 1}>
      <p lang="ar" dir="rtl" className="jn-phrase-ar">{t('ar', k)}</p>
      {lang === 'en' && <p className="jn-phrase-en">{t('en', k)}</p>}
    </div>
  );
}

export function CongratsDialog({ lang, onClose, onNew }: { lang: Lang; onClose: () => void; onNew?: () => void }) {
  const r = readJourney();
  const j = !r.blocked && r.kind === 'ok' ? r.j : null;
  if (!j || !j.f) return null;
  const newK = () => { if (onNew) onNew(); else location.assign((lang === 'en' ? '/en' : '') + '/journey/#new'); };
  return (
    <Modal labelId="jn-cg-h" onClose={onClose} data="congrats">
      <h2 id="jn-cg-h" tabIndex={-1} data-dlg-h>{t(lang, 'khatmaComplete')}</h2>
      <Phrase lang={lang} c={j.c} />
      <p data-jn-count>{fillNodes(lang, 'khatmasCompleted', { n: <N n={j.k} /> })}</p>
      <p data-jn-done-on>{fillNodes(lang, 'completedOn', { date: <DateShown lang={lang} d={j.f} /> })}</p>
      <p className="jn-actions">
        <button type="button" className="btn primary" data-jn-cg-done onClick={onClose}>{t(lang, 'done')}</button>
        <button type="button" className="btn" data-jn-cg-new onClick={() => { onClose(); newK(); }}>{t(lang, 'startNewKhatma')}</button>
      </p>
    </Modal>
  );
}
