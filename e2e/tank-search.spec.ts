// A search for a fish by its maker's link (src/tank/list/search.ts, docs/adr/0043-search-by-link.md), as the production
// build serves it: at the top of the list, the fish found as rows; the one chosen comes into the tank as another
// leaves, then is held for the visitor, its card open; none found, a text that is no link, too many searches and a
// search that failed are said under the field; a late answer is moot (a newer search, the field emptied, the list
// closed).
import type { Locator, Page } from '@playwright/test';
import type { Fish } from '../shared/fish.ts';
import { en } from '../src/i18n/en.ts';
import { fr } from '../src/i18n/fr.ts';
import { ordinary, numbered } from '../tests/fixtures.ts';
import { answer, answerSearch, named } from './answers.ts';
import { expect, statusOf, test } from './fixtures.ts';
import { castSize, QUIET, simWait } from './tank.ts';

/** Fish #400, older than any the list holds, with its maker's links. */
const wanda = (): Fish => ({ ...numbered(400), name: 'Wanda', links: { linkedin: 'wanda-fish', github: 'Wanda' } });

/** As long as a fish brought in takes to come in sight and be held, in the world's seconds. */
const COMES = simWait(4);

/** Chooses this fish found, then takes the mouse off the tank: at rest over another fish, it would show that one's
 * card, as it does for a linked fish (docs/design/card-and-list.md). */
async function choose(page: Page, found: Locator): Promise<void> {
    await found.click();
    await page.mouse.move(0, 0);
}

/** Opens the list, unless `open` already, and searches this text; then takes the mouse off the list, as `choose` does:
 * left at rest on the search button, it lands over the water once the list closes, and would show the card of a fish
 * swimming under it. */
async function search(page: Page, text: string, words = en.tank, open = true): Promise<void> {
    if (open) await page.getByRole('button', { name: words.list }).click();
    await page.getByRole('searchbox', { name: words.searchLabel }).fill(text);
    await page.getByRole('button', { name: words.search, exact: true }).click();
    await page.mouse.move(0, 0);
}

