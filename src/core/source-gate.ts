// Source gate (RQ-001 AC7, architecture section 3 step 4). Pure logic; scripts/gate.ts runs it.
// Release mode stops unless the source record says exactly "approved" and the file's SHA-256
// matches the record. The D-045 development file can never pass in release mode.
// Kit v44 (D-285 A, D-294 B, completes the D-048 source check): a release build also needs the
// official King Fahd Complex package: the record must name it (publisher, version 3.0, the zip,
// Word document and font SHA-256 below, and aya_text and page taken from it), and the zip file next
// to the record must have the published SHA-256. Page mode and the /dev/ pages stay development
// only (scripts/build.ts, src/site/lib/data.ts); this gate does not change that.
export type Mode = 'release' | 'development';
export type PackageRecord = {
  publisher: string;
  version: string;
  zip: string;
  zipSha256: string;
  docxSha256: string;
  ttfSha256?: string;
};
export type SourceRecord = {
  name: string;
  edition: string;
  file: string;
  sha256: string;
  status: string;
  decision?: string;
  recorded?: string;
  package?: PackageRecord;
  fields?: { fromOfficial?: string[]; fromDevelopmentFile?: string[] };
  developmentFile?: { file: string; sha256: string };
};

export const D045_SHA256 = '5d8bb91726e482839d0057633cb1973031e4d706fa9604eea5e08892f20ba140';
// hafs-3.0.zip as published at qurancomplex.gov.sa/fonts/hafs (verified 2026-11-28), and the two
// files inside it.
export const KFGQPC_HAFS_30 = {
  publisher: 'King Fahd Glorious Quran Printing Complex',
  version: '3.0',
  zipSha256: 'db6329e457b912e012160ec1eaa5cf15bd2116f47ea0f466a6c8951ea5f95c29',
  docxSha256: '6e54d8811c82d586fadc1558fede6170954508ec2456db52fe545646d6515676',
  ttfSha256: 'c9dd7e71a454565b13d89e5e6f2663a918acb0a20a23eea31eccb32a3aeec47a',
} as const;

// Problems with the record's official package entry. `zipSha256` is the SHA-256 of the zip file the
// record names (null: missing). Used in release mode, and in any mode when a record names a package.
export function checkPackage(r: SourceRecord | undefined, zipSha256: string | null | undefined): string[] {
  const p = r?.package;
  if (!p || typeof p !== 'object') return ['the record names no official King Fahd Complex package (D-048)'];
  const out: string[] = [];
  if (p.publisher !== KFGQPC_HAFS_30.publisher) out.push('package publisher is not the King Fahd Complex');
  if (p.version !== KFGQPC_HAFS_30.version) out.push(`package version is "${String(p.version)}", not "${KFGQPC_HAFS_30.version}"`);
  if (p.zipSha256 !== KFGQPC_HAFS_30.zipSha256) out.push('package zip SHA-256 in the record is not the published value');
  if (p.docxSha256 !== KFGQPC_HAFS_30.docxSha256) out.push('package Word document SHA-256 in the record is not the recorded value');
  if (p.ttfSha256 !== undefined && p.ttfSha256 !== KFGQPC_HAFS_30.ttfSha256) out.push('package font SHA-256 in the record is not the recorded value');
  if (zipSha256 === null || zipSha256 === undefined) out.push('package zip file missing');
  else if (zipSha256 !== KFGQPC_HAFS_30.zipSha256) out.push('package zip file SHA-256 is not the published value');
  const from = r?.fields?.fromOfficial ?? [];
  if (!from.includes('aya_text') || !from.includes('page')) out.push('the record does not say that aya_text and page come from the official package');
  return out;
}
const HEX64 = /^[0-9a-f]{64}$/;

export function checkRecordShape(r: unknown): string[] {
  const out: string[] = [];
  if (!r || typeof r !== 'object') return ['record missing or not an object'];
  const x = r as Record<string, unknown>;
  for (const k of ['name', 'edition', 'file', 'sha256', 'status']) {
    if (typeof x[k] !== 'string' || !(x[k] as string).trim()) out.push(`record field "${k}" missing`);
  }
  if (typeof x.sha256 === 'string' && !HEX64.test(x.sha256)) out.push('record sha256 is not 64 lowercase hex characters');
  return out;
}

export function gate(mode: Mode, record: unknown, fileSha256: string | null, packageZipSha256?: string | null): { ok: boolean; reasons: string[] } {
  const reasons = checkRecordShape(record);
  const r = record as SourceRecord;
  if (fileSha256 === null) reasons.push('source file missing');
  else if (!reasons.length && fileSha256 !== r.sha256) reasons.push('source file SHA-256 does not match the record');
  if (mode === 'release') {
    if (r?.status !== 'approved') reasons.push(`source status is "${r?.status ?? 'missing'}", not "approved"`);
    if (fileSha256 === D045_SHA256 || r?.sha256 === D045_SHA256) reasons.push('the D-045 development file is UNVERIFIED and can never be released');
    reasons.push(...checkPackage(r, packageZipSha256));
  } else if (mode === 'development') {
    // A development build of a record that names a package checks it too (same file, same hashes).
    if (r && typeof r === 'object' && r.package !== undefined) reasons.push(...checkPackage(r, packageZipSha256));
  } else {
    reasons.push(`unknown mode "${String(mode)}"`);
  }
  return { ok: reasons.length === 0, reasons };
}
