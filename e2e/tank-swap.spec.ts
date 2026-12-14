// Fish coming and going during a visit (src/tank/school.ts, src/tank/exits.ts), as the production build serves it:
// now and then one leaves its way, past a wall or fading, and another comes in, about as many swimming.
import { latest } from '../tests/fixtures.ts';
import { answer } from './answers.ts';
import { expect, test } from './fixtures.ts';
import { useFixedDay } from './tank.ts';

test.describe('fish coming and going', () => {
    test.beforeEach(async ({ page, desktopOnly }) => {
        desktopOnly('a cast of 24');
        await useFixedDay(page);
        // A seeded random, so the swaps and their ways are the same each run, and not all one way
        await page.addInitScript(() => {
            let state = 7;
            Math.random = () => {
                state = (state + 0x6d_2b_79_f5) | 0;
                let t = Math.imul(state ^ (state >>> 15), 1 | state);
                t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
                return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
            };
        });
        await answer(page, { fish: latest(60) });
        await page.goto('/');
        await expect(page.locator('.tank .fish')).toHaveCount(24);
    });

    test('now and then one leaves, out past a wall or faded, and another comes in, about as many swimming', async ({
        page
    }) => {
        test.setTimeout(120_000);
        // Watched at every frame from now on: each fish as last seen, its box across and how far it had faded; those
        // gone, as last seen; how many came, and how many swam at the fewest and the most
        await page.evaluate(() => {
            const watch = {
                gone: [] as { left: number; right: number; opacity: number }[],
                came: 0,
                fewest: 99,
                most: 0
            };
            (window as unknown as { watch: typeof watch }).watch = watch;
            const last = new Map<Element, { left: number; right: number; opacity: number }>();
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
        // The page's clock stops, and only the time run here counts: two and a half minutes, five swaps or more
        await page.clock.pauseAt(new Date('2026-12-09T12:00:01+01:00'));
        await page.clock.runFor(150_000);
        const width = page.viewportSize()?.width ?? 0;
        const { gone, came, fewest, most } = await page.evaluate(
            () =>
                (
                    window as unknown as {
                        watch: {
                            gone: { left: number; right: number; opacity: number }[];
                            came: number;
                            fewest: number;
                            most: number;
                        };
                    }
                ).watch
        );
        // A swap's fish overlap: one leaving, one coming, a second leaving past a wall perhaps; or the new one not in yet
        expect(fewest).toBeGreaterThanOrEqual(23);
        expect(most).toBeLessThanOrEqual(26);
        expect(gone.length).toBeGreaterThanOrEqual(2);
        expect(came).toBeGreaterThanOrEqual(2);
        // Each left its way: out of sight past a wall, or faded nearly out, never all at once in plain sight
        for (const box of gone) expect(box.right < 30 || box.left > width - 30 || box.opacity < 0.45).toBe(true);
        // Past a wall at least once
        expect(gone.some((box) => box.opacity === 1)).toBe(true);
    });

    test('a fish on its way out past a wall is never held: a mouse over it holds nothing', async ({ page }) => {
        test.setTimeout(120_000);
        await page.clock.pauseAt(new Date('2026-12-09T12:00:01+01:00'));
        // The first fish seen swimming out past a wall, whole, half out of sight: the middle of what still shows. Past a
        // wall, its edge is nearer the screen's than any fish's in the tank; heading out, not in
        let spot: { x: number; y: number } | undefined;
        for (let step = 0; step < 800 && !spot; step++) {
            await page.clock.runFor(200);
            spot = await page.evaluate(() => {
                const w = window as unknown as { before?: Map<Element, number> };
                const before = w.before ?? new Map<Element, number>();
                const now = new Map<Element, number>();
                let found: { x: number; y: number } | undefined;
                for (const element of document.querySelectorAll('.tank .fish')) {
                    const box = element.getBoundingClientRect();
                    now.set(element, box.left);
                    const was = before.get(element);
                    if (was === undefined || Number(getComputedStyle(element).opacity) < 1) continue;
                    const y = box.top + box.height / 2;
                    if (box.left > innerWidth - 60 && box.left < innerWidth - 10 && box.left > was)
                        found = { x: (box.left + innerWidth) / 2, y };
                    if (box.right < 60 && box.right > 10 && box.left < was) found = { x: box.right / 2, y };
                }
                w.before = now;
                return found;
            });
        }
        if (!spot) throw new Error('no fish swam out past a wall');
        await page.mouse.move(spot.x, spot.y);
        await page.clock.runFor(300);
        await expect(page.locator('.tank .fish-held')).toHaveCount(0);
        await expect(page.locator('.card')).toBeHidden();
    });
});
