// The legal page in each language: reached from the tank's footer, its words and headings, and back to the tank; each
// row opened and closed from the keyboard, its brackets following; a French browser sent to the French page, as from
// the home; and every row there and opening without JavaScript.
import type { Locator } from '@playwright/test';
import { LANGS, localizedPath } from '../src/core/lang.ts';
import { DICTIONARIES } from '../src/i18n/dictionaries.ts';
import { en } from '../src/i18n/en.ts';
import { expect, test } from './fixtures.ts';

/** The rows of what the tank keeps (legal.html). */
const ROWS = Object.keys(en.legal.keeps).filter((key) => key !== 'title').length;

/** The brackets a row's summary shows, [+] or [-], drawn by CSS. */
const toggle = (summary: Locator) =>
    summary.locator('.keep-toggle').evaluate((element) => getComputedStyle(element, '::before').content);

for (const lang of LANGS) {
    const words = DICTIONARIES[lang];
    const legal = localizedPath('/legal.html', lang);

    test(`${legal}: from the footer, its words, and back to the tank`, async ({ page }) => {
        await page.goto(localizedPath('/', lang));
        await page.getByRole('link', { name: words.page.legal }).click();
        await expect(page).toHaveURL(new RegExp(`:\\d+${legal}$`));
        await expect(page.locator('html')).toHaveAttribute('lang', lang);
        await expect(page).toHaveTitle(words.legal.title);
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(words.legal.heading);
        await expect(page.locator('details.keep')).toHaveCount(ROWS);
        await expect(page.getByRole('heading', { level: 2, name: words.legal.fine.title })).toBeVisible();
        await expect(page.getByRole('link', { name: 'nielsen.combe-bracciale@epitech.eu' }).first()).toHaveAttribute(
            'href',
            'mailto:nielsen.combe-bracciale@epitech.eu'
        );
        await page.getByRole('link', { name: words.legal.home }).click();
        await expect(page).toHaveURL(new RegExp(`:\\d+${localizedPath('/', lang)}$`));
    });
}

test('a row opens and closes from the keyboard, its brackets following', async ({ page, desktopOnly }) => {
    desktopOnly('a keyboard');
    await page.goto('/legal.html');
    await page.getByRole('link', { name: en.legal.home }).focus();
    await page.keyboard.press('Tab');
    const summary = page.locator('details.keep > summary').first();
    await expect(summary).toBeFocused();
    await expect(page.getByText(en.legal.keeps.fish.after)).toBeHidden();
    expect(await toggle(summary)).toBe('"[+]"');

    await page.keyboard.press('Enter');
    await expect(page.getByText(en.legal.keeps.fish.after)).toBeVisible();
    expect(await toggle(summary)).toBe('"[-]"');

    await page.keyboard.press('Space');
    await expect(page.getByText(en.legal.keeps.fish.after)).toBeHidden();
});

test.describe('a French browser', () => {
    test.use({ locale: 'fr-FR' });

    test('goes to the French legal page on its first visit, as from the home', async ({ page }) => {
        await page.goto('/legal.html');
        await expect(page).toHaveURL(/\/fr\/legal\.html$/);
        await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
    });
});

test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    test('every row is there and opens, the fine print too, in each language', async ({ page }) => {
        for (const lang of LANGS) {
            const { legal } = DICTIONARIES[lang];
            await page.goto(localizedPath('/legal.html', lang));
            for (const summary of await page.locator('summary').all()) await summary.click();
            for (const text of [
                legal.keeps.fish.after,
                legal.keeps.cookie.age,
                legal.keeps.nothing.what,
                legal.rights.dataText,
                legal.rights.objectText,
                legal.fine.backupText
            ])
                await expect(page.getByText(text)).toBeVisible();
        }
    });
});
