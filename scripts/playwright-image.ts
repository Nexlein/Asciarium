// Playwright's Docker image, pinned by digest here and nowhere else: the browser tests (.github/workflows/ci.yml) and
// the visual tests (scripts/visual.ts) run in it, so every machine and CI use the same browsers, fonts and system. Its
// tag is the installed @playwright/test version (Playwright finds no browser otherwise): Renovate moves both in one PR
// (renovate.json), and tests/playwright-image.test.ts fails a PR that moves only one. A Node script rather than shell
// lines: npm runs scripts in cmd.exe on Windows.
// Usage, after a build:
//   node scripts/playwright-image.ts pull         pull the image, unless Docker has it already
//   node scripts/playwright-image.ts test <args>  Playwright's tests in the image (the browser test jobs), e.g.
//                                                 --project=firefox
import { spawnSync, type StdioOptions } from 'node:child_process';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const IMAGE =
    'mcr.microsoft.com/playwright:v1.66.1-noble@sha256:6e51ecafc37cbc4a35e851b5610767561f89e7f0de7d2e91032b74a24f854199';

const ROOT = resolve(import.meta.dirname, '..');
// A pull (1 GB to download, 2.6 GB unpacked) takes 20 to 30 seconds in CI; a stuck one hangs until the job's limit.
// Each try is killed after 150 seconds, and the next one keeps the layers already downloaded
const PULL_TRIES = 3;
const PULL_TIMEOUT_MS = 150_000;
const PULL_PAUSE_MS = 10_000;
/** `docker info` answers at once from a running daemon; a stuck one is given this long. */
const INFO_TIMEOUT_MS = 30_000;

/** Runs the Docker CLI; a timeout kills it, and comes back as a failed run. */
function docker(args: string[], stdio: StdioOptions, timeout?: number): number | null {
    const run = spawnSync('docker', args, { stdio, timeout, killSignal: 'SIGKILL' });
    if (run.error && (run.error as NodeJS.ErrnoException).code !== 'ETIMEDOUT') {
        throw new Error(`Could not start Docker (${run.error.message}): install it, or start its daemon.`);
    }
    return run.status;
}

/** Throws unless the Docker daemon answers: with it stopped, the CLI starts, then every inspect and pull fails as a
 * missing image would. */
export function needDocker(): void {
    if (docker(['info'], 'ignore', INFO_TIMEOUT_MS) !== 0) {
        throw new Error('Could not start Docker (its daemon does not answer): install it, or start its daemon.');
    }
}

/** Runs a Docker pull (`docker pull`, `docker compose pull`) with these arguments: up to PULL_TRIES tries, each killed
 * after PULL_TIMEOUT_MS. A registry's rate limits and gateway errors pass with time (scripts/test-redis.ts pulls from
 * Docker Hub). `what` names what is pulled, in the error; `pause` is the wait between two tries. */
export async function pull(args: readonly string[], what: string, pause = PULL_PAUSE_MS): Promise<void> {
    for (let attempt = 1; attempt <= PULL_TRIES; attempt += 1) {
        if (docker([...args], 'inherit', PULL_TIMEOUT_MS) === 0) return;
        console.error(`docker pull failed or took over ${PULL_TIMEOUT_MS / 1000} s (try ${attempt} of ${PULL_TRIES})`);
        if (attempt < PULL_TRIES) await sleep(pause);
    }
    throw new Error(`Could not pull ${what}`);
}

/** Pulls the image unless Docker has it. */
export async function pullImage(): Promise<void> {
    needDocker();
    if (docker(['image', 'inspect', IMAGE], 'ignore') === 0) return;
    await pull(['pull', IMAGE], IMAGE);
}

/**
 * Runs `playwright test` with these arguments in the image, which must be pulled first (`--pull=never`: an implicit
 * pull would have no bound). The repository's own Playwright (the image's has the same version): its pure JavaScript
 * runs on any host's node_modules, Windows included. `offline` cuts the container's network; `env` adds `NAME=value`
 * variables. Returns the exit code.
 */
export function runPlaywright(
    args: readonly string[],
    { offline = false, env = [] }: { offline?: boolean; env?: readonly string[] } = {}
): number {
    // What the container writes (results, baselines) must belong to whoever runs it, not to root. Windows has no uid:
    // Docker Desktop gives the files to the user already
    const user = process.getuid && process.getgid ? ['--user', `${process.getuid()}:${process.getgid()}`] : [];
    const status = docker(
        [
            'run',
            '--rm',
            '--pull=never',
            '--init', // Playwright's Docker docs: a process other than Chromium as PID 1, so Ctrl+C and exits work
            '--ipc=host', // the same docs: Chromium can run out of shared memory without it
            ...(offline ? ['--network=none'] : []),
            ...user,
            '--env',
            'HOME=/tmp', // a uid with no account has no home, and the browsers write there
            '--env',
            'CI', // passed on when set: the CI engines, reporters and forbidOnly (playwright.config.ts)
            ...env.flatMap((variable) => ['--env', variable]),
            '--volume',
            `${ROOT}:/work`,
            '--workdir',
            '/work',
            IMAGE,
            'node',
            'node_modules/@playwright/test/cli.js',
            'test',
            ...args
        ],
        'inherit'
    );
    return status ?? 1;
}

if (import.meta.main) {
    const [command, ...args] = process.argv.slice(2);
    if (command === 'pull') await pullImage();
    else if (command === 'test') {
        await pullImage();
        process.exitCode = runPlaywright(args);
    } else throw new Error('Usage: node scripts/playwright-image.ts pull | test <Playwright arguments>');
}
