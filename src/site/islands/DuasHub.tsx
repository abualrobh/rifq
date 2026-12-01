// RQ-014 v1.1 (kit v51): the hub's chapter filter (P-11, AC12). It shows only the chapters whose
// title, in a matching-only form (presentation forms to base letters, marks removed, the search
// folding; built into data-du-match by the page), holds the typed words. The form is never shown and
// never applied to item text. The count is announced politely; nothing is stored.
import { useState } from 'react';
import { t, type Lang } from '../../core/strings.ts';
import { titleMatchForm } from '../../core/duas-match.ts';
import { foldNameQuery } from '../../core/surah-match.ts';

export default function DuasHub({ lang, total }: { lang: Lang; total: number }) {
  const [q, setQ] = useState('');
  const [n, setN] = useState(total);
  const run = (v: string) => {
    setQ(v);
    const words = foldNameQuery(titleMatchForm(v)).split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const li of document.querySelectorAll<HTMLElement>('[data-du-list] > li')) {
      const hay = `${li.dataset.duMatch ?? ''} ${li.dataset.duMatchOther ?? ''}`.toLowerCase();
      const ok = words.every((w) => hay.includes(w.toLowerCase()));
      li.hidden = !ok;
      if (ok) shown++;
    }
    setN(shown);
  };
  return (
    <div className="du-filter">
      <label htmlFor="du-filter" className="du-filter-label">{t(lang, 'duasFilterLabel')}</label>
      <input id="du-filter" type="search" className="du-filter-input" value={q} onChange={(e) => run(e.currentTarget.value)} autoComplete="off" spellCheck={false} data-du-filter />
      <p className="sr-only" role="status" aria-live="polite" data-du-filter-count>{q ? t(lang, 'duasFilterCount', { n }) : ''}</p>
      {q && n === 0 && <p className="msg" data-du-filter-none>{t(lang, 'duasFilterNone')}</p>}
    </div>
  );
}
