// The browser and visual tests run in Playwright's image (scripts/playwright-image.ts), which carries the browsers of
// one Playwright version: Playwright finds none under another. Renovate moves the image and @playwright/test in one PR
// (renovate.json); this fails a PR, or a hand edit, that moves only one of them, or pins the image a second time. And
// a stopped Docker daemon is told as such, not as an image that will not pull; a failed pull is tried again.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { pull, pullImage } from '../scripts/playwright-image.ts';

vi.mock('node:child_process', () => ({ spawnSync: vi.fn() }));
// No real pause between two tries
vi.mock('node:timers/promises', () => ({ setTimeout: vi.fn(async () => {}) }));

/** Runs pullImage with every Docker command answering `status`: what it threw, and the commands run by first word. */
async function pullWith(status: number): Promise<{ error?: unknown; commands: unknown[] }> {
    vi.mocked(spawnSync)
        .mockReset()
        .mockReturnValue({ status } as ReturnType<typeof spawnSync>);
    const error = await pullImage().then(
        () => undefined,
        (caught: unknown) => caught
    );
    return { error, commands: vi.mocked(spawnSync).mock.calls.map(([, args]) => args?.[0]) };
}

const ROOT = resolve(import.meta.dirname, '..');
const read = (file: string) => readFileSync(join(ROOT, file), 'utf8');
const IMAGE = /mcr\.microsoft\.com\/playwright:[^\s'"]+/;

describe("Playwright's image", () => {
    it('is the installed @playwright/test version, pinned by digest', () => {
        const lock = JSON.parse(read('package-lock.json')) as { packages: Record<string, { version: string }> };
        const version = lock.packages['node_modules/@playwright/test']?.version.replaceAll('.', '\\.');
        const images = read('scripts/playwright-image.ts').match(new RegExp(IMAGE, 'g')) ?? [];
        expect(images).toHaveLength(1);
        expect(images[0]).toMatch(
            new RegExp(`^mcr\\.microsoft\\.com/playwright:v${version}-noble@sha256:[0-9a-f]{64}$`)
        );
    });

    it('is pinned in the script only', () => {
        for (const file of ['.github/workflows/ci.yml', 'scripts/visual.ts']) expect(read(file)).not.toMatch(IMAGE);
    });
});

describe('pulling the image', () => {
    it('says to start the daemon when it does not answer, and pulls nothing', async () => {
        const { error, commands } = await pullWith(1);
        expect(String(error)).toContain('start its daemon');
        expect(commands).toEqual(['info']);
    });

    it('pulls nothing when Docker has the image', async () => {
        const { error, commands } = await pullWith(0);
        expect(error).toBeUndefined();
        expect(commands).toEqual(['info', 'image']);
    });

    it('tries a failed pull again, and names what it could not pull after the last try', async () => {
        const answers = [1, 1, 0];
        vi.mocked(spawnSync)
            .mockReset()
            .mockImplementation(() => ({ status: answers.shift() ?? 1 }) as ReturnType<typeof spawnSync>);
        await pull(['compose', 'pull'], 'the images');
        expect(vi.mocked(spawnSync)).toHaveBeenCalledTimes(3);
        vi.mocked(spawnSync)
            .mockReset()
            .mockReturnValue({ status: 1 } as ReturnType<typeof spawnSync>);
        await expect(pull(['compose', 'pull'], 'the images')).rejects.toThrow('Could not pull the images');
        expect(vi.mocked(spawnSync)).toHaveBeenCalledTimes(3);
    });
});
