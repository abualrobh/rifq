// Kit v55.1 (QA v55 FIND-GS): before a share image is planned, every element whose text it draws is
// checked against RIFQ's build-time data: the SHA-256 of the element's text must equal its data-h,
// written at build time from RIFQ's files (lib/text-hash.ts). A page translator or an extension that
// rewrites the text makes this fail, and nothing is drawn. Web Crypto only; nothing is sent.
const HEX = /^[0-9a-f]{64}$/;
export async function sha256Hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export async function verifySource(els: (Element | null | undefined)[]): Promise<boolean> {
  if (!els.length || !globalThis.crypto?.subtle) return false;
  for (const e of els) {
    const want = e?.getAttribute('data-h') ?? '';
    if (!e || !HEX.test(want)) return false;
    if ((await sha256Hex(e.textContent ?? '')) !== want) return false;
  }
  return true;
}
