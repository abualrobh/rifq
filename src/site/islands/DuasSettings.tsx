// RQ-014 (kit v51): Settings parts of the duas. The dua of the day switch (AC57, D-449 A), on by
// default, stored as one value in rifq.settings (only when off); with storage blocked the card shows.
// The count of saved duas and adhkar and Clear, with a confirm (AC42, D-312 B): Clear removes
// rifq.duas only and announces hisnCleared.
import { useEffect, useRef, useState } from 'react';
import { t, type Key, type Lang } from '../../core/strings.ts';
import { clearDuas, DUAS_EVENT, readDod, readDuas, writeDod } from '../client/duas.ts';
import { closeModal, openModal, trap } from '../client/modal.ts';
import { DUA_AUDIO } from '../client/recitation.ts';
type DuaAudio = typeof import('../client/duas-audio.ts');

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
      {DUA_AUDIO && <SavedAudio lang={lang} />}
    </section>
  );
}

// Kit v56 (RQ-014 v1.3 R7, AC120): "Saved audio": saved chapters and their size from the stored files,
// the browser's storage estimate where it gives one (numbers only: no approved string for it yet), and
// Remove saved audio with a confirm. It deletes the saved duas audio only; the other Clear buttons
// never touch it.
function SavedAudio({ lang }: { lang: Lang }) {
  const [sum, setSum] = useState<Awaited<ReturnType<DuaAudio['savedSummary']>> | null>(null);
  const [ask, setAsk] = useState(false);
  const [msg, setMsg] = useState('');
  const mod = useRef<DuaAudio | null>(null);
  const read = () => { void import('../client/duas-audio.ts').then(async (m) => { mod.current = m; if (m.savedSummary) setSum(await m.savedSummary()); }).catch(() => undefined); };
  useEffect(read, []);
  const mb = (n: number) => mod.current?.mbText(n) ?? '0.0';
  return (
    <div className="du-audio-set" role="group" aria-labelledby="du-audio-h" data-du-audio-settings>
      <h4 id="du-audio-h">{t(lang, 'duaAudioSettingsTitle')}</h4>
      <p data-du-audio-count>{t(lang, 'duaAudioSettingsCount', { n: sum?.chapters ?? 0, size: mb(sum?.bytes ?? 0) })}</p>
      {/* The line is always there (a no-break space until the estimate arrives), so nothing below moves. */}
      <p className="hint" dir="ltr" data-du-audio-estimate>{sum?.usage != null ? `${mb(sum.usage)}${sum.quota != null ? ` / ${mb(sum.quota)}` : ''} MB` : '\u00a0'}</p>
      {!!sum && !sum.blocked && sum.chapters > 0 && <p><button type="button" className="btn" onClick={() => setAsk(true)} data-du-audio-clear>{t(lang, 'duaAudioClear')}</button></p>}
      <p className="sr-only" role="status" aria-live="polite" data-du-audio-status>{msg}</p>
      {ask && <Confirm lang={lang} keys={['duaAudioClearTitle', 'duaAudioClearBody', 'duaAudioClear']} onCancel={() => setAsk(false)} onConfirm={() => { setAsk(false); void mod.current?.clearSaved().then(() => { setMsg(t(lang, 'duaAudioCleared')); read(); }); }} />}
    </div>
  );
}

function Confirm({ lang, onCancel, onConfirm, keys = ['hisnClearTitle', 'hisnClearBody', 'hisnClear'] }: { lang: Lang; onCancel: () => void; onConfirm: () => void; keys?: [Key, Key, Key] }) {
  const d = useRef<HTMLDialogElement>(null);
  useEffect(() => { const el = d.current; openModal(el, '[data-dlg-h]'); return () => closeModal(el); }, []);
  return (
    <dialog ref={d} className="du-dlg" aria-modal="true" aria-labelledby="du-clear-h" data-du-clear-dlg onCancel={(e) => { e.preventDefault(); onCancel(); }} onKeyDown={trap}>
      <h2 id="du-clear-h" tabIndex={-1} data-dlg-h>{t(lang, keys[0])}</h2>
      <p>{t(lang, keys[1])}</p>
      <p className="du-dlg-actions">
        <button type="button" className="btn danger" onClick={onConfirm} data-du-clear-confirm>{t(lang, keys[2])}</button>
        <button type="button" className="btn" onClick={onCancel} data-du-clear-cancel>{t(lang, 'cancel')}</button>
      </p>
    </dialog>
  );
}
