// Playwright against a local build only (127.0.0.1). RIFQ_BUILD names the build folder.
// Two local Workers run from the same build: 8813 has the real 30-per-minute server limit (used by
// the rate limit tests); 8812 has a high limit so other tests are not slowed by it.
// The e2e tests expect a build made with --gate off (development builds have the gate on by
// default; the gate itself is covered by test/unit/password-gate.test.ts).
// Screenshots, traces and videos are off: pages show Quran text, which stays out of this repo.
import { defineConfig } from '@playwright/test';
import { join, resolve } from 'node:path';

// One id per run (the config is read again by the workers, which keep it): it names the local
// Worker state folders (scripts/serve-local.sh) and the in-place counts file, so a run never reuses
// the previous run's rate-limit state and nothing has to be removed between runs (QA v26 FIND-J).
process.env.RIFQ_RUN_ID ??= new Date().toISOString().replace(/[-:.]/g, '').replace('T', '-').slice(0, 18) + '-' + process.pid;

const BUILD = resolve(process.env.RIFQ_BUILD ?? '.out/synthetic');
// QA v28 FIND-U: the output folder and the JSON report are named by the run id, so a run never
// empties or overwrites another run's results (Playwright clears its output folder when it starts).
// --output still overrides the folder.
const OUT = join(BUILD, `test-results-${process.env.RIFQ_RUN_ID}`);

export default defineConfig({
  testDir: 'test/e2e',
  outputDir: OUT,
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  reporter: [['list'], ['json', { outputFile: join(BUILD, 'reports', `e2e-results-${process.env.RIFQ_RUN_ID}.json`) }]],
  use: {
    baseURL: 'http://127.0.0.1:8812',
    // Kit v56 (D-572 A): the duas service worker only in the tests that open a context with it allowed
    // (kit-v56.spec.ts); every other test runs as before, with no worker between the page and the site.
    serviceWorkers: 'block',
    screenshot: 'off', trace: 'off', video: 'off',
    locale: 'ar',
    launchOptions: { args: ['--no-proxy-server'] },
  },
  webServer: [
    // RQ-005: the mock Quran Foundation API on 127.0.0.1:8815 (test/mock/qf-mock.ts). Only the
    // Worker on 8812 is pointed at it, with made-up credentials and tafsir ID; the browser never is.
    // RQ-007 (kit v34): TAFSIR_EN_ID 169 is the mock's made-up English work (the test site's ID).
    { command: `node test/mock/qf-mock.ts 8815`, url: 'http://127.0.0.1:8815/__mock/stats', reuseExistingServer: false, timeout: 30_000, stdout: 'ignore', stderr: 'pipe' },
    { command: `scripts/serve-local.sh ${BUILD} 8812 wrangler.e2e.jsonc --var QF_ENV:prelive --var QF_CLIENT_ID:mock-client-id --var QF_CLIENT_SECRET:mock-client-secret-made-up --var TAFSIR_ID:901 --var TAFSIR_EN_ID:169 --var QF_TEST_BASE:http://127.0.0.1:8815`, url: 'http://127.0.0.1:8812/', reuseExistingServer: false, timeout: 60_000, stdout: 'ignore', stderr: 'pipe' },
    { command: `scripts/serve-local.sh ${BUILD} 8813 wrangler.jsonc`, url: 'http://127.0.0.1:8813/', reuseExistingServer: false, timeout: 60_000, stdout: 'ignore', stderr: 'pipe' },
  ],
});
