// The docs' clips and the download's postcard, for the eye, not a test (npm run media:clips, scripts/clips.ts): the tank
// swimming as a swap comes, each way a made fish goes into the water, the page arriving, a swap on a phone, a pinch
// eaten, a half-turn. Each one is the production build in Chromium, recorded by Playwright (`video`), the API answered
// (answers.ts), the day fixed and the page's random seeded, so a run draws much the same; motion on, as a visitor's.
// Each clip's moment is marked as it comes, in seconds of its recording; scripts/clips.ts cuts that much into a GIF in
// docs/media/. The postcard is the download itself, saved there as it comes.
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Page } from '@playwright/test';
import { TOKEN_MIN_AGE_MS } from '../shared/api.ts';
import type { Fish } from '../shared/fish.ts';
import { en } from '../src/i18n/en.ts';
import { latest } from '../tests/fixtures.ts';
import type { Clip } from '../scripts/clips.ts';
import { CLIPS, MEDIA } from '../scripts/clips.ts';
import { answer, answerMaking } from './answers.ts';
import { test } from './fixtures.ts';
import { untilDrawn, varied } from './picture.ts';
import { WAY, castSize, openMaker, seedSequence, useFixedDay } from './tank.ts';

/** The fish of every clip, of random parts and colours, more than a wide screen's cast, so swaps have some to bring
 * in; the newest named, for the postcard. */
const FISH = varied(36);
Object.assign(FISH[0] ?? {}, { name: 'Nemo' });

/** The visitor's fish, made in the maker's clips: the next number, its parts as chosen. */
const MADE: Fish = { ...latest(FISH.length + 1)[0]!, name: 'Bulle' };

/** How long a clip runs, in seconds, unless it says otherwise: time for a fish to come in or turn round, short enough
 * for the GIF's weight. */
const LENGTH = 4;
/** The longest a swap may take to come: SWAP_WAIT's longest (src/tank/world/school.ts), the world's seconds, and room
 * to spare. */
const SWAP_TIMEOUT = 60_000;
/** A whole screen's GIF width, in pixels: about the width the README shows it at. A phone's, about as tall. */
const WHOLE = 640;
const PHONE_WHOLE = 320;
/** The arrival's GIF width: the longest clip, its sky and sea changing in every frame, narrower to stay under the
 * script's weight limit (MAX_BYTES in scripts/clips.ts). */
const ARRIVAL_WHOLE = 560;

/** The page's random, held by `open`. */
type Held = typeof window & { hold: (value?: number) => void };

// Motion on, as a visitor's. Each project records its screen's size (playwright.config.ts). The video starts with the
// page, just before the test, so a test's seconds lag its video's by a few milliseconds
test.use({ reducedMotion: 'no-preference', timezoneId: 'Europe/Paris' });

/** Seconds since the test started: the clips' marks. */
function stopwatch(): () => number {
    const start = Date.now();
    return () => (Date.now() - start) / 1000;
}

/** Writes what scripts/clips.ts cuts from this test's video into docs/media/<name>.gif. Playwright moves the video
 * into the test's own folder once the test has closed its page. */
function keep(clip: Omit<Clip, 'video'>): void {
    mkdirSync(CLIPS, { recursive: true });
    const video = test.info().outputPath('video.webm');
    writeFileSync(resolve(CLIPS, `${clip.name}.json`), JSON.stringify({ ...clip, video }));
}

/** The tank in Midnight, on the fixed day, its random drawn from one seed, the API answering `FISH`, and making `made`
 * as sent; once every fish of the first cast swims. `hold(value)` in the page makes every draw give `value` until
 * `hold()`. */
async function open(page: Page, made?: Fish): Promise<void> {
    await useFixedDay(page);
    await seedSequence(page, 7);
    await page.addInitScript(() => {
        localStorage.setItem('theme', 'midnight');
        const seeded = Math.random;
        let held: number | undefined;
        Object.assign(window, { hold: (value?: number) => (held = value) });
        Math.random = () => held ?? seeded();
    });
    await answer(page, { fish: FISH });
    if (made) await answerMaking(page, { asSent: made });
    await page.goto('/');
    await untilDrawn(page, await castSize(page));
}

/** Waits until a fish comes in that was not in the tank when asked: a swap's. */
async function untilSwap(page: Page): Promise<void> {
    await page.evaluate(() => {
        const before = new Set(document.querySelectorAll('.tank .fish'));
        Object.assign(window, {
            swapped: () => [...document.querySelectorAll('.tank .fish')].some((f) => !before.has(f))
        });
    });
    await page.waitForFunction(() => (window as typeof window & { swapped: () => boolean }).swapped(), undefined, {
        timeout: SWAP_TIMEOUT
    });
}

test('the tank swimming, a swap coming', async ({ page }) => {
    test.setTimeout(SWAP_TIMEOUT + 30_000);
    const seconds = stopwatch();
    await open(page);
    await untilSwap(page);
    const at = seconds();
    await page.waitForTimeout(LENGTH * 1000);
    keep({ name: 'tank', from: at - 1.5, length: LENGTH + 0.5, width: WHOLE });
});

