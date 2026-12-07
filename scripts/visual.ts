// Visual tests (e2e/visual.spec.ts) in Playwright's Docker image, the one the browser test jobs run in: the same
// browser, fonts and system on every machine and in CI, so a shot differs only when the page does. A Node script
// rather than a shell line in package.json: npm runs scripts in cmd.exe on Windows. The portfolio's own
// (scripts/visual.ts there).
// Usage, after a build (npm run test:visual builds first):
//   node scripts/visual.ts                             compare the pages with the baselines
//   node scripts/visual.ts --update-snapshots=changed  rewrite the baselines that differ (npm run test:visual:update)
// Any other argument goes to Playwright, e.g. --grep list. Needs Docker; the first run downloads the image.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
// The image as the workflow pins it, by digest: Renovate moves it with @playwright/test (tests/playwright-image.test.ts),
// and a shot taken here is taken on the very bytes CI uses
const workflow = readFileSync(resolve(ROOT, '.github/workflows/ci.yml'), 'utf8');
const image = /image: (mcr\.microsoft\.com\/playwright:\S+)/.exec(workflow)?.[1];
if (!image) throw new Error('No Playwright image in .github/workflows/ci.yml: the browser test jobs name it');
// What the container writes (results, baselines) must belong to whoever runs it, not to root. Windows has no uid:
// Docker Desktop gives the files to the user already
const user = process.getuid && process.getgid ? ['--user', `${process.getuid()}:${process.getgid()}`] : [];

const run = spawnSync(
    'docker',
    [
        'run',
        '--rm',
        '--init', // Playwright's Docker docs: a process other than Chromium as PID 1, so Ctrl+C and exits work
        '--ipc=host', // the same docs: Chromium can run out of shared memory without it
        '--network=none', // the spec answers every request itself: a page that reaches out fails
        ...user,
        '--env',
        'HOME=/tmp', // a uid with no account has no home, and Chromium writes there
        '--env',
        'VISUAL_TESTS=1', // playwright.config.ts: the visual project only
        '--env',
        'CI', // passed on when set: the CI reporters and forbidOnly
        '--volume',
        `${ROOT}:/work`,
        '--workdir',
        '/work',
        image,
        // The repository's own Playwright (the image's has the same version): its pure JavaScript runs on any host's
        // node_modules, Windows included, where a native module such as Vite's would not
        'node',
        'node_modules/@playwright/test/cli.js',
        'test',
        ...process.argv.slice(2)
    ],
    { stdio: 'inherit' }
);
if (run.error) throw new Error(`Could not start Docker (${run.error.message}): install it, or start its daemon.`);
process.exitCode = run.status ?? 1;
