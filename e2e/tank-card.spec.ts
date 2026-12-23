// A fish's card (src/tank/card/card.ts), as the production build serves it: a fish looked at stops and shows its card,
// for a mouse, the keyboard and a finger.
import type { Page } from '@playwright/test';
import { en } from '../src/i18n/en.ts';
import { fr } from '../src/i18n/fr.ts';
import { RELAYOUT_WAIT } from '../src/tank/loop.ts';
import { LEAVE_WAIT, TAP_SLOP } from '../src/tank/pointer.ts';
import { ordinary } from '../tests/fixtures.ts';
import { answer, meOf } from './answers.ts';
import { expect, statusOf, test } from './fixtures.ts';
import {
    QUIET,
    addRules,
    bootPaused,
    cardCoversList,
    composedEscape,
    reach,
    seedRandom,
    transform,
    useFixedDay
} from './tank.ts';

/** The seed that boots the visitor's one fish where its card shows beside its name. */
const NAME_BESIDE_CARD = 1;

/** The middle of the water on the way from `from` to `to`: the stretch with neither a fish nor the card under it. */
async function waterBetween(
    page: Page,
    from: { x: number; y: number },
    to: { x: number; y: number }
): Promise<{ x: number; y: number }> {
    const point = await page.evaluate(
        ([a, b]) => {
            const water = Array.from({ length: 99 }, (_, i) => (i + 1) / 100).filter((at) => {
                const under = document.elementFromPoint(a.x + (b.x - a.x) * at, a.y + (b.y - a.y) * at);
                return !under?.closest('.fish, .card');
            });
            const first = water.at(0);
            const last = water.at(-1);
            if (first === undefined || last === undefined) return undefined;
            const at = (first + last) / 2;
            return { x: a.x + (b.x - a.x) * at, y: a.y + (b.y - a.y) * at };
        },
        [from, to] as const
    );
    if (!point) throw new Error('no water between the fish and its card');
    return point;
}

