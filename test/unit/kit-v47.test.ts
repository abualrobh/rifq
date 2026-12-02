// Kit v47: RQ-012 notes (D-357 to D-363, D-378) and RQ-013 prayer times (D-364 to D-377, D-379) in
// their shared pure functions, the D-397 build check of .css files, and the header change of D-376.
// No Arabic characters and no Quran text in this file. The only coordinates are the example point of
// the adhan 4.4.6 README (Raleigh, NC); calculations that need a polar day use a stand-in calculator
// (no coordinates are made up for places).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CalculationMethod, Coordinates, HighLatitudeRule, Madhab, PolarCircleResolution, PrayerTimes } from 'adhan';
import {
  deleteFrom, exportFile, exportName, importCounts, importInto, listOrder, minuteUtc, NOTE_MAX, NOTES_MAX, parseNotes, readFile, saveInto, serializeNotes, type Notes,
} from '../../src/core/notes.ts';
import {
  countdown, foldCity, METHODS, nearestCity, nextPrayer, parsePrayer, placeDate, round2, searchCities, timeText, zoneOffset,
  type Calc, type City, type PrayerSettings,
} from '../../src/core/prayer.ts';
import { dayTimes, fajrFor } from '../../src/core/prayer-calc.ts';
import { journeyToday } from '../../src/core/journey.ts';
import { STRINGS } from '../../src/core/strings.ts';
import { FEATURE_CSS_MARKERS, journeyCodeIn } from '../../scripts/build.ts';
import { assetHeaderMap } from '../../scripts/headers.ts';

const counts = [0, 7, 286, ...Array(112).fill(10)]; // surah 1: 7 ayat, 2: 286, others 10 (test table)
const now = new Date('2026-11-30T09:00:00Z');
const empty = (): Notes => ({ notes: [], hidden: [], x: null });

// ---------- RQ-012 ----------
test('V47-U01 (RQ-012 A5, AC6, AC7, AC8, D-357 B): save trims, counts code points, refuses empty and over 2,000, limit 500 for new notes only', () => {
  let r = saveInto(empty(), 2, 3, '  hello \n', now);
  assert.equal(r.kind, 'saved');
  if (r.kind !== 'saved') return;
  assert.deepEqual(r.v.notes, [{ s: 2, a: 3, text: 'hello', edited: '2026-11-30T09:00Z' }]);
  assert.equal(r.first, true);
  assert.equal(saveInto(empty(), 2, 3, ' \n\t ', now).kind, 'empty');
  assert.equal(saveInto(empty(), 2, 3, 'x'.repeat(NOTE_MAX), now).kind, 'saved');
  assert.equal(saveInto(empty(), 2, 3, 'x'.repeat(NOTE_MAX + 1), now).kind, 'too-long');
  // A5: code points, so a 2-unit emoji counts once.
  assert.equal(saveInto(empty(), 2, 3, '\u{1F600}'.repeat(NOTE_MAX), now).kind, 'saved');
  const full: Notes = { notes: Array.from({ length: NOTES_MAX }, (_, i) => ({ s: 2, a: i < 286 ? i + 1 : 1, text: 't', edited: '2026-11-01T00:00Z' })).map((n, i) => (i >= 286 ? { ...n, s: 3, a: (i - 286) % 10 + 1 } : n)), hidden: [], x: null };
  assert.equal(saveInto(full, 4, 1, 'new', now).kind, 'limit');
  assert.equal(saveInto(full, 2, 5, 'edit at the limit', now).kind, 'saved');
});

