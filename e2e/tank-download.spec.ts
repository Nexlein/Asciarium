// Taking a fish away (src/tank/share/take-away.ts), as the production build serves it: from the list's foot for every
// visitor, from a fish's card for a mouse or a finger, from beside the line of the fish just made; its picture, a PNG
// the size of a share picture, twice over, drawn in the page's theme; its sticker; or a copy of it as text.
import { readFile } from 'node:fs/promises';
import type { Download, JSHandle, Locator, Page } from '@playwright/test';
import { en } from '../src/i18n/en.ts';
import { fr } from '../src/i18n/fr.ts';
import { LAYOUT, POSTCARD, TAG } from '../src/tank/picture/postcard.ts';
import { MONO_BASELINE } from '../src/tank/world/glyphs.ts';
import { OWNERS, numbered, ordinary } from '../tests/fixtures.ts';
import { answer, answerFound, answerMaking, named } from './answers.ts';
import { expect, test } from './fixtures.ts';
import {
    KEPT_OUT,
    KING,
    LATER,
    LET_GO,
    addRules,
    copied,
    downloaded,
    reachedMiddle,
    seedRandom,
    sendBulle,
    stubClipboard,
    useFixedDay
} from './tank.ts';

interface Picture {
    width: number;
    height: number;
    /** The top left pixel's red, green and blue: the water at the surface. */
    corner: number[];
    /** How many pixels of the fish's middle row take a colour: far from grey. */
    coloured: number;
    /** How many pixels of the name's row are as bright as the ink of Midnight, or as dark as Daylight's. */
    inked: number;
    /** How many pixels are of a gold, whichever, in the row that has the most, where the owner's fish has its crown. */
    crown: number;
    /** How many pixels are the gold of its tag (--gold), in the tag's row. */
    tag: number;
}

/** A downloaded PNG on a canvas of its own in the page, to read there. */
async function canvasOf(page: Page, download: Download): Promise<JSHandle<CanvasRenderingContext2D>> {
    const bytes = await readFile(await download.path());
    expect(bytes.subarray(1, 4).toString('latin1')).toBe('PNG');
    // In base64: an array of its bytes, a million and more, takes seconds to hand over
    return page.evaluateHandle(async (data) => {
        const png = Uint8Array.from(atob(data), (character) => character.charCodeAt(0));
        const bitmap = await createImageBitmap(new Blob([png], { type: 'image/png' }));
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) throw new Error('No 2D canvas');
        context.drawImage(bitmap, 0, 0);
        return context;
    }, bytes.toString('base64'));
}

/** How far down the crown of the owner's fish is looked for, in CSS pixels: as large as it may be, the tips of its
 * tail, as warm as a gold, are lower. */
const CROWN_FOOT = 112;

/** A downloaded picture, read back: its size, and what a few of its rows hold. */
async function picture(page: Page, download: Download): Promise<Picture> {
    const drawn = await canvasOf(page, download);
    const rows = {
        fish: LAYOUT.fish.middle * POSTCARD.scale,
        name: (LAYOUT.name.baseline - LAYOUT.name.size / 4) * POSTCARD.scale,
        crown: CROWN_FOOT * POSTCARD.scale,
        tag: (LAYOUT.name.baseline - TAG.up) * POSTCARD.scale
    };
    return drawn.evaluate((context, { fish, name, crown, tag }) => {
        const { width, height } = context.canvas;
        const row = (y: number) => {
            const { data: pixels } = context.getImageData(0, y, width, 1);
            return Array.from({ length: width }, (_, x) => Array.from(pixels.subarray(x * 4, x * 4 + 3)));
        };
        const corner = row(0)[0] ?? [];
        const light = corner.reduce((sum, channel) => sum + channel, 0) > 3 * 128;
        return {
            width,
            height,
            corner,
            coloured: row(fish).filter((pixel) => Math.max(...pixel) - Math.min(...pixel) > 80).length,
            inked: row(name).filter((pixel) => (light ? Math.max(...pixel) < 80 : Math.min(...pixel) > 180)).length,
            crown: Math.max(
                ...Array.from(
                    { length: crown / 4 },
                    (_, at) => row(4 * at).filter(([red = 0, , blue = 0]) => red - blue > 120).length
                )
            ),
            tag: row(tag).filter((pixel) => [243, 186, 37].every((c, at) => Math.abs(pixel[at]! - c) < 12)).length
        };
    }, rows);
}