test.describe("a fish's card", () => {
    // The day the card counts to, in one time zone: its date and days in the tank are the visitor's own. Only Date is
    // fixed: the frames go on
    test.use({ timezoneId: 'Europe/Paris' });
    test.beforeEach(async ({ page }) => {
        await useFixedDay(page);
        // One seed for the tank (src/tank/tank.ts): its one fish swims below the words on every screen these tests use.
        // Drawn at random, a slow fish behind the words could stay out of reach longer than a test waits
        await seedRandom(page);
    });

    test('a mouse over a fish holds it and shows its card; off it, the fish swims on and the card goes', async ({
        page,
        desktopOnly
    }) => {
        desktopOnly('a mouse');
        const only = ordinary(1);
        await answer(page, { fish: only }, only[0]);
        await page.goto('/');
        const fish = page.locator('.tank .fish');
        const card = page.locator('.card');
        await expect(fish).toHaveCount(1);
        const { x, y } = await reach(fish);
        await page.mouse.move(x, y);
        await expect(card).toBeVisible();
        await expect(card).toHaveAttribute('aria-hidden', 'true');
        await expect(card.locator('.card-name')).toHaveText('Fish 1');
        await expect(card.locator('.card-number')).toHaveText('#1');
        await expect(card.locator('.card-meta > span')).toHaveText(['2026-12-06', '3 d']);
        await expect(card.locator('.mark')).toHaveText([en.tank.yours, en.tank.newest]);
        // Clear of the words, the list closed
        expect(await cardCoversList(page)).toBe(false);
        await expect(fish).toHaveClass(/fish-held/);
        // It brakes to a stop, then floats a few pixels up and down: still under the mouse, its card shown. The page's
        // clock stops first, so the frames run only for the time run here (past BRAKE_TIME in
        // src/tank/world/sim/swim.ts), however few a slow engine draws
        const at = async () =>
            (/translate\(([-\d.]+)px, ([-\d.]+)px/.exec(await transform(fish)) ?? []).slice(1).map(Number);
        await page.clock.pauseAt(new Date('2026-12-09T12:00:01+01:00'));
        const caught = await at();
        await page.clock.runFor(600);
        const [stopped] = await at();
        await page.clock.runFor(1500);
        const [across, down] = await at();
        await page.clock.resume();
        expect(across).toBe(stopped);
        expect(stopped).toBeGreaterThan(0);
        expect(Math.abs((down ?? 0) - (caught[1] ?? 0))).toBeLessThanOrEqual(6);
        await expect(fish).toHaveClass(/fish-held/);
        await expect(card).toBeVisible();
        const held = await transform(fish);
        await page.mouse.move(x < 640 ? x + 400 : x - 400, y);
        await expect(card).toBeHidden();
        await expect(fish).not.toHaveClass(/fish-held/);
        await expect.poll(() => transform(fish)).not.toBe(held);
    });

    test("the card keeps clear of the name under the visitor's fish, measured again as the tank is laid out", async ({
        page,
        desktopOnly
    }) => {
        desktopOnly('a mouse');
        // Booted the same on every run, its own seed over the one above, and the fish looked at in the same place: the
        // card beside the name, where the name grows. The clock stays paused: the tank is laid out again only when the
        // test runs it, not when a font event or a resize comes in on a slow engine as the name grows
        await bootPaused(page, NAME_BESIDE_CARD);
        const only = ordinary(1);
        await answer(page, { fish: only }, only[0]);
        await page.goto('/');
        const fish = page.locator('.tank .fish');
        const name = page.locator('.fish-own');
        const card = page.locator('.card');
        await expect(name).toHaveText('Fish 1');
        await page.clock.runFor(2000);
        const { x, y } = await reach(fish);
        await page.mouse.move(x, y);
        await expect(card).toBeVisible();
        const covers = async () => {
            const [a, b] = [await card.boundingBox(), await name.boundingBox()];
            if (!a || !b) return undefined;
            return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
        };
        expect(await covers()).toBe(false);
        // The name grows past the card, as a wider font come in would make it: the card stays until the tank is laid
        // out again, as it is once a font comes in and the tank stops changing (src/tank/loop.ts)
        await page.evaluate(addRules, '.fish-own { letter-spacing: 4em }');
        // Frames run, the tank not laid out yet: the card goes on placing itself by the name as last measured
        await page.clock.runFor(RELAYOUT_WAIT / 2);
        expect(await covers()).toBe(true);
        await page.evaluate(() => document.fonts.dispatchEvent(new Event('loadingdone')));
        await page.clock.runFor(RELAYOUT_WAIT);
        await expect.poll(covers).toBe(false);
    });

    test.describe('its own fish known late', () => {
        test.use({ allowedErrors: [statusOf(503)] });

        test("the card of a fish goes when that fish turns out to be the visitor's own", async ({
            page,
            desktopOnly
        }) => {
            desktopOnly('a mouse');
            const only = ordinary(1);
            let known = false;
            await answer(page, { fish: only });
            // /api/me fails (503) as the tank loads, then names this fish: the tank asks again once the network is back
            await page.route('**/api/me', (route) =>
                route.fulfill(
                    known ? { json: meOf('swimming', only[0]!) } : { status: 503, json: { error: 'unavailable' } }
                )
            );
            await page.goto('/');
            const fish = page.locator('.tank .fish');
            const card = page.locator('.card');
            await expect(fish).toHaveCount(1);
            const { x, y } = await reach(fish);
            await page.mouse.move(x, y);
            await expect(card).toBeVisible();
            // The page's clock stops: the card goes with the join, not later, as the mouse finds another fish under it
            await page.clock.pauseAt(new Date('2026-12-09T12:00:01+01:00'));
            known = true;
            await page.evaluate(() => window.dispatchEvent(new Event('online')));
            await expect(page.locator('.fish-own')).toHaveText('Fish 1');
            await expect(card).toBeHidden();
        });
    });

    test('the card waits for a mouse crossing to it and stays under it; Escape puts it away, the mouse left there', async ({
        page,
        desktopOnly
    }) => {
        desktopOnly('a mouse');
        await answer(page, { fish: ordinary(1) });
        await page.goto('/');
        const fish = page.locator('.tank .fish');
        const card = page.locator('.card');
        await expect(fish).toHaveCount(1);
        const { x, y } = await reach(fish);
        await page.mouse.move(x, y);
        await expect(card).toBeVisible();
        // Across the water to the card, then resting on it (WCAG 1.4.13: hoverable). The page's clock stops first, so
        // nothing drifts, and only the time run here counts, however slowly a busy machine moves the mouse
        await page.clock.pauseAt(new Date('2026-12-09T12:00:01+01:00'));
        const box = await card.boundingBox();
        if (!box) throw new Error('no card');
        const onCard = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        const water = await waterBetween(page, { x, y }, onCard);
        await page.mouse.move(water.x, water.y);
        await page.clock.runFor(LEAVE_WAIT - 100);
        await page.mouse.move(onCard.x, onCard.y);
        await page.clock.runFor(LEAVE_WAIT * 2);
        await expect(card).toBeVisible();
        await expect(fish).toHaveClass(/fish-held/);
        await page.clock.resume();
        // A key that ends a composition (in the maker's name) is the field's: the card stays
        await composedEscape(page);
        await expect(fish).toHaveClass(/fish-held/);
        // Dismissible: Escape, the mouse where it was
        await page.keyboard.press('Escape');
        await expect(card).toBeHidden();
        await expect(fish).not.toHaveClass(/fish-held/);
        await page.mouse.move(box.x + box.width / 2 + 2, box.y + box.height / 2);
        await page.waitForTimeout(QUIET);
        await expect(card).toBeHidden();
        // Once the mouse has left it, the fish shows its card again
        const again = await reach(fish);
        await page.mouse.move(again.x, again.y);
        await expect(card).toBeVisible();
    });

    test('off its fish, the card goes a moment later however much the mouse moves on', async ({
        page,
        desktopOnly
    }) => {
        desktopOnly('a mouse');
        await answer(page, { fish: ordinary(1) });
        await page.goto('/');
        const fish = page.locator('.tank .fish');
        const card = page.locator('.card');
        await expect(fish).toHaveCount(1);
        const { x, y } = await reach(fish);
        await page.mouse.move(x, y);
        await expect(card).toBeVisible();
        // Back and forth over the words, a new part under the mouse every third of LEAVE_WAIT, which counts from
        // leaving the fish. The page's clock stops first, so only the time run here counts, however slowly a busy
        // machine moves the mouse
        await page.clock.pauseAt(new Date('2026-12-09T12:00:01+01:00'));
        const parts = [
            await page.locator('.intro-art, .intro-title').filter({ visible: true }).first().boundingBox(),
            await page.locator('.intro-text').boundingBox()
        ];
        const visible: boolean[] = [];
        for (let i = 0; i < 10; i++) {
            const part = parts[i % 2];
            if (!part) throw new Error('no words');
            await page.mouse.move(part.x + 8, part.y + part.height / 2);
            await page.clock.runFor(LEAVE_WAIT / 3);
            visible.push(await card.isVisible());
        }
        await page.clock.resume();
        expect(visible.slice(-4)).toEqual([false, false, false, false]);
        await expect(fish).not.toHaveClass(/fish-held/);
    });

    test("only the newest and the visitor's own fish are marked; in French, the card is French", async ({
        page,
        desktopOnly
    }) => {
        desktopOnly('a mouse');
        const two = ordinary(2);
        await answer(page, { fish: two }, two[1]);
        await page.goto('/fr/');
        const card = page.locator('.card');
        // Each fish through its row in the list, which a mouse always reaches: a fish may swim behind the words
        await page.getByRole('button', { name: fr.tank.list }).click();
        const marks: Record<string, string[]> = {};
        for (const row of await page.getByRole('option').all()) {
            await row.hover();
            const name = (await row.locator('.fish-row-name').textContent()) ?? '';
            await expect(card.locator('.card-name')).toHaveText(name);
            await expect(card).toBeVisible();
            await expect(card.locator('.card-number')).toHaveText(name.replace('Fish ', 'n°\u00a0'));
            await expect(card.locator('.card-meta > span')).toHaveText(['2026-12-06', '3 j']);
            marks[name] = await card.locator('.mark').allTextContents();
        }
        expect(marks).toEqual({ 'Fish 2': [fr.tank.newest], 'Fish 1': [fr.tank.yours] });
    });

    test('a finger holds a fish with a tap, and lets go with another, on it or on the water', async ({
        page,
        mobileOnly
    }) => {
        mobileOnly('a touch screen');
        await answer(page, { fish: ordinary(1) });
        await page.goto('/');
        const fish = page.locator('.tank .fish');
        const card = page.locator('.card');
        await expect(fish).toHaveCount(1);
        await page.evaluate(() => {
            const counted = window as typeof window & { clicks: number };
            counted.clicks = 0;
            window.addEventListener('click', () => (counted.clicks += 1), true);
        });
        const { x, y } = await reach(fish);
        await page.touchscreen.tap(x, y);
        await expect(card).toBeVisible();
        await expect(card.locator('.mark')).toHaveText([en.tank.newest]);
        // The tap ends with the fish: no click follows, which a touch screen may move onto a button near the finger
        await page.waitForTimeout(QUIET);
        expect(await page.evaluate<number>('clicks')).toBe(0);
        await expect(card).toBeVisible();
        const held = await reach(fish);
        await page.touchscreen.tap(held.x, held.y);
        await expect(card).toBeHidden();
        // A fish is a thin line to a finger: a tap just under it takes it too
        const below = await fish
            .locator('span')
            .first()
            .evaluate((line) => line.getBoundingClientRect().bottom);
        await page.touchscreen.tap(held.x, below + 16);
        await expect(card).toBeVisible();
        // A tap on the card keeps it: it takes its own presses
        const pane = await card.boundingBox();
        if (!pane) throw new Error('no card');
        await page.touchscreen.tap(pane.x + pane.width / 2, pane.y + pane.height / 2);
        await page.waitForTimeout(QUIET);
        await expect(card).toBeVisible();
        await expect(fish).toHaveClass(/fish-held/);
        // The water, well away from the fish: open water, not the words, the card or a fish, however high it swims
        const water = await page.evaluate((fishY) => {
            for (let down = innerHeight - 40; down > 0; down -= 20)
                for (let across = 20; across < innerWidth; across += 40) {
                    const hit = document.elementFromPoint(across, down);
                    if (Math.abs(down - fishY) > 150 && hit?.closest('.tank') && !hit.closest('.intro, .card, .fish'))
                        return { x: across, y: down };
                }
            return undefined;
        }, held.y);
        if (!water) throw new Error('no open water');
        // Nor does the mouse a touch screen's browser moves by itself put it away, off the card once the page scrolls
        await page.mouse.move(pane.x + pane.width / 2, pane.y + pane.height / 2);
        await page.mouse.move(water.x, water.y);
        await page.waitForTimeout(QUIET);
        await expect(card).toBeVisible();
        await page.touchscreen.tap(water.x, water.y);
        await expect(card).toBeHidden();
        await expect(fish).not.toHaveClass(/fish-held/);
    });

    test('a finger that swipes from a fish holds none: the page scrolls, or it lifts away; a tap that shakes holds it', async ({
        page,
        mobileOnly
    }) => {
        mobileOnly('a touch screen');
        await answer(page, { fish: ordinary(1) });
        await page.goto('/');
        const fish = page.locator('.tank .fish');
        await expect(fish).toHaveCount(1);
        // As a browser sends them, one finger: a swipe the page scrolls with ends in pointercancel; one it does not, in
        // a lift past TAP_SLOP from where the finger went down. Each press starts where the fish is then: it swims on
        const press = async (end: 'pointercancel' | 'pointerup', moved: number) =>
            fish.evaluate(
                (element, { x, y, last, by }) => {
                    const send = (type: string, dx: number) =>
                        element.dispatchEvent(
                            new PointerEvent(type, {
                                bubbles: true,
                                isPrimary: true,
                                pointerId: 1,
                                pointerType: 'touch',
                                clientX: x + dx,
                                clientY: y
                            })
                        );
                    send('pointerdown', 0);
                    send(last, by);
                },
                { ...(await reach(fish)), last: end, by: moved }
            );
        for (const [end, moved] of [
            ['pointercancel', 0],
            ['pointerup', TAP_SLOP + 1]
        ] as const) {
            await press(end, moved);
            await page.waitForTimeout(QUIET);
            await expect(page.locator('.card'), end).toBeHidden();
            await expect(fish, end).not.toHaveClass(/fish-held/);
        }
        // The same finger lifting within TAP_SLOP taps: the events above were read, and refused
        await press('pointerup', TAP_SLOP);
        await expect(page.locator('.card')).toBeVisible();
        await expect(fish).toHaveClass(/fish-held/);
    });
});