test('V47-U02 (RQ-012 AC45, AC46, AC19, P-12): reading rifq.notes: unreadable forms, single bad entries kept hidden and written back unchanged, bad references kept as notes', () => {
  for (const raw of ['{', '[]', '{"v":2,"n":[]}', '{"v":1}', '{"v":1,"n":{}}', '{"v":1,"n":[],"x":5}']) assert.equal(parseNotes(raw, now).kind, 'bad', raw);
  assert.deepEqual(parseNotes(null, now), { kind: 'ok', v: empty() });
  const raw = JSON.stringify({ v: 1, n: [[2, 1, 'ok', '2026-11-01T10:00Z'], [1, 99, 'bad ref', '2026-11-01T10:00Z'], [2, 2, '', '2026-11-01T10:00Z'], [2, 3, 'future', '2026-12-05T10:00Z'], [2, 4, 'ctrl\u0007', '2026-11-01T10:00Z'], 'junk', [2, 1, 'dup', '2026-11-02T10:00Z']], x: '2026-11-20' });
  const r = parseNotes(raw, now);
  assert.equal(r.kind, 'ok');
  if (r.kind !== 'ok') return;
  assert.deepEqual(r.v.notes.map((n) => `${n.s}:${n.a}`), ['1:99', '2:1']);
  assert.equal(r.v.hidden.length, 5);
  assert.equal(r.v.x, '2026-11-20');
  const again = JSON.parse(serializeNotes(r.v));
  assert.deepEqual(again.n.slice(2), [[2, 2, '', '2026-11-01T10:00Z'], [2, 3, 'future', '2026-12-05T10:00Z'], [2, 4, 'ctrl\u0007', '2026-11-01T10:00Z'], 'junk', [2, 1, 'dup', '2026-11-02T10:00Z']]);
  // AC46: hidden entries do not count towards the limit.
  const st = saveInto(r.v, 2, 9, 'x', now);
  assert.equal(st.kind, 'saved');
});

test('V47-U03 (RQ-012 AC49, R-4): delete removes the stored note only if it was not edited later in another tab', () => {
  const v: Notes = { notes: [{ s: 2, a: 1, text: 'other tab', edited: '2026-11-30T09:05Z' }], hidden: [], x: null };
  assert.equal(deleteFrom(v, 2, 1, '2026-11-30T09:00Z').notes.length, 1);
  assert.equal(deleteFrom(v, 2, 1, '2026-11-30T09:05Z').notes.length, 0);
  assert.equal(deleteFrom(v, 2, 1, null).notes.length, 0);
});

test('V47-U04 (RQ-012 AC18): list order newest edited first, ties in Quran order', () => {
  const l = listOrder([{ s: 3, a: 1, text: 'a', edited: '2026-11-01T00:00Z' }, { s: 2, a: 5, text: 'b', edited: '2026-11-02T00:00Z' }, { s: 2, a: 4, text: 'c', edited: '2026-11-01T00:00Z' }]);
  assert.deepEqual(l.map((n) => `${n.s}:${n.a}`), ['2:5', '2:4', '3:1']);
});

test('V47-U05 (RQ-012 AC25, AC27, AC37, D-359 A, P-9): export format exactly; bad references exported; round trip', () => {
  const v: Notes = { notes: [{ s: 2, a: 255, text: 'line\n"quoted"', edited: '2026-11-28T08:00Z' }, { s: 1, a: 99, text: 'bad ref', edited: '2026-11-27T08:00Z' }], hidden: ['junk'], x: null };
  const f = exportFile(v, now);
  assert.equal(f, '{"format":"rifq-notes","version":1,"exported":"2026-11-30T09:00Z","count":2,"notes":[{"s":1,"a":99,"text":"bad ref","edited":"2026-11-27T08:00Z"},{"s":2,"a":255,"text":"line\\n\\"quoted\\"","edited":"2026-11-28T08:00Z"}]}');
  assert.match(exportName(now), /^rifq-notes-2026-11-30\.json$/);
  const back = readFile(f, counts, now);
  assert.equal(back.kind, 'ok');
  if (back.kind !== 'ok') return;
  assert.equal(back.skipped, 1, 'the bad reference is invalid on import (AC32)');
  const r = importInto(empty(), back.valid);
  assert.deepEqual(r.v.notes, [{ s: 2, a: 255, text: 'line\n"quoted"', edited: '2026-11-28T08:00Z' }]);
});

