// RQ-014 AC41 (kit v51, D-451 A): the Saved screen's section of saved duas and adhkar (the ids in
// rifq.duas), in id order: the chapter title, the number and a link to the item. An id that is not
// in the current data shows hisnUnavailable with Remove. Quranic items saved from a duas page are
// ordinary ayah bookmarks and stay in the bookmark list (D-451 A).
import { useEffect, useState } from 'react';
import { t, duasChapterPath, type Lang } from '../../core/strings.ts';
import { DUAS_EVENT, readDuas, toggleDua, type DuasRead } from '../client/duas.ts';

// Kit v52 (V51-H1): space, middle dot, space, as the app's other dot lines. The line is one inline box
// inside the link, whose children are laid out as a row of boxes: text directly in it became a box of its own, and such a box
// loses its leading and trailing spaces, so the dot touched the words.
const SEP = ' \u00b7 ';
export default function SavedDuas({ lang, items }: { lang: Lang; items: Record<number, [number, string]> }) {
  const [r, setR] = useState<DuasRead | null>(null);
  useEffect(() => {
    const read = () => setR(readDuas());
    read();
    const onStore = (e: StorageEvent) => { if (e.key === null || e.key === 'rifq.duas') read(); };
    window.addEventListener('storage', onStore);
    document.addEventListener(DUAS_EVENT, read);
    return () => { window.removeEventListener('storage', onStore); document.removeEventListener(DUAS_EVENT, read); };
  }, []);
  const ids = r?.ids ?? [];
  // Drawn only once the device has been read, after the bookmark list above it (no layout shift,
  // RQ-008 AC93): nothing in the static HTML.
  if (!r) return null;
  return (
    <section className="home-sec du-saved" aria-labelledby="du-saved-h" data-du-saved>
      <h2 id="du-saved-h">{t(lang, 'hisnSavedHeading', { n: ids.length })}</h2>
      {r?.blocked ? <p className="msg" data-du-saved-blocked>{t(lang, 'saveFailed')}</p>
        : !ids.length ? <p data-du-saved-none>{t(lang, 'hisnSavedNone')}</p>
        : <ul className="du-saved-list">
            {ids.map((id) => { const x = items[id]; return (
              <li key={id} data-du-saved-item={id}>
                {x ? <a href={`${duasChapterPath(lang, x[0])}#h${id}`}><span data-du-saved-line><span lang={lang === 'ar' ? 'ar' : 'en'}>{x[1]}</span>{SEP}<bdi dir="ltr">{t(lang, 'hisnNumber', { n: id })}</bdi></span></a>
                  : <><span data-du-unavailable>{t(lang, 'hisnUnavailable')}</span> <button type="button" className="btn" onClick={() => toggleDua(id, false)} data-du-remove={id}>{t(lang, 'removeBookmarkShort')}</button></>}
              </li>); })}
          </ul>}
    </section>
  );
}
