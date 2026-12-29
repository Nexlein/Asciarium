// The tank on a phone, as the production build serves it (docs/adr/0066-on-a-phone-the-water-comes-first.md): the words
// leave the water to the fish, none swims hidden behind them, a fish touched always shows its card, and a press on a
// pane's button counts.
import { setTimeout } from 'node:timers/promises';
import type { Locator, Page } from '@playwright/test';
import { en } from '../src/i18n/en.ts';
import { fr } from '../src/i18n/fr.ts';
import { numbered, ordinary } from '../tests/fixtures.ts';
import { answer, answerFound, answerMaking } from './answers.ts';
import { expect, test } from './fixtures.ts';
import { openMaker, pauseFirst, reachedMiddle, seedSequence, sendBulle } from './tank.ts';

/** The box its words take, not its line: to run in the page. */
const textBox = (element: Element) => {
    const words = document.createRange();
    words.selectNodeContents(element);
    const { left, right, top, bottom } = words.getBoundingClientRect();
    return { left, right, top, bottom };
};

/** Touches each fish a finger reaches as it waits, its card then checked and put away: how many. */
async function touchEach(page: Page, check: (card: Locator, at: number) => Promise<void>): Promise<number> {
    const card = page.locator('.card');
    let touched = 0;
    for (const fish of await page.locator('.tank .fish').all()) {
        // Back up, if a card shown whole scrolled the page
        await page.evaluate(() => window.scrollTo(0, 0));
        const middle = await fish.evaluate(reachedMiddle);
        if (!middle) continue;
        await page.touchscreen.tap(middle.x, middle.y);
        await check(card, middle.y);
        touched++;
        await page.keyboard.press('Escape');
        await expect(card).toBeHidden();
    }
    return touched;
}

/** How far under the words' foot the highest fish shows. */
const underWords = (page: Page) =>
    page.locator('.tank').evaluate((tank) => {
        const foot = tank.querySelector('.intro')!.getBoundingClientRect().bottom;
        const lines = [...tank.querySelectorAll('.fish .fish-line')];
        return Math.min(...lines.map((line) => line.getBoundingClientRect().top)) - foot;
    });

/** An iPhone's page in Safari, its bars shown; the narrowest Android phones'; and a small iPhone's, the shortest
 * counted. */
const SHORT = { width: 390, height: 664 };
const NARROW = { width: 360, height: 640 };
const SHORTEST = { width: 375, height: 553 };
const SMALL = { width: 360, height: 600 };
/** The tallest card: every link a fish may have. */
const LINKS = { linkedin: 'ada', github: 'ada', site: 'https://ada.example' };

for (const { path, own, size } of [
    { path: '/', own: true, size: SHORT },
    { path: '/', own: false, size: SHORT },
    { path: '/fr/', own: true, size: SHORT },
    // The longest buttons, in one row on a narrow phone too
    { path: '/fr/', own: false, size: SHORT },
    { path: '/', own: false, size: NARROW },
    { path: '/fr/', own: false, size: NARROW }
])
    test(`${path} ${size.width} px wide, ${own ? 'with' : 'without'} a fish of one's own: the words take little of the screen, and the fish swim under them`, async ({
        page,
        mobileOnly
    }) => {
        mobileOnly('a phone');
        await page.setViewportSize(size);
        // Under the pause no descent lays the tank out again once the fish are in: they must take the words as they are
        await pauseFirst(page);
        // A fish of this seed swims as high as the water goes
        await seedSequence(page, 11);
        const fish = ordinary(24);
        await answer(page, { fish }, own ? fish[2] : undefined);
        await page.route('**/api/fish', async (route) => {
            await setTimeout(1000);
            await route.fallback();
        });
        await page.goto(path);
        const lines = page.locator('.tank .fish .fish-line');
        await expect(lines.first()).toBeVisible();
        const foot = await page.locator('.intro').evaluate((words) => words.getBoundingClientRect().bottom);
        // With two rows of buttons, over 0.34 on each of them
        expect(foot / size.height).toBeLessThan(0.33);
        // Clear of the calm water round the words too, which hides what swims behind it
        expect(await underWords(page)).toBeGreaterThan(20);
    });

