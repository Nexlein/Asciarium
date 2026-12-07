// The tank held still, as the production build serves it: reduced motion stops every frame and every animation, from
// the start or turned on mid-visit, and without JavaScript the decor still shows. The API is answered in the tests
// that draw fish (answers.ts): the preview's store is shared by every test. Every test fails on a console error or a
// CSP violation (fixtures.ts).
import { en } from '../src/i18n/en.ts';
import { answer, latest } from './answers.ts';
import { expect, test } from './fixtures.ts';
import { animations, countFrames, light } from './tank.ts';

test.describe('with reduced motion', () => {
    test.use({ reducedMotion: 'reduce' });

    test('nothing moves: no frame, no animation, no bubble; the light and the fish are drawn once, still', async ({
        page
    }) => {
        const frames = await countFrames(page);
        await answer(page, { fish: latest(5) });
        await page.goto('/');
        await expect(page.locator('.tank .fish')).toHaveCount(5);
        await expect(page.locator('.tank .fish').first()).toHaveCSS('transform', /matrix/);
        await expect.poll(async () => (await light(page)).lit).toBeGreaterThan(0);
        await page.waitForTimeout(500);
        expect(await frames()).toBe(0);
        expect((await animations(page)).all).toBe(0);
        await expect(page.locator('.tank .bubble, .tank .snow')).toHaveCount(0);
    });

    test('a fish still shows its card, at once and without turning', async ({ page, isMobile }) => {
        test.skip(isMobile, 'a mouse');
        await answer(page, { fish: latest(2) });
        await page.goto('/');
        // Through its row in the list, which a mouse always reaches: drawn once where a random seed puts it, a still
        // fish behind the words would stay out of reach. The list shows the newest's card; the mouse turns to the other
        await page.getByRole('button', { name: en.tank.list }).click();
        const row = page.getByRole('option').nth(1);
        await row.hover();
        // A step inside the row, clear of its rounded corners: a move that would turn the card if motion were allowed
        await row.hover({ position: { x: 40, y: 30 } });
        await expect(page.locator('.card .card-name')).toHaveText('Fish 0');
        const pane = page.locator('.card-pane');
        await expect(pane).toBeVisible();
        await expect(pane).toHaveCSS('transition-duration', '0s');
        await expect(pane).toHaveCSS('transform', 'none');
    });

    test('the list of fish opens at once', async ({ page }) => {
        await answer(page, { fish: latest(3) });
        await page.goto('/');
        await page.getByRole('button', { name: en.tank.list }).click();
        await expect(page.locator('.fish-list')).toBeVisible();
        await expect(page.locator('.fish-list')).toHaveCSS('transition-duration', '0s');
    });
});

test('reduced motion turned on mid-visit stops the decor and takes the bubbles away', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.tank .bubble').first()).toBeAttached({ timeout: 10_000 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(page.locator('.tank .bubble, .tank .snow')).toHaveCount(0);
    expect((await animations(page)).all).toBe(0);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect.poll(async () => (await animations(page)).running).toBeGreaterThan(0);
    await expect(page.locator('.tank .bubble').first()).toBeAttached({ timeout: 10_000 });
});

test('a card the mouse turned stands straight once reduced motion comes on', async ({ page, isMobile }) => {
    test.skip(isMobile, 'a mouse');
    await answer(page, { fish: latest(2) });
    await page.goto('/');
    // Through its row in the list, as in the test with reduced motion from the start; the mouse inside it turns the card
    await page.getByRole('button', { name: en.tank.list }).click();
    const row = page.getByRole('option').nth(1);
    await row.hover();
    await row.hover({ position: { x: 40, y: 30 } });
    const pane = page.locator('.card-pane');
    await expect(pane).toHaveCSS('transform', /^matrix3d/);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(pane).toHaveCSS('transform', 'none');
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
