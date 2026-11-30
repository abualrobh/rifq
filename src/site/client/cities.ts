// RQ-013 (D-364 B, D-365 C): the city list. DEVELOPMENT NOTE (kit v47): this list is EMPTY on purpose.
// The GeoNames files it is to be built from (AC74) were not downloaded: downloading data files waits
// for Hamzeh's approval (the kit v47 hand-back lists the exact files, sources, licence and sizes).
// No coordinates are written by hand. Until then the city search finds nothing (cityNone) and the
// prayer times work with "use my location" only. Rows: [GeoNames ID, name, Arabic name or '',
// country code, region, latitude, longitude, IANA time zone, population] (core/prayer.ts City).
import type { City } from '../../core/prayer.ts';
export const CITIES: readonly City[] = [];
