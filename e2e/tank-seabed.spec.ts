// The seabed (src/tank/seabed/), as the production build serves it: drawn in place of the page's own floor, from the
// visit's seed, across the window and again when its width changes, its sand running on under the footer, and still
// under reduced motion.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { seedRandom } from './tank.ts';

/** The seabed's characters, as text; how many columns its rows hold, how wide they are drawn, and how wide the floor's
 * plane is. */
const floor = (page: Page) =>
    page.locator('.seabed-grid').evaluate((grid) => {
        const text = grid.textContent ?? '';
        return {
            text,
            cols: text.split('\n')[0]?.length ?? 0,
            drawn: grid.getBoundingClientRect().width,
            plane: grid.closest('.plane')?.getBoundingClientRect().width ?? 0
        };
    });

test("the seabed takes the page's own floor's place, and its sand runs on under the footer", async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.plane-floor .seabed-grid')).toBeAttached();
    // The page's own floor, for a visit without JavaScript, is gone
    await expect(page.locator('.plane-floor .dunes, .plane-floor .rock, .plane-floor .kelp')).toHaveCount(0);
    expect((await floor(page)).text).toMatch(/[_.'-]/);
    await expect(page.locator('.seabed-ground')).toBeAttached();
    await expect(page.locator('.plane-far .seabed-dunes')).toBeAttached();
    await expect(page.locator('.foot .seabed-sediment')).toBeAttached();
    // The footer's links still read as links, and are still reached
    await expect(page.locator('.foot a').first()).toBeVisible();
});

test('one seed draws one floor; another seed, another', async ({ page }) => {
    await seedRandom(page, 0.5);
    await page.goto('/');
    const first = await floor(page);
    await page.reload();
    expect(await floor(page)).toEqual(first);

    const other = await page.context().newPage();
    await seedRandom(other, 0.25);
    await other.goto('/');
    expect((await floor(other)).text).not.toBe(first.text);
    await other.close();
});

test('the floor spans the window, and is drawn again across a new width', async ({ page }) => {
    // Its rows reach across the floor's plane, and no further than one more character
    const spans = ({ cols, drawn, plane }: Awaited<ReturnType<typeof floor>>) =>
        drawn >= plane && drawn < plane + drawn / cols;
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    const wide = await floor(page);
    expect(spans(wide)).toBe(true);
    await page.setViewportSize({ width: 390, height: 800 });
    await expect.poll(async () => (await floor(page)).cols).toBeLessThan(wide.cols);
    expect(spans(await floor(page))).toBe(true);
});

test.describe('with reduced motion', () => {
    test.use({ reducedMotion: 'reduce' });

    test('the seabed is drawn, still, and no crab crosses it', async ({ page }) => {
        await page.goto('/');
        await expect(page.locator('.seabed-grid')).toBeAttached();
        expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
        // A crab, if the floor has one, keeps away
        for (const crab of await page.locator('.seabed-crab').all()) await expect(crab).toBeHidden();
    });
});
