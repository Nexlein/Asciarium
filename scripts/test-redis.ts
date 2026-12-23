// npm run test:redis: the Redis store's tests against a real Redis behind SRH, in Docker (config/redis-test.yml).
// Pulls the images unless Docker has them, tried again on a registry error (Docker Hub limits pulls per address), then
// starts the containers, waits for SRH, runs the store tests, stops the containers, after a failed start too.
// `npm run test:redis -- <script>` runs that npm script in place of the store tests, with the same variables: CI runs
// `npm run test:redis -- check`, so the store tests run once, inside the check.
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { needDocker, pull } from './playwright-image.ts';

const ROOT = resolve(import.meta.dirname, '..');
const COMPOSE = ['compose', '-f', resolve(ROOT, 'config/redis-test.yml')];
const URL = 'http://localhost:8079';
const TOKEN = 'test-token';
/** Between two pulls from Docker Hub: its rate limits take longer to pass than a stuck download. */
const DOCKER_HUB_PAUSE_MS = 30_000;

/** Waits until SRH answers a PING, 30 seconds at most. */
async function waitForSrh(): Promise<void> {
    for (let attempt = 0; attempt < 60; attempt += 1) {
        const answered = await fetch(`${URL}/pipeline`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
            body: '[["PING"]]'
        }).then(
            (response) => response.ok,
            () => false
        );
        if (answered) return;
        await new Promise((done) => setTimeout(done, 500));
    }
    throw new Error(`SRH did not answer on ${URL}`);
}

/** The npm script to run, if one is named; npm's own path keeps it working where `npm` is a .cmd (Windows). */
const script = process.argv[2];
const npm = process.env.npm_execpath;
if (script && !npm) throw new Error('Name a script through npm: npm run test:redis -- <script>');
if (script?.startsWith('-')) throw new Error('npm run test:redis -- <script>: a script name, not a flag');
const command =
    script && npm ? [npm, 'run', script] : [resolve(ROOT, 'node_modules/vitest/vitest.mjs'), 'run', 'server/store'];

needDocker();
await pull([...COMPOSE, 'pull', '--policy', 'missing'], 'the Redis and SRH images', DOCKER_HUB_PAUSE_MS);
try {
    execFileSync('docker', [...COMPOSE, 'up', '--detach', '--wait'], { stdio: 'inherit' });
    await waitForSrh();
    execFileSync(process.execPath, command, {
        cwd: ROOT,
        stdio: 'inherit',
        env: { ...process.env, ASCIARIUM_TEST_REDIS_URL: URL, ASCIARIUM_TEST_REDIS_TOKEN: TOKEN }
    });
} finally {
    execFileSync('docker', [...COMPOSE, 'down'], { stdio: 'inherit' });
}
