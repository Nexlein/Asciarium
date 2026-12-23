// The owner's fish, #0 (docs/adr/0068-the-owner-s-fish.md), as the production build serves it: it comes seconds after
// the others, crowned, its name and its tag under it, then leaves; its card in gold, its tag in the list.
import { OWNER_TAG } from '../shared/owner.ts';
import { en } from '../src/i18n/en.ts';
import { OWNERS, ordinary } from '../tests/fixtures.ts';
import { answer, answerFound, answerSearch } from './answers.ts';
import { expect, test } from './fixtures.ts';
import { TEXT_SPACING, addRules, bootPaused, cardCoversList, castSize } from './tank.ts';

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
        // Over the others of its plane, which would swim across its name
        await expect(owners).toHaveCSS('z-index', '1');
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
        // Open, the list has the card step aside, though held still no frame moves it: out of sight on a phone, whose
        // list takes the place of any card, else off its rows
        expect(await cardCoversList(page)).toBe(false);
        await expect(rows.last().locator('.mark-owner')).toHaveText(OWNER_TAG);
        await expect(
            page.getByRole('option', { name: new RegExp(`${OWNERS.name}, #0, .*${OWNER_TAG}`) })
        ).toBeVisible();
        // The gold is its own: another fish's card is back to plain glass
        await rows.first().click();
        await expect(card).not.toHaveClass(/card-owner/);
        await expect(rows.first().locator('.mark-owner')).toHaveCount(0);
    });

    test("keeps its bones and its crown together under a visitor's own text spacing", async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await answer(page, { fish: withOwners(3) });
        await answerFound(page, withOwners(3));
        await page.goto('/?fish=0');
        const skull = page.locator('.card [data-bone="skull"]');
        await expect(skull).toBeVisible();
        // The skull's width, and where its crown stands from its left and its top
        const measure = () =>
            skull.evaluate((element) => {
                const { x, y, width } = element.getBoundingClientRect();
                const crown = element.querySelector('.crown')!.getBoundingClientRect();
                return [width, crown.x - x, crown.y - y].map((each) => each.toFixed(1));
            });
        const before = await measure();
        await page.evaluate(addRules, TEXT_SPACING);
        await expect(page.locator('.card .card-name')).not.toHaveCSS('letter-spacing', 'normal');
        expect(await measure()).toEqual(before);
    });

    test('found by its link, comes in the crown it wears in the search', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await answer(page, { fish: ordinary(60) });
        await answerSearch(page, [{ ...OWNERS, links: { github: 'Nexlein' } }]);
        await page.goto('/');
        await castSize(page);
        await page.getByRole('button', { name: en.tank.list }).click();
        await page.getByRole('searchbox', { name: en.tank.searchLabel }).fill('Nexlein');
        await page.getByRole('button', { name: en.tank.search, exact: true }).click();
        const crownOf = (place: string) =>
            page
                .locator(`${place} .crown`)
                .evaluate(({ style }) => ['--back', '--gold-hue'].map((name) => style.getPropertyValue(name)));
        const worn = await crownOf('.fish-found');
        await page.locator('.fish-found').click();
        // Off the tank: at rest over another fish once the list closes, the mouse would show that one's card
        await page.mouse.move(0, 0);
        await expect(page.locator('.card .card-name')).toHaveText(OWNERS.name);
        expect(await crownOf('.card')).toEqual(worn);
        expect(await crownOf('.tank .fish')).toEqual(worn);
    });
});