test('V47-U06 (RQ-012 AC31 to AC34, D-361 A): file checks, duplicates, the five counts, merge without deleting, the limit in Quran order', () => {
  assert.equal(readFile('nope', counts, now).kind, 'not-notes');
  assert.equal(readFile('{"format":"x","version":1,"notes":[]}', counts, now).kind, 'not-notes');
  assert.equal(readFile('{"format":"rifq-notes","version":3,"notes":[]}', counts, now).kind, 'newer');
  assert.equal(readFile('{"format":"rifq-notes","version":1,"notes":{}}', counts, now).kind, 'not-notes');
  const file = JSON.stringify({ format: 'rifq-notes', version: 1, notes: [
    { s: 2, a: 1, text: 'new' , edited: '2026-11-10T00:00Z' }, { s: 2, a: 2, text: 'same', edited: '2026-11-10T00:00Z' },
    { s: 2, a: 3, text: 'file newer', edited: '2026-11-20T00:00Z' }, { s: 2, a: 4, text: 'file older', edited: '2026-11-01T00:00Z' },
    { s: 2, a: 4, text: 'dup older', edited: '2026-10-01T00:00Z' }, { s: 0, a: 1, text: 'x', edited: '2026-11-01T00:00Z' }, { s: 2, a: 5, text: '<script>x</script>', edited: '2026-11-01T00:00Z' }] });
  const dev: Notes = { notes: [{ s: 2, a: 2, text: 'same', edited: '2026-11-01T00:00Z' }, { s: 2, a: 3, text: 'device', edited: '2026-11-15T00:00Z' }, { s: 2, a: 4, text: 'device newer', edited: '2026-11-15T00:00Z' }, { s: 9, a: 9, text: 'not in file', edited: '2026-11-15T00:00Z' }], hidden: [], x: null };
  const r = readFile(file, counts, now);
  assert.equal(r.kind, 'ok');
  if (r.kind !== 'ok') return;
  assert.equal(r.skipped, 2);
  const c = importCounts(dev, r.valid, r.skipped);
  assert.deepEqual([c.add.length, c.same, c.replace.length, c.keep, c.skipped], [2, 1, 1, 1, 2]);
  const m = importInto(dev, r.valid);
  assert.equal(m.added, 2); assert.equal(m.replaced, 1); assert.equal(m.left, 0);
  assert.ok(m.v.notes.some((n) => n.s === 9 && n.a === 9), 'no device note deleted');
  assert.equal(m.v.notes.find((n) => n.a === 5)!.text, '<script>x</script>', 'AC35: stored as text');
  // AC34: over the limit, new notes in Quran order until 500.
  const many: Notes = { notes: Array.from({ length: NOTES_MAX - 1 }, (_, i) => ({ s: 3 + Math.floor(i / 10), a: (i % 10) + 1, text: 't', edited: '2026-11-01T00:00Z' })), hidden: [], x: null };
  const big = importInto(many, [{ s: 2, a: 2, text: 'b', edited: '2026-11-01T00:00Z' }, { s: 2, a: 1, text: 'a', edited: '2026-11-01T00:00Z' }].sort((x, y) => x.a - y.a));
  assert.equal(big.added, 1); assert.equal(big.left, 1);
  assert.ok(big.v.notes.some((n) => n.s === 2 && n.a === 1));
});

test('V47-U07 (RQ-012 AC28 note, AC47, AC48): 500 notes of 2,000 characters serialise and parse back (size recorded); time on this machine only', () => {
  const big: Notes = { notes: Array.from({ length: NOTES_MAX }, (_, i) => ({ s: 3 + Math.floor(i / 10), a: (i % 10) + 1, text: 'x'.repeat(NOTE_MAX), edited: minuteUtc(now) })), hidden: [], x: null };
  const t0 = performance.now();
  const s = serializeNotes(big);
  const f = exportFile(big, now);
  const back = parseNotes(s, now);
  const ms = performance.now() - t0;
  assert.equal(back.kind, 'ok');
  if (back.kind === 'ok') assert.equal(back.v.notes.length, NOTES_MAX);
  assert.ok(s.length > NOTES_MAX * NOTE_MAX);
  console.log(JSON.stringify({ storedChars: s.length, exportChars: f.length, ms: Math.round(ms) }));
});

// ---------- RQ-013 ----------
const README = { lat: 35.789751, lon: -78.691249 };
const set = (p: Partial<PrayerSettings> = {}): PrayerSettings => ({ v: 1, p: { k: 'l', lat: round2(README.lat), lon: round2(README.lon), tz: 'America/New_York' }, m: 'UmmAlQura', h: false, r: true, f: 12, ...p });

