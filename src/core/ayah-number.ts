// RQ-008 D-186 B, P-23 (kit v39): the stored ayah number, isolated for display only.
// The approved file ends each aya_text with a no-break space (U+00A0) followed by the ayah number
// (D-068). splitAyahNumber returns the text up to and including that last no-break space (head) and
// everything after it (no), so the reader can wrap the number in one element for the end-of-ayah
// ornament; head + no is the stored text exactly (AC99). Anything else returns null: that ayah is
// shown as stored with no ornament (AC107), and the build lists its reference.
// Kit v44 (D-285 A): the official King Fahd Complex file (Hafs v3.0) writes the ending as U+00A0,
// then its own end-of-ayah mark U+06DD, then the digits, exactly as in its Word document. That form
// is kept as written: `no` is then U+06DD + digits, in one element, so the Quran font draws the
// official mark around the digits (U+06DD and its digits must stay in one text run to be drawn
// together), and `mark` is true. The development copy's form (U+00A0 + digits, no U+06DD) still
// gives `mark` false. Nothing is converted and no character is added or removed in either form.
// Digits: any Unicode decimal digit; nothing is converted.
const TAIL = /^\u06dd?\p{Nd}{1,4}$/u;
// Kit v55 (D-512, D-513): the basmala line shown above a surah (not an ayah): 1:1 of the approved file
// without its end-of-ayah sign and number, that is, the head before the number (with the no-break
// space that ends it), byte for byte. Never shown for surah 1 (where it is ayah 1:1) or 9.
export const BASMALA_NOT = [1, 9];
export function basmalaHead(ayah11: string): string { const x = splitAyahNumber(ayah11); return x ? x.head : ayah11; }
export const hasBasmala = (s: number) => !BASMALA_NOT.includes(s);
export function splitAyahNumber(text: string): { head: string; no: string; mark: boolean } | null {
  const i = text.lastIndexOf('\u00a0');
  if (i < 0) return null;
  const no = text.slice(i + 1);
  if (!TAIL.test(no)) return null;
  return { head: text.slice(0, i + 1), no, mark: no.charCodeAt(0) === 0x06dd };
}

// The exact markup the reader page uses around the number (P-23). The build byte check (scripts/
// check-bytes.ts) accepts a reader ayah only when its delivered bytes are the stored bytes with the
// opening tag inserted right after the last no-break space and the closing tag at the end.
// AYAH_NO_OPEN: digits only (development copy): the CSS draws the D-186 B star behind the digits.
// AYAH_MARK_OPEN (kit v44): U+06DD + digits (official file): the font draws the file's own mark and
// the CSS draws no star (a star behind the font's mark would cover it and shrink the digits).
export const AYAH_NO_OPEN = '<span class="ayah-no">';
export const AYAH_MARK_OPEN = '<span class="ayah-no ayah-mark">';
export const AYAH_NO_CLOSE = '</span>';
export const ayahNoOpen = (mark: boolean) => (mark ? AYAH_MARK_OPEN : AYAH_NO_OPEN);
