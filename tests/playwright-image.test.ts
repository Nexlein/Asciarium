// The browser tests run in Playwright's image (.github/workflows/ci.yml), which carries the browsers of one Playwright
// version: Playwright finds none under another. The visual tests take the same image from there (scripts/visual.ts).
// Renovate moves the image and @playwright/test in one PR (renovate.json); this fails a PR, or a hand edit, that moves
// only one of them.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '..');
const read = (file: string) => readFileSync(join(ROOT, file), 'utf8');

describe("Playwright's image", () => {
    it('is the installed @playwright/test version, pinned by digest', () => {
        const lock = JSON.parse(read('package-lock.json')) as { packages: Record<string, { version: string }> };
        const version = lock.packages['node_modules/@playwright/test']?.version.replaceAll('.', '\\.');
        const images = [...read('.github/workflows/ci.yml').matchAll(/image: (mcr\.microsoft\.com\/playwright:\S+)/g)];
        expect(images.length).toBeGreaterThan(0);
        for (const [, image] of images) {
            expect(image).toMatch(
                new RegExp(`^mcr\\.microsoft\\.com/playwright:v${version}-noble@sha256:[0-9a-f]{64}$`)
            );
        }
    });
});
