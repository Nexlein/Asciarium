// The tank held still, as the production build serves it: reduced motion stops every frame and every animation, from
// the start or turned on mid-visit, the fish swimming again once it goes; under the pause, a turned phone cuts no fish
// and a list that comes late shows every fish; without JavaScript the decor still shows.
import { en } from '../src/i18n/en.ts';
import { ordinary } from '../tests/fixtures.ts';
import { answer } from './answers.ts';
import { expect, statusOf, test } from './fixtures.ts';
import { QUIET, animations, bootPaused, castSize, countFrames, light, nextFrames, simWait, transform } from './tank.ts';

test.describe('with reduced motion', () => {
    test.use({ reducedMotion: 'reduce' });

    test('nothing moves: no frame, no animation, no bubble; the light and the fish are drawn once, still', async ({
        page
    }) => {
        const frames = await countFrames(page);
        await answer(page, { fish: ordinary(5) });
        await page.goto('/');
        await expect(page.locator('.tank .fish')).toHaveCount(5);
        await expect(page.locator('.tank .fish').first()).toHaveCSS('transform', /matrix/);
        await expect.poll(async () => (await light(page)).lit).toBeGreaterThan(0);
        await page.waitForTimeout(QUIET);
        expect(await frames()).toBe(0);
        expect((await animations(page)).all).toBe(0);
        await expect(page.locator('.tank .bubble, .tank .snow')).toHaveCount(0);
    });

    test('a fish still shows its card, at once and without turning', async ({ page, desktopOnly }) => {
        desktopOnly('a mouse');
        await answer(page, { fish: ordinary(2) });
        await page.goto('/');
        // Through its row in the list, which a mouse always reaches: drawn once where a random seed puts it, a still
        // fish behind the words would stay out of reach. The list shows the newest's card; the mouse turns to the other
        await page.getByRole('button', { name: en.tank.list }).click();
        const row = page.getByRole('option').nth(1);
        await row.hover();
        // A step inside the row, clear of its rounded corners: a move that would turn the card if motion were allowed
        await row.hover({ position: { x: 40, y: 30 } });
        await expect(page.locator('.card .card-name')).toHaveText('Fish 1');
        const pane = page.locator('.card-pane');
        await expect(pane).toBeVisible();
        await expect(pane).toHaveCSS('transition-duration', '0s');
        await expect(pane).toHaveCSS('transform', 'none');
    });

    test('the list of fish opens at once', async ({ page }) => {
        await answer(page, { fish: ordinary(3) });
        await page.goto('/');
        await page.getByRole('button', { name: en.tank.list }).click();
        await expect(page.locator('.fish-list')).toBeVisible();
        await expect(page.locator('.fish-list')).toHaveCSS('transition-duration', '0s');
    });
});

test('reduced motion turned on mid-visit stops the decor and takes the bubbles away', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.tank .bubble').first()).toBeAttached(simWait(3));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(page.locator('.tank .bubble, .tank .snow')).toHaveCount(0);
    expect((await animations(page)).all).toBe(0);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect.poll(async () => (await animations(page)).running).toBeGreaterThan(0);
    await expect(page.locator('.tank .bubble').first()).toBeAttached(simWait(3));
});

test('the fish stop as reduced motion comes on mid-visit, and swim again once it goes', async ({ page }) => {
    await answer(page, { fish: ordinary(3) });
    await page.goto('/');
    const fish = page.locator('.tank .fish').first();
    await expect(fish).toHaveCSS('transform', /matrix/);
    const at = await transform(fish);
    await expect.poll(() => transform(fish), simWait(1)).not.toBe(at);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    // The change heard, the next frame is the last: from then on the fish stays where it was drawn
    const stays = async () => {
        const before = await transform(fish);
        await nextFrames(page);
        return (await transform(fish)) === before;
    };
    await expect.poll(stays, simWait(1)).toBe(true);
    const still = await transform(fish);
    await page.waitForTimeout(QUIET);
    expect(await transform(fish)).toBe(still);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect.poll(() => transform(fish), simWait(1)).not.toBe(still);
});

test('a card the mouse turned stands straight once reduced motion comes on', async ({ page, desktopOnly }) => {
    desktopOnly('a mouse');
    await answer(page, { fish: ordinary(2) });
    await page.goto('/');
    // Through its row in the list, as in the test with reduced motion from the start; the mouse in it turns the card
    await page.getByRole('button', { name: en.tank.list }).click();
    const row = page.getByRole('option').nth(1);
    await row.hover();
    await row.hover({ position: { x: 40, y: 30 } });
    const pane = page.locator('.card-pane');
    await expect(pane).toHaveCSS('transform', /^matrix3d/);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(pane).toHaveCSS('transform', 'none');
});

test('a phone turned under the pause cuts no fish at its edges', async ({ page, mobileOnly }) => {
    mobileOnly('a phone, which turns');
    // 8 seconds into this seed, a fish near the right wall faces the other way: larger on the turned phone, it grew
    // past the wall. Should the world draw its random numbers otherwise, look for another seed
    await bootPaused(page, 6);
    await answer(page, { fish: ordinary(30) });
    await page.goto('/');
    const fish = page.locator('.tank .fish-line');
    await expect(fish).toHaveCount(await castSize(page));
    await page.clock.runFor(8000);
    await page.getByRole('button', { name: en.controls.pause }).click();
    const { width, height } = page.viewportSize()!;
    await page.setViewportSize({ width: height, height: width });
    // The tank laid out again, after its short wait: the light's canvas takes the new width, one pixel each on a phone
    await expect
        .poll(async () => {
            await page.clock.runFor(200);
            return page.locator('.tank-light').evaluate((canvas: HTMLCanvasElement) => canvas.width);
        })
        .toBe(height);
    for (const one of await fish.all()) {
        const box = (await one.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(height);
    }
});

test.describe('a list that comes late, once the page has arrived', () => {
    // The browser logs the failed request itself
    test.use({ descent: true, allowedErrors: [statusOf(503)] });

    test('under the pause, shows every fish it counts at once, none left to come in', async ({ page }) => {
        await bootPaused(page, 1);
        await answer(page, { status: 503 });
        await page.goto('/');
        await expect(page.locator('.intro-count')).toHaveText(en.tank.error);
        // The camera comes down its own way, in under 8 seconds: landed by the visitor, the fish would be in at once
        await page.clock.runFor(8000);
        await expect(page.locator('.tank')).toHaveClass(/\barrived\b/);
        await page.getByRole('button', { name: en.controls.pause }).click();
        // Asked again 10 seconds after it failed (src/tank/client/keep-loading.ts)
        await answer(page, { fish: ordinary(30) });
        await page.clock.runFor(10_000);
        const size = await castSize(page);
        await expect(page.locator('.intro-count')).toHaveText(`${size} fish`);
        const fish = page.locator('.tank .fish');
        await expect(fish).toHaveCount(size);
        for (const one of await fish.all()) {
            await expect(one).toBeInViewport();
            await expect(one).toHaveCSS('opacity', '1');
        }
    });
});

test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    test('the decor shows, still', async ({ page }) => {
        await page.goto('/');
        for (const part of ['.tank-wave', '.dunes', '.rock-left', '.anemone-1', '.kelp-1', '.ray'])
            await expect(page.locator(part).first(), part).toBeVisible();
        await expect(page.locator('.tank .bubble, .tank .snow')).toHaveCount(0);
        await expect(page.locator('.intro-list')).toBeHidden();
    });
});
