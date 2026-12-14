// The tank's cursors (src/tank/pixel-art/cursors.ts), as the production build serves them: an arrow on the water and
// the bar over it, a hook over a fish, the crumbs while feeding, in the theme's colours; the system's over the words,
// and in forced colours, a fish's too. Their files load under the page's policy (a blocked one fails every test:
// e2e/fixtures.ts).
import type { Page } from '@playwright/test';
import { en } from '../src/i18n/en.ts';
import { CURSOR_DIR, cursorFile, cursorFiles } from '../src/tank/pixel-art/cursors.ts';
import type { CursorMode } from '../src/tank/pixel-art/cursors.ts';
import { THEMES } from '../src/ui/themes.ts';
import type { Theme } from '../src/ui/themes.ts';
import { latest } from '../tests/fixtures.ts';
import { answer } from './answers.ts';
import { expect, test } from './fixtures.ts';
import { reach } from './tank.ts';

/** The cursor a mouse shows over this point of the window, the one of the element it reaches there, if that is a
 * fish: a fish held may still drift a pixel or two, so this waits for it under the point. */
async function onFish(page: Page, { x, y }: { x: number; y: number }): Promise<string> {
    let cursor = '';
    await expect
        .poll(async () => {
            cursor = await page.evaluate(
                ([px, py]) => {
                    const target = document.elementFromPoint(px!, py!);
                    return target?.closest('.fish') ? getComputedStyle(target).cursor : '';
                },
                [x, y]
            );
            return cursor;
        })
        .not.toBe('');
    return cursor;
}

/** The cursor over this point of the window, whatever is there. */
const cursorAt = (page: Page, { x, y }: { x: number; y: number }) =>
    page.evaluate(([px, py]) => getComputedStyle(document.elementFromPoint(px!, py!)!).cursor, [x, y]);

/** The cursor over the water: the tank's own, which its planes let through. */
const onWater = (page: Page) => page.locator('.tank').evaluate((tank) => getComputedStyle(tank).cursor);

/** The cursor drawn for this mode in this theme, at both densities: the file names it names. */
const drawn = (mode: CursorMode, theme: Theme) =>
    new RegExp(`/${CURSOR_DIR}/${cursorFile(mode, theme, 1)}.*/${CURSOR_DIR}/${cursorFile(mode, theme, 2)}`);

test.beforeEach(async ({ page, desktopOnly }) => {
    desktopOnly('a mouse');
    await answer(page, { fish: latest(6) });
});

for (const theme of THEMES) {
    test(`${theme}: an arrow on the water, a hook over a fish, the crumbs feeding, the system's over the words`, async ({
        page
    }) => {
        await page.addInitScript((id) => localStorage.setItem('theme', id), theme);
        await page.goto('/');
        expect(await onWater(page)).toMatch(drawn('water', theme));
        // The bar over the top of the water, outside the tank, between its links
        const bar = await page.locator('.home .bar').boundingBox();
        expect(await cursorAt(page, { x: bar!.x + bar!.width / 2, y: bar!.y + 4 })).toMatch(drawn('water', theme));
        const fish = await reach(page.locator('.tank .fish'));
        await page.mouse.move(fish.x, fish.y);
        expect(await onFish(page, fish)).toMatch(drawn('fish', theme));
        const words = await page.locator('.intro-text').boundingBox();
        expect(await cursorAt(page, { x: words!.x + 4, y: words!.y + 4 })).toBe('auto');
        await page.getByRole('button', { name: en.tank.feed }).click();
        expect(await onWater(page)).toMatch(drawn('food', theme));
        // Back on a fish, which a pointer over it holds again
        const fed = await reach(page.locator('.tank .fish'));
        await page.mouse.move(fed.x, fed.y);
        expect(await onFish(page, fed)).toMatch(drawn('food', theme));
    });
}

test('every cursor file is served as a picture', async ({ request }) => {
    for (const name of cursorFiles().keys()) {
        const response = await request.get(`/${CURSOR_DIR}/${name}`);
        expect(response.ok(), name).toBe(true);
        expect(response.headers()['content-type'], name).toContain('image/svg+xml');
    }
});

test("forced colours keep the system's cursors, on the water and a fish, which follow the visitor's colours", async ({
    page
}) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await page.goto('/');
    expect(await onWater(page)).toBe('auto');
    const fish = await reach(page.locator('.tank .fish'));
    await page.mouse.move(fish.x, fish.y);
    expect(await onFish(page, fish)).toBe('auto');
    await page.getByRole('button', { name: en.tank.feed }).click();
    expect(await onWater(page)).toBe('crosshair');
});
