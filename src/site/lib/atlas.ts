// Kit v58 (RQ-015): build-time Atlas data, the view scripts/build.ts wrote from the private inputs
// (RIFQ_ATLAS_VIEW, outside the site). Null in a build without the Atlas (D-667). Names, honorifics and
// Hamzeh's location wording are taken from here exactly as stored; ayah text comes from RIFQ's file.
import { readFileSync } from 'node:fs';
import type { AtlasView, PlaceOut, PinOut, ProphetOut } from '../../../scripts/atlas-build.ts';
import { toRuns, type Run } from '../../core/atlas.ts';
import { ATLAS_LOC_EN, type Lang } from '../../core/strings.ts';
import { surahs } from './data';

export const atlasOn = process.env.RIFQ_ATLAS === 'on';
export const atlas: AtlasView | null = atlasOn && process.env.RIFQ_ATLAS_VIEW ? JSON.parse(readFileSync(process.env.RIFQ_ATLAS_VIEW, 'utf8')) as AtlasView : null;
export type { AtlasView, PlaceOut, PinOut, ProphetOut, Run };
const pre = (l: Lang) => (l === 'ar' ? '' : '/en');
export const atlasPath = (l: Lang) => `${pre(l)}/atlas/`;
export const placesPath = (l: Lang) => `${pre(l)}/atlas/places/`;
export const placePath = (l: Lang, id: number) => `${pre(l)}/atlas/places/${id}/`;
export const prophetsPath = (l: Lang) => `${pre(l)}/atlas/prophets/`;
export const prophetPath = (l: Lang, id: number) => `${pre(l)}/atlas/prophets/${id}/`;
// D-661 A: the Home row's count: the approved entries across the groups (places with naming ayat and
// prophets with approved ayat; 51 at first). D-641: 0 hides the row.
export const atlasCount = () => (atlas ? atlas.places.filter((p) => p.n > 0).length + atlas.prophets.filter((p) => p.ayat.length > 0).length : 0);
// The ayat a to b of surah s from RIFQ's approved file, exactly as stored.
export function ayatOf(s: number, a: number, b: number) {
  const su = surahs[s - 1];
  return su ? su.items.filter((x) => x.aya_no >= a && x.aya_no <= b) : [];
}
export const surahName = (lang: Lang, s: number) => { const su = surahs[s - 1]; return su ? (lang === 'ar' ? su.ar : su.en) : ''; };
export const surahCount = (s: number) => surahs[s - 1]?.items.length ?? 0;
export const prophetRuns = (p: ProphetOut): Run[] => toRuns(p.ayat);
export const placeName = (l: Lang, p: PlaceOut) => (l === 'ar' ? p.nameAr : p.nameEn);
// Kit v58.1 (D-715): the location line: Hamzeh's Arabic wording on Arabic pages; on English pages the
// approved English wording (atlasLoc{id}), or the Arabic wording marked as Arabic if there is none.
export const placeLoc = (l: Lang, p: PlaceOut): { text: string; ar: boolean } => (l === 'en' && ATLAS_LOC_EN[p.id] ? { text: ATLAS_LOC_EN[p.id], ar: false } : { text: p.locationAr, ar: l === 'en' });
// List groups (D-646, D-647, PL5): on the map (by pin, north to south, then list order), not on the map
// yet, region or country, disputed.
export function placeGroups(v: AtlasView) {
  const pins = [...v.pins].sort((a, b) => b.lat - a.lat);
  const onMap = pins.flatMap((pin) => v.places.filter((p) => p.pin === pin.id));
  return {
    onMap,
    approx: v.places.filter((p) => p.kind === 'nopin'),
    region: v.places.filter((p) => p.kind === 'region'),
    disputed: v.places.filter((p) => p.kind === 'disputed'),
  };
}
