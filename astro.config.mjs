// Static Astro site (D-055). Output goes outside the public repository: the build script sets
// RIFQ_SITE_OUT to a folder in private-data, or to .out/ for synthetic test data.
import { readFileSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

// Kit v46 (D-353, RQ-011 AC6, QA v45 FIND-DP): in a build without My journey (a release build), the
// browser bundle gets an empty stand-in for each of the journey's own modules: the same export names,
// no code and no imports. Their exports are only used behind JOURNEY_BUILT (false there), so no
// journey code, chunk or string is emitted, loaded or run on any page. (Marking the modules free of
// side effects did not drop them with this Vite and Rolldown.) The server-side render keeps the real
// modules (it renders no journey part there). Development builds (RIFQ_JOURNEY=on) are unchanged.
// scripts/build.ts checks a build without the journey for journey code in its JavaScript and pages.
// Kit v47: the same for the RQ-012 notes and RQ-013 prayer times modules, which are built with the
// journey (development builds only; a release waits for the D-099 privacy wording, RQ-012 AC52,
// RQ-013 AC59). adhan is imported only by core/prayer.ts, so it is left out with it.
const JOURNEY_ONLY = /[\\/]src[\\/](site[\\/]islands[\\/](Journey|JourneyParts|HomeJourney|SettingsJourney|NoteSheet|SavedNotes|NotesData|PrayerCard|Daily|PrayerSettings|PrayerPart|PrayerView|HomeDate)\.tsx|site[\\/]client[\\/](journey|notes|prayer|prayer-fajr|cities)\.ts|core[\\/](journey(-dates)?|notes|prayer|prayer-calc)\.ts)$/;
const FEATURE_SOURCE = /journey|note|prayer|cit(y|ies)|daily|homedate/i;
const STUB = '\0rifq-journey-off:';
const journeyOff = {
  name: 'rifq-journey-off',
  enforce: 'pre',
  async resolveId(source, importer, options) {
    if (process.env.RIFQ_JOURNEY === 'on' || this.environment?.name !== 'client' || !FEATURE_SOURCE.test(source)) return null;
    const r = await this.resolve(source, importer, { ...options, skipSelf: true });
    if (!r || !JOURNEY_ONLY.test(r.id.split('?')[0])) return r;
    return STUB + r.id.split('?')[0];
  },
  load(id) {
    if (!id.startsWith(STUB)) return null;
    const src = readFileSync(id.slice(STUB.length), 'utf8');
    const names = [...new Set([...src.matchAll(/^export (?:async )?(?:function\*?|const|let|class) ([A-Za-z_$][\w$]*)/gm)].map((m) => m[1]))];
    return `${names.map((n) => `export const ${n} = undefined;`).join('\n')}\n${/^export default /m.test(src) ? 'export default undefined;\n' : ''}`;
  },
};

// Kit v51 (RQ-014 AC7, AC79): the same for the duas and adhkar, which have their own flag
// (RIFQ_DUAS=on, set by scripts/build.ts with --duas): without it the duas islands and their client
// module are empty stand-ins, so no duas code, chunk or string is emitted.
const DUAS_ONLY = /[\\/]src[\\/]site[\\/](islands[\\/](DuasActions|DuasHub|SavedDuas|DuasSettings)\.tsx|client[\\/]duas\.ts)$/;
const DUAS_SOURCE = /duas/i;
const DUAS_STUB = '\0rifq-duas-off:';
const duasOff = {
  name: 'rifq-duas-off',
  enforce: 'pre',
  async resolveId(source, importer, options) {
    if (process.env.RIFQ_DUAS === 'on' || this.environment?.name !== 'client' || !DUAS_SOURCE.test(source)) return null;
    const r = await this.resolve(source, importer, { ...options, skipSelf: true });
    if (!r || !DUAS_ONLY.test(r.id.split('?')[0])) return r;
    return DUAS_STUB + r.id.split('?')[0];
  },
  load(id) {
    if (!id.startsWith(DUAS_STUB)) return null;
    const src = readFileSync(id.slice(DUAS_STUB.length), 'utf8');
    const names = [...new Set([...src.matchAll(/^export (?:async )?(?:function\*?|const|let|class) ([A-Za-z_$][\w$]*)/gm)].map((m) => m[1]))];
    return `${names.map((n) => `export const ${n} = undefined;`).join('\n')}\n${/^export default /m.test(src) ? 'export default undefined;\n' : ''}`;
  },
};

// Kit v56 (RQ-014 v1.3 R10, D-562 A): the duas audio module only with --duas-audio (RIFQ_DUAS_AUDIO=on,
// with the duas); otherwise an empty stand-in, as above.
const DUAS_AUDIO_ONLY = /[\\/]src[\\/]site[\\/]client[\\/]duas-audio\.ts$/;
const DUAS_AUDIO_STUB = '\0rifq-duas-audio-off:';
const duasAudioOn = () => process.env.RIFQ_DUAS === 'on' && process.env.RIFQ_DUAS_AUDIO === 'on';
const duasAudioOff = {
  name: 'rifq-duas-audio-off',
  enforce: 'pre',
  async resolveId(source, importer, options) {
    if (duasAudioOn() || this.environment?.name !== 'client' || !/duas-audio/.test(source)) return null;
    const r = await this.resolve(source, importer, { ...options, skipSelf: true });
    if (!r || !DUAS_AUDIO_ONLY.test(r.id.split('?')[0])) return r;
    return DUAS_AUDIO_STUB + r.id.split('?')[0];
  },
  load(id) {
    if (!id.startsWith(DUAS_AUDIO_STUB)) return null;
    const src = readFileSync(id.slice(DUAS_AUDIO_STUB.length), 'utf8');
    const names = [...new Set([...src.matchAll(/^export (?:async )?(?:function\*?|const|let|class) ([A-Za-z_$][\w$]*)/gm)].map((m) => m[1]))];
    return `${names.map((n) => `export const ${n} = undefined;`).join('\n')}\n`;
  },
};

// Kit v47 (D-397, QA v46 FIND-EA): in a build without the journey, the journey, notes and prayer
// times rules of global.css (between the /* @feature:start */ and /* @feature:end */ markers) are
// left out of the stylesheet; scripts/build.ts now also scans .css files for their class names.
const FEATURE_CSS = /\/\* @feature:start[^*]*\*\/[\s\S]*?\/\* @feature:end \*\//g;
// Kit v51: the duas rules between /* @duas:start */ and /* @duas:end */, without the duas.
const DUAS_CSS = /\/\* @duas:start[^*]*\*\/[\s\S]*?\/\* @duas:end \*\//g;
// Kit v58: the Atlas rules between /* @atlas:start */ and /* @atlas:end */, without --atlas (D-667).
const ATLAS_CSS = /\/\* @atlas:start[^*]*\*\/[\s\S]*?\/\* @atlas:end \*\//g;
const featureCssOff = {
  name: 'rifq-feature-css-off',
  enforce: 'pre',
  transform(code, id) {
    const jn = process.env.RIFQ_JOURNEY === 'on', du = process.env.RIFQ_DUAS === 'on', at = process.env.RIFQ_ATLAS === 'on';
    if ((jn && du && at) || !/[\\/]styles[\\/]global\.css$/.test(id.split('?')[0])) return null;
    let out = code;
    if (!jn) out = out.replace(FEATURE_CSS, '');
    if (!du) out = out.replace(DUAS_CSS, '');
    if (!at) out = out.replace(ATLAS_CSS, '');
    return { code: out, map: null };
  },
};

// Kit v46 (D-353): the journey pages (/journey/, /en/journey/) only in builds with the journey.
// Kit v58.1 (D-706 A, security review SEC-05): the development tool pages (/dev/verify-text/ and the
// others of dev-tool.astro) are only part of development builds, so their islands (VerifyText,
// QuoteCheck, EnCoverage) and script are not compiled into a release at all.
const devRoutes = {
  name: 'rifq-dev-routes',
  hooks: {
    'astro:config:setup': ({ injectRoute }) => {
      if (process.env.RIFQ_MODE === 'release') return;
      injectRoute({ pattern: '/dev/[tool]', entrypoint: './src/site/routes/dev-tool.astro' });
    },
  },
};

const journeyRoutes = {
  name: 'rifq-journey-routes',
  hooks: {
    'astro:config:setup': ({ injectRoute }) => {
      if (process.env.RIFQ_JOURNEY !== 'on') return;
      injectRoute({ pattern: '/journey', entrypoint: './src/site/routes/journey-ar.astro' });
      injectRoute({ pattern: '/en/journey', entrypoint: './src/site/routes/journey-en.astro' });
      // Kit v47 (RQ-013 P-1): the Daily page and the prayer settings page, with the journey only.
      injectRoute({ pattern: '/daily', entrypoint: './src/site/routes/daily-ar.astro' });
      injectRoute({ pattern: '/en/daily', entrypoint: './src/site/routes/daily-en.astro' });
      injectRoute({ pattern: '/settings/prayer', entrypoint: './src/site/routes/prayer-ar.astro' });
      injectRoute({ pattern: '/en/settings/prayer', entrypoint: './src/site/routes/prayer-en.astro' });
    },
  },
};

// Kit v51 (RQ-014 P-1, AC21): the duas hub, the Quranic duas page and one page per chapter, in
// both interfaces, and the development check page /dev/duas-check/ (AC14), only with the duas.
const duasRoutes = {
  name: 'rifq-duas-routes',
  hooks: {
    'astro:config:setup': ({ injectRoute }) => {
      if (process.env.RIFQ_DUAS !== 'on') return;
      injectRoute({ pattern: '/duas', entrypoint: './src/site/routes/duas-hub-ar.astro' });
      injectRoute({ pattern: '/en/duas', entrypoint: './src/site/routes/duas-hub-en.astro' });
      injectRoute({ pattern: '/duas/quran', entrypoint: './src/site/routes/duas-quran-ar.astro' });
      injectRoute({ pattern: '/en/duas/quran', entrypoint: './src/site/routes/duas-quran-en.astro' });
      injectRoute({ pattern: '/duas/[c]', entrypoint: './src/site/routes/duas-chapter-ar.astro' });
      injectRoute({ pattern: '/en/duas/[c]', entrypoint: './src/site/routes/duas-chapter-en.astro' });
      if (process.env.RIFQ_MODE !== 'release') injectRoute({ pattern: '/dev/duas-check', entrypoint: './src/site/routes/duas-check.astro' });
      // Kit v54 (D-510 A): the audio link check page, development builds only.
      if (process.env.RIFQ_MODE !== 'release') injectRoute({ pattern: '/dev/duas-audio-check', entrypoint: './src/site/routes/duas-audio-check.astro' });
    },
  },
};

// Kit v58 (RQ-015, D-667): the Quran Atlas pages, both interfaces, and the development review page
// /dev/atlas-check/ (D-665 A), only with --atlas (RIFQ_ATLAS=on).
const atlasRoutes = {
  name: 'rifq-atlas-routes',
  hooks: {
    'astro:config:setup': ({ injectRoute }) => {
      if (process.env.RIFQ_ATLAS !== 'on') return;
      for (const [l, pre] of [['ar', ''], ['en', '/en']]) {
        injectRoute({ pattern: `${pre}/atlas`, entrypoint: `./src/site/routes/atlas-index-${l}.astro` });
        injectRoute({ pattern: `${pre}/atlas/places`, entrypoint: `./src/site/routes/atlas-places-${l}.astro` });
        injectRoute({ pattern: `${pre}/atlas/places/[id]`, entrypoint: `./src/site/routes/atlas-place-${l}.astro` });
        injectRoute({ pattern: `${pre}/atlas/prophets`, entrypoint: `./src/site/routes/atlas-prophets-${l}.astro` });
        injectRoute({ pattern: `${pre}/atlas/prophets/[id]`, entrypoint: `./src/site/routes/atlas-prophet-${l}.astro` });
      }
      if (process.env.RIFQ_MODE !== 'release') injectRoute({ pattern: '/dev/atlas-check', entrypoint: './src/site/routes/atlas-check.astro' });
    },
  },
};
// Kit v58: without the Atlas, its client modules are empty stand-ins (as the duas, above).
const ATLAS_ONLY = /[\\/]src[\\/]site[\\/](client[\\/](atlas|atlas-review)\.ts)$/;
const ATLAS_STUB = '\0rifq-atlas-off:';
const atlasOff = {
  name: 'rifq-atlas-off',
  enforce: 'pre',
  async resolveId(source, importer, options) {
    if (process.env.RIFQ_ATLAS === 'on' || this.environment?.name !== 'client' || !/atlas/i.test(source)) return null;
    const r = await this.resolve(source, importer, { ...options, skipSelf: true });
    if (!r || !ATLAS_ONLY.test(r.id.split('?')[0])) return r;
    return ATLAS_STUB + r.id.split('?')[0];
  },
  load(id) {
    if (!id.startsWith(ATLAS_STUB)) return null;
    return 'export {};\n';
  },
};

export default defineConfig({
  output: 'static',
  srcDir: './src/site',
  publicDir: './public',
  outDir: process.env.RIFQ_SITE_OUT ?? './.out/site',
  trailingSlash: 'always',
  integrations: [react(), devRoutes, journeyRoutes, duasRoutes, atlasRoutes],
  build: { inlineStylesheets: 'never', format: 'directory' },
  // RQ-009 v0.3 (kit v43): the first ayah of each Mushaf page (604 numbers, s * 1000 + a; no Quran
  // text), set by scripts/build.ts in development builds, for the browser's page lookups. null in a
  // release build: page mode is left out (AC50). Kit v45: __RIFQ_META__ is the surah list data
  // (D-342 A) and the page-number and journey flags (RQ-011), set by scripts/build.ts.
  // Kit v56: the service worker script (client/audio-sw.ts) is never inlined into the page. The router
  // runs an inline module script of a page reached in place from a data: URL, which the policy refuses
  // (script-src has no data:); as its own file it runs from 'self'. Other files: Vite's default.
  vite: { build: { assetsInlineLimit: (_file, content) => (String(content).includes('serviceWorker') ? false : undefined) }, plugins: [featureCssOff, tailwindcss(), journeyOff, duasAudioOff, duasOff, atlasOff], define: { __RIFQ_AH_N__: String(Number(process.env.RIFQ_AH_N ?? 0) || 0), __RIFQ_DEV__: process.env.RIFQ_MODE !== 'release' ? 'true' : 'false', __RIFQ_DUAS_AUDIO__: duasAudioOn() ? 'true' : 'false', __RIFQ_DUAS__: process.env.RIFQ_DUAS === 'on' ? 'true' : 'false', __RIFQ_ATLAS__: process.env.RIFQ_ATLAS === 'on' ? 'true' : 'false', __RIFQ_DUAS_SPLIT__: process.env.RIFQ_DUAS === 'on' && process.env.RIFQ_DUAS_SPLIT === 'on' ? 'true' : 'false', __RIFQ_PAGE_STARTS__: process.env.RIFQ_PAGE_STARTS ?? 'null', __RIFQ_META__: process.env.RIFQ_META ?? 'null', __RIFQ_FLAGS__: process.env.RIFQ_FLAGS ?? 'null', __RIFQ_JOURNEY__: process.env.RIFQ_JOURNEY === 'on' ? 'true' : 'false', __RIFQ_CITIES__: process.env.RIFQ_CITIES ?? 'null' } },
  devToolbar: { enabled: false },
  prefetch: false,
});
