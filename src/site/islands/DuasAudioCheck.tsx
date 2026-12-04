// Kit v54 (D-510 A, D-125 C): the audio link check on /dev/duas-audio-check/ (development page).
// Each link is tried only after a tap ("Test all" or a row's Test), at most LIMIT at a time: a media
// element loads its metadata (loadedmetadata, or the media error code, or a timeout), first the link
// as given, then the same path over https; the duration comes from the element. A HEAD request asks
// for the type and size; the browser lets the page read them only when the host allows it (CORS),
// otherwise "not readable". Results stay in this page only; Export gives ids, URLs and results (no
// text), as a download and in a text box. Developer text in English (not in B-09).
import { useMemo, useRef, useState } from 'react';
import { buildExport, duplicates, fileKey, linkKey, noFileName, parseAudioUrl, summary, type AudioLink, type LinkResult, type PlayResult } from '../../core/duas-audio.ts';

const LIMIT = 3;
const TIMEOUT_MS = 15000;
type Props = { links: AudioLink[]; data: string; commit: string };

function tryPlay(url: string): Promise<{ r: PlayResult; duration: number | null }> {
  return new Promise((done) => {
    const a = new Audio();
    let over = false;
    const end = (r: PlayResult, d: number | null = null) => { if (over) return; over = true; clearTimeout(t); a.removeAttribute('src'); a.load(); done({ r, duration: d }); };
    const t = setTimeout(() => end('timeout'), TIMEOUT_MS);
    a.preload = 'metadata';
    a.addEventListener('loadedmetadata', () => end('ok', Number.isFinite(a.duration) ? Math.round(a.duration * 10) / 10 : null));
    a.addEventListener('error', () => end((`error-${a.error?.code ?? 2}`) as PlayResult));
    try { a.src = url; a.load(); } catch { end('blocked'); }
  });
}
async function head(url: string): Promise<{ type: string; size: number | 'not readable' } | null> {
  try {
    const r = await fetch(url, { method: 'HEAD', mode: 'cors', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' });
    const type = r.headers.get('content-type');
    const len = r.headers.get('content-length');
    return { type: type ?? 'not readable', size: len !== null && /^\d+$/.test(len) ? Number(len) : 'not readable' };
  } catch { return null; }
}

export default function DuasAudioCheck({ links, data, commit }: Props) {
  const [results, setResults] = useState<Record<string, LinkResult | undefined>>({});
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const [out, setOut] = useState('');
  const [only, setOnly] = useState<'all' | 'chapter' | 'item'>('all');
  const queue = useRef<AudioLink[]>([]);
  const running = useRef(0);
  const dupOf = useMemo(() => { const m = new Map<string, string>(); for (const g of duplicates(links)) for (const l of g.slice(1)) m.set(linkKey(l), linkKey(g[0])); return m; }, [links]);
  const s = summary(links, results);

  const pump = () => {
    while (running.current < LIMIT && queue.current.length) {
      const l = queue.current.shift()!;
      const k = linkKey(l);
      running.current++;
      setBusy((b) => new Set(b).add(k));
      void (async () => {
        const p = parseAudioUrl(l.url);
        const first = p ? await tryPlay(l.url) : { r: 'blocked' as PlayResult, duration: null };
        const sec = p && p.scheme === 'http' ? await tryPlay(p.https) : { r: first.r, duration: first.duration };
        const h = p ? (await head(p.https)) ?? (p.scheme === 'http' ? await head(l.url) : null) : null;
        const res: LinkResult = { play: first.r, https: sec.r, duration: first.duration ?? sec.duration, type: h?.type ?? 'not readable', size: h?.size ?? 'not readable', at: new Date().toISOString() };
        setResults((x) => ({ ...x, [k]: res }));
        setBusy((b) => { const n = new Set(b); n.delete(k); return n; });
        running.current--;
        pump();
      })();
    }
  };
  const test = (ls: AudioLink[]) => { const q = new Set(queue.current.map(linkKey)); for (const l of ls) if (!q.has(linkKey(l)) && !busy.has(linkKey(l))) queue.current.push(l); pump(); };
  const doExport = async () => {
    const d = buildExport(links, results, { commit, data, created: new Date().toISOString(), userAgent: navigator.userAgent });
    const text = JSON.stringify(d, null, 1) + '\n';
    setOut(text);
    try {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      a.download = `rifq-duas-audio-check-${d.created.slice(0, 10)}.json`;
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch { /* the text box below still has it */ }
    try { await navigator.clipboard.writeText(text); } catch { /* select and copy by hand */ }
  };
  const shown = links.filter((l) => only === 'all' || l.kind === only);
  // Kit v55.3 (D-529 A): a link with no file name has no play button and is not in Test all.
  const playable = shown.filter((l) => !noFileName(l.url));
  const cell = (r: PlayResult | undefined) => (r ? <span data-r={r}>{r === 'ok' ? 'OK' : r}</span> : '');

  return (
    <section className="du-rv-bar" aria-labelledby="da-h" data-da>
      <h2 id="da-h">Summary</h2>
      <p data-da-summary>
        Links <strong data-da-n="links">{s.links}</strong> · tested <strong data-da-n="tried">{s.tried}</strong> · play OK <strong data-da-n="playOk">{s.playOk}</strong> · failed <strong data-da-n="failed">{s.failed}</strong> · https OK <strong data-da-n="httpsOk">{s.httpsOk}</strong> · duplicates <strong data-da-n="duplicates">{s.duplicates}</strong> (in {s.duplicateGroups} groups) · running {busy.size + queue.current.length}
      </p>
      <div className="du-rv-row">
        <button type="button" className="btn primary" onClick={() => test(playable)} data-da-all>Test all ({playable.length})</button>
        <button type="button" className="btn" onClick={doExport} data-da-export>Export results</button>
        <label className="du-rv-note">Show <select value={only} onChange={(e) => setOnly(e.target.value as typeof only)} data-da-only><option value="all">all</option><option value="chapter">chapters (AUDIO_URL)</option><option value="item">items (AUDIO)</option></select></label>
      </div>
      {out && <textarea className="du-rv-out" readOnly value={out} aria-label="Audio check export" rows={6} data-da-out />}
      <table className="da-table" data-da-table>
        <thead><tr><th scope="col">Link</th><th scope="col">Scheme</th><th scope="col">Host and path</th><th scope="col">Plays</th><th scope="col">https</th><th scope="col">Duration (s)</th><th scope="col">Type, size</th><th scope="col">Duplicate of</th><th scope="col">Test</th></tr></thead>
        <tbody>
          {shown.map((l) => {
            const k = linkKey(l), p = parseAudioUrl(l.url), r = results[k];
            return (
              <tr key={k} data-da-row={k} data-da-file={fileKey(l.url)}>
                <th scope="row">{l.kind === 'chapter' ? `chapter ${l.id}` : `item ${l.id}`}</th>
                <td data-da-scheme>{p?.scheme ?? 'not a URL'}</td>
                <td className="da-url" dir="ltr"><bdi>{p ? `${p.host}${p.path}` : l.url}</bdi></td>
                <td data-da-play>{busy.has(k) ? '…' : cell(r?.play)}</td>
                <td data-da-https>{busy.has(k) ? '…' : cell(r?.https)}</td>
                <td data-da-duration>{r?.duration ?? ''}</td>
                <td data-da-type>{r ? `${r.type}, ${r.size}` : ''}</td>
                <td data-da-dup>{dupOf.get(k) ?? ''}</td>
                <td>{noFileName(l.url)
                  ? <span data-da-no-file>no file name</span>
                  : <button type="button" className="btn" onClick={() => test([l])} disabled={busy.has(k)} data-da-test>Test</button>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
