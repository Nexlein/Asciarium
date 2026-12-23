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

/** The box its words take, not its line: to run in the page. */
const textBox = (element: Element) => {
    const words = document.createRange();
    words.selectNodeContents(element);
    const { left, right, top, bottom } = words.getBoundingClientRect();
    return { left, right, top, bottom };
};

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

test('with the text twice as large, the count keeps off the name', async ({ page, mobileOnly }) => {
    mobileOnly('a phone');
    await answer(page, { fish: latest(24) });
    await page.goto('/fr/');
    const beside = async () => {
        const name = await page.locator('.intro-title').evaluate(textBox);
        const count = await page.locator('.intro-count').evaluate(textBox);
        return { gap: count.left - name.right, under: count.top - name.bottom };
    };
    await expect(page.locator('.intro-count')).not.toBeEmpty();
    expect((await beside()).gap).toBeGreaterThan(8);
    await page.evaluate(() => {
        document.documentElement.style.fontSize = '200%';
    });
    expect((await beside()).under).toBeGreaterThanOrEqual(0);
});

for (const { what, size } of [
    { what: 'on its side', size: { width: 844, height: 390 } },
    { what: 'small', size: { width: 320, height: 568 } }
])
    test(`on a phone ${what}, the words leave half of the window, and a fish touched shows its card whole`, async ({
        page,
        mobileOnly
    }) => {
        mobileOnly('a finger');
        await page.setViewportSize(size);
        await page.addInitScript((key) => localStorage.setItem(key, '1'), PAUSE_KEY);
        await seedSequence(page, 7);
        await answer(page, { fish: latest(24) });
        await page.goto('/fr/');
        await expect(page.locator('.tank .fish').first()).toBeVisible();
        const foot = await page.locator('.intro').evaluate((words) => words.getBoundingClientRect().bottom);
        expect(foot / size.height).toBeLessThan(0.51);
        const card = page.locator('.card');
        let touched = 0;
        for (const fish of await page.locator('.tank .fish').all()) {
            await page.evaluate(() => window.scrollTo(0, 0));
            const middle = await fish.evaluate(reachedMiddle);
            if (!middle) continue;
            await page.touchscreen.tap(middle.x, middle.y);
            await expect(card).toBeInViewport({ ratio: 0.99 });
            touched++;
            await page.keyboard.press('Escape');
        }
        expect(touched).toBeGreaterThan(2);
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
            for (const open of [true, false]) {
                if (!open) await page.locator('.hint-close').tap();
                await expect(hint).toBeVisible({ visible: open });
                let touched = 0;
                for (const fish of await page.locator('.tank .fish').all()) {
                    const middle = await fish.evaluate(reachedMiddle);
                    if (!middle) continue;
                    await page.touchscreen.tap(middle.x, middle.y);
                    await expect(card, `hint ${open ? 'open' : 'away'}, a fish at ${middle.y}`).toBeVisible();
                    // Both read at once: the page may have scrolled to show the card whole
                    const under = await card.evaluate(
                        (shown) =>
                            shown.getBoundingClientRect().top -
                            document.querySelector('.intro')!.getBoundingClientRect().bottom
                    );
                    expect(under).toBeGreaterThanOrEqual(0);
                    touched++;
                    await page.keyboard.press('Escape');
                    await expect(card).toBeHidden();
                }
                expect(touched).toBeGreaterThan(2);
            }
        });
});
