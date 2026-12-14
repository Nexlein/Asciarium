// A link to a fish (src/tank/fish-link.ts, docs/adr/0039-a-link-to-a-fish.md), as the production build serves it: the
// fish it names comes in first, held for the visitor, its card open and its name said under the count; one no longer in
// the tank is said so; a fish's link is copied from its card or from the list's foot.
import type { Page } from '@playwright/test';
import type { ApiError, FoundFish } from '../shared/api.ts';
import type { Fish } from '../shared/fish.ts';
import { en } from '../src/i18n/en.ts';
import { fr } from '../src/i18n/fr.ts';
import { answer, named } from './answers.ts';
import { expect, statusOf, test } from './fixtures.ts';
import { reachedMiddle } from './tank.ts';

/** Answers `GET /api/fish/{number}` from these fish: the one with that number, else 404. The numbers asked, in
 * order. */
async function answerFound(page: Page, fish: Fish[]): Promise<number[]> {
    const asked: number[] = [];
    await page.route(/\/api\/fish\/\d+$/, (route) => {
        const number = Number(new URL(route.request().url()).pathname.split('/').at(-1));
        asked.push(number);
        const found = fish.find((one) => one.number === number);
        return found
            ? route.fulfill({ json: { fish: found } satisfies FoundFish })
            : route.fulfill({ status: 404, json: { error: 'not-found' } satisfies ApiError });
    });
    return asked;
}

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

test.describe('a link to a fish', () => {
    test('brings the fish it names in first, held, its card open; the list opens on it; Escape lets it go', async ({
        page,
        desktopOnly
    }) => {
        desktopOnly('a keyboard');
        const fish = named();
        await answer(page, { fish });
        const asked = await answerFound(page, fish);
        await page.goto('/?fish=2');
        const line = page.locator('.intro-linked');
        const card = page.locator('.card');
        await expect(line).toHaveText('Here is Ada, #2.');
        await expect(card.locator('.card-name')).toHaveText('Ada');
        expect(asked).toEqual([2]);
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
        await expect(line).toHaveText('Here is Ada, #2.');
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
        // Still (reduced motion): no fish swims under the mouse between finding a place and pressing there
        await page.emulateMedia({ reducedMotion: 'reduce' });
        const fish = named();
        await answer(page, { fish });
        await answerFound(page, fish);
        await page.goto('/?fish=2');
        const line = page.locator('.intro-linked');
        const name = page.locator('.card .card-name');
        await expect(name).toHaveText('Ada');
        // Another fish, where the mouse reaches it
        let point: { x: number; y: number } | undefined;
        await expect
            .poll(
                async () => {
                    for (const other of await page.locator('.tank .fish').all()) {
                        point = await other.evaluate(reachedMiddle);
                        if (point) {
                            await page.mouse.move(point.x, point.y);
                            if ((await name.textContent()) !== 'Ada') return true;
                        }
                    }
                    return false;
                },
                { timeout: 15_000 }
            )
            .toBe(true);
        await expect(line).toHaveText('Here is Ada, #2.');
        await page.keyboard.press('Escape');
        await expect(name).toHaveText('Ada');
        await expect(line).toHaveText('Here is Ada, #2.');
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
            await page.goto('/fr/?fish=9');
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

test.describe("copying a fish's link", () => {
    test("from the list's foot, said to screen readers, in the page's language", async ({ page }) => {
        await stubClipboard(page);
        await answer(page, { fish: named() });
        await page.goto('/fr/');
        await page.getByRole('button', { name: fr.tank.list }).click();
        await expect(page.getByRole('option', { selected: true })).toHaveAccessibleName(/^Nemo,/);
        await page.getByRole('button', { name: fr.tank.copyLink }).click();
        await expect(page.locator('.fish-copied')).toHaveText(fr.tank.linkCopied);
        expect(await copied(page)).toBe(new URL('/fr/?fish=3', page.url()).href);
        // Said a moment, then the line is empty again
        await expect(page.locator('.fish-copied')).toBeEmpty();
    });

    test("from a fish's card, a mouse or a finger, the focus left where it was", async ({ page, isMobile }) => {
        await stubClipboard(page);
        const fish = named();
        await answer(page, { fish });
        await answerFound(page, fish);
        await page.goto('/?fish=1');
        const button = page.locator('.card .card-copy');
        await expect(button).toHaveAttribute('title', en.tank.copyLink);
        await expect(button).toHaveAttribute('tabindex', '-1');
        await (isMobile ? button.tap() : button.click());
        await expect(button).toHaveAttribute('title', en.tank.linkCopied);
        expect(await copied(page)).toBe(new URL('/?fish=1', page.url()).href);
        await expect(button).not.toBeFocused();
        // The fish stays held, its card open
        await expect(page.locator('.card .card-name')).toHaveText('Bubbles');
    });

    test('says when the browser refuses it', async ({ page }) => {
        await stubClipboard(page, true);
        await answer(page, { fish: named() });
        await page.goto('/');
        await page.getByRole('button', { name: en.tank.list }).click();
        await page.getByRole('button', { name: en.tank.copyLink }).click();
        await expect(page.locator('.fish-copied')).toHaveText(en.tank.copyFailed);
    });
});

test.describe('a link to a fish, as the page arrives', () => {
    test.use({ descent: true });

    test('brings the fish in where it swims, then holds it and opens its card', async ({ page }) => {
        const fish = named();
        await answer(page, { fish });
        await answerFound(page, fish);
        await page.goto('/?fish=0');
        await expect(page.locator('.card .card-name')).toHaveText('Dory', { timeout: 10_000 });
        await expect(page.locator('.intro-linked')).toHaveText('Here is Dory, #0.');
    });
});
