// The hint a first visit finds under the words (src/tank/panes/hint.ts, docs/adr/0040-a-hint-for-a-first-visit.md), as the
// production build serves it: shown once the fish are in, a line ticked as the visitor looks at a fish or feeds them,
// folded for good once both are done or it is put away; held still, looking alone; words for a finger on a phone; an
// open pane over it, a fish's card clear of it where it would fall on it; never while a link's fish is held for the
// visitor, nor in an empty tank until the visitor's own fish swims there. Every other test starts with it put away
// (fixtures.ts).
import type { Page } from '@playwright/test';
import { en } from '../src/i18n/en.ts';
import { fr } from '../src/i18n/fr.ts';
import { HINT_KEY } from '../src/tank/panes/hint.ts';
import type { HintStep } from '../src/tank/panes/hint.ts';
import { latest } from '../tests/fixtures.ts';
import { answer, answerFound, answerMaking, named } from './answers.ts';
import { expect, test } from './fixtures.ts';
import { cardCoversList, openMaker, reach, seedRandom } from './tank.ts';

test.use({ hint: true });

const hint = (page: Page) => page.getByRole('region', { name: en.hint.label });
const line = (page: Page, step: HintStep) => page.locator(`.hint-${step}`);
const putAway = (page: Page) => page.evaluate((key) => localStorage.getItem(key), HINT_KEY);

test('shows once the fish are in, under an open pane; a fish looked at and food given tick its lines, then it folds', async ({
    page,
    desktopOnly
}) => {
    desktopOnly('a keyboard');
    await answer(page, { fish: named() });
    await page.goto('/');
    await expect(hint(page)).toBeVisible();
    // Words for a mouse
    await expect(page.getByText(en.hint.look)).toBeVisible();
    await expect(page.getByText(en.hint.lookTouch)).toBeHidden();
    await expect(page.getByText(en.hint.feed)).toBeVisible();
    // The list open covers it; a fish looked at there ticks its line
    await page.getByRole('button', { name: en.tank.list }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('option').first()).toBeFocused();
    await expect(hint(page)).toBeHidden();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('listbox')).toBeHidden();
    await expect(hint(page)).toBeVisible();
    await expect(line(page, 'look')).toHaveClass(/hint-done/);
    await expect(line(page, 'feed')).not.toHaveClass(/hint-done/);
    // Food from a key: a pinch at once, the last line ticked, and the hint folds
    await page.getByRole('button', { name: en.tank.feed }).focus();
    await page.keyboard.press('Enter');
    await expect(line(page, 'feed')).toHaveClass(/hint-done/);
    await expect(hint(page)).toBeHidden();
    expect(await putAway(page)).toBe('1');
    await page.reload();
    await expect(page.locator('.tank')).toHaveClass(/arrived/);
    await expect(page.locator('.intro-count')).toHaveText('4 fish');
    await expect(hint(page)).toBeHidden();
});

test('Got it, next in the Tab order, puts it away at once, the focus back on the last of the words’ buttons', async ({
    page,
    desktopOnly
}) => {
    desktopOnly('a keyboard');
    await answer(page, { fish: named() });
    await page.goto('/');
    const list = page.getByRole('button', { name: en.tank.list });
    const close = page.getByRole('button', { name: en.hint.close });
    await list.focus();
    await page.keyboard.press('Tab');
    await expect(close).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(hint(page)).toBeHidden();
    await expect(list).toBeFocused();
    expect(await putAway(page)).toBe('1');
    // Nothing ticked: put away all the same
    await page.reload();
    await expect(page.locator('.tank')).toHaveClass(/arrived/);
    await expect(page.locator('.intro-count')).toHaveText('4 fish');
    await expect(hint(page)).toBeHidden();
});

test('held still, the line for food is gone: a mouse over a fish is all it asks', async ({ page, desktopOnly }) => {
    desktopOnly('a mouse');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await seedRandom(page);
    await answer(page, { fish: named() });
    await page.goto('/');
    await expect(hint(page)).toBeVisible();
    await expect(line(page, 'feed')).toBeHidden();
    const { x, y } = await reach(page.locator('.tank .fish'));
    await page.mouse.move(x, y);
    await expect(page.locator('.card')).toBeVisible();
    await expect(line(page, 'look')).toHaveClass(/hint-done/);
    await expect(hint(page)).toBeHidden();
});

