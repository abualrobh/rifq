// RQ-014 P-11 (kit v51): the hub filter's matching-only form of a chapter title: presentation forms
// (U+FB50 to U+FDFF and U+FE70 to U+FEFF, except the ornate parentheses) mapped to their base letters
// by their compatibility mapping, marks and tatweel removed. Never shown, never applied to item text.
// Character classes are built from code point numbers (only strings.ts may hold Arabic characters).
const cp = (n: number) => String.fromCodePoint(n);
const ORN_C = cp(0xfd3e), ORN_O = cp(0xfd3f), TATWEEL = cp(0x640);
const PRES = new RegExp(`[${[[0xfb50, 0xfdff], [0xfe70, 0xfeff]].map(([a, b]) => `\\u{${a.toString(16)}}-\\u{${b.toString(16)}}`).join('')}]`, 'u');
export function titleMatchForm(s: string): string {
  return [...s].map((ch) => (PRES.test(ch) && ch !== ORN_C && ch !== ORN_O ? ch.normalize('NFKC') : ch)).join('').replace(/\p{Mn}/gu, '').split(TATWEEL).join('');
}
