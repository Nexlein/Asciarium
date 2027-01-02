// The life of the water itself (docs/adr/0086-the-water-is-alive.md), as the production build serves it: the plankton
// lights where the pointer stirs the water at night, a current passes and everything leans, the crab comes for the
// crumbs left on the sand, and too many of those cloud the water; held as the tank is, none in reduced motion, and the
// tank goes on without its script. The draws: src/tank/world/plankton.test.ts and world/sim/currents.test.ts.
import type { Page } from '@playwright/test';
import { en } from '../src/i18n/en.ts';
import { ordinary } from '../tests/fixtures.ts';
import { answer } from './answers.ts';
import { expect, test } from './fixtures.ts';
import { KEPT_OUT, LATER, QUIET, bootPaused, playUntil, swimsWithout } from './tank.ts';

// WebKit plays a paused clock hardly faster than the time it tells: a current's wait, and crumbs that fall, then go,
// take a while
test.describe.configure({ timeout: 150_000 });
test.use({ allowedErrors: [KEPT_OUT] });

/** Open water, over the sand and under the words, in the page's pixels. */
const openWater = (page: Page) =>
    page.locator('.tank').evaluate((tank) => {
        const { left, width, bottom } = tank.getBoundingClientRect();
        return { x: left + width * 0.7, y: Math.min(bottom, innerHeight) - 230 };
    });

/** Opens the tank in this theme and waits for the water's script. */
async function open(page: Page, theme: 'midnight' | 'daylight') {
    await answer(page, { fish: [] });
    await page.addInitScript((name) => localStorage.setItem('theme', name), theme);
    const script = page.waitForResponse(LATER.waterLife);
    await page.goto('/');
    await script;
    return openWater(page);
}

/** Draws the mouse through the water, this many pixels. */
async function stir(page: Page, { x, y }: { x: number; y: number }, far = 200) {
    await page.mouse.move(x - far, y);
    await page.mouse.move(x, y, { steps: 12 });
}

test.describe('the plankton', () => {
    test('lights along the pointer’s way at night, for a moment, for the eye alone', async ({ page, desktopOnly }) => {
        desktopOnly('a mouse');
        await page.addInitScript(() => localStorage.setItem('theme', 'midnight'));
        // The page's clock held: however slow the engine, the mouse is no while late from one move to the next
        await boot(page, 0);
        const sparks = page.locator('.tank .spark');
        await stir(page, await openWater(page));
        expect(await sparks.count()).toBeGreaterThan(4);
        expect(await sparks.first().evaluate((spark) => spark.closest('[aria-hidden="true"]') !== null)).toBe(true);
        await expect(sparks).toHaveCount(0);
    });

    test('follows a finger that drags, though the page scrolls with it', async ({ page, mobileOnly, browserName }) => {
        mobileOnly('a finger');
        test.skip(browserName !== 'chromium', 'only Chromium takes a finger that moves from a test');
        const { x, y } = await open(page, 'midnight');
        const sparks = page.locator('.tank .spark');
        const finger = await page.context().newCDPSession(page);
        const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: number) =>
            finger.send('Input.dispatchTouchEvent', {
                type,
                touchPoints: at === undefined ? [] : [{ x: x - at / 4, y: y - at }]
            });
        await expect(async () => {
            await touch('touchStart', 0);
            for (let far = 15; far <= 240; far += 15) await touch('touchMove', far);
            const lit = await sparks.count();
            await touch('touchEnd');
            expect(lit).toBeGreaterThan(4);
        }).toPass();
    });

    test('lights in the wake of a fish that darts off, and never behind the bar or the words', async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('theme', 'midnight'));
        await boot(page, 8);
        await playUntil(page, () => page.locator('.tank .fish').count(), 8, 20);
        await page.clock.runFor(8000);
        /** Where the sparks light and drift to now, and how far round each glows, in the page's pixels. */
        const lit = () =>
            page.evaluate(() =>
                [...document.querySelectorAll('.tank .spark')].flatMap((spark) => {
                    const { left, top } = spark.parentElement!.getBoundingClientRect();
                    const halo = parseFloat((spark as HTMLElement).style.getPropertyValue('--halo'));
                    return spark.getAnimations().flatMap(({ effect }) => {
                        const places = (effect as KeyframeEffect).getKeyframes().map(({ transform }) =>
                            String(transform)
                                .match(/-?[\d.]+/g)!
                                .map(Number)
                        );
                        const round = (halo * places[1]![2]!) / 2;
                        return places.map(([x, y]) => ({ x: left + x!, y: top + y!, round }));
                    });
                })
            );
        const bar = (await page.locator('.bar').boundingBox())!;
        const words = (await page.locator('.intro').boundingBox())!;
        const fish = page.locator(':is(.plane-mid, .plane-near) .fish');
        // A press near each in turn: some of its sparks further off than a press lights any
        let isInWake = false;
        for (let at = 0; at < (await fish.count()) && !isInWake; at++) {
            const box = (await fish.nth(at).boundingBox())!;
            const press = { x: box.x + box.width / 2, y: Math.max(box.y + 40, bar.y + bar.height + 4) };
            await page.mouse.click(press.x, press.y);
            for (let step = 0; step < 12; step++) {
                await page.clock.runFor(100);
                const sparks = await lit();
                isInWake ||= sparks.some(({ x, y }) => Math.hypot(x - press.x, y - press.y) > 90);
                for (const { x, y, round } of sparks) {
                    expect(y - round).toBeGreaterThan(bar.y + bar.height - 2);
                    const offX = Math.max(words.x - x, x - words.x - words.width, 0);
                    const offY = Math.max(words.y - y, y - words.y - words.height, 0);
                    expect(Math.hypot(offX, offY)).toBeGreaterThan(round - 2);
                }
            }
        }
        expect(isInWake).toBe(true);
    });

    test('bursts where a press lands, at night alone, and not while the tank is paused', async ({ page }) => {
        const { x, y } = await open(page, 'midnight');
        const sparks = page.locator('.tank .spark');
        const press = async () => {
            await page.mouse.click(x, y);
            return sparks.count();
        };
        await expect.poll(press).toBeGreaterThan(4);
        // At once: a spark is gone in a moment
        await page.getByRole('button', { name: en.themes.daylight }).click();
        expect(await press()).toBe(0);
        await page.getByRole('button', { name: en.themes.midnight }).click();
        expect(await press()).toBeGreaterThan(4);
        await page.getByRole('button', { name: en.controls.pause }).click();
        expect(await press()).toBe(0);
    });
});

