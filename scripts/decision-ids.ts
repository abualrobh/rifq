// Kit v53 (D-477 A): no decision IDs (D-nnn) in what readers see. Two checks:
// 1. every interface string except the development-only ones (the test site's banners and the
//    development note of the Tafseer page, which never reach a release) has no D-nnn;
// 2. the rendered text of every built page outside /dev/ has no D-nnn once the development-only
//    strings are taken out (they show only in development builds).
// Development pages (/dev/...) are excluded: they are the team's own pages behind the gate. The
// source record's edition note on Settings is record data and is excluded too (listed for D-476).
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { STRINGS } from '../src/core/strings.ts';
import { renderedText } from './letters-scan.ts';

export const DECISION_ID = /\bD-\d{3}\b/;
export const DEV_ONLY_KEYS = ['devBanner', 'devBannerOfficial', 'tafseerDevNote'] as const;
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
      // The approved source record's own edition note (Settings, Sources) is record data, not an
      // interface string: it is left out here (D-476 puts it behind the technical details).
      const html = readFileSync(f, 'utf8').replace(/<dd data-source-edition[^>]*>[\s\S]*?<\/dd>/g, ' ');
      let text = decode(renderedText(html)).replace(/\s+/g, ' ');
      for (const s of dev) text = text.split(s.replace(/\s+/g, ' ')).join(' ');
      const m = text.match(new RegExp(DECISION_ID.source, 'g'));
      if (m) hits.push(`${rel}: ${[...new Set(m)].join(' ')}`);
    }
  };
  walk(siteDir);
  return { files, hits };
}
