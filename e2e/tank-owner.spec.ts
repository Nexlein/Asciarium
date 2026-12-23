// The owner's fish, #0 (docs/adr/0068-the-owner-s-fish.md), as the production build serves it: it comes seconds after
// the others, crowned, its name and its tag under it, then leaves; its card in gold, its tag in the list.
import { OWNER_TAG } from '../shared/owner.ts';
import { en } from '../src/i18n/en.ts';
import { OWNERS, ordinary } from '../tests/fixtures.ts';
import { answer, answerFound } from './answers.ts';
import { expect, test } from './fixtures.ts';
import { bootPaused, castSize } from './tank.ts';

/** The owner's fish and `count` others, the highest number first. */
const withOwners = (count: number) => [...ordinary(count), OWNERS];

test.describe("the owner's fish", () => {
    test('comes seconds after the others, crowned, its name and tag under it, and leaves for a fish that waits', async ({
        page
    }) => {
        // Two minutes and a half of the tank's time, played frame by frame
        test.slow();
        await answer(page, { fish: withOwners(40) });
        await bootPaused(page, 3);
        await page.goto('/');
        const cast = await castSize(page);
        const fish = page.locator('.tank .fish');
        const owners = page.locator('.tank .fish', { has: page.locator('.crown') });
        await expect(fish).toHaveCount(cast);
        await expect(owners).toHaveCount(0);
        // Past VISITS.first (src/tank/world/school.ts) and the page's arrival
        for (let waited = 0; waited < 40 && (await owners.count()) === 0; waited += 2) await page.clock.runFor(2000);
        await expect(owners).toHaveCount(1);
        await expect(owners.locator('.fish-owner')).toHaveText(`${OWNERS.name}${OWNER_TAG}`);
        await expect(owners.locator('[data-bone="rib"]')).toHaveCount(4);
        // Light glints on its crown, unless the tank is paused
        const glint = owners.locator('.crown-glint').first();
        await expect(glint).toHaveCSS('animation-name', 'crown-glint');
        await page.getByRole('button', { name: en.controls.pause }).click();
        await expect(glint).toHaveCSS('animation-name', 'none');
        await page.getByRole('button', { name: en.controls.pause }).click();
        // Past VISITS.stay
        for (let waited = 0; waited < 150 && (await owners.count()) > 0; waited += 5) await page.clock.runFor(5000);
        await expect(owners).toHaveCount(0);
    });

    test('has its card in gold, its tag there and in the list, said with its name', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await answer(page, { fish: withOwners(3) });
        await answerFound(page, withOwners(3));
        await page.goto('/?fish=0');
        const card = page.locator('.card');
        await expect(card.locator('.card-name')).toHaveText(OWNERS.name);
        await expect(card).toHaveClass(/card-owner/);
        await expect(card.locator('.mark-owner')).toHaveText(OWNER_TAG);
        await expect(card.locator('.crown')).toHaveCount(1);
        await expect(card.locator('.crown-glint').first()).toHaveCSS('animation-name', 'none');
        await page.getByRole('button', { name: en.tank.list }).click();
        const rows = page.getByRole('option');
        await expect(rows).toHaveCount(4);
        await expect(rows.last().locator('.mark-owner')).toHaveText(OWNER_TAG);
        await expect(
            page.getByRole('option', { name: new RegExp(`${OWNERS.name}, #0, .*${OWNER_TAG}`) })
        ).toBeVisible();
        // The gold is its own: another fish's card is back to plain glass
        await rows.first().click();
        await expect(card).not.toHaveClass(/card-owner/);
        await expect(rows.first().locator('.mark-owner')).toHaveCount(0);
    });
});
