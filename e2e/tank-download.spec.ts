// Downloading a fish's picture (src/tank/card/download.ts), as the production build serves it: from the list's foot for
// every visitor, from a fish's card for a mouse or a finger; a PNG the size of a share picture, twice over, named after
// the fish, drawn in the page's theme.
import { readFile } from 'node:fs/promises';
import type { Download, Page } from '@playwright/test';
import { en } from '../src/i18n/en.ts';
import { fr } from '../src/i18n/fr.ts';
import { MONO_BASELINE } from '../src/tank/card/king-picture.ts';
import { LAYOUT, POSTCARD, TAG } from '../src/tank/card/postcard.ts';
import { OWNERS, ordinary } from '../tests/fixtures.ts';
import { answer, answerFound, named } from './answers.ts';
import { expect, test } from './fixtures.ts';
import { KING, reachedMiddle, seedRandom, useFixedDay } from './tank.ts';

interface Picture {
    width: number;
    height: number;
    /** The top left pixel's red, green and blue: the water at the surface. */
    corner: number[];
    /** How many pixels of the fish's middle row take a colour: far from grey. */
    coloured: number;
    /** How many pixels of the name's row are as bright as the ink of Midnight, or as dark as Daylight's. */
    inked: number;
    /** How many pixels are of a gold, whichever, in the row of the crown of the owner's fish. */
    crown: number;
    /** How many pixels are the gold of its tag (--gold), in the tag's row. */
    tag: number;
}

/** A downloaded picture, read back in the page: a PNG, its size, and what a few of its rows hold, the crown's this far
 * over the fish's middle, in em of it. */
async function picture(page: Page, download: Download, crownUp = 0.6): Promise<Picture> {
    const bytes = await readFile(await download.path());
    expect(bytes.subarray(1, 4).toString('latin1')).toBe('PNG');
    const rows = {
        fish: LAYOUT.fish.middle * POSTCARD.scale,
        name: (LAYOUT.name.baseline - LAYOUT.name.size / 4) * POSTCARD.scale,
        crown: (LAYOUT.fish.middle - LAYOUT.fish.size * crownUp) * POSTCARD.scale,
        tag: (LAYOUT.name.baseline - TAG.up) * POSTCARD.scale
    };
    return page.evaluate(
        async ({ data, fish, name, crown, tag }) => {
            const bitmap = await createImageBitmap(new Blob([new Uint8Array(data)], { type: 'image/png' }));
            const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
            const context = canvas.getContext('2d');
            if (!context) throw new Error('No 2D canvas');
            context.drawImage(bitmap, 0, 0);
            const row = (y: number) => {
                const { data: pixels } = context.getImageData(0, y, bitmap.width, 1);
                return Array.from({ length: bitmap.width }, (_, x) => Array.from(pixels.subarray(x * 4, x * 4 + 3)));
            };
            const corner = row(0)[0] ?? [];
            const light = corner.reduce((sum, channel) => sum + channel, 0) > 3 * 128;
            return {
                width: bitmap.width,
                height: bitmap.height,
                corner,
                coloured: row(fish).filter((pixel) => Math.max(...pixel) - Math.min(...pixel) > 80).length,
                inked: row(name).filter((pixel) => (light ? Math.max(...pixel) < 80 : Math.min(...pixel) > 180)).length,
                crown: row(crown).filter(([red = 0, , blue = 0]) => red - blue > 120).length,
                tag: row(tag).filter((pixel) => [243, 186, 37].every((c, at) => Math.abs(pixel[at]! - c) < 12)).length
            };
        },
        { data: Array.from(bytes), ...rows }
    );
}

/** What a picture holds whatever the theme: its size, the fish in its colours, the name in ink. */
function expectDrawn(drawn: Picture): void {
    expect([drawn.width, drawn.height]).toEqual([POSTCARD.width * POSTCARD.scale, POSTCARD.height * POSTCARD.scale]);
    expect(drawn.coloured).toBeGreaterThan(100);
    expect(drawn.inked).toBeGreaterThan(20);
}