/** The picture of the fish on the card, saved from its corner. */
async function pictureFromCard(page: Page): Promise<Download> {
    await page.locator('.card .card-download').click();
    return downloaded(page, () => page.locator('.card').getByText(en.tank.formats.picture).click());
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
        await page.keyboard.press('Enter');
        // Its choices come right after it in the Tab order
        const menu = page.getByRole('group', { name: 'Download (Ada)' });
        await page.keyboard.press('Tab');
        await expect(menu.getByRole('button', { name: en.tank.formats.picture })).toBeFocused();
        const saved = await downloaded(page, () => page.keyboard.press('Enter'));
        await expect(menu).toBeHidden();
        expect(saved.suggestedFilename()).toBe('asciarium-ada-3.png');
        const drawn = await picture(page, saved);
        expectDrawn(drawn);
        // Midnight's water is dark at the surface, under a ray too
        expect(Math.max(...drawn.corner)).toBeLessThan(120);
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
        await page.getByRole('button', { name: fr.tank.download, exact: true }).click();
        const saved = await downloaded(page, () => page.getByRole('button', { name: fr.tank.formats.picture }).click());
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
        const press = (pressed: Locator) => (isMobile ? pressed.tap() : pressed.click());
        await press(button);
        const choice = page.locator('.card').getByText(en.tank.formats.picture);
        const saved = await downloaded(page, () => press(choice));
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
                await page.goto(`/fish/${number}`);
                const file = await pictureFromCard(page);
                return file;
            };
            const owners = await saved(0);
            await expect(page.locator(`.card ${KING[style].shows}`).first()).toBeVisible();
            expect(owners.suggestedFilename()).toBe('asciarium-nexlein-0.png');
            const drawn = await picture(page, owners);
            // The foot of its tail, in his colour, across the middle: a few pixels where it forks deep
            expect(drawn.coloured).toBeGreaterThan(25);
            expect(drawn.inked).toBeGreaterThan(20);
            expect(drawn.crown).toBeGreaterThan(20);
            expect(drawn.tag).toBeGreaterThan(80);
            const { crown, tag } = await picture(page, await saved(3));
            expect([crown, tag]).toEqual([0, 0]);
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
            await page.goto('/fish/0');
            await expect(page.locator('.card .bone-facets').first()).toBeVisible();
            // Facing right, as on its card: the other way, the light falls on it from the other side
            await page.evaluate(() => {
                Math.random = () => 0.5;
            });
            const file = await pictureFromCard(page);
            const kept = await (
                await canvasOf(page, file)
            ).evaluate((context) => {
                const { data: pixels } = context.getImageData(0, 0, context.canvas.width, context.canvas.height);
                const held = new Set<number>();
                for (let at = 0; at < pixels.length; at += 4)
                    held.add((pixels[at]! << 16) | (pixels[at + 1]! << 8) | pixels[at + 2]!);
                // Each facet's colour, as a canvas gives it back: to a step of a channel, as browsers round it
                const one = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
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
            });
            expect(kept.count).toBeGreaterThan(20);
            expect(kept.share).toBeGreaterThan(0.9);
        });
});

/** What a sticker holds, read back: its size, and shares of its pixels. */
async function sticker(page: Page, download: Download) {
    return (await canvasOf(page, download)).evaluate((context) => {
        const { width, height } = context.canvas;
        const { data: pixels } = context.getImageData(0, 0, width, height);
        const held = { clear: 0, white: 0, coloured: 0, edge: 0 };
        for (let at = 0; at < pixels.length; at += 4) {
            const [red = 0, green = 0, blue = 0, alpha = 0] = pixels.subarray(at, at + 4);
            const x = (at / 4) % width;
            const y = Math.floor(at / 4 / width);
            if (alpha === 0) held.clear++;
            else if (alpha === 255 && Math.min(red, green, blue) > 250) held.white++;
            else if (alpha === 255 && Math.max(red, green, blue) - Math.min(red, green, blue) > 60) held.coloured++;
            // Cut out whole: nothing solid touches an edge
            if (alpha > 200 && (x === 0 || y === 0 || x === width - 1 || y === height - 1)) held.edge++;
        }
        const all = pixels.length / 4;
        return {
            wide: width,
            high: height,
            edge: held.edge,
            clear: held.clear / all,
            white: held.white / all,
            coloured: held.coloured / all
        };
    });
}

