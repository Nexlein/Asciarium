// Fish coming and going during a visit (src/tank/world/school/school.ts, src/tank/world/ways/exits.ts), as the
// production build serves it: now and then one leaves its way, past a wall or fading, and another comes in, about as
// many swimming.
import type { Page } from '@playwright/test';
import { ordinary } from '../tests/fixtures.ts';
import { answer } from './answers.ts';
import { expect, test } from './fixtures.ts';
import { KEPT_OUT, LATER, bootPaused } from './tank.ts';

/** A fish as last seen: its box across, and how far it had faded. */
interface Seen {
    left: number;
    right: number;
    opacity: number;
}
/** What the page watched at every frame: the fish gone, as last seen; how many came in; how many swam at the fewest
 * and the most. */
interface Watch {
    gone: Seen[];
    came: number;
    fewest: number;
    most: number;
}

/** The seed the swaps and their ways are drawn from: the same tank on every engine (the ways too are the world's draws,
 * src/tank/arrivals.ts). */
const SEED = 4;
/** How often the second test looks for a fish on its way out past a wall, in the tank's time. */
const LOOK_STEP = 400;

/** Where a fish swims out past a wall since the last look: whole, half out of sight, the middle of what still shows,
 * no other fish within 30 px (one coming in past the same wall may swim over it, and be held). Past a wall, its edge
 * is nearer the screen's than any fish's in the tank; heading out, not in. The fish is kept as `leaving`. */
const leaving = (page: Page) =>
    page.evaluate((clear) => {
        const w = window as typeof window & { before?: Map<Element, number>; leaving?: Element };
        const before = w.before ?? new Map<Element, number>();
        const now = new Map<Element, number>();
        const boxes = [...document.querySelectorAll('.tank .fish')].map(
            (element) => [element, element.getBoundingClientRect()] as const
        );
        const alone = (element: Element, x: number, y: number) =>
            boxes.every(
                ([other, near]) =>
                    other === element ||
                    x < near.left - clear ||
                    x > near.right + clear ||
                    y < near.top - clear ||
                    y > near.bottom + clear
            );
        let found: { x: number; y: number } | undefined;
        for (const [element, box] of boxes) {
            now.set(element, box.left);
            const was = before.get(element);
            if (was === undefined || Number(getComputedStyle(element).opacity) < 1) continue;
            const y = box.top + box.height / 2;
            let at: { x: number; y: number } | undefined;
            if (box.left > innerWidth - 60 && box.left < innerWidth - 10 && box.left > was)
                at = { x: (box.left + innerWidth) / 2, y };
            if (box.right < 60 && box.right > 10 && box.left < was) at = { x: box.right / 2, y };
            if (!at || !alone(element, at.x, at.y)) continue;
            found = at;
            w.leaving = element;
        }
        w.before = now;
        return found;
    }, 30);

test.describe('fish coming and going', () => {
    // A minute of the tank's time, played frame by frame: a slow engine in CI takes three times the usual limit
    test.slow();
    // No creature passes by, for the fish to look at, and no current: every run the same
    test.use({ allowedErrors: [KEPT_OUT] });
    test.beforeEach(async ({ page, desktopOnly }) => {
        desktopOnly('a cast of 24');
        // The swaps and their ways drawn from one seed, and the clock paused before the page loads: only the time run
        // below counts, so every run plays the same swaps, not all one way
        await bootPaused(page, SEED);
        for (const script of Object.values(LATER)) await page.route(script, (route) => route.abort());
        await answer(page, { fish: ordinary(60) });
        await page.goto('/');
        await expect(page.locator('.tank .fish')).toHaveCount(24);
        // Every face in before the clock runs: one landing during a run would lay the tank out at another frame
        await page.evaluate(() => document.fonts.ready);
    });

    test('now and then one leaves, out past a wall or faded, and another comes in, about as many swimming', async ({
        page
    }) => {
        // Watched at every frame from now on: each fish as last seen, its box across and how far it had faded; those
        // gone, as last seen; how many came, and how many swam at the fewest and the most
        await page.evaluate(() => {
            const watch: Watch = { gone: [], came: 0, fewest: 99, most: 0 };
            Object.assign(window, { watch });
            const last = new Map<Element, Seen>();
            for (const element of document.querySelectorAll('.tank .fish'))
                last.set(element, { left: 0, right: 0, opacity: 1 });
            const look = () => {
                const now = [...document.querySelectorAll('.tank .fish')];
                watch.fewest = Math.min(watch.fewest, now.length);
                watch.most = Math.max(watch.most, now.length);
                for (const [element, box] of last) {
                    if (now.includes(element)) continue;
                    watch.gone.push(box);
                    last.delete(element);
                }
                for (const element of now) {
                    if (!last.has(element)) watch.came++;
                    const { left, right } = element.getBoundingClientRect();
                    last.set(element, { left, right, opacity: Number(getComputedStyle(element).opacity) });
                }
                requestAnimationFrame(look);
            };
            requestAnimationFrame(look);
        });
        // A minute of the tank's time: on this seed, two swaps, one fish out past a wall and one faded, both ways a
        // fish may leave (src/tank/world/ways/exits.ts)
        await page.clock.runFor(60_000);
        const width = page.viewportSize()?.width ?? 0;
        const { gone, came, fewest, most } = await page.evaluate<Watch>('watch');
        // A swap's fish overlap: one leaving, one coming, maybe a second leaving past a wall; or the new one not in yet
        expect(fewest).toBeGreaterThanOrEqual(23);
        expect(most).toBeLessThanOrEqual(26);
        expect(gone.length).toBeGreaterThanOrEqual(2);
        expect(came).toBeGreaterThanOrEqual(2);
        // Each left its way, as last seen a frame before it went: past a wall, little of it within the screen's edge
        // (the tank's margin, 16 px, and a little more); or faded nearly out (a fade of 1.2 s, a frame before its end)
        for (const box of gone) expect(box.right < 30 || box.left > width - 30 || box.opacity < 0.45).toBe(true);
        // Past a wall at least once
        expect(gone.some((box) => box.opacity === 1)).toBe(true);
    });

    test('a fish on its way out past a wall is never held: a mouse over it holds nothing', async ({ page }) => {
        // One does within the minute, as the first test sees; the mouse goes there, the tank's clock held
        let spot: Awaited<ReturnType<typeof leaving>>;
        for (let looked = 0; !spot && looked < 60_000; looked += LOOK_STEP) {
            await page.clock.runFor(LOOK_STEP);
            spot = await leaving(page);
        }
        if (!spot) throw new Error('no fish swam out past a wall where the mouse reaches it alone: try another SEED');
        await page.mouse.move(spot.x, spot.y);
        // The mouse is over that fish, not the water: else nothing held would prove nothing
        expect(
            await page.evaluate(
                ({ x, y }) =>
                    document.elementFromPoint(x, y)?.closest('.fish') ===
                    (window as typeof window & { leaving?: Element }).leaving,
                spot
            )
        ).toBe(true);
        await page.clock.runFor(300);
        await expect(page.locator('.tank .fish-held')).toHaveCount(0);
        await expect(page.locator('.card')).toBeHidden();
    });
});
