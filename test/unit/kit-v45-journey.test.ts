// Kit v45, unit level: RQ-011 v1.1 My journey (D-343 A) pure functions (src/core/journey.ts and
// src/core/journey-dates.ts). Made-up tables only: 114 "surahs" of 54 or 55 positions (6,236 in
// all), 604 pages of 10 or 11 positions, 30 juz of equal size. No Quran text, no names, no data file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PAGES, addDays, bitsFor, checkTables, countRead, dailyAmount, dayOfPlan, has, journeyToday, makeTables, mergeForWrite, newJourney,
  packBits, pagesWeek, parseJourney, parseWhole, pickOption, planStatus, pluralOf, portionFor, progress, readIn, savePlan,
  serializeJourney, setPlace, startNew, target, unpackBits, type Journey,
} from '../../src/core/journey.ts';
import { dateParts, dateText, gregorianText, hijriAvailable, hijriText, readDateSettings } from '../../src/core/journey-dates.ts';

const N = 6236;
const counts = [0, ...Array.from({ length: 114 }, (_, i) => (i < N - 114 * 54 ? 55 : 54))];
const sa = (pos: number): [number, number] => { let s = 1; while (pos >= counts[s]) { pos -= counts[s]; s++; } return [s, pos + 1]; };
const starts = [0, ...Array.from({ length: PAGES }, (_, i) => { const [s, a] = sa(Math.floor((i * N) / PAGES)); return s * 1000 + a; })];
const juzStarts = Array.from({ length: 30 }, (_, k) => { const [s, a] = sa(Math.floor((k * N) / 30)); return { juz: k + 1, s, a }; });
const tb = makeTables(counts, starts, juzStarts);
const DAY = '2026-12-05';
const readPages = (j: Journey, from: number, to: number) => { const pos: number[] = []; for (let p = from; p <= to; p++) for (let i = tb.first[p]; i <= tb.last[p]; i++) pos.push(i); return countRead(j, tb, pos, DAY); };

test('V45-J01 (AC90, AC91): tables: 6,236 positions in Quran order, pages 1 to 604 contiguous, juz 1 to 30; the build check finds a wrong page', () => {
  assert.equal(tb.n, N);
  assert.equal(tb.first[1], 0); assert.equal(tb.last[PAGES], N - 1);
  for (let p = 2; p <= PAGES; p++) assert.equal(tb.first[p], tb.last[p - 1] + 1);
  const list = Array.from({ length: N }, (_, i) => ({ sora: tb.surahOf[i], aya_no: tb.ayahOf[i], page: tb.pageOf[i], jozz: tb.juzOf[i] }));
  assert.deepEqual(checkTables(tb, list), []);
  const bad = list.map((x, i) => (i === 77 ? { ...x, page: x.page + 1 } : x));
  assert.equal(checkTables(tb, bad).length, 1);
  assert.deepEqual(new Set(tb.juzOf), new Set(Array.from({ length: 30 }, (_, i) => i + 1)));
});

test('V45-J02 (Definitions, worked example): T, q, status for N = 30, B = 0', () => {
  const p = { n: 30, s: '2026-12-01', b: 0 };
  assert.deepEqual([target(p, 1), target(p, 4), target(p, 5), target(p, 7)], [20, 81, 101, 141]);
  assert.equal(dailyAmount(p, 5), 20);
  assert.equal(dayOfPlan(p, DAY), 5);
  assert.deepEqual(planStatus(p, 83, 5), { kind: 'on' });
  assert.deepEqual(planStatus(p, 141, 5), { kind: 'ahead', k: 2 });
  assert.deepEqual(planStatus(p, 60, 5), { kind: 'any' });
});

test('V45-J03 (Test notes calculation table): N in {1, 7, 30, 365} x B in {0, 100, 603}: T(0) = B, T(N) = 604, T rises, q >= 1, q(d > N) = q(N), never more than 604', () => {
  for (const n of [1, 7, 30, 365]) for (const b of [0, 100, 603]) {
    const p = { n, b, s: '2026-01-01' };
    assert.equal(target(p, 0), b); assert.equal(target(p, n), PAGES); assert.equal(target(p, n + 5), PAGES);
    let sum = 0;
    for (let d = 1; d <= n; d++) { assert.ok(target(p, d) >= target(p, d - 1)); assert.ok(dailyAmount(p, d) >= 1); sum += target(p, d) - target(p, d - 1); }
    assert.equal(sum, PAGES - b);
    assert.equal(dailyAmount(p, n + 3), dailyAmount(p, n));
    // halves rounded up: (604 - b) * k / n exactly .5 rounds up
    for (let k = 1; k <= n; k++) { const x = ((PAGES - b) * k) / n; assert.equal(target(p, k), b + (x - Math.floor(x) >= 0.5 ? Math.ceil(x) : Math.floor(x))); }
  }
});

