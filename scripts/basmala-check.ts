// Kit v55 (D-512, D-513): the build check of the basmala line. Every reader page of a surah but 1
// and 9 has exactly one, before its list of ayat, and pages 1 and 9 have none; in page mode, every
// surah title but 1 and 9 is followed by one, and no other place has one. Each equals the head of 1:1
// of the approved file (without its sign and number), byte for byte. Counts and ids only in the log.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { basmalaHead, hasBasmala } from '../src/core/ayah-number.ts';
import type { Ayah } from '../src/core/source-adapter.ts';

const decode = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#x27;/g, "'").replace(/&amp;/g, '&');
const BAS = /<p[^>]*\bdata-basmala\b[^>]*>([\s\S]*?)<\/p>/g;
export function checkBasmalaBuilt(site: string, list: Ayah[], pagesOn: boolean) {
  const head = Buffer.from(basmalaHead(list.find((a) => a.sora === 1 && a.aya_no === 1)?.aya_text ?? ''), 'utf8');
  const surahs = [...new Set(list.map((a) => a.sora))];
  let reader = 0, mushaf = 0;
  const bad: string[] = [];
  const same = (t: string) => Buffer.from(decode(t), 'utf8').equals(head);
  for (const lang of ['ar', 'en'] as const) {
    const base = lang === 'en' ? join(site, 'en') : site;
    for (const s of surahs) {
      const f = join(base, String(s), 'index.html');
      if (!existsSync(f)) { bad.push(`${lang}:${s}:missing`); continue; }
      const html = readFileSync(f, 'utf8');
      const m = [...html.matchAll(BAS)];
      if (m.length !== (hasBasmala(s) ? 1 : 0)) { bad.push(`${lang}:${s}:count ${m.length}`); continue; }
      if (!m.length) continue;
      if (!same(m[0][1])) bad.push(`${lang}:${s}:text`);
      else if (m[0].index! > html.indexOf('<ol class="ayat"')) bad.push(`${lang}:${s}:after the ayat`);
      else reader++;
    }
    if (!pagesOn) continue;
    for (let p = 1; p <= 604; p++) {
      const f = join(base, 'page', String(p), 'index.html');
      if (!existsSync(f)) continue;
      const html = readFileSync(f, 'utf8');
      const all = [...html.matchAll(BAS)].length;
      let here = 0;
      for (const t of html.matchAll(/<h2[^>]*\bdata-mp-title="(\d+)"[^>]*>[\s\S]*?<\/h2>(\s*<p[^>]*\bdata-basmala\b[^>]*>([\s\S]*?)<\/p>)?/g)) {
        const s = Number(t[1]);
        if (!!t[2] !== hasBasmala(s)) { bad.push(`${lang}:page ${p}:surah ${s}:${t[2] ? 'unexpected' : 'missing'}`); continue; }
        if (t[2]) { here++; if (same(t[3])) mushaf++; else bad.push(`${lang}:page ${p}:surah ${s}:text`); }
      }
      if (all !== here) bad.push(`${lang}:page ${p}:stray ${all - here}`);
    }
  }
  const want = surahs.filter(hasBasmala).length * 2;
  return { ok: !bad.length && reader === want && (!pagesOn || mushaf === want), reader, mushaf, expected: want, bad: bad.slice(0, 20) };
}