test('the newest fish, with every link, shows its card on a small phone, in French: the tallest card, under the most words', async ({
    page,
    mobileOnly
}) => {
    mobileOnly('a phone');
    await page.setViewportSize(SMALL);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const fish = ordinary(24).map((one) => Object.assign(one, { links: LINKS }));
    await answer(page, { fish });
    await answerFound(page, fish);
    await page.goto('/fr/fish/24');
    await expect(page.locator('.card')).toBeVisible();
});

test("one's own fish, just made, with every link, shows its card on the smallest phones, in French: two marks more", async ({
    page,
    mobileOnly
}) => {
    mobileOnly('a phone');
    await page.setViewportSize(SMALL);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const fish = ordinary(24).map((one) => Object.assign(one, { links: LINKS }));
    await answer(page, { fish }, fish[0]);
    await answerFound(page, fish);
    await page.goto('/fr/fish/24');
    const card = page.locator('.card');
    await expect(card.locator('.mark')).toHaveCount(2);
    await expect(card).toBeVisible();
    await page.setViewportSize(SHORTEST);
    await expect(card).toBeVisible();
});

test('on a short phone, the text twice as large, the card says all of what its fish is up to', async ({
    page,
    mobileOnly
}) => {
    mobileOnly('a phone');
    await page.setViewportSize(SMALL);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    // From the first style on, as the browser's own setting has it: a query of the tank's width counts in its text
    await page.addInitScript(() =>
        new MutationObserver((_, seen) => {
            document.documentElement.style.fontSize = '200%';
            seen.disconnect();
        }).observe(document, { childList: true })
    );
    const fish = ordinary(24);
    await answer(page, { fish });
    await answerFound(page, fish);
    await page.goto('/fish/24');
    const doing = page.locator('.card-doing');
    await expect(doing).toBeVisible();
    await expect(doing).not.toBeEmpty();
    await expect(doing).toHaveCSS('font-size', '28px');
    expect(await doing.evaluate((line) => line.scrollWidth - line.clientWidth)).toBeLessThanOrEqual(0);
});

test("a button that comes in late, the visitor's fish asked again, takes its row from the fish, not over them", async ({
    page,
    mobileOnly
}) => {
    mobileOnly('a phone');
    // Narrower than a row holds, so the button brings one more
    await page.setViewportSize({ width: 340, height: 664 });
    await pauseFirst(page);
    await seedSequence(page, 11);
    await answer(page, { fish: ordinary(24) });
    const known = Promise.withResolvers<void>();
    await page.route('**/api/me', async (route) => {
        await known.promise;
        await route.fallback();
    });
    await page.goto('/fr/');
    await expect(page.locator('.tank .fish').first()).toBeVisible();
    // A fish of this seed swims where the row comes
    expect(await underWords(page)).toBeGreaterThan(20);
    expect(await underWords(page)).toBeLessThan(44 + 20);
    const make = page.getByRole('button', { name: fr.maker.make });
    await expect(make).toBeHidden();
    known.resolve();
    await expect(make).toBeVisible();
    await expect.poll(() => underWords(page)).toBeGreaterThan(20);
});

test('the button that shows the fish just made to someone takes its row from the fish too', async ({
    page,
    mobileOnly
}) => {
    mobileOnly('a phone');
    // Narrower than the line and the button hold, so the button comes under it
    await page.setViewportSize(SHORT);
    await pauseFirst(page);
    await seedSequence(page, 7);
    await answer(page, { fish: ordinary(24) });
    await answerMaking(page, { asSent: numbered(25) });
    await page.goto('/fr/');
    await expect(page.locator('.tank .fish').first()).toBeVisible();
    await sendBulle(page, fr);
    const button = page.locator('.intro-share');
    await expect(button).toBeVisible();
    const under = await button.evaluate((shown) => {
        const line = document.querySelector('.intro-own')!.getBoundingClientRect();
        return shown.getBoundingClientRect().top - line.bottom;
    });
    expect(under).toBeGreaterThanOrEqual(0);
    await expect.poll(() => underWords(page)).toBeGreaterThan(20);
});