/** A visit (bootPaused) whose first current comes soon, whose floor has a crab, on a wide screen and a phone. */
const VISIT = 7;

/** Opens the tank on this visit, with so many fish, and plays it until the water's script is there. */
async function boot(page: Page, fish: number) {
    await answer(page, { fish: ordinary(fish) });
    await bootPaused(page, VISIT);
    // No creature passes by, in the way of a press
    await page.route(LATER.passers, (route) => route.abort());
    let isThere = false;
    page.on('response', (response) => (isThere ||= response.url().includes('/assets/water-life-')));
    await page.goto('/');
    await playUntil(page, async () => isThere, true, 20);
}

/** How far across each of these key frames puts what it moves, or how far it leans it. */
const across = (keys: string[]) => keys.map((key) => Number(/-?[\d.]+/.exec(key)?.[0] ?? 0));
/** The ways these go, 1 right and -1 left, each once. */
const ways = (all: number[]) => [...new Set(all.map(Math.sign))];
/** The furthest of these from none, whichever way. */
const most = (all: number[]) => all.reduce((far, each) => (Math.abs(each) > Math.abs(far) ? each : far), 0);

/** What a current moves in the page: how many things lean over their own sway, those of the seabed among them, those
 * whose lean runs, and the ways they lean; how many specks of snow it pushes, and the ways too; the ways its weed
 * goes. */
