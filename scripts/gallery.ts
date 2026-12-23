// A gallery of real floors, to judge the decor's variety by eye (e2e/gallery.spec.ts): the production build in
// Chromium, a floor from each of a few seeds, on a wide screen and a phone, written to gallery/ (not tracked). Not a
// test: nothing is compared. A Node script rather than a shell line in package.json: npm runs scripts in cmd.exe on
// Windows, where `GALLERY=1 cmd` does not set a variable.
// Usage, after a build (npm run gallery builds first): node scripts/gallery.ts, then open gallery/index.html.
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const run = spawnSync(
    process.execPath,
    ['node_modules/@playwright/test/cli.js', 'test', ...process.argv.slice(2)],
    // playwright.config.ts: the gallery project only
    { cwd: ROOT, env: { ...process.env, GALLERY: '1' }, stdio: 'inherit' }
);
process.exitCode = run.status ?? 1;
if (run.status === 0) console.log(`Open ${resolve(ROOT, 'gallery/index.html')}`);
