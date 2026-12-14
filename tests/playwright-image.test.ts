// The browser and visual tests run in Playwright's image (scripts/playwright-image.ts), which carries the browsers of
// one Playwright version: Playwright finds none under another. Renovate moves the image and @playwright/test in one PR
// (renovate.json); this fails a PR, or a hand edit, that moves only one of them, or pins the image a second time.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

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
