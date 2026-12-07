// What axe-core finds against WCAG 2.2 AA on each home, in each theme: as it loads, then with the list of fish open on
// a fish and its card. axe is put in the page, so the CSP is set aside here (smoke.spec.ts checks it); motion is
// reduced, so it reads each piece where it rests, not halfway in. Keyboard and screen reader flows: tank.spec.ts.
import type { Page } from '@playwright/test';
import axe from 'axe-core';
import { en } from '../src/i18n/en.ts';
import { fr } from '../src/i18n/fr.ts';
import { answer, named } from './answers.ts';
import { expect, test } from './fixtures.ts';

/** axe's tags for the WCAG 2.2 AA success criteria: those of 2.0, 2.1 and 2.2, levels A and AA. */
const WCAG_22_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** Left out, a known gap: label in name (WCAG 2.5.3, level A). A row of the list of fish is named in words (spokenText
 * in src/tank/words.ts), "Bubbles, number 1, 6 December 2026, 3 days in the tank", where the eye reads "Bubbles #1
 * 2026-12-06 3 d". The name starts with the fish's own, the words a voice user says to pick it; meeting the rule
 * means showing those words, or naming the row by what it shows. */
const LEFT_OUT = { 'label-content-name-mismatch': { enabled: false } };

/** Each WCAG 2.2 AA rule the page breaks as it is now, with the elements that break it. */
function violations(page: Page) {
    return page.evaluate(
        async ({ tags, rules }) => {
            const found = await (window as unknown as { axe: typeof axe }).axe.run(document, {
                runOnly: { type: 'tag', values: tags },
                rules
            });
            return found.violations.map(({ id, nodes }) => ({
                id,
                nodes: nodes.map(({ target }) => target.join(' '))
            }));
        },
        { tags: WCAG_22_AA, rules: LEFT_OUT }
    );
}

test.use({ bypassCSP: true, reducedMotion: 'reduce' });

for (const { path, words } of [
    { path: '/', words: en },
    { path: '/fr/', words: fr }
]) {
    for (const [colorScheme, theme] of [
        ['dark', 'midnight'],
        ['light', 'daylight']
    ] as const) {
        test(`${path} in ${theme}: nothing against WCAG 2.2 AA but label in name, as it loads and with the list open`, async ({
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
        });
    }
}
