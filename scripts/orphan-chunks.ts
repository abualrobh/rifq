// Kit v58.1 (D-706 A, security review SEC-05): every script in site/_astro/ must be reachable from a
// page: referenced by an HTML file (script src, modulepreload, an island's component-url or
// renderer-url), or imported (statically or dynamically) by a reachable script. Any other .js file
// is an orphan chunk (code shipped that no page can run, such as a development island in a release),
// and the build fails on it.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const REF = /(?:^|[\/"'`])_astro\/([\w.\-]+\.js)/g; // references in HTML and scripts (also the preload lists, "_astro/x.js")
const REL = /(?:from|import)\s*\(?\s*["'`]\.\/([\w.\-]+\.js)["'`]/g; // relative imports between chunks

function htmlFiles(d: string, out: string[] = []): string[] {
  for (const e of readdirSync(d, { withFileTypes: true })) {
    const p = join(d, e.name);
    if (e.isDirectory()) { if (e.name !== '_astro') htmlFiles(p, out); } else if (e.name.endsWith('.html')) out.push(p);
  }
  return out;
}

export function orphanChunks(site: string): { scripts: number; reached: number; orphans: string[] } {
  const dir = join(site, '_astro');
  if (!existsSync(dir)) return { scripts: 0, reached: 0, orphans: [] };
  const all = readdirSync(dir).filter((f) => f.endsWith('.js'));
  const seen = new Set<string>();
  const todo: string[] = [];
  const add = (f: string) => { if (all.includes(f) && !seen.has(f)) { seen.add(f); todo.push(f); } };
  for (const h of htmlFiles(site)) for (const m of readFileSync(h, 'utf8').matchAll(REF)) add(m[1]);
  // Other entry points outside the pages (a service worker or the Worker's own files) that name a chunk.
  for (const f of readdirSync(site)) if (f.endsWith('.js')) for (const m of readFileSync(join(site, f), 'utf8').matchAll(REF)) add(m[1]);
  while (todo.length) {
    const text = readFileSync(join(dir, todo.pop()!), 'utf8');
    for (const m of text.matchAll(REL)) add(m[1]);
    for (const m of text.matchAll(REF)) add(m[1]);
  }
  return { scripts: all.length, reached: seen.size, orphans: all.filter((f) => !seen.has(f)).map((f) => relative(site, join(dir, f))) };
}

if (import.meta.url === `file://${process.argv[1]}`) console.log(JSON.stringify(orphanChunks(process.argv[2])));
