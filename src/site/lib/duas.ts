// Build-time duas data (RQ-014, kit v51): the view scripts/build.ts wrote from the private
// hisnmuslim.com files (RIFQ_DUAS_VIEW, outside the site). Null in a build without the duas.
// Pages read item texts and titles from here exactly as stored; nothing is changed or added.
import { readFileSync } from 'node:fs';
import type { DuasView, ViewItem } from '../../../scripts/duas-build.ts';
import { surahs } from './data';

export const duasOn = process.env.RIFQ_DUAS === 'on';
export const duas: DuasView | null = duasOn && process.env.RIFQ_DUAS_VIEW ? JSON.parse(readFileSync(process.env.RIFQ_DUAS_VIEW, 'utf8')) as DuasView : null;
export type { DuasView, ViewItem };
export const itemById = (id: number) => duas?.items.find((x) => x.id === id) ?? null;
export const chapterById = (c: number) => duas?.chapters.find((x) => x.id === c) ?? null;
// The ayat a to b of surah s from RIFQ's approved file, exactly as stored.
export function ayatOf(s: number, a: number, b: number) {
  const su = surahs[s - 1];
  return su ? su.items.filter((x) => x.aya_no >= a && x.aya_no <= b) : [];
}
export const surahName = (lang: 'ar' | 'en', s: number) => { const su = surahs[s - 1]; return su ? (lang === 'ar' ? su.ar : su.en) : ''; };
export const surahCount = (s: number) => surahs[s - 1]?.items.length ?? 0;