test('V45-J04 (AC17, AC18): R, C and the target ayah with a skipped part and pages read ahead', () => {
  const j = newJourney(N, DAY);
  readPages(j, 1, 39);
  readPages(j, 41, 84);
  countRead(j, tb, [tb.first[40] + 1, tb.first[40] + 2], DAY); // part of page 40, not its first ayah
  readPages(j, 293, 304);
  const pr = progress(tb, j.a);
  assert.equal(pr.r, 39 + 44 + 12);
  assert.equal(pr.c, 40);
  assert.equal(pr.target, tb.first[40]);
});

test('V45-J05 (AC29, AC30, D-321 B): today\'s portion is one day\'s amount from C, fixed for the date, never grows', () => {
  const j = newJourney(N, '2026-12-01');
  readPages(j, 1, 83);
  j.p = { n: 30, s: '2026-12-01', b: 0 };
  const a = portionFor(j, tb, DAY);
  assert.deepEqual(a.portion, { d: DAY, f: 84, l: 103 });
  j.t = a.portion;
  readPages(j, 84, 120);
  assert.equal(portionFor(j, tb, DAY).changed, false, 'same date: the stored portion stays');
  // behind: day 20 with R = 83: still q(20) pages from C, no catch-up
  const k = newJourney(N, '2026-12-01'); readPages(k, 1, 83); k.p = { n: 30, s: '2026-12-01', b: 0 };
  const b = portionFor(k, tb, '2026-12-20').portion!;
  assert.equal(b.l - b.f + 1, dailyAmount(k.p, 20));
  assert.deepEqual(planStatus(k.p, 83, 20), { kind: 'any' });
});

test('V45-J06 (AC113, D-335, AC47): W counts pages completed by reading; re-read pages and set-by-hand pages do not add; old and future days dropped', () => {
  const j = newJourney(N, DAY);
  readPages(j, 1, 3);
  assert.equal(pagesWeek(j.w, DAY), 3);
  readPages(j, 1, 3);
  assert.equal(pagesWeek(j.w, DAY), 3, 're-read: unchanged');
  setPlace(j, tb, 50, DAY);
  assert.equal(pagesWeek(j.w, DAY), 3, 'set place: unchanged');
  j.w = [['2026-11-20', 9], ['2026-11-29', 2], [DAY, 3], ['2026-12-09', 4]];
  assert.equal(pagesWeek(j.w, DAY), 5);
});

test('V45-J07 (AC38, AC43, AC112): finishing by reading or by setting page 604: date, count + 1 once, plan removed, option 1 to 3 chosen once', () => {
  const j = newJourney(N, DAY);
  j.p = { n: 30, s: DAY, b: 0 };
  setPlace(j, tb, 603, DAY);
  const r = readPages(j, 604, 604);
  assert.equal(r.finished, true);
  assert.deepEqual([j.f, j.k, j.p, j.t, j.sh], [DAY, 1, null, null, false]);
  assert.ok(j.c! >= 1 && j.c! <= 3);
  const c = j.c;
  assert.equal(readPages(j, 604, 604).finished, false);
  assert.equal(j.k, 1); assert.equal(j.c, c);
  const w = pagesWeek(j.w, DAY);
  startNew(j, tb, '2026-12-06');
  assert.deepEqual([j.f, j.k, j.c, progress(tb, j.a).r, j.ks], [null, 1, null, 0, '2026-12-06']);
  assert.equal(pagesWeek(j.w, '2026-12-06'), w, 'W keeps the last 7 days (AC46)');
  const k = newJourney(N, DAY);
  assert.equal(setPlace(k, tb, 604, DAY).finished, true);
  assert.equal(k.k, 1);
});

