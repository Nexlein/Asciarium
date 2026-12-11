// A gallery of real floors for the eye, not a test (npm run gallery, scripts/gallery.ts): a floor from each of a few
// seeds, still, on a wide screen and a phone, and a page that shows them side by side (gallery/index.html, not
// tracked).
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from './fixtures.ts';

const OUT = resolve(import.meta.dirname, '../gallery');
/** How many floors, and the screens each is drawn on. */
const SEEDS = 12;
const SCREENS = [
    { name: 'wide', width: 1440, height: 900 },
    { name: 'phone', width: 390, height: 844 }
] as const;

// Still: every piece where it was laid
test.use({ reducedMotion: 'reduce' });

test('draws a gallery of floors', async ({ browser }) => {
    test.setTimeout(SEEDS * SCREENS.length * 10_000);
    rmSync(OUT, { recursive: true, force: true });
    mkdirSync(OUT);
    const shots: string[] = [];
    for (let seed = 1; seed <= SEEDS; seed++)
        for (const { name, width, height } of SCREENS) {
            const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
            // Every draw from one seed, by a small generator of its own (Lehmer's), written into the page
            await page.addInitScript((start) => {
                let state = start;
                Math.random = () => (state = (state * 16_807) % 2_147_483_647) / 2_147_483_647;
            }, seed * 7_919);
            await page.goto('/');
            await page.locator('.seabed-grid').waitFor({ state: 'attached' });
            await page.evaluate(() => document.fonts.ready);
            const file = `${String(seed).padStart(2, '0')}-${name}.png`;
            await page.screenshot({ path: resolve(OUT, file) });
            shots.push(file);
            await page.close();
        }
    const figures = shots.map((file) => `<figure><img src="${file}" alt=""><figcaption>${file}</figcaption></figure>`);
    writeFileSync(
        resolve(OUT, 'index.html'),
        [
            '<!doctype html><meta charset="utf-8"><title>Floors</title>',
            '<style>body { margin: 16px; font: 13px monospace; display: flex; flex-wrap: wrap; gap: 16px }',
            'figure { margin: 0 } img { display: block; max-height: 420px }</style>',
            ...figures,
            ''
        ].join('\n')
    );
});
