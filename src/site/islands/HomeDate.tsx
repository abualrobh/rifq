// RQ-013 AC37 (kit v47, P-9): the Home header's weekday and today's date (the device's local date) in
// the reader's D-330 choice, isolated in bdi, not a heading. Drawn into the header's slot
// (Layout.astro, Home only) by a portal; the same with or without prayer times set up.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Lang } from '../../core/strings.ts';
import { localDate } from '../../core/journey.ts';
import { weekdayText, ymdOf } from '../../core/prayer.ts';
import { DateShown } from './JourneyParts.tsx';
import { useMinute } from './PrayerView.tsx';

export default function HomeDate({ lang }: { lang: Lang }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const now = useMinute();
  useEffect(() => { setSlot(document.querySelector<HTMLElement>('[data-home-date]')); }, []);
  if (!slot) return null;
  const day = localDate(now);
  return createPortal(<span className="pry-hdate-in" data-home-date-in={day}><bdi>{weekdayText(lang, ymdOf(day))}</bdi>{' '}<DateShown lang={lang} d={day} /></span>, slot);
}