test('V47-U10 (RQ-013 AC61, D-375 A): reading rifq.prayer: checks every field; my location with more decimals is rounded and rewritten', () => {
  assert.deepEqual(parsePrayer(null), { kind: 'none' });
  for (const raw of ['x', '{"v":2}', JSON.stringify({ ...set(), m: 'Other' }), JSON.stringify({ ...set(), f: 13 }), JSON.stringify({ ...set(), p: { k: 'l', lat: 91, lon: 0, tz: 'UTC' } }), JSON.stringify({ ...set(), p: { k: 'l', lat: 1, lon: 1, tz: 'Not/AZone' } }), JSON.stringify({ ...set(), p: { k: 'c', id: 1, n: 'X', cc: 'xx', lat: 1, lon: 1, tz: 'UTC' } })]) assert.equal(parsePrayer(raw).kind, 'bad', raw);
  const r = parsePrayer(JSON.stringify({ ...set(), p: { k: 'l', lat: README.lat, lon: README.lon, tz: 'America/New_York' } }));
  assert.equal(r.kind, 'ok');
  if (r.kind === 'ok') { assert.equal(r.rewrite, true); assert.deepEqual([r.s.p.lat, r.s.p.lon], [35.79, -78.69]); }
  const ok = parsePrayer(JSON.stringify(set()));
  assert.ok(ok.kind === 'ok' && !ok.rewrite);
});

test('V47-U11 (RQ-013 AC13, AC18, AC19, AC21, D-369 A, D-372 A): the shared function equals adhan 4.4.6 called directly with the Parameters, for every method, both madhabs; Ramadan +30 on Isha only with Umm al-Qura', () => {
  assert.equal(METHODS.length, 12);
  assert.equal(METHODS[0], 'UmmAlQura');
  const date = { y: 2027, m: 3, d: 20 };
  for (const m of METHODS) for (const h of [false, true]) {
    const s = set({ m, h, r: false });
    const got = dayTimes(s, date, 0, { hasHijri: false });
    const c = new Coordinates(s.p.lat, s.p.lon);
    const p = CalculationMethod[m]();
    p.madhab = h ? Madhab.Hanafi : Madhab.Shafi;
    p.highLatitudeRule = HighLatitudeRule.recommended(c);
    p.polarCircleResolution = PolarCircleResolution.Unresolved;
    const want = new PrayerTimes(c, new Date(2027, 2, 20), p);
    for (const k of ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const) {
      assert.equal(timeText('en', got.times[k]!, 'America/New_York', 24), timeText('en', want[k], 'America/New_York', 24), `${m} ${h} ${k}`);
    }
  }
  // A date the browser calendar puts in Ramadan: found by Intl, not by hand.
  let ram: { y: number; m: number; d: number } | null = null;
  for (let k = 0; k < 400 && !ram; k++) { const d = new Date(Date.UTC(2027, 0, 1 + k, 12)); const mo = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { month: 'numeric', timeZone: 'UTC', numberingSystem: 'latn' }).format(d); if (mo === '9') ram = { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; }
  assert.ok(ram, 'Intl has the Umm al-Qura calendar here');
  const on = dayTimes(set(), ram!, 0, { hasHijri: true }), off = dayTimes(set({ r: false }), ram!, 0, { hasHijri: true }), mwl = dayTimes(set({ m: 'MuslimWorldLeague' }), ram!, 0, { hasHijri: true });
  assert.equal(on.ramadanIsha, true);
  assert.equal((on.times.isha!.getTime() - off.times.isha!.getTime()) / 60000, 30);
  assert.equal(on.times.fajr!.getTime(), off.times.fajr!.getTime(), 'Fajr never changed');
  assert.equal(mwl.ramadanIsha, false);
  // AC20: no Umm al-Qura calendar: no Ramadan date.
  assert.equal(dayTimes(set(), ram!, 0, { hasHijri: false }).ramadanIsha, false);
});

