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
const JOURNEY_ONLY = /[\\/]src[\\/](site[\\/]islands[\\/](Journey|JourneyParts|HomeJourney|SettingsJourney)\.tsx|site[\\/]client[\\/]journey\.ts|core[\\/]journey(-dates)?\.ts)$/;
const STUB = '\0rifq-journey-off:';
const journeyOff = {
  name: 'rifq-journey-off',
  enforce: 'pre',
  async resolveId(source, importer, options) {
    if (process.env.RIFQ_JOURNEY === 'on' || this.environment?.name !== 'client' || !/journey/i.test(source)) return null;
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

// Kit v46 (D-353): the journey pages (/journey/, /en/journey/) only in builds with the journey.
const journeyRoutes = {
  name: 'rifq-journey-routes',
  hooks: {
    'astro:config:setup': ({ injectRoute }) => {
      if (process.env.RIFQ_JOURNEY !== 'on') return;
      injectRoute({ pattern: '/journey', entrypoint: './src/site/routes/journey-ar.astro' });
      injectRoute({ pattern: '/en/journey', entrypoint: './src/site/routes/journey-en.astro' });
    },
  },
};

export default defineConfig({
  output: 'static',
  srcDir: './src/site',
  publicDir: './public',
  outDir: process.env.RIFQ_SITE_OUT ?? './.out/site',
  trailingSlash: 'always',
  integrations: [react(), journeyRoutes],
  build: { inlineStylesheets: 'never', format: 'directory' },
  // RQ-009 v0.3 (kit v43): the first ayah of each Mushaf page (604 numbers, s * 1000 + a; no Quran
  // text), set by scripts/build.ts in development builds, for the browser's page lookups. null in a
  // release build: page mode is left out (AC50). Kit v45: __RIFQ_META__ is the surah list data
  // (D-342 A) and the page-number and journey flags (RQ-011), set by scripts/build.ts.
  vite: { plugins: [tailwindcss(), journeyOff], define: { __RIFQ_PAGE_STARTS__: process.env.RIFQ_PAGE_STARTS ?? 'null', __RIFQ_META__: process.env.RIFQ_META ?? 'null', __RIFQ_FLAGS__: process.env.RIFQ_FLAGS ?? 'null', __RIFQ_JOURNEY__: process.env.RIFQ_JOURNEY === 'on' ? 'true' : 'false' } },
  devToolbar: { enabled: false },
  prefetch: false,
});
