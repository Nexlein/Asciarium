// The list asked again while someone watches (src/tank/news.ts, docs/adr/0074-new-fish-come-in-as-they-are-made.md),
// as the production build serves it: a fish made elsewhere comes in by itself, named for a while, one hidden since
// goes, and nothing is asked while the list is open or the tank held still.
import type { Page } from '@playwright/test';
import type { Fish } from '../shared/fish.ts';
import { en } from '../src/i18n/en.ts';
import { NEWS_WAIT } from '../src/tank/news.ts';
import { MADE } from '../src/tank/world/school.ts';
import { ordinary } from '../tests/fixtures.ts';
import { answer, answerFound } from './answers.ts';
import { expect, test } from './fixtures.ts';
import { bootPaused, simWait } from './tank.ts';

/** A small tank, its clock paused, and what its list answers from now on; how many times it was asked. */
async function open(page: Page, fish = ordinary(8), path = '/') {
    await bootPaused(page, 1);
    const list = { fish };
    await answer(page, list);
    await answerFound(page, fish);
    const asked = { times: 0 };
    page.on('request', (request) => {
        if (new URL(request.url()).pathname === '/api/fish') asked.times++;
    });
    await page.goto(path);
    if (fish.length > 0) await expect(page.locator('.tank .fish')).toHaveCount(fish.length);
    else await expect(page.locator('.intro-count')).toHaveText(en.tank.empty);
    await page.clock.runFor(100);
    expect(asked.times).toBe(1);
    return { list, asked };
}

/** Past the longest wait between two lists, in one jump: the tank's own time hardly moves. */
const later = async (page: Page) => {
    await page.clock.fastForward((NEWS_WAIT[1] + 1) * 1000);
    await page.clock.runFor(100);
};

test('a fish made elsewhere comes in by itself, its name under it for a while; one hidden since goes', async ({
    page
}) => {
    const { list, asked } = await open(page);
    const made: Fish = { ...ordinary(9)[0]!, name: 'Bulle' };
    list.fish = [made, ...ordinary(8)];
    await later(page);
    await expect.poll(() => asked.times).toBe(2);
    const name = page.locator('.tank .fish-new');
    // Its wait, its way in, then in sight
    await expect
        .poll(
            async () => {
                await page.clock.runFor(1000);
                return name.count();
            },
            { ...simWait(MADE.wait[1]), intervals: [0] }
        )
        .toBe(1);
    await expect(name).toHaveText('Bulle');
    await expect(page.locator('.tank .fish')).toHaveCount(9);
    await expect(page.locator('.intro-count')).toHaveText('9 fish');
    await name.evaluate((shown) => shown.getAnimations().forEach((fade) => fade.finish()));
    await expect(name).toHaveCount(0);
    await expect(page.locator('.tank .fish')).toHaveCount(9);

    list.fish = [made, ...ordinary(8).filter(({ number }) => number !== 5)];
    await later(page);
    await expect.poll(() => asked.times).toBe(3);
    await expect
        .poll(async () => {
            await page.clock.runFor(100);
            return page.locator('.intro-count').textContent();
        })
        .toBe('8 fish');
    await page.getByRole('button', { name: en.tank.list }).click();
    await expect(page.getByRole('option', { name: 'Bulle' })).toBeVisible();
    await expect(page.getByRole('option', { name: 'Fish 5' })).toHaveCount(0);
});

test('a link taken off leaves the card that is open, which stays', async ({ page }) => {
    const plain = ordinary(8);
    const withLink = plain.map((fish) => (fish.number === 3 ? { ...fish, links: { github: 'nemo' } } : fish));
    const { list, asked } = await open(page, withLink, '/?fish=3');
    const link = page.locator('.card .fish-link');
    await expect
        .poll(async () => (await page.clock.runFor(1000), link.count()), { ...simWait(15), intervals: [0] })
        .toBe(1);
    list.fish = plain;
    await later(page);
    await expect.poll(() => asked.times).toBe(2);
    await expect.poll(async () => (await page.clock.runFor(100), link.count())).toBe(0);
    await expect(page.locator('.card .card-name')).toHaveText('Fish 3');
});

test.describe('on a first visit', () => {
    test.use({ hint: true });

    test('the first fish of an empty tank brings the button of the list and the hint with it', async ({ page }) => {
        const { list } = await open(page, []);
        const button = page.getByRole('button', { name: en.tank.list });
        const hint = page.getByRole('region', { name: en.hint.label });
        await expect(button).toBeHidden();
        await expect(hint).toBeHidden();
        list.fish = ordinary(1);
        await later(page);
        await expect
            .poll(async () => (await page.clock.runFor(1000), page.locator('.intro-count').textContent()), {
                ...simWait(MADE.wait[1]),
                intervals: [0]
            })
            .toBe('1 fish');
        await expect(button).toBeVisible();
        await expect(hint).toBeVisible();
    });
});

test('the pause puts the name of a fish just in away', async ({ page }) => {
    const { list } = await open(page);
    list.fish = ordinary(9);
    await later(page);
    const name = page.locator('.tank .fish-new');
    await expect
        .poll(async () => (await page.clock.runFor(1000), name.count()), {
            ...simWait(MADE.wait[1]),
            intervals: [0]
        })
        .toBe(1);
    await page.getByRole('button', { name: en.controls.pause }).click();
    await expect(name).toHaveCount(0);
});

test('nothing is asked while the list is open, nor while the tank is held still; then at once', async ({ page }) => {
    const { asked } = await open(page);
    const button = page.getByRole('button', { name: en.tank.list });
    await button.click();
    await later(page);
    await later(page);
    expect(asked.times).toBe(1);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: en.controls.pause }).click();
    await later(page);
    expect(asked.times).toBe(1);
    await page.getByRole('button', { name: en.controls.pause }).click();
    await page.clock.runFor(100);
    await expect.poll(() => asked.times).toBe(2);
});