async function swept(page: Page) {
    const motions = await page.evaluate(() =>
        document.getAnimations().flatMap(({ effect, playState }) => {
            if (!(effect instanceof KeyframeEffect)) return [];
            const keys = effect.getKeyframes();
            return {
                isLean: effect.composite === 'add',
                isOnSeabed: effect.target?.matches('.sb-rooted') ?? false,
                isCarried: effect.target?.matches('.carried') ?? false,
                isRunning: playState === 'running',
                transforms: keys.map((key) => String(key['transform'])),
                pushes: keys.flatMap(({ translate }) => (translate ? [String(translate)] : []))
            };
        })
    );
    const leans = motions.filter(({ isLean }) => isLean);
    const pushed = motions.filter(({ pushes }) => pushes.length > 0);
    return {
        leans: leans.length,
        onSeabed: leans.filter(({ isOnSeabed }) => isOnSeabed).length,
        running: leans.filter(({ isRunning }) => isRunning).length,
        pushed: pushed.length,
        // A plant is skewed about its foot: a negative angle sends its top to the right
        leansTo: ways(leans.map(({ transforms }) => -most(across(transforms)))),
        pushesTo: ways(pushed.map(({ pushes }) => most(across(pushes)))),
        carriesTo: ways(
            motions
                .filter(({ isCarried }) => isCarried)
                .map(({ transforms }) => across(transforms).at(-1)! - across(transforms)[0]!)
        )
    };
}

test.describe('a current', () => {
    test('comes after a while: plants lean, weed is carried along, and it goes', async ({ page }) => {
        await boot(page, 0);
        const carried = page.locator('.tank .carried');
        await expect(carried).toHaveCount(0);
        await playUntil(page, async () => (await carried.count()) > 0, true, 60);
        await expect.poll(async () => (await swept(page)).leans).toBeGreaterThan(0);
        // The seabed's plants too, all the way what it carries goes, and the snow with them
        const { onSeabed, pushed, leansTo, pushesTo, carriesTo } = await swept(page);
        expect(onSeabed).toBeGreaterThan(0);
        expect(pushed).toBeGreaterThan(0);
        expect(carriesTo).toHaveLength(1);
        expect({ leansTo, pushesTo }).toEqual({ leansTo: carriesTo, pushesTo: carriesTo });
        // None of it passes behind the bar's words
        const highest = await carried.evaluateAll((all) =>
            Math.min(
                ...all.flatMap((each) =>
                    each.getAnimations().flatMap((motion) =>
                        Array.from({ length: 40 }, (_, at) => {
                            const { delay = 0, duration } = motion.effect!.getTiming();
                            motion.pause();
                            motion.currentTime = delay + (Number(duration) * at) / 40;
                            return (
                                each.firstElementChild?.getBoundingClientRect().top ?? each.getBoundingClientRect().top
                            );
                        })
                    )
                )
            )
        );
        const bar = await page.locator('.bar').boundingBox();
        expect(highest).toBeGreaterThan(bar!.y + bar!.height - 16);
        // Looks only: no screen reader is told
        expect(await carried.first().evaluate((shred) => shred.closest('[aria-hidden="true"]') !== null)).toBe(true);
        // Never a wider page, for what it carries past the sides
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
        // Each goes at the end of its way: played to its end, as the page's clock does not move it
        await carried.evaluateAll((all) => {
            for (const animation of all.flatMap((each) => each.getAnimations())) animation.finish();
        });
        await expect(carried).toHaveCount(0);
    });

    test('blows on over the floor and the snow drawn anew as the tank changes size', async ({ page }) => {
        await boot(page, 0);
        await playUntil(page, async () => (await swept(page)).running > 0, true, 60, 0.5);
        const before = await swept(page);
        const { width, height } = page.viewportSize()!;
        const was = await page.locator('.sb-rooted').first().elementHandle();
        await page.setViewportSize({ width: height, height: width });
        await playUntil(page, () => was.evaluate((plant) => plant.isConnected), false, 2, 0.1);
        // Before another could come
        await playUntil(page, async () => (await swept(page)).onSeabed > 0, true, 1, 0.1);
        const { pushed, leansTo, pushesTo } = await swept(page);
        expect(pushed).toBeGreaterThan(0);
        expect({ leansTo, pushesTo }).toEqual({ leansTo: before.leansTo, pushesTo: before.pushesTo });
    });

    test('is held where it is by the pause, and gone as the visitor asks for less motion', async ({ page }) => {
        await boot(page, 0);
        const carried = page.locator('.tank .carried');
        await playUntil(page, async () => (await swept(page)).running > 0, true, 60, 0.5);
        await page.getByRole('button', { name: en.controls.pause }).click();
        expect((await swept(page)).running).toBe(0);
        const there = await carried.count();
        await page.waitForTimeout(QUIET);
        await expect(carried).toHaveCount(there);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await expect(carried).toHaveCount(0);
        expect((await swept(page)).leans).toBe(0);
    });
});