test('on a phone, it speaks to a finger: a tap on a fish ticks its line', async ({ page, mobileOnly }) => {
    mobileOnly('a finger');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    // As tall as an iPhone 17's screen: Safari's shorter view of it leaves the words and the hint most of the water
    await page.setViewportSize({ ...page.viewportSize()!, height: 874 });
    await seedRandom(page);
    await answer(page, { fish: named() });
    await page.goto('/');
    await expect(page.getByText(en.hint.lookTouch)).toBeVisible();
    await expect(page.getByText(en.hint.look)).toBeHidden();
    const { x, y } = await reach(page.locator('.tank .fish'));
    await page.touchscreen.tap(x, y);
    await expect(line(page, 'look')).toHaveClass(/hint-done/);
    await expect(hint(page)).toBeHidden();
});

test('waits while a link’s fish is held for the visitor, and shows once it is let go, nothing ticked', async ({
    page,
    desktopOnly
}) => {
    desktopOnly('a keyboard');
    const fish = named();
    await answer(page, { fish });
    await answerFound(page, fish);
    await page.goto('/?fish=2');
    await expect(page.locator('.intro-linked')).toHaveText('Here is Ada, #2.');
    await expect(page.locator('.tank')).toHaveClass(/arrived/);
    await expect(hint(page)).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(page.locator('.card')).toBeHidden();
    await expect(hint(page)).toBeVisible();
    await expect(line(page, 'look')).not.toHaveClass(/hint-done/);
});

test('speaks the page’s language', async ({ page }) => {
    await answer(page, { fish: named() });
    await page.goto('/fr/');
    await expect(page.getByRole('region', { name: fr.hint.label })).toBeVisible();
    await expect(page.getByRole('button', { name: fr.hint.close })).toBeVisible();
});

test('an empty tank has none, until the visitor’s own fish swims there', async ({ page, desktopOnly }) => {
    desktopOnly('a mouse');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await answer(page, { fish: [] });
    await answerMaking(page, { fish: { ...latest(1)[0]!, name: 'Bulle' } });
    await page.goto('/');
    await expect(page.locator('.tank')).toHaveClass(/arrived/);
    await expect(page.locator('.intro-count')).toHaveText(en.tank.empty);
    await expect(hint(page)).toBeHidden();
    const { pane, name } = await openMaker(page);
    await name.fill('Bulle');
    await pane.getByRole('button', { name: en.maker.send }).click();
    await expect(pane).toBeHidden();
    await expect(hint(page)).toBeVisible();
});

test('a fish’s card keeps clear of it', async ({ page, desktopOnly }) => {
    desktopOnly('a mouse');
    // Held still, the fish stay where they are found
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await seedRandom(page);
    await answer(page, { fish: latest(24) });
    await page.goto('/');
    await expect(hint(page)).toBeVisible();
    // A card's size, from any fish's
    const any = await reach(page.locator('.tank .fish').first());
    await page.mouse.move(any.x, any.y);
    const card = (await page.locator('.card').boundingBox())!;
    // A fish a pointer reaches whose card, beside it, would fall on the hint: else the test proves nothing
    const covering = await page.evaluate(
        ({ width, height }) => {
            const shown = document.querySelector('.hint')!.getBoundingClientRect();
            // GAP in src/tank/card/card.ts
            const gap = 22;
            return [...document.querySelectorAll('.tank .fish')].findIndex((one) => {
                const fish = one.getBoundingClientRect();
                if (
                    document.elementFromPoint(fish.x + fish.width / 2, fish.y + fish.height / 2)?.closest('.fish') !==
                    one
                )
                    return false;
                const right = fish.right + gap;
                const x = right + width <= window.innerWidth ? right : fish.left - width - gap;
                const y = fish.top + (fish.height - height) / 2;
                return x < shown.right && shown.left < x + width && y < shown.bottom && shown.top < y + height;
            });
        },
        { width: card.width, height: card.height }
    );
    expect(covering).toBeGreaterThanOrEqual(0);
    const { x, y } = await reach(page.locator('.tank .fish').nth(covering));
    await page.mouse.move(x, y);
    await expect(page.locator('.card')).toBeVisible();
    expect(await cardCoversList(page)).toBe(false);
});
