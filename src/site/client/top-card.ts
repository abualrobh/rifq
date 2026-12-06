// Kit v57 (D-589): the Settings switch of Home's top card. The value is the one the dua of the day
// switch used (D-449 A), so readers keep their choice; it now turns the ayah of the hour on and off.
// The switch (AC57, D-449 A, D-589): one value `dod` in rifq.settings, stored only when off;
// missing or unreadable means on. The other writers of rifq.settings keep it (Settings.tsx dodField).
const SETTINGS = 'rifq.settings';
const rawSettings = (): Record<string, unknown> => { try { const v = JSON.parse(localStorage.getItem(SETTINGS) ?? '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
export function readDod(): boolean { return rawSettings().dod !== false; }
export function writeDod(on: boolean): boolean {
  try {
    const v = { ...rawSettings() };
    if (on) delete v.dod; else v.dod = false;
    localStorage.setItem(SETTINGS, JSON.stringify(v));
    return (JSON.parse(localStorage.getItem(SETTINGS) ?? '{}').dod !== false) === on;
  } catch { return false; }
}
