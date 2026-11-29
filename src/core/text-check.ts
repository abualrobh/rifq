// Kit v44 (D-285 A, D-294 B): the comparison behind the development page /dev/text-check/, for
// Hamzeh's D-285 check of the official King Fahd Complex text (Hafs v3.0) against the D-045
// development file. Pure logic, no Quran text here (code points are numbers or escapes).
// For each ayah, both texts are compared without their D-068 endings (the official file ends with
// U+00A0 U+06DD digits, the development file with U+00A0 digits):
//  - identical: the same code points;
//  - tanween: the same once the official open tanween U+08F0, U+08F1, U+08F2 are read as the
//    development file's U+0657, U+065E, U+0656 (an encoding difference only);
//  - other: anything else. For these, the code points whose counts differ (after that mapping) are
//    listed with their Unicode names, and a kind is given from them.
// The page shows both texts exactly as stored in the two files; this module only classifies.
export type Ayah = { sora: number; aya_no: number; aya_text: string; page?: number };
export type CpDiff = { cp: number; name: string; official: number; development: number };
export type OtherRow = { i: number; ref: string; kind: string; diffs: CpDiff[]; tanweenDiffs: number };
export type TextCheck = { ayat: number; identical: number; tanween: number; other: OtherRow[]; pages: number; pageDiffs: number; endingsOfficial: number; endingsDevelopment: number };

const ENDING = /\u00a0\u06dd?[\u0660-\u0669]+$/u;
export const TANWEEN_MAP: Record<number, number> = { 0x08f0: 0x0657, 0x08f1: 0x065e, 0x08f2: 0x0656 };
// Names of the code points this comparison is known to meet (Unicode character names).
export const CP_NAMES: Record<number, string> = {
  0x0020: 'SPACE', 0x00a0: 'NO-BREAK SPACE', 0x0626: 'ARABIC LETTER YEH WITH HAMZA ABOVE', 0x0640: 'ARABIC TATWEEL',
  0x064a: 'ARABIC LETTER YEH', 0x0654: 'ARABIC HAMZA ABOVE', 0x0656: 'ARABIC SUBSCRIPT ALEF', 0x0657: 'ARABIC INVERTED DAMMA',
  0x065c: 'ARABIC VOWEL SIGN DOT BELOW', 0x065e: 'ARABIC FATHA WITH TWO DOTS', 0x06dc: 'ARABIC SMALL HIGH SEEN',
  0x06dd: 'ARABIC END OF AYAH', 0x06e3: 'ARABIC SMALL LOW SEEN', 0x06ea: 'ARABIC EMPTY CENTRE LOW STOP',
  0x08f0: 'ARABIC OPEN FATHATAN', 0x08f1: 'ARABIC OPEN DAMMATAN', 0x08f2: 'ARABIC OPEN KASRATAN',
};
export const cpLabel = (cp: number) => `U+${cp.toString(16).toUpperCase().padStart(4, '0')}${CP_NAMES[cp] ? ' ' + CP_NAMES[cp] : ''}`;

const body = (t: string) => t.replace(ENDING, '');
const mapTanween = (s: string) => { let o = ''; for (const c of s) { const m = TANWEEN_MAP[c.codePointAt(0)!]; o += m ? String.fromCodePoint(m) : c; } return o; };
const count = (s: string) => { const m = new Map<number, number>(); for (const c of s) { const k = c.codePointAt(0)!; m.set(k, (m.get(k) ?? 0) + 1); } return m; };

export function kindOf(diffs: CpDiff[]): string {
  const only = (cp: number, sign: 1 | -1) => diffs.length === 1 && diffs[0].cp === cp && Math.sign(diffs[0].official - diffs[0].development) === sign;
  if (only(0x0640, -1)) return 'extra tatweel in the development file';
  if (only(0x0020, 1)) return 'extra space in the official file';
  return 'different code points';
}

export function compareTexts(official: Ayah[], development: Ayah[]): TextCheck {
  if (official.length !== development.length) throw new Error('the two files have different numbers of ayat');
  let identical = 0, tanween = 0, pageDiffs = 0, eo = 0, ed = 0;
  const other: OtherRow[] = [];
  official.forEach((o, i) => {
    const d = development[i];
    if (o.sora !== d.sora || o.aya_no !== d.aya_no) throw new Error(`order differs at index ${i}`);
    if (/\u00a0\u06dd[\u0660-\u0669]+$/u.test(o.aya_text)) eo++;
    if (/\u00a0[\u0660-\u0669]+$/u.test(d.aya_text)) ed++;
    if (o.page !== d.page) pageDiffs++;
    const bo = body(o.aya_text), bd = body(d.aya_text);
    if (bo === bd) { identical++; return; }
    const mo = mapTanween(bo);
    if (mo === bd) { tanween++; return; }
    const co = count(mo), cd = count(bd);
    const diffs: CpDiff[] = [...new Set([...co.keys(), ...cd.keys()])].filter((k) => (co.get(k) ?? 0) !== (cd.get(k) ?? 0)).sort((a, b) => a - b)
      .map((cp) => ({ cp, name: cpLabel(cp), official: co.get(cp) ?? 0, development: cd.get(cp) ?? 0 }));
    let tanweenDiffs = 0;
    for (const c of bo) if (TANWEEN_MAP[c.codePointAt(0)!]) tanweenDiffs++;
    other.push({ i, ref: `${o.sora}:${o.aya_no}`, kind: kindOf(diffs), diffs, tanweenDiffs });
  });
  const pages = new Set(official.map((o) => o.page)).size;
  return { ayat: official.length, identical, tanween, other, pages, pageDiffs, endingsOfficial: eo, endingsDevelopment: ed };
}
