// Fish coming and going during a visit (src/tank/world/school.ts, src/tank/world/exits.ts), as the production build
// serves it: now and then one leaves its way, past a wall or fading, and another comes in, about as many swimming.
import type { Page } from '@playwright/test';
import { latest } from '../tests/fixtures.ts';
import { answer } from './answers.ts';
import { expect, test } from './fixtures.ts';
import { bootPaused } from './tank.ts';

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

/** When, on the seed below, a fish swims out past a wall where the mouse can reach it alone (leaving), in the tank's
 * time: found once by looking at every frame, in the middle of the stretch it stays so (49.4 to 50 s). */
const OUT_PAST_A_WALL = 49_800;
/** How long before it the test looks first, to tell which way each fish heads. */
const LOOK_STEP = 200;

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
    test.beforeEach(async ({ page, desktopOnly }) => {
        desktopOnly('a cast of 24');
        // The swaps and their ways drawn from one seed, and the clock paused before the page loads: only the time run
        // below counts, so every run plays the same swaps, not all one way
        await bootPaused(page, 6);
        await answer(page, { fish: latest(60) });
        await page.goto('/');
        await expect(page.locator('.tank .fish')).toHaveCount(24);
    });

    test('now and then one leaves, out past a wall or faded, and another comes in, about as many swimming', async ({
        page
    }) => {
        // Up to three minutes of the tank's time with the fallback below, a minute each about 34 s on a slow engine in
        // CI: past test.slow()'s 90 s, so the old budget
        test.setTimeout(180_000);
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
        // fish may leave (src/tank/world/exits.ts). Another engine may lay a cell out a fraction wider, and from that
        // frame on deal the same draws to another tank: then up to two minutes more, until the same is seen
        await page.clock.runFor(60_000);
        const seen = () =>
            page.evaluate(() => {
                const { gone } = (window as typeof window & { watch: Watch }).watch;
                return gone.length >= 2 && gone.some((box) => box.opacity === 1);
            });
        for (let more = 0; more < 2 && !(await seen()); more++) await page.clock.runFor(60_000);
        const width = page.viewportSize()?.width ?? 0;
        const { gone, came, fewest, most } = await page.evaluate<Watch>('watch');
        // A swap's fish overlap: one leaving, one coming, a second leaving past a wall perhaps; or the new one not in yet
        expect(fewest).toBeGreaterThanOrEqual(23);
        expect(most).toBeLessThanOrEqual(26);
        expect(gone.length).toBeGreaterThanOrEqual(2);
        expect(came).toBeGreaterThanOrEqual(2);
        // Each left its way, as last seen a frame before it went: past a wall, little of it within the screen's edge (the
        // tank's margin, 16 px, and a little more); or faded nearly out (a fade of 1.2 s, a frame before its end)
        for (const box of gone) expect(box.right < 30 || box.left > width - 30 || box.opacity < 0.45).toBe(true);
        // Past a wall at least once
        expect(gone.some((box) => box.opacity === 1)).toBe(true);
    });

    test('a fish on its way out past a wall is never held: a mouse over it holds nothing', async ({ page }) => {
        // On this seed, a fish swims out past a wall at OUT_PAST_A_WALL, and the mouse goes there. On a tank dealt
        // otherwise (another engine, as above): looked for a step at a time, a minute more at most
        await page.clock.runFor(OUT_PAST_A_WALL - LOOK_STEP);
        await leaving(page);
        await page.clock.runFor(LOOK_STEP);
        let spot = await leaving(page);
        for (let step = 0; step < 300 && !spot; step++) {
            await page.clock.runFor(LOOK_STEP);
            spot = await leaving(page);
        }
        if (!spot) throw new Error('no fish swam out past a wall');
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
