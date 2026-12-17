import { defineConfig, devices } from '@playwright/test';

const PORT = 4180; // vite.config.ts
const WEBKIT_PORT = 4181; // same build and headers, minus COOP (see vite.config.ts)
const CI = !!process.env.CI;
// Set by scripts/visual.ts (npm run test:visual) in Playwright's Docker image: pixels differ between machines, so the
// visual tests run there only, and alone
const VISUAL = !!process.env.VISUAL_TESTS;
// Set by scripts/gallery.ts (npm run gallery): the gallery of floors only, for the eye
const GALLERY = !!process.env.GALLERY;
// Set by scripts/clips.ts (npm run media:clips): the docs' clips and the postcard only, one at a time
const CLIPS = !!process.env.CLIPS;

/**
 * Browser tests against the production build (`dist/`), served by `vite preview`
 * with the same security headers as Vercel (see vite.config.ts).
 * Run locally with `npm run test:e2e` (builds first); the visual tests with `npm run test:visual`; the gallery of
 * floors with `npm run gallery`; the docs' clips with `npm run media:clips`.
 */
export default defineConfig({
    testDir: 'e2e',
    testIgnore: ['visual.spec.ts', 'gallery.spec.ts', 'clips.spec.ts'],
    fullyParallel: true,
    forbidOnly: CI,
    retries: 0, // a test that needs a second try is a bug to fix, not noise to hide
    reporter: CI ? [['github'], ['html', { open: 'never' }]] : 'list',
    use: {
        baseURL: `http://localhost:${PORT}`,
        trace: 'retain-on-failure'
    },
    webServer: [
        {
            command: `npx vite preview --port ${PORT} --strictPort`,
            url: `http://localhost:${PORT}`,
            // Never one already running: it may serve a stale build, or another worktree's. A busy port fails the run
            reuseExistingServer: false
        },
        ...(CI
            ? [
                  {
                      // --bypass-lock: Vite (8.4+) refuses a second preview of the same project, and this one
                      // differs from the first only by its headers
                      command: `npx vite preview --port ${WEBKIT_PORT} --strictPort --bypass-lock`,
                      url: `http://localhost:${WEBKIT_PORT}`,
                      env: { PREVIEW_WITHOUT_COOP: '1' },
                      reuseExistingServer: false
                  }
              ]
            : [])
    ],
    projects: [
        { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
        { name: 'mobile', use: { ...devices['Pixel 7'] } },
        // The other engines run in CI only (locally: npx playwright install firefox webkit, then CI=1 npx playwright test)
        ...(CI
            ? [
                  // Without form history: Firefox keeps it across a worker's tests, and a link one test sent would be
                  // offered in the next, whose Escape then closes the suggestions, not the pane
                  {
                      name: 'firefox',
                      use: {
                          ...devices['Desktop Firefox'],
                          launchOptions: { firefoxUserPrefs: { 'browser.formfill.enable': false } }
                      }
                  },
                  {
                      name: 'webkit',
                      use: { ...devices['Desktop Safari'], baseURL: `http://localhost:${WEBKIT_PORT}` }
                  },
                  // A finger on WebKit, as on an iPhone: the touch tests (isMobile) run in mobile and here only
                  {
                      name: 'webkit-mobile',
                      use: { ...devices['iPhone 17'], baseURL: `http://localhost:${WEBKIT_PORT}` }
                  }
              ]
            : [])
    ],
    // The visual tests: their project only, one browser at a time, and no server (the spec serves dist/ itself)
    ...(VISUAL
        ? {
              testIgnore: [],
              workers: 1,
              webServer: [],
              projects: [
                  {
                      name: 'visual',
                      testMatch: 'visual.spec.ts',
                      // e2e/visual.spec.ts-snapshots/<shot>.png: no platform suffix, the Docker image is the only one
                      snapshotPathTemplate: '{testDir}/{testFilePath}-snapshots/{arg}{ext}',
                      use: { ...devices['Desktop Chrome'] }
                  }
              ]
          }
        : {}),
    ...(GALLERY
        ? {
              testIgnore: [],
              projects: [{ name: 'gallery', testMatch: 'gallery.spec.ts', use: { ...devices['Desktop Chrome'] } }]
          }
        : {}),
    ...(CLIPS
        ? {
              testIgnore: [],
              workers: 1,
              // Each recorded the screen's size, a fish's characters sharp; the phone's clips tagged so
              projects: [
                  {
                      name: 'clips',
                      testMatch: 'clips.spec.ts',
                      grepInvert: /@phone/,
                      use: {
                          ...devices['Desktop Chrome'],
                          video: { mode: 'on', size: devices['Desktop Chrome'].viewport }
                      }
                  },
                  {
                      name: 'clips-phone',
                      testMatch: 'clips.spec.ts',
                      grep: /@phone/,
                      use: { ...devices['Pixel 7'], video: { mode: 'on', size: devices['Pixel 7'].viewport } }
                  }
              ]
          }
        : {})
});
