// Visual tests (e2e/visual.spec.ts) in Playwright's Docker image (scripts/playwright-image.ts), the one the browser
// test jobs run in: the same browser, fonts and system on every machine and in CI, so a shot differs only when the
// page does. The portfolio's own (scripts/visual.ts there).
// Usage, after a build (npm run test:visual builds first):
//   node scripts/visual.ts                             compare the pages with the baselines
//   node scripts/visual.ts --update-snapshots=changed  rewrite the baselines that differ (npm run test:visual:update)
// Any other argument goes to Playwright, e.g. --grep list. Needs Docker; the first run downloads the image.
import { pullImage, runPlaywright } from './playwright-image.ts';

await pullImage();
process.exitCode = runPlaywright(process.argv.slice(2), {
    offline: true, // the spec answers every request itself: a page that reaches out fails
    env: ['VISUAL_TESTS=1'] // playwright.config.ts: the visual project only
});
