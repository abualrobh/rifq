// RQ-014 (kit v51): Settings parts of the duas. The dua of the day switch (AC57, D-449 A), on by
// default, stored as one value in rifq.settings (only when off); with storage blocked the card shows.
// The count of saved duas and adhkar and Clear, with a confirm (AC42, D-312 B): Clear removes
// rifq.duas only and announces hisnCleared.
import { useEffect, useRef, useState } from 'react';
import { t, type Lang } from '../../core/strings.ts';
import { clearDuas, DUAS_EVENT, readDod, readDuas, writeDod } from '../client/duas.ts';
import { closeModal, openModal, trap } from '../client/modal.ts';

export default function DuasSettings({ lang, pool }: { lang: Lang; pool: number }) {
  const [on, setOn] = useState(true);
  const [n, setN] = useState(0);
  const [ask, setAsk] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    setOn(readDod());
    const read = () => setN(readDuas().ids.length);
    read();
    window.addEventListener('storage', read);
    document.addEventListener(DUAS_EVENT, read);
    return () => { window.removeEventListener('storage', read); document.removeEventListener(DUAS_EVENT, read); };
  }, []);
  const flip = () => { const v = !on; setOn(v); if (!writeDod(v)) setMsg(t(lang, 'settingsNotRemembered')); };
  return (
    <section className="set-sec du-set" aria-labelledby="du-set-h" data-du-settings>
      <h3 id="du-set-h">{t(lang, 'duasHubTitle')}</h3>
      {pool > 0 && <p className="du-switch-row">
        <button type="button" role="switch" aria-checked={on ? 'true' : 'false'} className="du-switch" onClick={flip} id="du-dod-sw" data-du-dod-switch><span className="du-switch-track" aria-hidden="true"><span className="du-switch-thumb" /></span><span>{t(lang, 'settingDuaOfDay')}</span></button>
      </p>}
      <p data-du-count>{t(lang, 'hisnSettingsCount', { n })}</p>
      {n > 0 && <p><button type="button" className="btn" onClick={() => setAsk(true)} data-du-clear>{t(lang, 'hisnClear')}</button></p>}
      <p className="sr-only" role="status" aria-live="polite" data-du-set-status>{msg}</p>
      {ask && <Confirm lang={lang} onCancel={() => setAsk(false)} onConfirm={() => { setAsk(false); setMsg(clearDuas() ? t(lang, 'hisnCleared') : t(lang, 'saveFailed')); }} />}
    </section>
  );
}

function Confirm({ lang, onCancel, onConfirm }: { lang: Lang; onCancel: () => void; onConfirm: () => void }) {
  const d = useRef<HTMLDialogElement>(null);
  useEffect(() => { const el = d.current; openModal(el, '[data-dlg-h]'); return () => closeModal(el); }, []);
  return (
    <dialog ref={d} className="du-dlg" aria-modal="true" aria-labelledby="du-clear-h" data-du-clear-dlg onCancel={(e) => { e.preventDefault(); onCancel(); }} onKeyDown={trap}>
      <h2 id="du-clear-h" tabIndex={-1} data-dlg-h>{t(lang, 'hisnClearTitle')}</h2>
      <p>{t(lang, 'hisnClearBody')}</p>
      <p className="du-dlg-actions">
        <button type="button" className="btn danger" onClick={onConfirm} data-du-clear-confirm>{t(lang, 'hisnClear')}</button>
        <button type="button" className="btn" onClick={onCancel} data-du-clear-cancel>{t(lang, 'cancel')}</button>
      </p>
    </dialog>
  );
}
