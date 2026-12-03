// Kit v55: the six prayer-time line icons (D-415 B, D-420 C) as path data, so the Home widget (SVG)
// and the share image (canvas, SP-6) draw the same shapes. 24 by 24, stroke 1.75, round caps and
// joins. Circles are written as two arcs; dash is the stroke dash pattern of that path, if any.
import type { PrayerName } from './prayer.ts';

export type IconPath = { d: string; dash?: string };
const circle = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
export const PRAYER_ICONS: Record<PrayerName, IconPath[]> = {
  fajr: [{ d: 'M2.5 17h19' }, { d: 'M8 17a4 3 0 0 1 8 0' }, { d: 'M4.5 17a7.5 6 0 0 1 15 0', dash: '1.6 2.4' }, { d: 'M7 20.5h10' }],
  sunrise: [{ d: 'M2.5 17h19' }, { d: 'M7.5 17a4.5 4.5 0 0 1 9 0' }, { d: 'M12 8.5v1.5M5.6 11.1l1.1 1.1M18.4 11.1l-1.1 1.1' }, { d: 'M12 2.5v3.5M10 4.3l2-1.8 2 1.8' }, { d: 'M7 20.5h10' }],
  dhuhr: [{ d: circle(12, 9, 3.5) }, { d: 'M12 2v1.6M12 14.4V16M5 9h1.6M17.4 9H19M7.05 4.05l1.1 1.1M15.85 12.85l1.1 1.1M7.05 13.95l1.1-1.1M15.85 5.15l1.1-1.1' }, { d: 'M3.5 20.5h17' }],
  asr: [{ d: circle(16.5, 11.5, 3) }, { d: 'M16.5 5.6v1.4M11.1 7.7l1 1M21.9 7.7l-1 1M10 12.5h1.4' }, { d: 'M2.5 17h19' }, { d: 'M7 20.5h10' }],
  maghrib: [{ d: 'M2.5 17h19' }, { d: 'M7.5 17a4.5 4.5 0 0 1 9 0' }, { d: 'M12 3v4.5M10 5.7l2 1.8 2-1.8' }, { d: 'M7 20.5h10' }],
  isha: [{ d: 'M10.38 5.02A8 8 0 1 0 18.58 15.56A6.8 6.8 0 0 1 10.38 5.02Z' }, { d: 'M19 2.6l.8 1.7 1.7.8-1.7.8-.8 1.7-.8-1.7-1.7-.8 1.7-.8z' }],
};
