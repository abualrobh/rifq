// Kit v53 (D-477 A), widened in kit v54 (QA v53 FIND-FY): what counts as a decision ID shown to readers:
// "D", a hyphen of any kind (hyphen-minus, hyphen, non-breaking hyphen, figure dash, en dash, minus),
// and 3 or 4 digits, Latin or Arabic-Indic, not part of a longer word or number.
export const DECISION_ID = /(?<![A-Za-z0-9])D[\u002D\u2010\u2011\u2012\u2013\u2212][0-9\u0660-\u0669\u06F0-\u06F9]{3,4}(?![0-9\u0660-\u0669\u06F0-\u06F9])/;
export const DECISION_ID_G = new RegExp(DECISION_ID.source, 'g');
// D-487 A: the source record's notes are shown without decision IDs (the record itself is unchanged):
// a part in brackets that names one goes, then any ID left in the running text.
export function withoutDecisionIds(text: string): string {
  return text
    .replace(new RegExp(`\\s*\\([^()]*${DECISION_ID.source}[^()]*\\)`, 'g'), '')
    .replace(new RegExp(`${DECISION_ID.source}\\s?`, 'g'), '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