test('V45-J08 (AC112): the random option: each third of the source gives 1, 2, 3; 3,000 completions give each 900 to 1,100 times', () => {
  assert.deepEqual([0, 0.2, 0.34, 0.5, 0.67, 0.99].map((x) => pickOption(() => x)), [1, 1, 2, 2, 3, 3]);
  let seed = 7;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const n = [0, 0, 0, 0];
  for (let i = 0; i < 3000; i++) { const j = newJourney(N, DAY); setPlace(j, tb, 604, DAY, rnd); n[j.c!]++; }
  for (const k of [1, 2, 3]) assert.ok(n[k] >= 900 && n[k] <= 1100, `option ${k}: ${n[k]}`);
});

test('V45-J09 (AC68, AC69): parse refuses every unreadable form; the largest value is under 4 KB; serialize and parse round-trip', () => {
  const j = newJourney(N, DAY);
  setPlace(j, tb, 604, DAY);
  j.p = { n: 365, s: DAY, b: 100 }; j.t = { d: DAY, f: 100, l: 110 };
  j.w = Array.from({ length: 7 }, (_, i) => [addDays(DAY, -i), 600] as [string, number]);
  const raw = serializeJourney(j);
  assert.ok(raw.length <= 4096, `size ${raw.length}`);
  const back = parseJourney(raw, N);
  assert.equal(back.kind, 'ok');
  if (back.kind === 'ok') { assert.deepEqual(back.j.a, j.a); assert.deepEqual(back.j.w, j.w); assert.deepEqual(back.j.p, j.p); }
  assert.equal(parseJourney(null, N).kind, 'none');
  const o = JSON.parse(raw);
  for (const bad of ['not json', '[]', JSON.stringify({ ...o, v: 2 }), JSON.stringify({ ...o, a: o.a.slice(4) }), JSON.stringify({ ...o, ks: '2026-02-30' }),
    JSON.stringify({ ...o, p: { n: 0, s: DAY, b: 0 } }), JSON.stringify({ ...o, t: { d: DAY, f: 9, l: 3 } }), JSON.stringify({ ...o, w: [[DAY, 605]] }), JSON.stringify({ ...o, k: -1 })]) {
    assert.equal(parseJourney(bad, N).kind, 'bad', bad.slice(0, 40));
  }
  // AC112: a bad option is shown as option 1 and does not make the rest unreadable.
  const opt = parseJourney(JSON.stringify({ ...o, c: 7 }), N);
  assert.equal(opt.kind, 'ok'); if (opt.kind === 'ok') assert.equal(opt.j.c, null);
  const bits = bitsFor(N); bits[5] = 0b10100101;
  assert.deepEqual(unpackBits(packBits(bits), bits.length), bits);
});

test('V45-J10 (AC70, AC65): a counting write joins counted ayat, keeps the larger daily count, and stops when the stored value is off, missing or of another khatma', () => {
  const a = newJourney(N, DAY), b = newJourney(N, DAY);
  readPages(a, 1, 2); readPages(b, 3, 5);
  a.w = [[DAY, 2]]; b.w = [[DAY, 3]];
  const m = mergeForWrite({ kind: 'ok', j: a }, b, tb, DAY);
  assert.equal(m.stop, false);
  assert.equal(progress(tb, m.write!.a).r, 5);
  assert.deepEqual(m.write!.w, [[DAY, 3]]);
  assert.equal(mergeForWrite({ kind: 'none' }, b, tb, DAY).stop, true);
  assert.equal(mergeForWrite({ kind: 'ok', j: { ...a, on: false } }, b, tb, DAY).stop, true);
  assert.equal(mergeForWrite({ kind: 'ok', j: { ...a, ks: '2026-12-01' } }, b, tb, DAY).stop, true);
  assert.equal(mergeForWrite({ kind: 'bad' }, b, tb, DAY).stop, true);
});