test.describe('a search by link', () => {
    test('brings a fish found in as another leaves, held for the visitor, its card open, the list closed', async ({
        page
    }) => {
        const cast = ordinary(60);
        await answer(page, { fish: cast });
        const asked = await answerSearch(page, [...cast, wanda()]);
        await page.goto('/');
        const fish = page.locator('.tank .fish');
        // The cast swims once the font is in (src/tank/tank.ts): counted then, not before
        const swimming = await castSize(page);
        await expect(fish).toHaveCount(swimming);
        await search(page, 'https://www.linkedin.com/in/Wanda-Fish/');
        await expect(page.locator('.fish-search-said')).toHaveText(en.tank.searchFoundOne);
        expect(asked).toEqual(['/api/search/linkedin/wanda-fish']);
        const found = page.locator('.fish-found');
        await expect(found).toHaveAccessibleName(/^Wanda, #400,/);
        await choose(page, found);
        // The list closes, the focus back on its button; the fish comes, then is held with its card open
        await expect(page.locator('.fish-list')).toBeHidden();
        await expect(page.getByRole('button', { name: en.tank.list })).toBeFocused();
        await expect(page.locator('.intro-linked')).toHaveText('Here is Wanda, #400.', COMES);
        await expect(page.locator('.card .card-name')).toHaveText('Wanda');
        // Another fish made room: the cast as large, Wanda in it. The one leaving may take a while to be out
        // (OUT_MOST in src/tank/world/school/comings.ts); held still, it is out at once (below)
        await expect(page.locator('.intro-described')).toHaveText(
            new RegExp(`^${swimming} fish swim in the tank, including Wanda, `)
        );
    });

    test('holds a fish found that swims already, and finds a bare name on either site', async ({ page }) => {
        const fish = named();
        const ada = fish.find((one) => one.name === 'Ada');
        if (ada) ada.links = { github: 'Ada-L' };
        await answer(page, { fish });
        const asked = await answerSearch(page, fish);
        await page.goto('/fr/');
        await search(page, 'ada-l', fr.tank);
        await expect(page.locator('.fish-search-said')).toHaveText(fr.tank.searchFoundOne);
        expect(asked).toEqual(['/api/search/name/ada-l']);
        // The fish found take the room of the list's rows and foot, which come back once the field is emptied
        const rows = page.locator('.fish-list-rows');
        await expect(rows).toBeHidden();
        await expect(page.locator('.fish-list-foot')).toBeHidden();
        await page.getByRole('searchbox', { name: fr.tank.searchLabel }).fill('');
        await expect(rows).toBeVisible();
        await expect(page.locator('.fish-found')).toHaveCount(0);
        await expect(page.locator('.fish-search-said')).toBeEmpty();
        await search(page, 'ada-l', fr.tank, false);
        await choose(page, page.locator('.fish-found'));
        await expect(page.locator('.intro-linked')).toHaveText('Voici Ada, n° 3.', COMES);
        await expect(page.locator('.card .card-name')).toHaveText('Ada');
        await expect(page.locator('.tank .fish')).toHaveCount(4);
    });

    test('held still, brings the fish found at once', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        const cast = ordinary(60);
        await answer(page, { fish: cast });
        await answerSearch(page, [...cast, wanda()]);
        await page.goto('/');
        const fish = page.locator('.tank .fish');
        // The cast swims once the font is in (src/tank/tank.ts): counted then, not before
        const swimming = await castSize(page);
        await expect(fish).toHaveCount(swimming);
        await search(page, '@wanda');
        await choose(page, page.locator('.fish-found'));
        await expect(page.locator('.intro-linked')).toHaveText('Here is Wanda, #400.');
        await expect(page.locator('.card .card-name')).toHaveText('Wanda');
        await expect(fish).toHaveCount(swimming);
    });

    for (const [since, then] of [
        [
            'a newer search',
            async (page: Page) => {
                await search(page, '@nobody', en.tank, false);
                return en.tank.searchNone;
            }
        ],
        [
            'the field emptied',
            async (page: Page) => {
                await page.getByRole('searchbox', { name: en.tank.searchLabel }).fill('');
                return '';
            }
        ],
        [
            'the list closed',
            async (page: Page) => {
                await page.keyboard.press('Escape');
                await expect(page.getByRole('listbox')).toBeHidden();
                return '';
            }
        ]
    ] as const)
        test(`an answer that comes after ${since} is moot`, async ({ page }) => {
            const fish = named();
            const ada = fish.find((one) => one.name === 'Ada');
            if (ada) ada.links = { github: 'Ada-L' };
            await answer(page, { fish });
            await answerSearch(page, fish);
            // The first search's answer held back until what came since is said (the later route answers first)
            const held = Promise.withResolvers<void>();
            await page.route('**/api/search/name/ada-l', async (route) => {
                await held.promise;
                await route.fulfill({ json: { fish: ada ? [ada] : [] } });
            });
            await page.goto('/');
            const said = page.locator('.fish-search-said');
            await search(page, 'ada-l');
            await expect(said).toHaveText(en.tank.searching);
            const now = await then(page);
            await expect(said).toHaveText(now);
            const late = page.waitForResponse('**/api/search/name/ada-l');
            held.resolve();
            await late;
            // The page has yet to read it
            await page.waitForTimeout(QUIET);
            await expect(said).toHaveText(now);
            await expect(page.locator('.fish-found')).toHaveCount(0);
        });

    test('says what came of a search that brings no fish, and asks nobody for a text that is no link', async ({
        page
    }) => {
        await answer(page, { fish: named() });
        const asked = await answerSearch(page, named());
        await page.goto('/');
        const said = page.locator('.fish-search-said');
        const field = page.getByRole('searchbox', { name: en.tank.searchLabel });
        await search(page, 'https://nexlein.dev');
        await expect(said).toHaveText(en.tank.searchNotLink);
        await expect(field).toHaveAttribute('aria-invalid', 'true');
        expect(asked).toEqual([]);
        // Typing again: not refused yet. Enter searches
        await field.fill('@nobody');
        await expect(field).not.toHaveAttribute('aria-invalid');
        await field.press('Enter');
        await expect(said).toHaveText(en.tank.searchNone);
        await expect(page.locator('.fish-found')).toHaveCount(0);
        // Closed and opened again: as before any search
        const list = page.getByRole('button', { name: en.tank.list });
        await page.keyboard.press('Escape');
        await expect(list).toHaveAttribute('aria-expanded', 'false');
        await list.click();
        await expect(field).toHaveValue('');
        await expect(said).toBeEmpty();
    });

    test.describe('refused', () => {
        test.use({ allowedErrors: [statusOf(429, 503)] });

        for (const [status, error, said] of [
            [429, 'too-many', en.tank.searchTooMany],
            [503, 'unavailable', en.tank.searchFailed]
        ] as const) {
            test(`says what a ${status} means`, async ({ page }) => {
                await answer(page, { fish: named() });
                await answerSearch(page, [], { status, json: { error } });
                await page.goto('/');
                await search(page, 'nexlein');
                await expect(page.locator('.fish-search-said')).toHaveText(said);
                await expect(page.locator('.fish-found')).toHaveCount(0);
            });
        }
    });
});