test('V47-U12 (RQ-013 AC40, AC41, D-371 A): an invalid or out-of-order time is null (never a made-up time); the next prayer skips it; Sunrise is never next', () => {
  const nan = new Date(NaN);
  const calc: Calc = () => ({ fajr: nan, sunrise: nan, dhuhr: new Date('2026-06-21T10:00:00Z'), asr: new Date('2026-06-21T14:00:00Z'), maghrib: nan, isha: new Date('2026-06-21T09:00:00Z') });
  const d = dayTimes(set(), { y: 2026, m: 6, d: 21 }, 0, { calc, hasHijri: false });
  assert.deepEqual(Object.fromEntries(Object.entries(d.times).map(([k, v]) => [k, v ? v.toISOString() : null])), { fajr: null, sunrise: null, dhuhr: '2026-06-21T10:00:00.000Z', asr: '2026-06-21T14:00:00.000Z', maghrib: null, isha: null });
  assert.equal(d.anyInvalid, true);
  const n = nextPrayer(d, d, new Date('2026-06-21T11:00:00Z'));
  assert.deepEqual(n && [n.name, n.tomorrow], ['asr', false]);
  assert.equal(nextPrayer(d, d, new Date('2026-06-21T15:00:00Z')), null, 'AC35: none valid later');
  const ok = dayTimes(set(), { y: 2027, m: 6, d: 21 }, 0, { hasHijri: false });
  const before = new Date(ok.times.fajr!.getTime() + 60000);
  assert.equal(nextPrayer(ok, ok, before)!.name, 'dhuhr', 'P-4: sunrise skipped');
});

test('V47-U13 (RQ-013 AC32, D-368 A, AC69, AC80): countdown in h:mm rounded up; 12-hour and 24-hour shown times with Latin digits', () => {
  assert.deepEqual(countdown(new Date('2026-01-01T01:12:30Z'), new Date('2026-01-01T00:00:00Z')), { h: 1, mm: 13 });
  assert.deepEqual(countdown(new Date('2026-01-01T00:00:01Z'), new Date('2026-01-01T00:00:00Z')), { h: 0, mm: 1 });
  const at = new Date('2026-11-30T19:05:00Z');
  assert.equal(timeText('en', at, 'Asia/Riyadh', 24), '22:05');
  assert.match(timeText('en', at, 'Asia/Riyadh', 12), /^10:05\sPM$/);
  assert.match(timeText('ar', at, 'Asia/Riyadh', 24), /^22:05$/);
  assert.ok(/^[0-9:\s\p{L}\u200f\u061c]+$/u.test(timeText('ar', at, 'Asia/Riyadh', 12)), 'Latin digits');
});

test('V47-U14 (RQ-013 AC23, AC25, D-366 A): place date and zone offset; DST change dates of 2027 shown in the place clock', () => {
  assert.deepEqual(placeDate(new Date('2026-11-30T22:30:00Z'), 'Asia/Riyadh'), { y: 2026, m: 12, d: 1 });
  assert.equal(zoneOffset('Asia/Riyadh', now), 180);
  assert.equal(zoneOffset('America/New_York', new Date('2027-03-13T12:00:00Z')), -300);
  assert.equal(zoneOffset('America/New_York', new Date('2027-03-15T12:00:00Z')), -240);
  // The README point on the 2027 US change Sundays: every shown time equals the instant in the zone.
  for (const date of [{ y: 2027, m: 3, d: 14 }, { y: 2027, m: 11, d: 7 }]) {
    const d = dayTimes(set({ r: false }), date, 0, { hasHijri: false });
    for (const k of ['dhuhr', 'asr', 'maghrib', 'isha'] as const) {
      const at = d.times[k]!;
      const off = zoneOffset('America/New_York', at);
      const wall = new Date(at.getTime() + off * 60000);
      assert.equal(timeText('en', at, 'America/New_York', 24), `${String(wall.getUTCHours()).padStart(2, '0')}:${String(wall.getUTCMinutes()).padStart(2, '0')}`, `${date.m}/${date.d} ${k}`);
    }
  }
});

test('V47-U15 (RQ-013 AC51 to AC54, D-331, P-15): the Fajr source: same zone gives Fajr; other zone, invalid Fajr or no place give null; the journey day starts at Fajr', () => {
  process.env.TZ = 'America/New_York';
  const s = set();
  const f = fajrFor(s, '2027-03-20');
  assert.ok(f instanceof Date);
  assert.equal(fajrFor(null, '2027-03-20'), null);
  assert.equal(fajrFor(set({ p: { ...s.p, tz: 'Asia/Riyadh' } as PrayerSettings['p'] }), '2027-03-20'), null, 'P-15');
  const nan: Calc = () => ({ fajr: new Date(NaN), sunrise: new Date(NaN), dhuhr: new Date(NaN), asr: new Date(NaN), maghrib: new Date(NaN), isha: new Date(NaN) });
  assert.equal(fajrFor(s, '2027-03-20', nan), null);
  // AC54 with a fake source at 04:30 local: 03:00 belongs to the day before, 05:00 to the same day.
  const fake = (day: string) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d, 4, 30); };
  assert.equal(journeyToday(new Date(2027, 2, 20, 3, 0), fake), '2027-03-19');
  assert.equal(journeyToday(new Date(2027, 2, 20, 5, 0), fake), '2027-03-20');
  assert.equal(journeyToday(new Date(2027, 2, 20, 3, 0), null), '2027-03-20');
  // The real source: before and after the real Fajr of that day.
  assert.equal(journeyToday(new Date(f!.getTime() - 60000), (d) => fajrFor(s, d)), '2027-03-19');
  assert.equal(journeyToday(new Date(f!.getTime() + 60000), (d) => fajrFor(s, d)), '2027-03-20');
});