test('with the text twice as large, the count keeps off the name', async ({ page, mobileOnly }) => {
    mobileOnly('a phone');
    await answer(page, { fish: ordinary(24) });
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
        await pauseFirst(page);
        await seedSequence(page, 7);
        await answer(page, { fish: ordinary(24) });
        await page.goto('/fr/');
        await expect(page.locator('.tank .fish').first()).toBeVisible();
        const foot = await page.locator('.intro').evaluate((words) => words.getBoundingClientRect().bottom);
        expect(foot / size.height).toBeLessThan(0.51);
        const touched = await touchEach(page, (card) => expect(card).toBeInViewport({ ratio: 0.99 }));
        expect(touched).toBeGreaterThan(2);
    });

test('a press on the button under a link refused counts, though the field left shows its error', async ({
    page,
    mobileOnly
}) => {
    mobileOnly('a finger, on a pane with room to grow');
    await answer(page, { fish: ordinary(3) });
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
    const fish = ordinary(3);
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

test('a press on a colour counts under a name refused, though the field left shows its error over it', async ({
    page,
    mobileOnly
}) => {
    mobileOnly('a finger');
    await answer(page, { fish: ordinary(3) });
    await page.goto('/fr/');
    const { pane, name } = await openMaker(page, fr);
    await name.fill('Bulle !');
    const pink = page.getByRole('radio', { name: fr.maker.colours.pink });
    await pane.locator('.maker-choice', { has: pink }).tap({ timeout: 5000 });
    await expect(pink).toBeChecked();
    await expect(name).toHaveAttribute('aria-invalid', 'true');
});

test("the words over the parts of the shortest fish stand apart, at a phone's sizes", async ({ page, mobileOnly }) => {
    mobileOnly('a phone');
    await answer(page, { fish: ordinary(3) });
    await page.goto('/fr/');
    const { pane } = await openMaker(page, fr);
    await pane.getByRole('tab', { name: fr.maker.body }).tap();
    await pane.locator('.maker-choice', { hasText: fr.maker.sizes[2] }).tap();
    const gaps = () =>
        pane.locator('.maker-tag').evaluateAll((words) => {
            const boxes = words.map((word) => {
                const text = document.createRange();
                text.selectNodeContents(word);
                return text.getBoundingClientRect();
            });
            return boxes.slice(1).map(({ left }, at) => left - boxes[at]!.right);
        });
    // More than half a space, once the part shown has grown
    await expect.poll(async () => Math.min(...(await gaps()))).toBeGreaterThan(4);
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
            await pauseFirst(page);
            await seedSequence(page, 7);
            await answer(page, { fish: ordinary(24).map((fish) => Object.assign(fish, links && { links })) });
            await page.goto('/');
            const hint = page.locator('.hint');
            await expect(hint).toBeVisible();
            for (const open of [true, false]) {
                if (!open) {
                    await page.locator('.hint-close').tap();
                    // WebKit's tap leaves a mouse where it was, which no phone has: a fish there, once the hint is
                    // gone, would show its card
                    await page.mouse.move(0, 0);
                }
                await expect(hint).toBeVisible({ visible: open });
                const touched = await touchEach(page, async (card, at) => {
                    await expect(card, `hint ${open ? 'open' : 'away'}, a fish at ${at}`).toBeVisible();
                    // Both read at once: the page may have scrolled to show the card whole
                    const under = await card.evaluate(
                        (shown) =>
                            shown.getBoundingClientRect().top -
                            document.querySelector('.intro')!.getBoundingClientRect().bottom
                    );
                    expect(under).toBeGreaterThanOrEqual(0);
                });
                expect(touched).toBeGreaterThan(2);
            }
        });
});
