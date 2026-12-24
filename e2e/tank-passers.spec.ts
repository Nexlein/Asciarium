// The creatures that pass by (docs/adr/0077-passers-by.md), as the production build serves them: one comes after its
// wait, says a line, does something of its own when touched and leaves; still as the tank is, none in reduced motion,
// and the tank goes on without them.
import type { Page } from '@playwright/test';
import { en } from '../src/i18n/en.ts';
import { PHRASES } from '../src/i18n/phrases.ts';
import type { Phrase } from '../src/i18n/phrases.ts';
import { ordinary } from '../tests/fixtures.ts';
import { answer } from './answers.ts';
import { expect, test } from './fixtures.ts';
import { bootPaused, playUntil, transform } from './tank.ts';

/** Visits (bootPaused) on which one comes some fifteen seconds after the page has arrived (WAITS, visits.ts), alone and
 * not on the far plane: an octopus that leaves its ink at one of the first presses and is soon gone, on a wide screen
 * and a phone, or a turtle that soon speaks. */
const VISIT = { octopus: 793, turtle: 6913 } as const;
const SCRIPT = '**/assets/passers-*.js';

/** Opens the tank on this visit and plays it until the creature is there. */
async function meet(page: Page, seed: number, path = '/') {
    await answer(page, { fish: ordinary(3) });
    await bootPaused(page, seed);
    await page.goto(path);
    const passer = page.locator('.tank .passer');
    await expect(page.locator('.tank .fish')).toHaveCount(3);
    await expect(passer).toHaveCount(0);
    await playUntil(page, () => passer.count(), 1, 25);
    return passer;
}

/** Plays on until a pointer reaches it, and gives that point. */
async function reachPasser(page: Page): Promise<{ x: number; y: number }> {
    let point: { x: number; y: number } | undefined;
    const find = () =>
        page.locator('.passer').evaluate((element) => {
            const { x, y } = element.getBoundingClientRect();
            return document.elementFromPoint(x, y)?.closest('.passer') === element ? { x, y } : undefined;
        });
    await playUntil(page, async () => (point = await find()) !== undefined, true, 20, 0.5);
    return point!;
}

const every = (lang: keyof Phrase, kind: keyof typeof PHRASES): string[] =>
    PHRASES[kind].map((phrase: Phrase) => phrase[lang]);

// WebKit plays a paused clock hardly faster than the time it tells: a creature's wait and its whole way take a while
test.describe.configure({ timeout: 90_000 });

test.describe('a creature that passes by', () => {
    test('comes after a while, does things when touched, its ink among them, and goes', async ({ page }) => {
        const passer = await meet(page, VISIT.octopus);
        await expect(passer).toHaveAttribute('data-kind', 'octopus');
        const ink = page.locator('.tank .passer-ink');
        await expect(ink).toHaveCount(0);
        // One thing at a time, never the same twice running, its ink among them
        const touch = async () => {
            const { x, y } = await reachPasser(page);
            await page.mouse.click(x, y);
            return ink.count();
        };
        await playUntil(page, touch, 1, 60, 4);
        // It took the press: no ring on the water, no fish held
        await expect(page.locator('.card')).toBeHidden();
        const from = await transform(passer);
        await playUntil(page, () => ink.count(), 0, 8);
        expect(await transform(passer)).not.toBe(from);
        await playUntil(page, () => passer.count(), 0, 200, 5);
    });

    for (const { path, lang } of [
        { path: '/', lang: 'en' },
        { path: '/fr', lang: 'fr' }
    ] as const)
        test(`says one of its lines, in ${lang}, for the eye alone`, async ({ page }) => {
            const passer = await meet(page, VISIT.turtle, path);
            await expect(passer).toHaveAttribute('data-kind', 'turtle');
            const line = page.locator('.tank .passer-line');
            await playUntil(page, () => line.count(), 1, 30, 0.5);
            expect([...every(lang, 'any'), ...every(lang, 'turtle')]).toContain(await line.textContent());
            // Looks only, as the creature is: no screen reader is told
            await expect(line).toHaveAttribute('aria-hidden', 'true');
            expect(await passer.evaluate((element) => element.closest('[aria-hidden="true"]') !== null)).toBe(true);
            await playUntil(page, () => line.count(), 0, 12);
        });

    test('waits where it is while the tank is paused, and takes no press', async ({ page }) => {
        const passer = await meet(page, VISIT.octopus);
        const { x, y } = await reachPasser(page);
        await page.getByRole('button', { name: en.controls.pause }).click();
        const from = await transform(passer);
        await page.mouse.click(x, y);
        await page.clock.runFor(3000);
        expect(await transform(passer)).toBe(from);
        await expect(page.locator('.passer-ink')).toHaveCount(0);
        await page.getByRole('button', { name: en.controls.pause }).click();
        await page.clock.runFor(1000);
        expect(await transform(passer)).not.toBe(from);
    });

    test('goes as the visitor asks for less motion', async ({ page }) => {
        const passer = await meet(page, VISIT.turtle);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await expect(passer).toHaveCount(0);
        await page.clock.runFor(2000);
        await expect(passer).toHaveCount(0);
    });

    test('is not even fetched in reduced motion', async ({ page }) => {
        const asked: string[] = [];
        page.on('request', (request) => {
            if (/passers-/.test(request.url())) asked.push(request.url());
        });
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await answer(page, { fish: ordinary(3) });
        await bootPaused(page, VISIT.octopus);
        await page.goto('/');
        await expect(page.locator('.tank .fish')).toHaveCount(3);
        await page.clock.runFor(30_000);
        expect(asked).toEqual([]);
        await expect(page.locator('.passer')).toHaveCount(0);
    });

    test.describe('whose script cannot be had', () => {
        test.use({ allowedErrors: [/passers-|Failed to load resource|ERR_FAILED/] });
        test('stays away, and the fish swim on', async ({ page }) => {
            let asked = 0;
            await page.route(SCRIPT, (route) => (asked++, route.abort()));
            await answer(page, { fish: ordinary(3) });
            await bootPaused(page, VISIT.octopus);
            await page.goto('/');
            const fish = page.locator('.tank .fish');
            await expect(fish).toHaveCount(3);
            await page.clock.runFor(5000);
            await expect.poll(() => asked).toBeGreaterThan(0);
            const from = await transform(fish.first());
            await page.clock.runFor(25_000);
            expect(await transform(fish.first())).not.toBe(from);
            await expect(page.locator('.passer')).toHaveCount(0);
        });
    });
});