test('V47-U16 (RQ-013 AC3 to AC5, AC9, P-3): city search folding, order and limit; nearest city within 50 km (with a stand-in list: the real list is not built yet)', () => {
  assert.equal(foldCity('Sao Paulo'), foldCity('São Páulo'));
  // Rows with an empty Arabic name and the README point only (no other coordinates).
  const list: City[] = Array.from({ length: 30 }, (_, i) => [i + 1, `Raleigh ${i}`, '', 'US', 'NC', README.lat, README.lon, 'America/New_York', 1000 - i]);
  list.push([99, 'North Raleigh', '', 'US', 'NC', README.lat, README.lon, 'America/New_York', 5000]);
  assert.deepEqual(searchCities(list, 'r'), [], 'two letters at least');
  const r = searchCities(list, 'ral');
  assert.equal(r.length, 20);
  assert.equal(r[0][0], 1, 'start of the name before start of a word');
  assert.ok(searchCities(list, 'RALEIGH').length > 0);
  assert.equal(nearestCity(list, round2(README.lat), round2(README.lon))![0], 1);
  assert.equal(nearestCity([], 1, 1), null);
});

test('V47-U17 (strings): every RQ-012 and RQ-013 key exists in both languages, plus D-393 notesHeadingPlain; ar and en key sets equal', () => {
  for (const k of ['noteAdd', 'notesHeading', 'notesHeadingPlain', 'notesSomeUnreadable', 'prayerFajr', 'hoursN_few', 'minutesN_two', 'retry', 'geonamesCredit', 'mNorthAmerica'] as const) { assert.ok(STRINGS.ar[k]); assert.ok(STRINGS.en[k]); }
  assert.deepEqual(Object.keys(STRINGS.ar), Object.keys(STRINGS.en));
  assert.equal(STRINGS.en.notesHeadingPlain, 'Reflections');
});

test('V47-U18 (D-397, QA v46 FIND-EA): the build check scans .css files for the journey, notes and prayer classes', () => {
  const d = mkdtempSync(join(tmpdir(), 'rifq-v47-'));
  mkdirSync(join(d, '_astro'));
  writeFileSync(join(d, '_astro', 'Layout.css'), '.home{} .ayah{}');
  assert.deepEqual(journeyCodeIn(d), { files: [], hits: [] });
  writeFileSync(join(d, '_astro', 'Layout.css'), '.jn-home{} .nts-list{} .pry-card{} :root.rifq-pr-s{}');
  const r = journeyCodeIn(d);
  assert.deepEqual(r.hits.sort(), ['_astro/Layout.css: .jn-', '_astro/Layout.css: .nts-', '_astro/Layout.css: .pry-', '_astro/Layout.css: rifq-pr-']);
  assert.ok(FEATURE_CSS_MARKERS.includes('.jn-'));
  writeFileSync(join(d, '_astro', 'prayer.X1.js'), 'export{}');
  assert.ok(journeyCodeIn(d).files.includes('_astro/prayer.X1.js'));
});

test('V47-U19 (RQ-013 AC12, D-376 A): Permissions-Policy: geolocation=(self) only when asked (builds with prayer times); every other entry unchanged', () => {
  assert.equal(assetHeaderMap('x')['Permissions-Policy'], 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  assert.equal(assetHeaderMap('x', true)['Permissions-Policy'], 'camera=(), microphone=(), geolocation=(self), payment=(), usb=()');
  const a = assetHeaderMap('x'), b = assetHeaderMap('x', true);
  for (const k of Object.keys(a)) if (k !== 'Permissions-Policy') assert.equal(a[k], b[k]);
});