test.describe('a fish taken away', () => {
    test('as a sticker: cut out on a clear ground, outlined in white, in its colours, each one its own', async ({
        page
    }) => {
        await answer(page, { fish: named() });
        await page.goto('/');
        await page.getByRole('button', { name: en.tank.list }).click();
        await expect(page.getByRole('option', { selected: true })).toHaveAccessibleName(/^Nemo,/);
        const save = async (theme: string) => {
            await page.locator(`[data-theme-id='${theme}']`).click();
            await page.getByRole('button', { name: en.tank.download, exact: true }).click();
            const file = await downloaded(page, () =>
                page.getByRole('button', { name: en.tank.formats.sticker }).click()
            );
            expect(file.suggestedFilename()).toBe('asciarium-nemo-4-sticker.png');
            return sticker(page, file);
        };
        const drawn = [await save('midnight'), await save('daylight')];
        for (const { wide, high, edge, clear, white, coloured } of drawn) {
            expect([wide > 512, high > 100, edge]).toEqual([true, true, 0]);
            expect(clear).toBeGreaterThan(0.3);
            expect(white).toBeGreaterThan(0.05);
            expect(coloured).toBeGreaterThan(0.03);
        }
        expect(drawn[0]).not.toEqual(drawn[1]);
    });

    test('as text, from beside the line of the fish just made: its characters, its name and its link', async ({
        page
    }) => {
        await stubClipboard(page);
        await answer(page, { fish: named() });
        await answerMaking(page, { asSent: numbered(5) });
        await page.goto('/');
        await sendBulle(page);
        await page.getByRole('button', { name: 'Download (Bulle)' }).click();
        await page.getByRole('group', { name: 'Download (Bulle)' }).getByText(en.tank.formats.text).click();
        await expect(page.locator('.intro-shared')).toHaveText(en.tank.textCopied);
        const [line, name, link] = ((await copied(page)) ?? '').split('\n');
        // Facing right or left, its bubbles out of its mouth
        expect(line).toMatch(/^\S{5,} .*[.·°ºo]$|^[.·°ºo] .*\S{5,}$/);
        expect([name, link]).toEqual(['Bulle #5', new URL('/fish/5', page.url()).href]);
        await expect(page.locator('.intro-shared')).toBeEmpty();
    });

    test("closes its menu on Escape, a press elsewhere or a choice, and nothing else: the list, a fish's card", async ({
        page,
        desktopOnly
    }) => {
        desktopOnly('a keyboard');
        const fish = named();
        await answer(page, { fish });
        await answerFound(page, fish);
        await page.goto('/fish/2');
        const menu = page.locator('.menu:popover-open');
        const card = page.locator('.card');
        await page.locator('.card-download').click();
        await expect(menu).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(menu).toBeHidden();
        await expect(card).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(card).toBeHidden();

        const list = page.getByRole('listbox', { name: en.tank.list });
        await page.getByRole('button', { name: en.tank.list }).click();
        const button = page.getByRole('button', { name: en.tank.download, exact: true });
        await button.press('Enter');
        await expect(menu).toBeVisible();
        await expect(button).toHaveAttribute('aria-expanded', 'true');
        await page.keyboard.press('Escape');
        await expect(menu).toBeHidden();
        await expect(button).toBeFocused();
        await expect(button).toHaveAttribute('aria-expanded', 'false');
        await expect(list).toBeVisible();
        await button.click();
        await page.locator('.intro-text').click();
        await expect(menu).toBeHidden();
        await expect(list).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(list).toBeHidden();
    });

    test('closes its menu with the list, and with the choice it was opened on', async ({ page, desktopOnly }) => {
        desktopOnly('a keyboard');
        await answer(page, { fish: named() });
        await page.goto('/');
        const menu = page.locator('.menu:popover-open');
        const opener = page.getByRole('button', { name: en.tank.list });
        const list = page.getByRole('listbox', { name: en.tank.list });
        const download = page.getByRole('button', { name: en.tank.download, exact: true });
        await opener.click();
        await download.press('Enter');
        await expect(menu).toBeVisible();
        // No press outside it, which would close it first
        await opener.press('Enter');
        await expect(list).toBeHidden();
        await opener.press('Enter');
        await expect(list).toBeVisible();
        await expect(menu).toHaveCount(0);
        await download.press('Enter');
        await expect(page.getByRole('group', { name: 'Download (Nemo)' })).toBeVisible();
        await page.getByRole('option').first().press('ArrowDown');
        await expect(menu).toHaveCount(0);
        await download.press('Enter');
        await expect(page.getByRole('group', { name: 'Download (Ada)' })).toBeVisible();
    });

    test('keeps its button unavailable while a file is made, the list built again meanwhile', async ({ page }) => {
        const fish = named();
        await answer(page, { fish }, fish[2]);
        await page.route('**/api/report', (route) => route.fulfill({ status: 204 }));
        const { promise: come, resolve: letCome } = Promise.withResolvers<void>();
        await page.route(LATER.fishFile, async (route) => {
            await come;
            await route.fallback();
        });
        await page.goto('/');
        await page.getByRole('button', { name: en.tank.list }).click();
        const options = page.getByRole('option');
        await options.nth(1).click();
        const button = page.getByRole('button', { name: en.tank.download, exact: true });
        await button.click();
        const saving = page.waitForEvent('download');
        await page.getByRole('button', { name: en.tank.formats.picture }).click();
        await expect(button).toHaveAttribute('aria-disabled', 'true');
        // A report that came back builds the rows again
        await page.getByRole('button', { name: en.tank.report }).click();
        await page.getByRole('button', { name: en.tank.reportYes, exact: true }).click();
        await expect(options.nth(1)).toContainText(en.tank.reported);
        await expect(button).toHaveAttribute('aria-disabled', 'true');
        // Unavailable, it takes a press all the same (aria-disabled): Playwright would wait
        await button.click({ force: true });
        await expect(page.locator('.menu:popover-open')).toHaveCount(0);
        letCome();
        await saving;
        await expect(button).not.toHaveAttribute('aria-disabled', 'true');
    });

    test('has Escape close its menu alone: another opened over it, a question to report, the feeding', async ({
        page,
        desktopOnly
    }) => {
        desktopOnly('a keyboard');
        await answer(page, { fish: named() });
        await answerMaking(page, { asSent: numbered(5) });
        await page.goto('/');
        await sendBulle(page);
        const menu = page.locator('.menu:popover-open');
        const escape = async () => {
            await expect(menu).toHaveCount(1);
            await page.keyboard.press('Escape');
            await expect(menu).toHaveCount(0);
        };
        const feed = page.getByRole('button', { name: en.tank.feed });
        const made = page.getByRole('button', { name: 'Download (Bulle)' });
        // The last button to come, once the fish is in: pressed before, the others may move from under the press
        await expect(page.locator('.intro-links')).toBeVisible(LET_GO);
        await feed.click();
        await expect(page.locator('.tank')).toHaveClass(/tank-feeding/);
        await made.press('Enter');
        await escape();
        await expect(page.locator('.tank')).toHaveClass(/tank-feeding/);
        await feed.click();

        const list = page.getByRole('listbox', { name: en.tank.list });
        const download = page.getByRole('button', { name: en.tank.download, exact: true });
        await page.getByRole('button', { name: en.tank.list }).press('Enter');
        await page.getByRole('option').first().press('ArrowDown');
        await page.getByRole('button', { name: en.tank.report }).press('Enter');
        const question = page.locator('.report-ask');
        await expect(question).toBeVisible();
        await download.press('Enter');
        await escape();
        await expect(question).toBeVisible();
        await download.press('Enter');
        await made.press('Enter');
        await escape();
        await expect(list).toBeVisible();
    });

    test('closes its menu on a press on the water, and keeps the card', async ({ page, isMobile }) => {
        const fish = named();
        await answer(page, { fish });
        await answerFound(page, fish);
        await page.goto('/fish/2');
        const menu = page.locator('.menu:popover-open');
        await page.locator('.card-download').click();
        await expect(menu).toBeVisible();
        const tank = (await page.locator('.tank').boundingBox())!;
        const water = { x: 4, y: tank.y + tank.height * 0.7 };
        const press = () => (isMobile ? page.touchscreen.tap(water.x, water.y) : page.mouse.click(water.x, water.y));
        await press();
        await expect(menu).toHaveCount(0);
        const card = page.locator('.card');
        await expect(card).toBeVisible();
        // The next one lets the fish go, unless a creature swims by there and takes it
        await expect(async () => {
            await press();
            await expect(card).toBeHidden({ timeout: 500 });
        }).toPass();
    });

    test('has an edge round its menu in forced colours, and room in the window for text twice as large', async ({
        page
    }) => {
        await page.setViewportSize({ width: 360, height: 740 });
        await page.emulateMedia({ forcedColors: 'active' });
        // As the page opens: set later, the words move down as the button is pressed, and the press misses it
        await page.addInitScript(addRules, ':root { font-size: 200% }');
        await answer(page, { fish: named() });
        await page.goto('/fr/');
        await page.getByRole('button', { name: fr.tank.list }).click();
        await page.getByRole('button', { name: fr.tank.download, exact: true }).click();
        const menu = page.locator('.menu:popover-open');
        await expect(menu).toBeVisible();
        await expect(menu).toHaveCSS('border-top-width', '1px');
        const { left, right, wide, inner } = await menu.evaluate((element) => {
            const box = element.getBoundingClientRect();
            return { left: box.left, right: box.right, wide: element.scrollWidth, inner: element.clientWidth };
        });
        expect([left >= 0, right <= 360, wide <= inner]).toEqual([true, true, true]);
    });

    for (const where of ['made', 'list', 'card'] as const)
        test(`has its menu whole in the window, each choice as large as a finger needs on a phone: ${where}`, async ({
            page,
            isMobile
        }) => {
            const fish = named();
            await answer(page, { fish });
            await answerFound(page, fish);
            await answerMaking(page, { asSent: numbered(5) });
            await page.goto(where === 'card' ? '/fr/fish/2' : '/fr/');
            if (where === 'made') await sendBulle(page, fr);
            if (where === 'list') await page.getByRole('button', { name: fr.tank.list }).click();
            const opener = { made: '.intro-download', list: '.fish-download', card: '.card-download' }[where];
            await page.locator(opener).click();
            const menu = page.locator('.menu:popover-open');
            await expect(menu).toBeInViewport({ ratio: 1 });
            for (const choice of await menu.getByRole('button', { includeHidden: true }).all()) {
                const { height, width } = (await choice.boundingBox())!;
                expect(Math.min(height, width)).toBeGreaterThanOrEqual(isMobile ? 44 : 24);
            }
        });

    test('in a browser without popovers, is saved as its picture at once', async ({ page }) => {
        await page.addInitScript(() => {
            // @ts-expect-error -- every browser the tests run has it
            delete HTMLElement.prototype.popover;
        });
        await answer(page, { fish: named() });
        await page.goto('/');
        await page.getByRole('button', { name: en.tank.list }).click();
        await expect(page.getByRole('option', { selected: true })).toHaveAccessibleName(/^Nemo,/);
        const file = await downloaded(page, () =>
            page.getByRole('button', { name: en.tank.download, exact: true }).click()
        );
        expect(file.suggestedFilename()).toBe('asciarium-nemo-4.png');
        await expect(page.locator('.menu')).toHaveCount(0);
    });

    test('as a picture, has a decor of its own each time, clear of its words; none in forced colours', async ({
        page
    }) => {
        await answer(page, { fish: named() });
        await page.goto('/fr/');
        await page.getByRole('button', { name: fr.tank.list }).click();
        await expect(page.getByRole('option', { selected: true })).toHaveAccessibleName(/^Nemo,/);
        // Where the floor stands, between the bubbles, and the line just under the date: how many of their pixels
        // differ sharply from the next, as no water does, nor light; and a number for the whole
        const date = 2 * LAYOUT.since.baseline;
        const places = {
            floor: { left: 480, top: date + 60, width: 1260, height: 340 },
            words: { left: 700, top: date + 12, width: 1000, height: 10 }
        };
        const edges = async () => {
            await page.getByRole('button', { name: fr.tank.download, exact: true }).click();
            const file = await downloaded(page, () =>
                page.getByRole('button', { name: fr.tank.formats.picture }).click()
            );
            return (await canvasOf(page, file)).evaluate((context, { floor, words }) => {
                const sharpIn = ({ left, top, width, height }: typeof floor) => {
                    const { data } = context.getImageData(left, top, width, height);
                    let [sharp, drawn] = [0, 0];
                    for (let at = 0; at < data.length - 4; at += 4) {
                        const step = [0, 1, 2].reduce((sum, i) => sum + Math.abs(data[at + i]! - data[at + i + 4]!), 0);
                        if (step > 24 && (at / 4 + 1) % width > 0) sharp += 1;
                        drawn = (drawn * 31 + data[at]!) >>> 0;
                    }
                    return { sharp, drawn };
                };
                return { floor: sharpIn(floor), words: sharpIn(words) };
            }, places);
        };
        const [first, second] = [await edges(), await edges()];
        for (const { floor, words } of [first, second])
            expect([floor.sharp > 50, words.sharp], JSON.stringify(floor)).toEqual([true, 0]);
        expect(first.floor.drawn).not.toBe(second.floor.drawn);
        await page.emulateMedia({ forcedColors: 'active' });
        expect((await edges()).floor.sharp).toBe(0);
    });
});

test.describe('a fish whose picture cannot be made', () => {
    test.use({ allowedErrors: [KEPT_OUT] });

    test('has it said, once what paints it did not come', async ({ page }) => {
        await page.route(LATER.fishFile, (route) => route.abort());
        await answer(page, { fish: named() });
        await page.goto('/');
        await page.getByRole('button', { name: en.tank.list }).click();
        const button = page.getByRole('button', { name: en.tank.download, exact: true });
        await button.click();
        await page.getByRole('button', { name: en.tank.formats.picture }).click();
        await expect(page.getByText(en.tank.saveFailed)).toBeAttached();
        await expect(button).not.toHaveAttribute('aria-disabled', 'true');
    });
});