/** Drops so many pinches, 30 px apart, from this far across. */
async function feed(page: Page, pinches: number, from: number) {
    const { y } = await openWater(page);
    await page.getByRole('button', { name: en.tank.feed }).click();
    for (let k = 0; k < pinches; k++) await page.mouse.click(from + 30 * k, y);
}

/** Stops the crab on open sand, clear of this visit's rocks, where it waits: its middle, in the page's pixels. */
async function holdCrab(page: Page): Promise<number> {
    const crab = page.locator('.seabed-crab');
    // The first crossing starts somewhere on its way: the next, whole
    await crab.evaluate((element) => element.getAnimations()[0]!.finish());
    const delay = () => crab.evaluate((element) => element.getAnimations()[0]?.effect?.getTiming().delay);
    await expect.poll(delay).toBe(0);
    return crab.evaluate((element) => {
        const motions = element.getAnimations({ subtree: true });
        const middle = () => {
            const { left, width } = element.lastElementChild!.getBoundingClientRect();
            return left + width / 2;
        };
        for (const motion of motions) motion.pause();
        for (let at = 0; Math.abs(middle() - innerWidth * 0.3) > 20 && at < 120_000; at += 100)
            for (const motion of motions) motion.currentTime = at;
        return middle();
    });
}

test.describe('crumbs left on the sand', () => {
    test('are eaten by the crab where they land under it', async ({ page, desktopOnly }) => {
        desktopOnly('a mouse');
        await boot(page, 0);
        await feed(page, 2, (await holdCrab(page)) - 15);
        const crumbs = page.locator('.tank .crumb');
        await playUntil(page, async () => (await crumbs.count()) > 0, true, 2, 0.2);
        // How long each lies where it landed before it goes, in the page's milliseconds
        const seen = await page.evaluateHandle(() => {
            const all = [...document.querySelectorAll<HTMLElement>('.tank .crumb')].map((crumb) => {
                return { crumb, place: '', since: 0, lay: 0 };
            });
            const watch = () => {
                for (const each of all) {
                    const { transform: place } = each.crumb.style;
                    if (place !== each.place) Object.assign(each, { place, since: performance.now() });
                    if (each.crumb.isConnected) each.lay = performance.now() - each.since;
                }
                requestAnimationFrame(watch);
            };
            watch();
            return all;
        });
        // Left alone, each would lie there for seven seconds and a half at least; eaten, it goes in one at most
        const eaten = () =>
            seen.evaluate((all) => all.filter(({ crumb, lay }) => !crumb.isConnected && lay > 0 && lay < 1500).length);
        await playUntil(page, async () => (await eaten()) > 1, true, 60);
    });

    test('cloud the water once there are too many, and it clears', async ({ page, desktopOnly }) => {
        desktopOnly('a mouse');
        await boot(page, 0);
        // The crab keeps to the clock: where the engine is short of frames, it is quick next to the tank's world, and
        // would eat them all before the water clouds
        await holdCrab(page);
        const murk = page.locator('.tank .murk');
        await feed(page, 5, page.viewportSize()!.width * 0.5);
        await playUntil(page, async () => (await murk.count()) > 0, true, 60);
        await playUntil(page, async () => (await page.locator('.crumb').count()) + (await murk.count()), 0, 60);
    });
});

test.describe('in reduced motion', () => {
    test('the water is calm, its script not even fetched', async ({ page }) => {
        const asked: string[] = [];
        page.on('request', (request) => asked.push(request.url()));
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await answer(page, { fish: ordinary(3) });
        await bootPaused(page, VISIT);
        await page.goto('/');
        await expect(page.locator('.tank .fish')).toHaveCount(3);
        await page.clock.runFor(30_000);
        expect(asked.filter((url) => url.includes('/assets/water-life-'))).toEqual([]);
        await expect(page.locator('.carried, .spark, .murk')).toHaveCount(0);
    });
});

test.describe('without its script', () => {
    test('the water is calm, and the fish swim on', async ({ page }) => {
        await answer(page, { fish: ordinary(3) });
        // Past when this visit's first current comes with it
        await swimsWithout(page, LATER.waterLife, VISIT, 30);
        await expect(page.locator('.carried')).toHaveCount(0);
    });
});