test.describe("a fish's picture", () => {
    test.use({ timezoneId: 'Europe/Paris' });
    test.beforeEach(({ page }) => useFixedDay(page));

    test('any visitor downloads the fish chosen in the list by keyboard; Report waits for their own fish', async ({
        page,
        desktopOnly
    }) => {
        desktopOnly('a keyboard');
        await answer(page, { fish: named() });
        await page.goto('/');
        await page.locator("[data-theme-id='midnight']").click();
        await page.getByRole('button', { name: en.tank.list }).click();
        const options = page.getByRole('listbox', { name: en.tank.list }).getByRole('option');
        await expect(options.first()).toBeFocused();
        await page.keyboard.press('ArrowDown');
        await expect(options.nth(1)).toHaveAccessibleName(/^Ada,/);
        await expect(page.getByRole('button', { name: en.tank.report })).toBeHidden();
        const download = page.getByRole('button', { name: en.tank.download, exact: true });
        await page.keyboard.press('Tab');
        await expect(download).toBeFocused();
        const [saved] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Enter')]);
        expect(saved.suggestedFilename()).toBe('asciarium-ada-3.png');
        const drawn = await picture(page, saved);
        expectDrawn(drawn);
        // Midnight's water is dark at the surface
        expect(Math.max(...drawn.corner)).toBeLessThan(80);
        await expect(download).toBeFocused();
    });

    test('in French and Daylight, the picture is light; with a fish of their own, Report stands beside it', async ({
        page
    }) => {
        const fish = named();
        await answer(page, { fish }, fish[2]);
        await page.goto('/fr/');
        await page.locator("[data-theme-id='daylight']").click();
        await page.getByRole('button', { name: fr.tank.list }).click();
        await expect(page.getByRole('option').first()).toHaveAttribute('aria-selected', 'true');
        await expect(page.getByRole('button', { name: fr.tank.report })).toBeVisible();
        const [saved] = await Promise.all([
            page.waitForEvent('download'),
            page.getByRole('button', { name: fr.tank.download, exact: true }).click()
        ]);
        // The visitor's own fish first
        expect(saved.suggestedFilename()).toBe('asciarium-bubbles-2.png');
        const drawn = await picture(page, saved);
        expectDrawn(drawn);
        expect(Math.min(...drawn.corner)).toBeGreaterThan(200);
    });

    test("a mouse or a finger downloads from a fish's card, the focus left where it was", async ({
        page,
        isMobile
    }) => {
        // One fish out in the water (seedRandom), a seed per screen, its card with room to show
        await seedRandom(page, isMobile ? 0.3 : 0.5);
        await answer(page, { fish: ordinary(1) });
        await page.goto('/');
        const fish = page.locator('.tank .fish');
        const button = page.locator('.card .card-download');
        // A swimming fish may slip from under the finger between aiming and the tap (WebKit): aim again until it holds
        await expect(async () => {
            const middle = await fish.evaluate(reachedMiddle);
            expect(middle).toBeDefined();
            const { x, y } = middle ?? { x: 0, y: 0 };
            await (isMobile ? page.touchscreen.tap(x, y) : page.mouse.move(x, y));
            await expect(button).toBeVisible({ timeout: 1000 });
        }).toPass({ timeout: 15_000 });
        // The icon alone, its word in its tooltip
        await expect(button).toHaveAttribute('title', en.tank.download);
        await expect(button).toHaveAttribute('tabindex', '-1');
        const [saved] = await Promise.all([page.waitForEvent('download'), isMobile ? button.tap() : button.click()]);
        expect(saved.suggestedFilename()).toBe('asciarium-fish-1-1.png');
        expectDrawn(await picture(page, saved));
        await expect(button).not.toBeFocused();
        await expect(page.locator('.card .card-name')).toHaveText('Fish 1');
    });

    test('the mono font holds its baseline where the crown and the ribs are set from', async ({ page }) => {
        await answer(page, { fish: [] });
        await page.goto('/');
        const baseline = await page.evaluate(async () => {
            const context = document.createElement('canvas').getContext('2d');
            if (!context) return undefined;
            context.font = `500 1000px ${getComputedStyle(document.documentElement).getPropertyValue('--font-mono')}`;
            await document.fonts.load(context.font);
            const { fontBoundingBoxAscent, fontBoundingBoxDescent } = context.measureText('°');
            return (fontBoundingBoxAscent - fontBoundingBoxDescent) / 2000;
        });
        expect(baseline).toBeCloseTo(MONO_BASELINE, 2);
    });

    // The row of its crown, over the middle of the line, in each style: a skull that is drawn is taller
    const crownsUp = { characters: 0.6, pixels: 0.95, facets: 0.95 } as const;
    for (const style of ['characters', 'pixels', 'facets'] as const)
        test(`the owner's fish is downloaded with its crown and its tag, in gold, in ${style}; another's holds none`, async ({
            page
        }) => {
            const fish = [...named(), OWNERS];
            await seedRandom(page, KING[style].draw);
            await page.emulateMedia({ reducedMotion: 'reduce' });
            await answer(page, { fish });
            await answerFound(page, fish);
            const saved = async (number: number) => {
                await page.goto(`/?fish=${number}`);
                const [file] = await Promise.all([
                    page.waitForEvent('download'),
                    page.locator('.card .card-download').click()
                ]);
                return file;
            };
            const owners = await saved(0);
            await expect(page.locator(`.card ${KING[style].shows}`).first()).toBeVisible();
            expect(owners.suggestedFilename()).toBe('asciarium-nexlein-0.png');
            const drawn = await picture(page, owners, crownsUp[style]);
            // The foot of its tail, in his colour, across the middle: a few pixels where it forks deep
            expect(drawn.coloured).toBeGreaterThan(25);
            expect(drawn.inked).toBeGreaterThan(20);
            expect(drawn.crown).toBeGreaterThan(20);
            expect(drawn.tag).toBeGreaterThan(80);
            const plain = await saved(3);
            for (const up of Object.values(crownsUp)) {
                const { crown, tag } = await picture(page, plain, up);
                expect([crown, tag]).toEqual([0, 0]);
            }
        });

    for (const colorScheme of ['dark', 'light'] as const)
        test(`the owner's fish in low poly keeps on its picture the colours of its card, in the ${colorScheme}`, async ({
            page
        }) => {
            const fish = [...named(), OWNERS];
            await seedRandom(page, KING.facets.draw);
            await page.emulateMedia({ reducedMotion: 'reduce', colorScheme });
            await answer(page, { fish });
            await answerFound(page, fish);
            await page.goto('/?fish=0');
            const [file] = await Promise.all([
                page.waitForEvent('download'),
                page.locator('.card .card-download').click()
            ]);
            const data = Array.from(await readFile(await file.path()));
            const kept = await page.evaluate(async (bytes) => {
                const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
                // oxlint-disable-next-line unicorn/consistent-function-scoping -- in the page, its own scope
                const contextOf = (width: number, height: number) => {
                    const context = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
                    if (!context) throw new Error('No 2D canvas');
                    return context;
                };
                const context = contextOf(bitmap.width, bitmap.height);
                context.drawImage(bitmap, 0, 0);
                const { data: pixels } = context.getImageData(0, 0, bitmap.width, bitmap.height);
                const held = new Set<number>();
                for (let at = 0; at < pixels.length; at += 4)
                    held.add((pixels[at]! << 16) | (pixels[at + 1]! << 8) | pixels[at + 2]!);
                // Each facet's colour, as a canvas gives it back: to a step of a channel, as browsers round it
                const one = contextOf(1, 1);
                const facets = [...document.querySelectorAll('.card .bone-facets .facet')].map((path) => {
                    one.fillStyle = getComputedStyle(path).fill;
                    one.fillRect(0, 0, 1, 1);
                    const [red = 0, green = 0, blue = 0] = one.getImageData(0, 0, 1, 1).data;
                    const steps = [-1, 0, 1];
                    return steps.some((r) =>
                        steps.some((g) =>
                            steps.some((b) => held.has(((red + r) << 16) | ((green + g) << 8) | (blue + b)))
                        )
                    );
                });
                return { count: facets.length, share: facets.filter(Boolean).length / facets.length };
            }, data);
            expect(kept.count).toBeGreaterThan(20);
            expect(kept.share).toBeGreaterThan(0.9);
        });
});
