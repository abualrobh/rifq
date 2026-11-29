// Kit v45: build data for the browser, compiled in by scripts/build.ts (Vite define __RIFQ_META__),
// so nothing is requested at run time (change note AC144, P-31; RQ-011 A2, A6). From the approved
// file: each surah's ayah count, names and first juz, the search forms of the names (matching
// only, never shown) and the 30 juz starts. The build flags are in client/flags.ts.
// No Quran text. Index 0 of each list is unused.
import { makeTables, type Tables } from '../../core/journey.ts';
import { STARTS } from './view.ts';

export type Meta = {
  c: number[]; ar: string[]; en: string[]; f: string[]; k: [string, string][]; j: number[];
  js: { juz: number; s: number; a: number }[];
};
declare const __RIFQ_META__: Meta | null;
export const META: Meta | null = typeof __RIFQ_META__ === 'undefined' ? null : __RIFQ_META__;
import { journeyFlag } from './flags.ts';
export { pagesFromDev } from './flags.ts';
export const journeyBuilt = () => journeyFlag() && !!META && !!STARTS && STARTS.length === 605;
let tables: Tables | null = null;
// The journey's tables, worked out once per tab from the build data (A3).
export function journeyTables(): Tables | null {
  if (!journeyBuilt() || !META || !STARTS) return null;
  return (tables ??= makeTables(META.c, STARTS, META.js));
}
