// A link to a fish (src/tank/card/fish-link.ts, docs/adr/0039-a-link-to-a-fish.md), as the production build serves it:
// the fish it names comes in first, held for the visitor, its card open and its name said under the count, from the
// list when its own answer fails; one no longer in the tank is said so; a fish's link is copied from its card or from
// the list's foot, and the fish just made is shown to someone from the line that says it swims.
import type { Page } from '@playwright/test';
import type { ApiError } from '../shared/api.ts';
import { en } from '../src/i18n/en.ts';
import { fr } from '../src/i18n/fr.ts';
import { numbered } from '../tests/fixtures.ts';
import { answer, answerFound, answerMaking, named } from './answers.ts';
import { expect, statusOf, test } from './fixtures.ts';
import { bootPaused, reachedMiddle, sendBulle, simWait } from './tank.ts';

/** The seed that boots the tank with another fish than the linked one in open water. */
const SEED = 3;

/** The clipboard, as the page writes it: kept on the page's root, or refused when `refused`. The same in every engine,
 * none of which lets a test read the real one alike. */
const stubClipboard = (page: Page, refused = false) =>
    page.addInitScript((refuse) => {
        Object.defineProperty(navigator, 'clipboard', {
            value: {
                writeText: (text: string) => {
                    if (refuse) return Promise.reject(new DOMException('Refused', 'NotAllowedError'));
                    document.documentElement.dataset['copied'] = text;
                    return Promise.resolve();
                }
            }
        });
    }, refused);

const copied = (page: Page) => page.evaluate(() => document.documentElement.dataset['copied']);

/** A point of open water: in the tank, with neither a fish, the card, the words nor a control under it. */
const openWater = (page: Page) =>
    page.evaluate(() => {
        for (let y = 200; y < innerHeight - 100; y += 20)
            for (let x = 40; x < innerWidth - 40; x += 20) {
                const under = document.elementFromPoint(x, y);
                if (under?.closest('.tank') && !under.closest('.fish, .card, .intro, a, button')) return { x, y };
            }
        return undefined;
    });

/** Answers the list with Nemo, Ada, Bubbles and Dory, and fails every fish asked by its number. */
async function failNumbers(page: Page): Promise<void> {
    await answer(page, { fish: named() });
    await page.route(/\/api\/fish\/\d+$/, (route) =>
        route.fulfill({ status: 503, json: { error: 'unavailable' } satisfies ApiError })
    );
}

