// The list of fish (src/tank/list/list.ts), as the production build serves it: it reads each fish aloud, looks at the
// one chosen, for the keyboard, a mouse and a finger.
import { en } from '../src/i18n/en.ts';
import { fr } from '../src/i18n/fr.ts';
import { TYPED_WAIT } from '../src/tank/list/list.ts';
import { ordinary } from '../tests/fixtures.ts';
import { answer, named } from './answers.ts';
import { expect, test } from './fixtures.ts';
import { cardCoversList, useFixedDay } from './tank.ts';

test.describe('the list of fish', () => {
    // Its days are counted in one time zone, to a fixed day; only Date is fixed: the frames go on
    test.use({ timezoneId: 'Europe/Paris' });
    test.beforeEach(({ page }) => useFixedDay(page));

    test('the keyboard opens it and moves through it, each fish read aloud, held and shown; Escape closes it', async ({
        page,
        desktopOnly
    }) => {
        desktopOnly('a keyboard');
        const fish = named();
        await answer(page, { fish }, fish[2]);
        await page.goto('/');
        const button = page.getByRole('button', { name: en.tank.list });
        await expect(button).toHaveAttribute('aria-expanded', 'false');
        await button.focus();
        await page.keyboard.press('Enter');
        await expect(button).toHaveAttribute('aria-expanded', 'true');
        const options = page.getByRole('listbox', { name: en.tank.list }).getByRole('option');
        // The visitor's fish first, then the newest first
        const spoken = [
            // The one chosen, with what it is up to
            /^Bubbles, #2, 6 December 2026, 3 days in the tank, Your fish, [^,]+$/,
            'Nemo, #4, 6 December 2026, 3 days in the tank, Newest',
            'Ada, #3, 6 December 2026, 3 days in the tank',
            'Dory, #1, 6 December 2026, 3 days in the tank'
        ];
        await expect(options).toHaveCount(4);
        for (const [at, name] of spoken.entries()) await expect(options.nth(at)).toHaveAccessibleName(name);
        // Each row shows the words it is read with
        await expect(options.nth(0).locator('.fish-row-name, .fish-row-number, .fish-row-meta > span')).toHaveText([
            'Bubbles',
            '#2',
            '6 December 2026',
            '3 days in the tank',
            'Your fish'
        ]);
        const card = page.locator('.card');
        const chosen = async (at: number, name: string) => {
            // Its row reads what its card says it is up to
            const read = (await options.nth(at).getAttribute('aria-label'))?.split(', ').at(-1);
            expect(read).toBe(await card.locator('.card-doing').textContent());
            await expect(options.nth(at)).toBeFocused();
            await expect(options.nth(at)).toHaveAttribute('aria-selected', 'true');
            await expect(page.locator('[aria-selected="true"]')).toHaveCount(1);
            await expect(page.locator('.tank .fish-held')).toHaveCount(1);
            await expect(card.locator('.card-name')).toHaveText(name);
            await expect(card).toBeVisible();
            expect(await cardCoversList(page)).toBe(false);
        };
        await chosen(0, 'Bubbles');
        await expect(page.locator('.fish-held .fish-own')).toHaveText('Bubbles');
        await page.keyboard.press('ArrowDown');
        await chosen(1, 'Nemo');
        await page.keyboard.press('End');
        await chosen(3, 'Dory');
        await page.keyboard.press('ArrowDown');
        await chosen(3, 'Dory');
        await page.keyboard.press('Home');
        await chosen(0, 'Bubbles');
        // One stop for Tab: out of the list from any row, and back into the row chosen
        await page.keyboard.press('Tab');
        await expect(page.locator('.fish-row:focus')).toHaveCount(0);
        await page.keyboard.press('Shift+Tab');
        await chosen(0, 'Bubbles');
        // A name's first letters
        await page.keyboard.press('a');
        await chosen(2, 'Ada');
        // Letters typed less than 0.7 s apart make one search (src/tank/list/list.ts): a new one, then two together
        await page.waitForTimeout(TYPED_WAIT + 100);
        await page.keyboard.type('ne');
        await chosen(1, 'Nemo');
        await page.keyboard.press('Escape');
        await expect(button).toBeFocused();
        await expect(button).toHaveAttribute('aria-expanded', 'false');
        await expect(options).toHaveCount(0);
        await expect(card).toBeHidden();
        await expect(page.locator('.tank .fish-held')).toHaveCount(0);
        // From the search over the rows too: Shift+Tab from a row goes to it, then to the list's button
        await page.keyboard.press('Enter');
        await expect(options).toHaveCount(4);
        await page.keyboard.press('Shift+Tab');
        await expect(page.getByRole('button', { name: en.tank.search, exact: true })).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(button).toHaveAttribute('aria-expanded', 'false');
        await expect(page.locator('.tank .fish-held')).toHaveCount(0);
    });

    test('a list long enough to scroll is no stop of its own for Tab: Shift+Tab goes from a row to the search', async ({
        page,
        desktopOnly
    }) => {
        desktopOnly('a keyboard');
        // Firefox makes a scrolling box a Tab stop unless it says otherwise (tabindex="-1" in index.html)
        await answer(page, { fish: ordinary(24) });
        await page.goto('/');
        const button = page.getByRole('button', { name: en.tank.list });
        await button.focus();
        await page.keyboard.press('Enter');
        const rows = page.getByRole('listbox', { name: en.tank.list });
        await expect(rows.getByRole('option')).toHaveCount(24);
        expect(await rows.evaluate((list) => list.scrollHeight > list.clientHeight)).toBe(true);
        await page.keyboard.press('Shift+Tab');
        await expect(page.getByRole('button', { name: en.tank.search, exact: true })).toBeFocused();
    });

    test('the row the keyboard moves to stays in sight as the links under the rows come and go', async ({
        page,
        desktopOnly
    }) => {
        desktopOnly('a keyboard');
        // Every other fish with links: each step shows them or takes them away, and the rows' box shrinks or grows
        const fish = ordinary(24);
        for (const [at, each] of fish.entries())
            if (at % 2 === 1) each.links = { linkedin: 'nielsen-cb', github: 'Nexlein', site: 'https://nexlein.dev' };
        await answer(page, { fish });
        await page.goto('/');
        const button = page.getByRole('button', { name: en.tank.list });
        await button.focus();
        await page.keyboard.press('Enter');
        const options = page.getByRole('option');
        await expect(options).toHaveCount(24);
        for (let at = 1; at < 12; at += 1) {
            await page.keyboard.press('ArrowDown');
            await expect(options.nth(at)).toBeFocused();
            await expect(options.nth(at)).toBeInViewport({ ratio: 1 });
        }
    });

    test('a mouse over a row looks at its fish, and back at the one chosen off the list; a click chooses', async ({
        page,
        desktopOnly
    }) => {
        desktopOnly('a mouse');
        const fish = named();
        await answer(page, { fish });
        await page.goto('/');
        const button = page.getByRole('button', { name: en.tank.list });
        await button.click();
        const options = page.getByRole('option');
        const name = page.locator('.card .card-name');
        await expect(name).toHaveText('Nemo');
        await options.nth(2).hover();
        await expect(name).toHaveText('Bubbles');
        await expect(options.nth(0)).toHaveAttribute('aria-selected', 'true');
        await page.mouse.move(1, (page.viewportSize()?.height ?? 720) - 1);
        await expect(name).toHaveText('Nemo');
        await options.nth(3).click();
        await expect(options.nth(3)).toHaveAttribute('aria-selected', 'true');
        await expect(name).toHaveText('Dory');
        await button.click();
        await expect(page.locator('.card')).toBeHidden();
        await expect(page.locator('.tank .fish-held')).toHaveCount(0);
    });

    test('Escape puts away a card the mouse brought first, then the list, the focus on the page or in it', async ({
        page,
        desktopOnly
    }) => {
        desktopOnly('a mouse');
        await answer(page, { fish: named() });
        await page.goto('/');
        const button = page.getByRole('button', { name: en.tank.list });
        const options = page.getByRole('option');
        const name = page.locator('.card .card-name');
        // Escape closes it with the focus anywhere: here the water clicked, the focus left on the page
        await button.click();
        await expect(name).toHaveText('Nemo');
        await page.mouse.click(1, (page.viewportSize()?.height ?? 720) - 1);
        await expect(options.first()).not.toBeFocused();
        // A card the mouse brought goes first, back to the fish chosen; the list on the next Escape
        await options.nth(2).hover();
        await expect(name).toHaveText('Bubbles');
        await page.keyboard.press('Escape');
        await expect(name).toHaveText('Nemo');
        await expect(button).toHaveAttribute('aria-expanded', 'true');
        // The mouse off the tank: left at rest where the row was, over the water once the list closes, it would show
        // the card of a fish swimming under it
        await page.mouse.move(0, 0);
        await page.keyboard.press('Escape');
        await expect(button).toHaveAttribute('aria-expanded', 'false');
        await expect(page.locator('.card')).toBeHidden();
        await expect(page.locator('.tank .fish-held')).toHaveCount(0);
        // The same with the focus in the list: the card first, then the list, the focus back on its button. Another
        // row: Bubbles keeps away from the mouse until it has left it a moment
        await button.click();
        await expect(options.first()).toBeFocused();
        await options.nth(3).hover();
        await expect(name).toHaveText('Dory');
        await page.keyboard.press('Escape');
        await expect(name).toHaveText('Nemo');
        await expect(button).toHaveAttribute('aria-expanded', 'true');
        await page.keyboard.press('Escape');
        await expect(button).toHaveAttribute('aria-expanded', 'false');
        await expect(button).toBeFocused();
    });

    test('a finger opens it and chooses with a tap; in French, it reads French; its fish is held, no card on it', async ({
        page,
        mobileOnly
    }) => {
        mobileOnly('a touch screen');
        const fish = named();
        await answer(page, { fish }, fish[2]);
        await page.goto('/fr/');
        const button = page.getByRole('button', { name: fr.tank.list });
        await button.tap();
        const options = page.getByRole('listbox', { name: fr.tank.list }).getByRole('option');
        await expect(options.nth(0)).toHaveAccessibleName(
            /^Bubbles, n°\s2, 6 décembre 2026, 3\sjours dans l'aquarium, Votre poisson, [^,]+$/
        );
        await expect(options.nth(0).locator('.fish-row-name, .fish-row-number, .fish-row-meta > span')).toHaveText([
            'Bubbles',
            'n°\u00a02',
            '6 décembre 2026',
            "3 jours dans l'aquarium",
            'Votre poisson'
        ]);
        await options.nth(1).tap();
        await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true');
        await expect(page.locator('.tank .fish-held')).toHaveCount(1);
        expect(await cardCoversList(page)).toBe(false);
        await button.tap();
        await expect(options).toHaveCount(0);
        await expect(page.locator('.tank .fish-held')).toHaveCount(0);
    });
});
