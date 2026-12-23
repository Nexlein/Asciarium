// Feeding the fish (src/tank/panes/feed-button.ts), as the production build serves it: the button turned on by a mouse
// or a finger, a press on the water dropping crumbs; a key dropping them at once and the status line saying how many
// fish came; Escape, a pane, the pause and reduced motion turning it off.
import type { Page } from '@playwright/test';
import { en } from '../src/i18n/en.ts';
import { fr } from '../src/i18n/fr.ts';
import { MAX_CRUMBS } from '../src/tank/world/sim.ts';
import { ordinary } from '../tests/fixtures.ts';
import { answer } from './answers.ts';
import { expect, test } from './fixtures.ts';
import { QUIET, simWait } from './tank.ts';

/** A point on the water, clear of the words: low and to the right. */
async function water(page: Page): Promise<{ x: number; y: number }> {
    const box = await page.locator('.tank').boundingBox();
    if (!box) throw new Error('No tank');
    return { x: box.x + box.width * 0.8, y: box.y + box.height * 0.6 };
}

const crumbs = (page: Page) => page.locator('.tank .crumb');

/** What the status line may say once a pinch has fallen in, in these words. */
const fed = ({ tank }: typeof en) =>
    new RegExp(
        [tank.fedOne, tank.fedOther.replace('{count}', '\\d+'), tank.fedNone]
            .map((line) => line.replaceAll('.', '\\.'))
            .join('|')
    );

test.beforeEach(async ({ page }) => {
    await answer(page, { fish: ordinary(6) });
});

test('a mouse turns it on: each press on the water drops crumbs, until the button turns it off', async ({
    page,
    desktopOnly
}) => {
    desktopOnly('a mouse');
    await page.goto('/');
    const feed = page.getByRole('button', { name: en.tank.feed });
    await feed.click();
    await expect(feed).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.tank')).toHaveClass(/tank-feeding/);
    const { x, y } = await water(page);
    await page.mouse.click(x, y);
    await expect.poll(() => crumbs(page).count()).toBeGreaterThanOrEqual(3);
    await feed.click();
    await expect(feed).not.toHaveAttribute('aria-pressed');
    const before = await crumbs(page).count();
    await page.mouse.click(x, y);
    await page.waitForTimeout(QUIET);
    expect(await crumbs(page).count()).toBeLessThanOrEqual(before);
});

test('pinches given faster than the fish eat fill the water: then none drops, the status line says why, and the button once off is unavailable', async ({
    page,
    desktopOnly
}) => {
    desktopOnly('a mouse');
    // No fish: nothing eats the crumbs meanwhile
    await answer(page, { fish: [] });
    await page.goto('/');
    const feed = page.getByRole('button', { name: en.tank.feed });
    await feed.click();
    const { x, y } = await water(page);
    for (let pinch = 0; pinch < 12; pinch++) await page.mouse.click(x - pinch * 10, y);
    await expect(crumbs(page)).toHaveCount(MAX_CRUMBS);
    const said = page.locator('.intro-fed');
    await expect(said).toHaveText(en.tank.fedFull);
    // Still on, and available: the water has lost its cursor for food, and a click turns the button off
    await expect(page.locator('.tank')).not.toHaveClass(/tank-feeding/);
    await expect(feed).toHaveAttribute('aria-disabled', 'false');
    await feed.click();
    await expect(feed).not.toHaveAttribute('aria-pressed');
    await expect(feed).toHaveAttribute('aria-disabled', 'true');
    // Off: a key says the water is full again, and drops nothing
    await feed.focus();
    await page.keyboard.press('Enter');
    await expect(said).toHaveText(en.tank.fedFull);
    await expect(crumbs(page)).toHaveCount(MAX_CRUMBS);
    await expect(feed).not.toHaveAttribute('aria-pressed');
});

test('a finger turns it on, and a tap on the water drops crumbs', async ({ page, mobileOnly }) => {
    mobileOnly('a finger');
    await page.goto('/');
    const feed = page.getByRole('button', { name: en.tank.feed });
    await feed.tap();
    await expect(feed).toHaveAttribute('aria-pressed', 'true');
    const { x, y } = await water(page);
    await page.touchscreen.tap(x, y);
    await expect.poll(() => crumbs(page).count()).toBeGreaterThanOrEqual(3);
});

test('a key drops crumbs at once, and the status line says how many fish came to eat', async ({ page }) => {
    await page.goto('/fr/');
    const feed = page.getByRole('button', { name: fr.tank.feed });
    await feed.focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => crumbs(page).count()).toBeGreaterThanOrEqual(3);
    await expect(feed).not.toHaveAttribute('aria-pressed');
    // The fish swim to the crumbs, then eat: the world's seconds
    await expect(page.locator('.intro-fed')).toHaveText(fed(fr), simWait(3));
});

test('Escape, a key on the button, or a pane opening, turns it off', async ({ page, desktopOnly }) => {
    desktopOnly('a mouse');
    await page.goto('/');
    const feed = page.getByRole('button', { name: en.tank.feed });
    await feed.click();
    await page.keyboard.press('Escape');
    await expect(feed).not.toHaveAttribute('aria-pressed');
    await feed.click();
    // A key on the button turns it off too, and drops nothing
    await page.keyboard.press('Enter');
    await expect(feed).not.toHaveAttribute('aria-pressed');
    await expect(crumbs(page)).toHaveCount(0);
    await feed.click();
    await page.getByRole('button', { name: en.tank.list }).click();
    await expect(feed).not.toHaveAttribute('aria-pressed');
    await expect(page.locator('.tank')).not.toHaveClass(/tank-feeding/);
});

test('the pause turns it off, and drops nothing', async ({ page }) => {
    await page.goto('/');
    const feed = page.getByRole('button', { name: en.tank.feed });
    await feed.click();
    await page.getByRole('button', { name: en.controls.pause }).click();
    await expect(feed).toHaveAttribute('aria-disabled', 'true');
    await expect(feed).not.toHaveAttribute('aria-pressed');
    await feed.focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(QUIET);
    await expect(crumbs(page)).toHaveCount(0);
});

test.describe('with reduced motion', () => {
    test.use({ reducedMotion: 'reduce' });

    test('there is no button to feed the fish', async ({ page }) => {
        await page.goto('/');
        await expect(page.getByRole('button', { name: en.tank.list })).toBeVisible();
        await expect(page.getByRole('button', { name: en.tank.feed })).toBeHidden();
    });
});