test.describe('a link to a fish', () => {
    test('brings the fish it names in first, held, its card open; the list opens on it; Escape lets it go', async ({
        page,
        desktopOnly
    }) => {
        desktopOnly('a keyboard');
        const fish = named();
        await answer(page, { fish });
        const asked = await answerFound(page, fish);
        await page.goto('/fish/3');
        const line = page.locator('.intro-linked');
        const card = page.locator('.card');
        await expect(line).toHaveText('Here is Ada, #3.');
        await expect(card.locator('.card-name')).toHaveText('Ada');
        expect(asked).toEqual([3]);
        // The other language brings it too
        await expect(page.locator('.bar-lang')).toHaveAttribute('href', /\/fr\/fish\/3$/);
        // Its name first among those the count names
        await expect(page.locator('.intro-described')).toHaveText(/^4 fish swim in the tank, including Ada, /);
        // The list opens on it, and keeps it held once closed
        await page.getByRole('button', { name: en.tank.list }).click();
        const chosen = page.getByRole('option', { selected: true });
        await expect(chosen).toHaveAccessibleName(/^Ada,/);
        await expect(chosen).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(page.getByRole('listbox')).toBeHidden();
        await expect(card.locator('.card-name')).toHaveText('Ada');
        await expect(line).toHaveText('Here is Ada, #3.');
        // Looking away: the card goes, and the line with it
        await page.keyboard.press('Escape');
        await expect(card).toBeHidden();
        await expect(line).toBeEmpty();
    });

    test('a mouse over another fish shows its card a moment; Escape goes back to the linked one, a click on the water lets it go', async ({
        page,
        desktopOnly
    }) => {
        desktopOnly('a mouse');
        // Still (reduced motion): no fish swims under the mouse between finding a place and pressing there. Booted the
        // same on every run: the other fish stand where they were drawn, one of them in open water
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await bootPaused(page, SEED);
        const fish = named();
        await answer(page, { fish });
        await answerFound(page, fish);
        await page.goto('/fish/3');
        await expect(page.locator('.tank .fish')).toHaveCount(fish.length);
        await page.clock.resume();
        const line = page.locator('.intro-linked');
        const name = page.locator('.card .card-name');
        await expect(name).toHaveText('Ada');
        // Another fish, where the mouse reaches it: not the one held for the visitor
        let point: { x: number; y: number } | undefined;
        for (const other of await page.locator('.tank .fish:not(.fish-held)').all())
            point ??= await other.evaluate(reachedMiddle);
        expect(point, 'another fish in open water').toBeDefined();
        await page.mouse.move(point?.x ?? 0, point?.y ?? 0);
        await expect(name).not.toHaveText('Ada');
        await expect(line).toHaveText('Here is Ada, #3.');
        await page.keyboard.press('Escape');
        await expect(name).toHaveText('Ada');
        await expect(line).toHaveText('Here is Ada, #3.');
        const water = await openWater(page);
        expect(water).toBeDefined();
        await page.mouse.click(water?.x ?? 0, water?.y ?? 0);
        await expect(page.locator('.card')).toBeHidden();
        await expect(line).toBeEmpty();
    });

    test.describe('to a fish no longer in the tank', () => {
        test.use({ allowedErrors: [statusOf(404)] });

        test('says so, in French too, and the tank swims as ever', async ({ page }) => {
            await answer(page, { fish: named() });
            await answerFound(page, named());
            await page.goto('/fr/fish/9');
            await expect(page.locator('.intro-linked')).toHaveText(
                "Le poisson n°\u00a09\u00a0n'est plus dans l'aquarium."
            );
            await expect(page.locator('.intro-count')).toHaveText(fr.tank.countOther.replace('{count}', '4'));
            await expect(page.locator('.card')).toBeHidden();
            // Said for the visit: the list opened does not take it away
            await page.getByRole('button', { name: fr.tank.list }).click();
            await expect(page.getByRole('listbox')).toBeVisible();
            await expect(page.locator('.intro-linked')).toHaveText(
                "Le poisson n°\u00a09\u00a0n'est plus dans l'aquarium."
            );
        });
    });

    test.describe('whose own answer cannot be had', () => {
        test.use({ allowedErrors: [statusOf(503)] });

        test("brings the list's copy, held, its card open", async ({ page }) => {
            await failNumbers(page);
            await page.goto('/fish/3');
            await expect(page.locator('.intro-linked')).toHaveText('Here is Ada, #3.');
            await expect(page.locator('.card .card-name')).toHaveText('Ada');
        });

        test('says nothing when the list holds none either: the fish may swim all the same', async ({ page }) => {
            await failNumbers(page);
            await page.goto('/fish/9');
            await expect(page.locator('.intro-count')).toHaveText('4 fish');
            await expect(page.locator('.intro-linked')).toBeEmpty();
            await expect(page.locator('.card')).toBeHidden();
        });
    });

    test('asks for nothing with a number an address does not write so, and says nothing', async ({ page }) => {
        await answer(page, { fish: named() });
        const asked = await answerFound(page, named());
        await page.goto('/?fish=02');
        await expect(page.locator('.intro-count')).toHaveText('4 fish');
        await expect(page.locator('.intro-linked')).toBeEmpty();
        await expect(page.locator('.card')).toBeHidden();
        expect(asked).toEqual([]);
    });
});

test('a link from before each fish had its page still brings it, in the other language too', async ({ page }) => {
    await answer(page, { fish: named() });
    const asked = await answerFound(page, named());
    await page.goto('/?fish=3');
    await expect(page.locator('.intro-linked')).toHaveText('Here is Ada, #3.');
    await expect(page.locator('.bar-lang')).toHaveAttribute('href', /\/fr\/\?fish=3$/);
    expect(asked).toEqual([3]);
});

test('the page of a fish no longer in the tank is the home, headers too; a number written otherwise has none', async ({
    request
}) => {
    const [home, fish] = [await request.get('/fr/'), await request.get('/fr/fish/9999999999')];
    expect(fish.status()).toBe(200);
    expect(await fish.text()).toBe(await home.text());
    const { 'content-security-policy': csp, 'x-robots-tag': robots } = fish.headers();
    expect([csp, robots]).toEqual([home.headers()['content-security-policy'], 'noindex']);
    expect(csp).toContain('require-trusted-types-for');
    expect((await request.get('/fish/042')).status()).toBe(404);
});