test('V45-J11 (AC107 to AC111, D-331): the one "today" function: midnight without a Fajr source; with a fake Fajr at 04:30: 03:00 is the previous date, 05:00 the same date; no Fajr: midnight', () => {
  const at = (h: number, m = 0) => new Date(2026, 11, 5, h, m);
  assert.equal(journeyToday(at(0, 5)), '2026-12-05');
  assert.equal(journeyToday(at(23, 59)), '2026-12-05');
  const fajr = (d: string) => { const [y, mo, x] = d.split('-').map(Number); return new Date(y, mo - 1, x, 4, 30); };
  assert.equal(journeyToday(at(3), fajr), '2026-12-04');
  assert.equal(journeyToday(at(5), fajr), '2026-12-05');
  assert.equal(journeyToday(at(4, 30), fajr), '2026-12-05');
  assert.equal(journeyToday(at(3), () => null), '2026-12-05', 'AC107: no Fajr for the date');
  assert.equal(journeyToday(at(3), () => { throw new Error('x'); }), '2026-12-05');
  // AC51: clock moved back before the plan start: d = 1
  assert.equal(dayOfPlan({ n: 30, s: '2026-12-10', b: 0 }, DAY), 1);
});

test('V45-J12 (AC21 to AC26, AC42): plan save keeps progress as B; new khatma resets; input in three digit forms', () => {
  const j = newJourney(N, DAY);
  readPages(j, 1, 10);
  savePlan(j, tb, 30, DAY);
  assert.deepEqual(j.p, { n: 30, s: DAY, b: 10 });
  assert.equal(j.t!.f, 11);
  startNew(j, tb, DAY); savePlan(j, tb, 7, DAY);
  assert.deepEqual(j.p, { n: 7, s: DAY, b: 0 });
  assert.deepEqual(['30', String.fromCodePoint(0x0663, 0x0660), String.fromCodePoint(0x06f3, 0x06f0), ' 7 ', 'x', '1.5', ''].map(parseWhole), [30, 30, 30, 7, null, null, null]);
  setPlace(j, tb, 0, DAY);
  assert.equal(progress(tb, j.a).r, 0);
  assert.equal(readIn(tb, j.a).surahs, 0);
  setPlace(j, tb, 2, DAY);
  assert.ok(has(j.a, tb.last[2]) && !has(j.a, tb.first[3]));
});

test('V45-J13 (P-13, AC83): plural categories from Intl.PluralRules; Arabic zero is "other"', () => {
  assert.deepEqual([1, 2, 3, 11, 100].map((n) => pluralOf('ar', n)), ['one', 'two', 'few', 'many', 'other']);
  assert.deepEqual([1, 2, 5].map((n) => pluralOf('en', n)), ['one', 'other', 'other']);
  assert.equal(pluralOf('ar', 0), 'other');
});

test('V45-J14 (AC100 to AC106): dates: each calendar choice and adjustment equals the Intl output; Gregorian year only outside the current year; no Hijri calendar: Gregorian', () => {
  const dates = ['2026-01-15', '2026-02-18', '2026-03-20', '2026-05-01', '2026-07-04', '2026-11-21', '2027-01-01', '2027-02-08', '2027-03-10', '2027-06-30', '2027-09-09', '2027-12-31'];
  for (const lang of ['ar', 'en'] as const) for (const d of dates) for (const adj of [-1, 0, 1] as const) {
    const [y, m, x] = d.split('-').map(Number);
    const h = new Intl.DateTimeFormat(lang, { calendar: 'islamic-umalqura', numberingSystem: 'latn', timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(Date.UTC(y, m - 1, x + adj, 12)));
    assert.equal(hijriText(lang, d, adj), h);
    assert.equal(dateParts(lang, d, 'h', adj, 2026, true)[0], h);
    assert.equal(dateParts(lang, d, 'b', adj, 2026, true)[0], h);
    assert.equal(dateText(lang, d, 'g', adj, 2026, false), gregorianText(lang, d, 2026));
    assert.equal(dateParts(lang, d, 'b', adj, 2026, false).length, 1, 'AC105');
  }
  assert.ok(!/\d{4}/.test(gregorianText('en', '2026-11-21', 2026)));
  assert.ok(/2027/.test(gregorianText('en', '2027-01-01', 2026)));
  assert.ok(![...hijriText('ar', '2026-11-21', 0)].some((c) => c.codePointAt(0)! >= 0x0660 && c.codePointAt(0)! <= 0x0669), 'Latin digits');
  assert.equal(typeof hijriAvailable(), 'boolean');
  assert.deepEqual(readDateSettings({}), { cal: 'b', adj: 0 });
  assert.deepEqual(readDateSettings({ cal: 'g', hadj: -1 }), { cal: 'g', adj: -1 });
  assert.deepEqual(readDateSettings({ cal: 'x', hadj: 3 }), { cal: 'b', adj: 0 });
});
