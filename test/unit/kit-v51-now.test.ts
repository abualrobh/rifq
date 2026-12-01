// Kit v51.1 (D-462 A): for 10 minutes after each of the five prayers begins (never Sunrise) that
// prayer stays the highlighted item with prayerNow in place of the countdown; then the next item is as
// before (P-4: never Sunrise). Times are worked out at the place (D-366 A), also across the place's
// midnight. No Arabic characters in this file: words come from strings.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { currentPrayer, FIVE, NOW_MIN, placeDate, PRAYERS, type Calc, type PrayerName, type PrayerSettings } from '../../src/core/prayer.ts';
import { dayTimes, prayerDay } from '../../src/core/prayer-calc.ts';
import { STRINGS } from '../../src/core/strings.ts';

const RIYADH: PrayerSettings = { v: 1, p: { k: 'l', lat: 24.71, lon: 46.68, tz: 'Asia/Riyadh' }, m: 'UmmAlQura', h: false, r: true, f: 12 };
const NY: PrayerSettings = { v: 1, p: { k: 'l', lat: 40.71, lon: -74.01, tz: 'America/New_York' }, m: 'NorthAmerica', h: false, r: true, f: 12 };
const DAY = new Date('2026-12-01T09:00:00Z');
const MIN = 60000;
const at = (d: Date, ms: number) => new Date(d.getTime() + ms);

test('V51-U12 (D-462 A): each of the five is "now" from its time to +9:59, then the next prayer; Sunrise never', () => {
  for (const s of [RIYADH, NY]) {
    const today = dayTimes(s, placeDate(DAY, s.p.tz), 0);
    for (const k of FIVE) {
      const t0 = today.times[k]!;
      for (const ms of [0, 30000, 9 * MIN + 59000]) {
        const d = prayerDay(s, at(t0, ms), 0);
        assert.equal(d.next?.name, k, `${s.p.tz} ${k} +${ms}`);
        assert.equal(d.next?.now, true);
        assert.equal(d.next?.at.getTime(), t0.getTime());
      }
      const after = prayerDay(s, at(t0, NOW_MIN * MIN), 0);
      assert.notEqual(after.next?.now, true, `${s.p.tz} ${k} +10:00`);
      const want: PrayerName = k === 'isha' ? 'fajr' : FIVE[FIVE.indexOf(k) + 1];
      assert.equal(after.next?.name, want);
      assert.equal(after.next?.tomorrow, k === 'isha');
    }
    // Sunrise: never "now"; at and after it the next item is Dhuhr with its countdown.
    const sr = today.times.sunrise!;
    for (const ms of [-MIN, 0, 5 * MIN]) {
      const d = prayerDay(s, at(sr, ms), 0);
      assert.equal(d.next?.name, 'dhuhr');
      assert.notEqual(d.next?.now, true);
    }
    // One minute before a prayer: the countdown as before.
    assert.notEqual(prayerDay(s, at(today.times.asr!, -MIN), 0).next?.now, true);
  }
});

test('V51-U13 (D-462 A): Isha just before the place\'s midnight stays "now" into the next date, then tomorrow\'s Fajr', () => {
  // A made-up calc: Isha at 23:55 at the place (UTC+3), the other times fixed in the day.
  const hm = (date: { y: number; m: number; d: number }, h: number, m: number) => new Date(Date.UTC(date.y, date.m - 1, date.d, h - 3, m));
  const calc: Calc = (_a, _b, date) => ({ fajr: hm(date, 5, 0), sunrise: hm(date, 6, 20), dhuhr: hm(date, 11, 40), asr: hm(date, 14, 45), maghrib: hm(date, 17, 5), isha: hm(date, 23, 55) });
  const opts = { calc, hasHijri: false };
  const isha = new Date(Date.UTC(2026, 11, 1, 20, 55));
  const a = prayerDay(RIYADH, at(isha, 7 * MIN), 0, opts); // 00:02 on 2 December at the place
  assert.deepEqual(placeDate(at(isha, 7 * MIN), 'Asia/Riyadh'), { y: 2026, m: 12, d: 2 });
  assert.deepEqual(a.today.date, { y: 2026, m: 12, d: 1 });
  assert.equal(a.next?.name, 'isha');
  assert.equal(a.next?.now, true);
  assert.equal(a.next?.at.getTime(), isha.getTime());
  const b = prayerDay(RIYADH, at(isha, NOW_MIN * MIN), 0, opts); // 00:05 on 2 December
  assert.deepEqual(b.today.date, { y: 2026, m: 12, d: 2 });
  assert.equal(b.next?.name, 'fajr');
  assert.equal(b.next?.tomorrow, false);
  assert.notEqual(b.next?.now, true);
  // Before midnight: the normal path.
  const c = prayerDay(RIYADH, at(isha, 2 * MIN), 0, opts);
  assert.deepEqual(c.today.date, { y: 2026, m: 12, d: 1 });
  assert.equal(c.next?.now, true);
});

test('V51-U14 (D-462 A): currentPrayer skips Sunrise and unavailable times; the string and its use', () => {
  const t = (h: number) => new Date(Date.UTC(2026, 0, 1, h));
  const times = Object.fromEntries(PRAYERS.map((k, i) => [k, t(4 + i * 3)])) as Record<PrayerName, Date | null>;
  const day = { date: { y: 2026, m: 1, d: 1 }, times, ramadanIsha: false, anyInvalid: false };
  assert.equal(currentPrayer(day, at(t(7), MIN)), null); // sunrise
  assert.equal(currentPrayer(day, at(t(4), MIN))?.name, 'fajr');
  times.fajr = null;
  assert.equal(currentPrayer(day, at(t(4), MIN)), null);
  assert.equal(STRINGS.en.prayerNow, 'Now');
  assert.deepEqual([...STRINGS.ar.prayerNow].map((c) => c.codePointAt(0)), [0x627, 0x644, 0x622, 0x646]);
  const card = readFileSync(new URL('../../src/site/islands/PrayerCard.tsx', import.meta.url), 'utf8');
  const daily = readFileSync(new URL('../../src/site/islands/Daily.tsx', import.meta.url), 'utf8');
  assert.match(card, /t\(lang, 'prayerNow'\)/);
  assert.match(daily, /isNow \? 'prayerNow' : 'nextMarker'/);
  // No live region (D-368, AC33).
  assert.doesNotMatch(card + daily, /aria-live|role="status"|role="alert"/);
});
