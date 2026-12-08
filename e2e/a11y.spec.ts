// What axe-core finds against WCAG 2.2 AA on each home and each 404, in each theme, on a computer and a phone: as it
// loads, then on the home with the list of fish open on a fish and its card, and asked to report it, then with the
// maker open and a name it refuses. axe is put in the page, so the CSP is set aside here (smoke.spec.ts checks it);
// motion is reduced, so it reads each piece where it rests, not halfway in. Then what forced colours keep of the glass,
// the fish and the maker's sliders. Keyboard and screen reader flows: tank-*.spec.ts.
import type { Page } from '@playwright/test';
import axe from 'axe-core';
import { en } from '../src/i18n/en.ts';
import { fr } from '../src/i18n/fr.ts';
import { answer, answerMaking, named } from './answers.ts';
import { expect, test } from './fixtures.ts';

/** axe's tags for the WCAG 2.2 AA success criteria: those of 2.0, 2.1 and 2.2, levels A and AA. */
const WCAG_22_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** Each WCAG 2.2 AA rule the page breaks as it is now, with the elements that break it. */
function violations(page: Page) {
    return page.evaluate(async (tags) => {
        const found = await (window as unknown as { axe: typeof axe }).axe.run(document, {
            runOnly: { type: 'tag', values: tags }
        });
        return found.violations.map(({ id, nodes }) => ({
            id,
            nodes: nodes.map(({ target }) => target.join(' '))
        }));
    }, WCAG_22_AA);
}

test.use({ bypassCSP: true, reducedMotion: 'reduce' });

const THEMES = [
    ['dark', 'midnight'],
    ['light', 'daylight']
] as const;

for (const { path, words } of [
    { path: '/', words: en },
    { path: '/fr/', words: fr }
]) {
    for (const [colorScheme, theme] of THEMES) {
        test(`${path} in ${theme}: nothing against WCAG 2.2 AA, as it loads, with the list open and asked to report`, async ({
            page
        }) => {
            const fish = named();
            await answer(page, { fish }, fish[2]);
            await page.emulateMedia({ colorScheme });
            await page.goto(path);
            await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
            await expect(page.locator('.tank .fish')).toHaveCount(fish.length);
            await page.evaluate(axe.source);
            expect(await violations(page)).toEqual([]);
            const button = page.getByRole('button', { name: words.tank.list });
            await button.focus();
            await page.keyboard.press('Enter');
            await expect(
                page.getByRole('listbox', { name: words.tank.list }).getByRole('option').first()
            ).toBeFocused();
            expect(await violations(page)).toEqual([]);
            // The next fish, not the visitor's own: its report asked again
            await page.keyboard.press('ArrowDown');
            await page.keyboard.press('Tab');
            await page.keyboard.press('Enter');
            await expect(page.getByRole('button', { name: words.tank.reportYes, exact: true })).toBeVisible();
            expect(await violations(page)).toEqual([]);
        });

        test(`${path} in ${theme}: nothing against WCAG 2.2 AA with the maker open, and a name it refuses`, async ({
            page
        }) => {
            await answer(page, { fish: named() });
            await answerMaking(page);
            await page.emulateMedia({ colorScheme });
            await page.goto(path);
            await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
            await page.getByRole('button', { name: words.maker.make }).click();
            const pane = page.getByRole('form', { name: words.maker.title });
            await expect(pane).toBeVisible();
            await page.evaluate(axe.source);
            expect(await violations(page)).toEqual([]);
            await pane.getByRole('button', { name: words.maker.send }).click();
            await expect(pane.getByRole('textbox', { name: words.maker.name })).toHaveAttribute('aria-invalid', 'true');
            expect(await violations(page)).toEqual([]);
        });
    }
}

// Forced colours (a contrast theme on Windows) drop shadows and gradients, and keep a colour's see-through: the glass
// keeps an edge and hides the water behind its words, and the fish stay apart from the floor
test('in forced colours, the list of fish has an edge and the fish stand out from the floor', async ({ page }) => {
    const fish = named();
    await answer(page, { fish }, fish[2]);
    await page.emulateMedia({ forcedColors: 'active' });
    await page.goto('/');
    await expect(page.locator('.tank .fish')).toHaveCount(fish.length);
    await page.getByRole('button', { name: en.tank.list }).click();
    await expect(page.getByRole('listbox', { name: en.tank.list })).toBeVisible();
    const look = await page.evaluate(() => {
        const pane = getComputedStyle(document.querySelector('.fish-list') as Element);
        return {
            edge: pane.borderTopStyle,
            glass: pane.backgroundColor,
            fish: [...document.querySelectorAll('.fish-part')].map((part) => getComputedStyle(part).color),
            floor: getComputedStyle(document.querySelector('.dunes') as Element).color
        };
    });
    expect(look.edge).toBe('solid');
    expect(look.glass).toMatch(/^rgb\(/);
    expect(look.fish).not.toContain(look.floor);
});

// The hue's track is a gradient, which forced colours drop: the sliders go back to the system's own
test("in forced colours, the maker has an edge and its sliders are the system's own", async ({ page }) => {
    await answer(page, { fish: named() });
    await answerMaking(page);
    await page.emulateMedia({ forcedColors: 'active' });
    await page.goto('/');
    await page.getByRole('button', { name: en.maker.make }).click();
    await expect(page.getByRole('form', { name: en.maker.title })).toBeVisible();
    const look = await page.evaluate(() => ({
        edge: getComputedStyle(document.querySelector('.fish-maker') as Element).borderTopStyle,
        sliders: [...document.querySelectorAll('.maker-hue')].map((slider) => getComputedStyle(slider).appearance)
    }));
    expect(look.edge).toBe('solid');
    expect(look.sliders).toEqual(['auto', 'auto', 'auto']);
});

for (const path of ['/404.html', '/fr/404.html']) {
    for (const [colorScheme, theme] of THEMES) {
        test(`${path} in ${theme}: nothing against WCAG 2.2 AA`, async ({ page }) => {
            await page.emulateMedia({ colorScheme });
            await page.goto(path);
            await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
            await page.evaluate(axe.source);
            expect(await violations(page)).toEqual([]);
        });
    }
}
