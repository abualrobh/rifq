// Writes the static assets _headers file. Inline scripts and styles are allowed by SHA-256 hash
// only, never by 'unsafe-inline'. The build fails if any HTML file has an inline style attribute,
// an inline event handler, or an inline script or style whose hash is not in the policy.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function htmlFiles(dir: string): string[] {
  const out: string[] = [];
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) out.push(...htmlFiles(p));
    else if (n.endsWith('.html')) out.push(p);
  }
  return out;
}

const b64 = (s: string) => createHash('sha256').update(s, 'utf8').digest('base64');

export function inlineHashes(html: string) {
  const scripts = new Set<string>(), styles = new Set<string>();
  for (const m of html.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/g)) {
    const attrs = m[1] ?? '';
    if (/\ssrc=/.test(attrs)) continue;
    if (/type="application\/(ld\+)?json"/.test(attrs)) continue;
    scripts.add(`'sha256-${b64(m[2])}'`);
  }
  for (const m of html.matchAll(/<style(\s[^>]*)?>([\s\S]*?)<\/style>/g)) styles.add(`'sha256-${b64(m[2])}'`);
  const problems: string[] = [];
  if (/<[a-z][^>]*\sstyle="/i.test(html)) problems.push('inline style attribute');
  if (/<[a-z][^>]*\son[a-z]+="/i.test(html)) problems.push('inline event handler attribute');
  return { scripts, styles, problems };
}

export function buildPolicy(scripts: Iterable<string>, styles: Iterable<string>) {
  return [
    "default-src 'none'",
    `script-src 'self' ${[...scripts].sort().join(' ')}`.trim(),
    `style-src 'self' ${[...styles].sort().join(' ')}`.trim(),
    // Kit v55 (D-505): the share sheet shows the image it made on the device from a blob: address
    // (no other site; nothing is fetched).
    "img-src 'self' blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "manifest-src 'self'",
    "form-action 'self'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
    "object-src 'none'",
  ].join('; ');
}

// RQ-006 AC39 (v1.3, D-126 1A, P-10): every page a reader can open (home, surah index, reader,
// Tafseer, privacy and 404, Arabic and English) gets media-src for the approved audio host only.
// With in-place navigation the policy in force is the one of the page the tab first loaded, so
// every page a reader can enter on must already allow the audio host. Development pages (/dev/...)
// keep the base policy without media-src. Worker-built pages and JSON answers carry the Worker's
// own policies (src/worker/app.ts) and are not affected by this file.
export const pagePolicy = (csp: string, audioOrigin: string) => `${csp}; media-src ${audioOrigin}`;
// Kept for older callers: the v1.1 name of the same value.
export const readerPolicy = pagePolicy;

// The /dev/ rule: "! Name" removes the header set by the /* rule, then the base policy is set.
export function devRule(csp: string): string {
  return `/dev/*\n  ! Content-Security-Policy\n  Content-Security-Policy: ${csp}\n`;
}

// Kit v54 (D-510 A): the one development page that may load audio from other hosts (the duas audio
// link check): media-src and connect-src (for its HEAD size check) list those hosts, on that path only.
export type DevMedia = { path: string; origins: string[] };
export const devMediaPolicy = (csp: string, m: DevMedia) => `${csp.replace("connect-src 'self'", `connect-src 'self' ${m.origins.join(' ')}`)}; media-src ${m.origins.join(' ')}`;
export function devMediaRule(csp: string, m: DevMedia): string {
  return `${m.path}*\n  ! Content-Security-Policy\n  Content-Security-Policy: ${devMediaPolicy(csp, m)}\n`;
}
export function writeHeaders(siteDir: string, opts: { audioOrigin?: string; geolocationSelf?: boolean; devMedia?: DevMedia } = {}) {
  const scripts = new Set<string>(), styles = new Set<string>();
  const problems: string[] = [];
  for (const f of htmlFiles(siteDir)) {
    const r = inlineHashes(readFileSync(f, 'utf8'));
    r.scripts.forEach((x) => scripts.add(x));
    r.styles.forEach((x) => styles.add(x));
    r.problems.forEach((p) => problems.push(`${f.slice(siteDir.length)}: ${p}`));
  }
  if (problems.length) throw new Error('CSP check failed:\n' + problems.slice(0, 20).join('\n'));
  const csp = buildPolicy(scripts, styles);
  // The page policy: with audio on, media-src for the approved host on every page (AC39 v1.3).
  const page = opts.audioOrigin ? pagePolicy(csp, opts.audioOrigin) : csp;
  const headers = assetHeaderMap(page, !!opts.geolocationSelf);
  let body = '/*\n' + Object.entries(headers).map(([k, v]) => `  ${k}: ${v}\n`).join('');
  if (opts.audioOrigin) body += devRule(csp);
  if (opts.devMedia) body += devMediaRule(csp, opts.devMedia);
  writeFileSync(join(siteDir, '_headers'), body);
  // basePolicy: the policy without media-src, which the Worker gives /dev/ pages (gate on).
  return { csp: page, basePolicy: csp, headers, scripts: scripts.size, styles: styles.size };
}

// The headers every static asset gets. Written to _headers, and also passed to the Worker, which
// sets them itself when it serves assets first (the platform does not apply _headers then).
// Kit v47 (RQ-013 AC12, D-376 A): with prayer times in the build, geolocation=(self) lets the prayer
// settings page ask for the location after the reader's tap ("use my location"); every other entry
// is unchanged. Security Agent review pending (not reviewed).
export const PERMISSIONS = (geoSelf: boolean) => `camera=(), microphone=(), geolocation=${geoSelf ? '(self)' : '()'}, payment=(), usb=()`;
export function assetHeaderMap(csp: string, geoSelf = false): Record<string, string> {
  return {
    'Content-Security-Policy': csp,
    'Strict-Transport-Security': 'max-age=31536000',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Permissions-Policy': PERMISSIONS(geoSelf),
    'X-Robots-Tag': 'noindex, nofollow',
  };
}
