// Kit v57 (D-589, AH15): the Settings switch for Home's ayah of the hour. It keeps the value the dua
// of the day switch used (rifq.settings dod, D-449 A), so a reader who turned the top card off keeps
// it off. Only in builds with the ayah of the hour.
import { useEffect, useState } from 'react';
import { t, type Lang } from '../../core/strings.ts';
import { readDod, writeDod } from '../client/top-card.ts';

declare const __RIFQ_AH_N__: number | undefined;
const AH = typeof __RIFQ_AH_N__ !== 'undefined' && __RIFQ_AH_N__ > 0;

export function AyahHourSwitch({ lang }: { lang: Lang }) {
  const [on, setOn] = useState(true);
  const [msg, setMsg] = useState('');
  useEffect(() => { setOn(readDod()); }, []);
  if (!AH) return null;
  const flip = () => {
    const v = !on;
    setOn(v);
    if (!writeDod(v)) setMsg(t(lang, 'settingsNotRemembered'));
    // Home reads it before paint (the early script); the root mark follows here too.
    try { if (v) document.documentElement.setAttribute('data-ah', ''); else document.documentElement.removeAttribute('data-ah'); } catch { /* none */ }
  };
  return (
    <section className="set-sec" data-set-ayah-hour>
      <button type="button" role="switch" className="switch" aria-checked={on} onClick={flip} data-ah-switch>
        <span className="switch-label">{t(lang, 'settingAyahHour')}</span>
        <span className="switch-track" aria-hidden="true"><span className="switch-thumb" /></span>
      </button>
      <p className="msg" role="status" aria-live="polite" data-ah-switch-status>{msg}</p>
    </section>
  );
}
