// Kit v53 (D-477 A): no decision IDs (D-nnn) in what readers see. Two checks:
// 1. every interface string except the development-only one (the development note of the Tafseer
//    page, which never reaches a release) has no D-nnn;
// 2. the rendered text of every built page outside /dev/ has no D-nnn once the development-only
//    strings are taken out (they show only in development builds).
// Development pages (/dev/...) are excluded: they are the team's own pages behind the gate. Kit v54:
// the source record's edition note is no longer excluded (D-487 A shows it without IDs).
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { STRINGS } from '../src/core/strings.ts';
import { renderedText } from './letters-scan.ts';

import { DECISION_ID, DECISION_ID_G } from '../src/core/decision-ids.ts';
export { DECISION_ID };
export const DEV_ONLY_KEYS = ['tafseerDevNote'] as const; // kit v54 (D-491 A): the banner strings are gone
const decode = (s: string) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

export function stringsWithIds(table: Record<string, Record<string, string>> = STRINGS as unknown as Record<string, Record<string, string>>): string[] {
  const out: string[] = [];
  for (const [lang, t] of Object.entries(table)) for (const [k, v] of Object.entries(t)) if (!(DEV_ONLY_KEYS as readonly string[]).includes(k) && typeof v === 'string' && DECISION_ID.test(v)) out.push(`${lang}.${k}`);
  return out;
}
export function pagesWithIds(siteDir: string): { files: number; hits: string[] } {
  const dev = Object.values(STRINGS as unknown as Record<string, Record<string, string>>).flatMap((t) => DEV_ONLY_KEYS.map((k) => t[k]).filter((x): x is string => typeof x === 'string'));
  let files = 0;
  const hits: string[] = [];
  const walk = (d: string) => {
    for (const n of readdirSync(d, { withFileTypes: true })) {
      const f = join(d, n.name);
      const rel = relative(siteDir, f).split(sep).join('/');
      if (n.isDirectory()) { if (rel !== 'dev') walk(f); continue; }
      if (!n.name.endsWith('.html')) continue;
      files++;
      // Kit v54 (D-487 A): the source record's edition note is shown without IDs, so it is checked too.
      // QA v53 FIND-FY: the text readers can be told by assistive technology is checked as well: the
      // aria-label, title, placeholder and alt attributes.
      const html = readFileSync(f, 'utf8');
      const attrs = [...html.matchAll(/\s(?:aria-label|title|placeholder|alt)="([^"]*)"/g)].map((m) => m[1]).join(' ');
      let text = decode(`${renderedText(html)} ${attrs}`).replace(/\s+/g, ' ');
      for (const s of dev) text = text.split(s.replace(/\s+/g, ' ')).join(' ');
      const m = text.match(DECISION_ID_G);
      if (m) hits.push(`${rel}: ${[...new Set(m)].join(' ')}`);
    }
  };
  walk(siteDir);
  return { files, hits };
}
