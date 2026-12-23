// The tank on a phone, as the production build serves it (docs/adr/0066-on-a-phone-the-water-comes-first.md): the words
// leave the water to the fish, none swims hidden behind them, a fish touched always shows its card, and a press on a
// pane's button counts.
import { setTimeout } from 'node:timers/promises';
import { PAUSE_KEY } from '../src/ui/motion.ts';
import { en } from '../src/i18n/en.ts';
import { latest } from '../tests/fixtures.ts';
import { answer } from './answers.ts';
import { expect, test } from './fixtures.ts';
import { openMaker, reachedMiddle, seedSequence } from './tank.ts';

/** An iPhone's page in Safari, its bars shown; and a small one's, the shortest counted. */
const SHORT = { width: 390, height: 664 };
const SHORTEST = { width: 375, height: 553 };
/** The tallest card: every link a fish may have. */
const LINKS = { linkedin: 'ada', github: 'ada', site: 'https://ada.example' };

for (const { path, own, share } of [
    { path: '/', own: true, share: 0.3 },
    { path: '/', own: false, share: 0.3 },
    { path: '/fr/', own: true, share: 0.33 },
    // The longest buttons, on two rows
    { path: '/fr/', own: false, share: 0.4 }
])
    test(`${path}, ${own ? 'with' : 'without'} a fish of one's own: the words take little of the screen, and the fish swim under them`, async ({
        page,
        mobileOnly
    }) => {
        mobileOnly('a phone');
        await page.setViewportSize(SHORT);
        // Under the pause no descent lays the tank out again once the fish are in: they must take the words as they are
        await page.addInitScript((key) => localStorage.setItem(key, '1'), PAUSE_KEY);
        // A fish of this seed swims as high as the water goes
        await seedSequence(page, 2);
        const fish = latest(24);
        await answer(page, { fish }, own ? fish[2] : undefined);
        await page.route('**/api/fish', async (route) => {
            await setTimeout(1000);
            await route.fallback();
        });
        await page.goto(path);
        const lines = page.locator('.tank .fish .fish-line');
        await expect(lines.first()).toBeVisible();
        const foot = await page.locator('.intro').evaluate((words) => words.getBoundingClientRect().bottom);
        expect(foot / SHORT.height).toBeLessThan(share);
        // Clear of the calm water round the words too, which hides what swims behind it
        const tops = await lines.evaluateAll((all) => all.map((line) => line.getBoundingClientRect().top));
        for (const top of tops) expect(top).toBeGreaterThan(foot + 20);
    });

test('a press on the button under a link refused counts, though the field left shows its error', async ({
    page,
    mobileOnly
}) => {
    mobileOnly('a finger, on a pane with room to grow');
    await answer(page, { fish: latest(3) });
    await page.goto('/');
    const { pane, name } = await openMaker(page);
    await pane.getByRole('tab', { name: en.links.tab }).tap();
    await pane.getByRole('textbox', { name: en.links.kinds.site }).fill('http://bulle.example');
    // Sent: the name, empty, is refused first and takes the focus
    await pane.getByRole('button', { name: en.maker.send }).tap();
    await expect(name).toBeFocused();
    await expect(name).toHaveAttribute('aria-invalid', 'true');
});

test("a press on Save under a link refused counts too, in the visitor's own links", async ({ page, mobileOnly }) => {
    mobileOnly('a finger, on a pane with room to grow');
    const fish = latest(3);
    await answer(page, { fish }, fish[2]);
    await page.goto('/');
    await page.getByRole('button', { name: en.links.edit }).tap();
    const pane = page.getByRole('form', { name: en.links.edit });
    const github = pane.getByRole('textbox', { name: en.links.kinds.github });
    await github.fill('not a name');
    await pane.getByRole('button', { name: en.links.save }).tap();
    // Sent: the refused field takes the focus back
    await expect(github).toHaveAttribute('aria-invalid', 'true');
    await expect(github).toBeFocused();
});

test.describe('a first visit', () => {
    test.use({ hint: true });

    for (const { what, size, links } of [
        { what: 'on a phone', size: SHORT, links: undefined },
        { what: 'with every link, on the shortest phone', size: SHORTEST, links: LINKS }
    ])
        test(`${what}, a fish touched shows its card, the hint open or put away, never over the words`, async ({
            page,
            mobileOnly
        }) => {
            mobileOnly('a finger');
            await page.setViewportSize(size);
            // Held still, each fish waits where it swims, and the hint stays: feeding, off for now, is left to do
            await page.addInitScript((key) => localStorage.setItem(key, '1'), PAUSE_KEY);
            await seedSequence(page, 7);
            await answer(page, { fish: latest(24).map((fish) => Object.assign(fish, links && { links })) });
            await page.goto('/');
            const hint = page.locator('.hint');
            await expect(hint).toBeVisible();
            const card = page.locator('.card');
            const words = (await page.locator('.intro').boundingBox())!;
            for (const open of [true, false]) {
                if (!open) await page.locator('.hint-close').tap();
                await expect(hint).toBeVisible({ visible: open });
                let touched = 0;
                for (const fish of await page.locator('.tank .fish').all()) {
                    const middle = await fish.evaluate(reachedMiddle);
                    if (!middle) continue;
                    await page.touchscreen.tap(middle.x, middle.y);
                    await expect(card, `hint ${open ? 'open' : 'away'}, a fish at ${middle.y}`).toBeVisible();
                    expect((await card.boundingBox())!.y).toBeGreaterThanOrEqual(words.y + words.height);
                    touched++;
                    await page.keyboard.press('Escape');
                    await expect(card).toBeHidden();
                }
                expect(touched).toBeGreaterThan(2);
            }
        });
});
