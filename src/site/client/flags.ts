// Kit v45: two build flags for the browser (Vite define __RIFQ_FLAGS__, set by scripts/build.ts):
// whether page numbers come from the development copy (RQ-009 AC50, RQ-011 AC6) and whether
// My journey is in the build (RQ-011 AC6). Kept apart from client/meta.ts so pages that need only
// the flags do not load the surah list data.
declare const __RIFQ_FLAGS__: { pd: boolean; jn: boolean } | null;
const F = typeof __RIFQ_FLAGS__ === 'undefined' ? null : __RIFQ_FLAGS__;
export const pagesFromDev = () => F?.pd !== false;
export const journeyFlag = () => !!F?.jn;