test.describe("copying a fish's link", () => {
    test("from the list's foot, said to screen readers, in the page's language", async ({ page }) => {
        await stubClipboard(page);
        await answer(page, { fish: named() });
        await page.goto('/fr/');
        await page.getByRole('button', { name: fr.tank.list }).click();
        await expect(page.getByRole('option', { selected: true })).toHaveAccessibleName(/^Nemo,/);
        await page.getByRole('button', { name: fr.tank.copyLink }).click();
        await expect(page.locator('.fish-copied')).toHaveText(fr.tank.linkCopied);
        expect(await copied(page)).toBe(new URL('/fr/fish/4', page.url()).href);
        // Said a moment, then the line is empty again
        await expect(page.locator('.fish-copied')).toBeEmpty();
    });

    test("from a fish's card, a mouse or a finger, the focus left where it was", async ({ page, isMobile }) => {
        await stubClipboard(page);
        const fish = named();
        await answer(page, { fish });
        await answerFound(page, fish);
        await page.goto('/fish/2');
        const button = page.locator('.card .card-copy');
        await expect(button).toHaveAttribute('title', en.tank.copyLink);
        await expect(button).toHaveAttribute('tabindex', '-1');
        await (isMobile ? button.tap() : button.click());
        await expect(button).toHaveAttribute('title', en.tank.linkCopied);
        expect(await copied(page)).toBe(new URL('/fish/2', page.url()).href);
        await expect(button).not.toBeFocused();
        // The fish stays held, its card open
        await expect(page.locator('.card .card-name')).toHaveText('Bubbles');
    });

    test('says when the browser refuses it', async ({ page }) => {
        await stubClipboard(page, true);
        await answer(page, { fish: named() });
        await page.goto('/');
        await page.getByRole('button', { name: en.tank.list }).click();
        const button = page.getByRole('button', { name: en.tank.copyLink });
        const drawn = () => button.locator('svg').innerHTML();
        const sheets = await drawn();
        await button.click();
        await expect(page.locator('.fish-copied')).toHaveText(en.tank.copyFailed);
        // Seen too: a cross in place of the button's icon, which comes back
        expect(await drawn()).not.toBe(sheets);
        await expect(page.locator('.fish-copied')).toBeEmpty();
        expect(await drawn()).toBe(sheets);
    });
});

test.describe('a link to a fish, as the page arrives', () => {
    test.use({ descent: true });

    test('brings the fish in where it swims, then holds it and opens its card', async ({ page }) => {
        const fish = named();
        await answer(page, { fish });
        await answerFound(page, fish);
        await page.goto('/fish/1');
        // The camera's way down, then the fish's way in, both in the world's seconds
        await expect(page.locator('.card .card-name')).toHaveText('Dory', simWait(6));
        await expect(page.locator('.intro-linked')).toHaveText('Here is Dory, #1.');
    });
});

/** Makes Bulle, number 5, the API answering so; the button that then shows it to someone. */
async function make(page: Page) {
    await answer(page, { fish: named() });
    await answerMaking(page, { asSent: numbered(5) });
    await page.goto('/');
    await sendBulle(page);
    await expect(page.locator('.intro-own')).toHaveText('Your fish Bulle swims in the tank.');
    return page.locator('.intro-share');
}

test.describe('the fish just made', () => {
    test("is shown to someone from the line that says it swims: a finger's share menu, a mouse's copy of its link", async ({
        page,
        isMobile
    }) => {
        await stubClipboard(page);
        await page.addInitScript(() => {
            navigator.canShare = () => true;
            navigator.share = (data) => {
                document.documentElement.dataset['shared'] = JSON.stringify(data);
                return Promise.resolve();
            };
        });
        const button = await make(page);
        await expect(button).toHaveAccessibleName(`${isMobile ? en.maker.share : en.tank.copyLink} (Bulle)`);
        await (isMobile ? button.tap() : button.click());
        const url = new URL('/fish/5', page.url()).href;
        const shared = await page.evaluate(() => document.documentElement.dataset['shared']);
        if (isMobile)
            expect(JSON.parse(shared ?? '{}')).toEqual({
                title: 'Asciarium',
                text: 'My fish Bulle swims in Asciarium.',
                url
            });
        else {
            expect([shared, await copied(page)]).toEqual([undefined, url]);
            await expect(page.locator('.intro-shared')).toHaveText(en.tank.linkCopied);
        }
    });

    test('has its button until its line says something else, a link that could not be saved: the focus it had goes to that line', async ({
        page,
        allowedErrors
    }) => {
        allowedErrors.push(statusOf(429));
        const button = await make(page);
        const saving = Promise.withResolvers<void>();
        await page.route('**/api/me', async (route) => {
            if (route.request().method() !== 'PATCH') return route.fallback();
            await saving.promise;
            return route.fulfill({ status: 429, json: { error: 'too-many' } satisfies ApiError });
        });
        await page.getByRole('button', { name: en.links.edit }).click();
        const pane = page.getByRole('form', { name: en.links.edit });
        await pane.getByRole('button', { name: en.links.save }).click();
        await page.keyboard.press('Escape');
        await expect(pane).toBeHidden();
        await button.focus();
        saving.resolve();
        await expect(page.locator('.intro-own')).toHaveText(en.links.tooMany);
        await expect(button).toBeHidden();
        await expect(page.locator('.intro-own')).toBeFocused();
    });

    test('of an earlier visit has no such button: its card has its link', async ({ page }) => {
        const fish = named();
        await answer(page, { fish }, fish[2]);
        await page.goto('/');
        await expect(page.locator('.intro-links')).toBeVisible();
        await expect(page.locator('.intro-share')).toBeHidden();
    });
});
