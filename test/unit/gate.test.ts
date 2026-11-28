// RQ-001 AC7 source gate: TP1-18, TP1-19, TP1-20. Records are made up and hold no Quran text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { D045_SHA256, gate, KFGQPC_HAFS_30 } from '../../src/core/source-gate.ts';

const SHA = 'a'.repeat(64);
// Kit v44 (D-285 A, D-048): a record that can be released names the official package (made-up file
// names; the package hashes are the published values, the zip hash is passed as the file's).
const PKG = { publisher: KFGQPC_HAFS_30.publisher, version: '3.0', zip: 'pkg.zip', zipSha256: KFGQPC_HAFS_30.zipSha256, docxSha256: KFGQPC_HAFS_30.docxSha256, ttfSha256: KFGQPC_HAFS_30.ttfSha256 };
const rec = (status: string, sha = SHA) => ({ name: 'Test source', edition: 'v0', file: 'x.json', sha256: sha, status, package: PKG, fields: { fromOfficial: ['aya_text', 'page'] } });
const ZIP = KFGQPC_HAFS_30.zipSha256;

test('TP1-18: approved record with matching hash passes in release mode', () => {
  assert.deepEqual(gate('release', rec('approved'), SHA, ZIP), { ok: true, reasons: [] });
});

test('kit v44 (D-285 A, D-048): release needs the official King Fahd Complex package, checked by hash', () => {
  const { package: _p, ...noPkg } = rec('approved');
  assert.match(gate('release', noPkg, SHA, undefined).reasons.join(' '), /no official King Fahd Complex package/);
  assert.match(gate('release', rec('approved'), SHA, null).reasons.join(' '), /zip file missing/);
  assert.match(gate('release', rec('approved'), SHA, 'c'.repeat(64)).reasons.join(' '), /zip file SHA-256 is not the published value/);
  for (const [k, v] of [['version', '2.2'], ['zipSha256', 'd'.repeat(64)], ['docxSha256', 'e'.repeat(64)], ['ttfSha256', 'f'.repeat(64)], ['publisher', 'Someone else']] as const) {
    const r = { ...rec('approved'), package: { ...PKG, [k]: v } };
    assert.equal(gate('release', r, SHA, ZIP).ok, false, k);
  }
  assert.equal(gate('release', { ...rec('approved'), fields: { fromOfficial: ['aya_text'] } }, SHA, ZIP).ok, false, 'page must come from the package too');
  // The official record awaiting Hamzeh's D-285 check: development passes, release does not.
  const waiting = rec("OFFICIAL TEXT, awaiting Hamzeh's D-285 check of 38 ayat; development builds only until approved");
  assert.deepEqual(gate('development', waiting, SHA, ZIP), { ok: true, reasons: [] });
  assert.deepEqual(gate('release', waiting, SHA, ZIP).reasons, [`source status is "${waiting.status}", not "approved"`]);
  // A development record that names a package must have the right zip too.
  assert.equal(gate('development', waiting, SHA, 'c'.repeat(64)).ok, false);
});

test('TP1-19: Candidate, Not selected, Selected, wrong case and missing records fail in release mode', () => {
  for (const s of ['Candidate', 'Not selected', 'Selected', 'Selected under D-011', 'Approved', 'approved ', '']) {
    assert.equal(gate('release', rec(s), SHA, ZIP).ok, false, JSON.stringify(s));
  }
  assert.equal(gate('release', null, SHA).ok, false);
  assert.equal(gate('release', { name: 'x', edition: 'y', file: 'z', sha256: SHA }, SHA).ok, false);
});

test('TP1-20: the D-045 file fails release even if its record were marked approved', () => {
  assert.equal(gate('release', rec('UNVERIFIED, development only (D-045)', D045_SHA256), D045_SHA256, ZIP).ok, false);
  const r = gate('release', rec('approved', D045_SHA256), D045_SHA256, ZIP);
  assert.equal(r.ok, false);
  assert.match(r.reasons.join(' '), /D-045/);
});

test('hash mismatch or missing file fails in both modes; development allows unverified records', () => {
  assert.equal(gate('release', rec('approved'), 'b'.repeat(64), ZIP).ok, false);
  assert.equal(gate('development', rec('UNVERIFIED'), 'b'.repeat(64)).ok, false);
  assert.equal(gate('development', rec('UNVERIFIED'), null).ok, false);
  assert.equal(gate('development', rec('UNVERIFIED'), SHA, ZIP).ok, true);
  // A development record naming no package (the D-045 record) still passes in development.
  const { package: _p, ...noPkg } = rec('UNVERIFIED');
  assert.equal(gate('development', noPkg, SHA).ok, true);
  assert.equal(gate('staging' as any, rec('approved'), SHA).ok, false);
});
