// Kit v55.1 (QA v55 FIND-GS): the build-time SHA-256 (hex, of the UTF-8 bytes) of a text the share
// image may draw. Pages put it in data-h on the element that shows the text; the share sheet draws
// only when the element's text still has this hash (client/source-check.ts). Build time only.
import { createHash } from 'node:crypto';
export const textHash = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');
