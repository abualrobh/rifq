// RQ-013 (D-364 B, D-365 C, D-405 A, D-410 A): the city list. Kit v48: compiled in by scripts/build.ts
// (Vite define __RIFQ_CITIES__) from a private file made from GeoNames (CC BY 4.0, credit "GeoNames");
// the data is not in this repository. Arab League cities: every city over 15,000 people; elsewhere
// capitals and cities over 100,000. Arabic names from GeoNames (ar, preferred first, not historic);
// cities with none show their GeoNames name. Without --cities (tests with synthetic data) it is empty.
// Rows: [GeoNames ID, name, Arabic name or '', country code, region, latitude, longitude, IANA time
// zone, rank by population (bigger first)] (core/prayer.ts City). Only this chunk holds the list, and
// it loads on the prayer settings page only (search or "use my location", AC46).
import type { City } from '../../core/prayer.ts';
declare const __RIFQ_CITIES__: City[] | null | undefined;
export const CITIES: readonly City[] = (typeof __RIFQ_CITIES__ === 'undefined' ? null : __RIFQ_CITIES__) ?? [];