for (const way of ['in', 'swim', 'dive'] as const)
    test(`a made fish going into the water: ${way}`, async ({ page }) => {
        const seconds = stopwatch();
        await open(page, MADE);
        const { pane, name } = await openMaker(page);
        // The maker asks its form token as it opens; the fish goes once the token is old enough (`take` in
        // src/tank/client.ts): sent before, the clip would show the pane waiting
        const opened = Date.now();
        await name.fill(MADE.name);
        await pane.evaluate((shown) => Promise.all(shown.getAnimations().map((each) => each.finished)));
        await page.waitForTimeout(Math.max(TOKEN_MIN_AGE_MS - (Date.now() - opened), 0));
        // The way's draw held as tank-maker.spec.ts holds it, until the fish is in the water; the tank's own draws
        // from the seed again then
        await page.evaluate((value) => (window as Held).hold(value), WAY[way]);
        const at = seconds();
        await pane.getByRole('button', { name: en.maker.send }).click();
        await page.locator('.tank .fish-own').waitFor({ state: 'attached' });
        await page.evaluate(() => (window as Held).hold());
        await page.waitForTimeout(LENGTH * 1000);
        keep({ name: `made-${way}`, from: at - 0.5, length: LENGTH + 0.5, width: WHOLE });
    });

test.describe('as the page arrives', () => {
    test.use({ descent: true });

    test('the page arriving from above the water', async ({ page }) => {
        const seconds = stopwatch();
        await useFixedDay(page);
        await seedSequence(page, 7);
        await page.addInitScript(() => localStorage.setItem('theme', 'midnight'));
        await answer(page, { fish: FISH });
        await page.goto('/', { waitUntil: 'commit' });
        await page.locator('.descent-sky > *').first().waitFor({ state: 'attached' });
        const at = seconds();
        await page.locator('.tank.arrived').waitFor({ timeout: 15_000 });
        // The first cast swimming a moment
        await page.waitForTimeout(500);
        keep({ name: 'arriving', from: at, length: seconds() - at, width: ARRIVAL_WHOLE });
    });
});

// The phone's project (playwright.config.ts)
test('a swap on a phone', { tag: '@phone' }, async ({ page }) => {
    test.setTimeout(SWAP_TIMEOUT + 30_000);
    const seconds = stopwatch();
    await open(page);
    await untilSwap(page);
    const at = seconds();
    await page.waitForTimeout(LENGTH * 1000);
    keep({ name: 'swaps', from: at - 1, length: LENGTH + 0.5, width: PHONE_WHOLE });
});

test('a pinch eaten', async ({ page }) => {
    const seconds = stopwatch();
    await open(page);
    await page.getByRole('button', { name: en.tank.feed }).click();
    const tank = (await page.locator('.tank').boundingBox())!;
    // A press on the water to the right, clear of the words: the pinch falls in at the surface above it, a ring on the
    // water (`scatter` in src/tank/world/sim/meals.ts), and sinks
    const drop = { x: Math.round(tank.x + tank.width * 0.7), y: Math.round(tank.y + tank.height * 0.5) };
    // Each crumb's box at every frame, and the first gone: eaten, before any could fade on the sand
    await page.evaluate(() => {
        const last = new Map<Element, DOMRect>();
        let gone: DOMRect | undefined;
        const look = () => {
            const now = new Set(document.querySelectorAll('.tank .crumb'));
            for (const [crumb, box] of last) if (!now.has(crumb)) gone ??= box;
            for (const crumb of now) last.set(crumb, crumb.getBoundingClientRect());
            if (!gone) requestAnimationFrame(look);
        };
        Object.assign(window, { eatenAt: () => gone?.toJSON() as unknown });
        requestAnimationFrame(look);
    });
    const at = seconds();
    await page.mouse.click(drop.x, drop.y);
    const box = (await (
        await page.waitForFunction(() => (window as typeof window & { eatenAt: () => unknown }).eatenAt(), undefined, {
            timeout: 20_000
        })
    ).jsonValue()) as DOMRect;
    const eaten = seconds();
    await page.waitForTimeout(1000);
    // From the press to the crumb eaten; the crop from the surface, where the pinch falls in, down to that crumb
    const from = at - 0.3;
    const middle = { x: (drop.x + box.x + box.width / 2) / 2, y: (tank.y + box.y + box.height / 2) / 2 };
    keep({
        name: 'feeding',
        from,
        length: eaten + 0.8 - from,
        crop: around(page, middle, { width: 640, height: 360 })
    });
});

test('a half-turn', async ({ page }) => {
    test.setTimeout(90_000);
    const seconds = stopwatch();
    await open(page);
    // A near fish's, the biggest
    const box = await (
        await page.waitForFunction(
            () => document.querySelector('.plane-near .fish-turning')?.getBoundingClientRect().toJSON(),
            undefined,
            {
                timeout: 60_000
            }
        )
    ).jsonValue();
    const at = seconds();
    await page.waitForTimeout(3000);
    keep({
        name: 'half-turn',
        from: at - 0.6,
        length: 3.5,
        crop: around(page, { x: box.x + box.width / 2, y: box.y + box.height / 2 }, { width: 480, height: 270 })
    });
});

test("the newest fish's postcard", async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: en.tank.list }).click();
    const [saved] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', { name: en.tank.download, exact: true }).click()
    ]);
    await saved.saveAs(resolve(MEDIA, 'postcard.png'));
});

/** Where a crop of `length` about `middle` starts, moved inside `room` where it would cross an edge. */
const inside = (middle: number, length: number, room: number) =>
    Math.round(Math.min(Math.max(middle - length / 2, 0), room - length));

/** A box of this size about `middle`, inside the screen: a close look's crop. */
function around(page: Page, middle: { x: number; y: number }, size: { width: number; height: number }): Clip['crop'] {
    const screen = page.viewportSize() ?? size;
    return { ...size, x: inside(middle.x, size.width, screen.width), y: inside(middle.y, size.height, screen.height) };
}
