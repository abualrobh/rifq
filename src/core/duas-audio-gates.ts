// Kit v56 (RQ-014 v1.3 R10, D-566 A, AC136): the release gates for duas audio. A release build turns
// --duas-audio on only when every gate below is recorded by its decision ID; otherwise audio stays
// off and the build log names each missing gate. Decision IDs only (no text).
export type AudioGate = { id: string; what: string; met: string | null };
export const AUDIO_GATES: AudioGate[] = [
  { id: 'duas-released', what: 'the duas themselves are released (approved data, D-533)', met: null },
  { id: 'fingerprints', what: "hisn-audio.json and audio-overrides.json equal Hamzeh's approving fingerprints", met: null },
  { id: 'privacy', what: 'D-099 for pvDuasAudioL, pvDuasAudio and pvDuasAudioOffline', met: 'D-599' },
  { id: 'strings', what: 'B-09 for the duas audio strings', met: 'D-582' },
  { id: 'security', what: 'the D-408 Security review covers the host, blob:, connect-src and the service worker', met: null },
  { id: 'terms', what: 'the D-430 terms check, needed only if the service worker caches pages with Quran text (chapters 1 and 28)', met: 'n/a: chapters 1 and 28 are not cached (switch off)' },
  { id: 'listen-review', what: 'listen review waived (D-556 C)', met: 'D-556 C' },
  { id: 'd511', what: 'the D-511 item (dropped)', met: 'D-511 dropped' },
];
// The gates that depend on the build's own inputs are checked by the build (duas released, the
// fingerprints); the others by their recorded decision here.
export function missingGates(o: { duasReleased: boolean; fingerprintsMatch: boolean; gates?: AudioGate[] }): string[] {
  const out: string[] = [];
  for (const g of o.gates ?? AUDIO_GATES) {
    if (g.id === 'duas-released') { if (!o.duasReleased) out.push(g.id); continue; }
    if (g.id === 'fingerprints') { if (!o.fingerprintsMatch) out.push(g.id); continue; }
    if (!g.met) out.push(g.id);
  }
  return out;
}
