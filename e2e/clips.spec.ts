// The docs' clips and the downloads they show, for the eye, not a test (npm run media:clips, scripts/clips.ts): the
// tank swimming as a swap comes, each way a made fish goes into the water, the page arriving, a swap on a phone, a
// pinch eaten, a half-turn, a creature passing by, rain and snow at the surface, a current, the plankton under the
// mouse. Each one is the production build in Chromium, recorded by Playwright (`video`), the API answered
// (answers.ts), the day fixed and the page's random seeded, so a run draws much the same; motion on, as a visitor's.
// Each clip's moment is marked as it comes, in seconds of its recording; scripts/clips.ts cuts that much into a GIF in
// docs/media/. The downloads are saved as they are, beside the videos, for the script to size.
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Page } from '@playwright/test';
import { TOKEN_MIN_AGE_MS } from '../shared/api.ts';
import type { Fish } from '../shared/fish.ts';
import { en } from '../src/i18n/en.ts';
import { SWAP_WAIT } from '../src/tank/world/school/school.ts';
import { OWNERS, latest } from '../tests/fixtures.ts';
import type { Clip, STILLS } from '../scripts/clips.ts';
import { CLIPS } from '../scripts/clips.ts';
import { answer, answerMaking } from './answers.ts';
import { test } from './fixtures.ts';
import { untilDrawn, varied } from './picture.ts';
import { LATER, WAY, castSize, downloaded, openMaker, seedSequence, settled, simWait, useFixedDay } from './tank.ts';

/** The fish of every clip, of random parts and colours, more than a wide screen's cast, so swaps have some to bring
 * in; the newest named, for the downloads. */
const FISH = [...varied(36).slice(0, -1), OWNERS];
Object.assign(FISH[0]!, { name: 'Nemo' });

/** The visitor's fish, made in the maker's clips: the next number, its parts as chosen. */
const MADE: Fish = { ...latest(FISH.length + 1)[0]!, name: 'Bulle' };

/** The seed of the page's random in every clip; in the creature's, a visit on which an octopus comes soon after the
 * page, says a line, and leaves its ink when touched; in the weather's, a visit with rain and one with snow and ice,
 * drawn in the three styles; in the feeding's, one where several fish come to eat at once. A current comes soon in the
 * first. */
const SEED = 7;
const FEEDING_SEED = 36;
const OCTOPUS_SEED = 184707;
const WEATHER_SEEDS = { rain: 53, snow: 41 } as const;
/** Seconds a clip shows after its moment, unless it says otherwise: time for a fish to come in or turn round, short
 * enough for the GIF's weight. */
const LENGTH = 4;
/** Seconds a clip shows before its moment, the tank as it was; and after an end it waits for, the end seen. */
const LEAD = 0.5;
const TAIL = 0.5;
/** Seconds the recording runs past a clip's end: the video's last frames are written late. */
const MARGIN = 0.5;
/** Seconds a made fish is seen swimming in the tank once wholly in sight. */
const SEEN = 1.5;
/** The longest a swap may take to come: the longest gap between two (src/tank/world/school/school.ts), in the world's
 * time. */
const SWAP_TIMEOUT = simWait(SWAP_WAIT[1]);
/** A whole screen's GIF width, in pixels: about the width the README shows it at. A phone's, about as tall. */
const WHOLE = 640;
const PHONE_WHOLE = 320;
/** A made fish's GIF width: the docs show the three side by side, and the way in from a side runs longest. */
const MADE_WHOLE = 480;
/** The arrival's GIF width: the longest clip, its sky and sea changing in every frame, narrower to stay under the
 * script's weight limit (MAX_BYTES in scripts/clips.ts). The feeding's: it runs as long as the fish take to eat, its
 * crumbs and the fish under them moving in every frame. */
const ARRIVAL_WHOLE = 560;
const FEEDING_WHOLE = 480;

/** The page's random, held by `prepare`. */
type Held = typeof window & { hold: (value?: number) => void };

// Motion on, as a visitor's. Each project records its screen's size (playwright.config.ts)
test.use({ reducedMotion: 'no-preference', timezoneId: 'Europe/Paris' });

/** Seconds since the video's first frame, to a few hundredths: the clips' marks. The video starts with the first frame
 * the page shows, seconds late in a browser just launched: one is taken here, before the seconds run. */
async function stopwatch(page: Page): Promise<() => number> {
    await page.screenshot();
    const start = Date.now();
    return () => (Date.now() - start) / 1000;
}

/** Once the recording has run past the clip's end, writes what scripts/clips.ts cuts from this test's video into
 * docs/media/<name>.gif. Playwright moves the video into the test's own folder once the test has closed its page. */
async function keep(page: Page, seconds: () => number, clip: Omit<Clip, 'video'>): Promise<void> {
    await page.waitForTimeout(Math.max(clip.from + clip.length + MARGIN - seconds(), 0) * 1000);
    const video = test.info().outputPath('video.webm');
    writeFileSync(resolve(CLIPS, `${clip.name}.json`), JSON.stringify({ ...clip, video }));
}

/** Before the page loads: Midnight, the fixed day, its random drawn from `seed`, the API answering `FISH`, and making
 * `made` as sent. `hold(value)` in the page makes every draw give `value` until `hold()`. */
async function prepare(page: Page, made?: Fish, seed = SEED): Promise<void> {
    await useFixedDay(page);
    await seedSequence(page, seed);
    await page.addInitScript(() => {
        localStorage.setItem('theme', 'midnight');
        const seeded = Math.random;
        let held: number | undefined;
        Object.assign(window, { hold: (value?: number) => (held = value) });
        Math.random = () => held ?? seeded();
    });
    await answer(page, { fish: FISH });
    if (made) await answerMaking(page, { asSent: made });
}

/** The tank prepared, once every fish of the first cast swims, and as long as a clip shows before its moment: it would
 * start on the page still blank. */
async function open(page: Page, made?: Fish, seed = SEED): Promise<void> {
    await prepare(page, made, seed);
    await page.goto('/');
    await untilDrawn(page, await castSize(page));
    await page.waitForTimeout(LEAD * 1000);
}

/** A clip of the tank swimming as a swap comes: a fish in that was not in the tank once the cast was in. */
function swapClip(title: string, details: { tag?: string }, name: string, width: number): void {
    test(title, details, async ({ page }) => {
        test.setTimeout(SWAP_TIMEOUT.timeout + 30_000);
        const seconds = await stopwatch(page);
        await open(page);
        await page.evaluate(() => {
            const before = new Set(document.querySelectorAll('.tank .fish'));
            Object.assign(window, {
                swapped: () => [...document.querySelectorAll('.tank .fish')].some((f) => !before.has(f))
            });
        });
        await page.waitForFunction(
            () => (window as typeof window & { swapped: () => boolean }).swapped(),
            undefined,
            SWAP_TIMEOUT
        );
        const at = seconds();
        await keep(page, seconds, { name, from: at - LEAD, length: LEAD + LENGTH, width });
    });
}

swapClip('the tank swimming, a swap coming', {}, 'tank', WHOLE);
// The phone's project (playwright.config.ts)
swapClip('a swap on a phone', { tag: '@phone' }, 'swaps', PHONE_WHOLE);

for (const way of ['in', 'swim', 'dive'] as const)
    test(`a made fish going into the water: ${way}`, async ({ page }) => {
        // The maker's token wait, the way in from a side and the clip after it: about 20 s here
        test.setTimeout(60_000);
        const seconds = await stopwatch(page);
        await open(page, MADE);
        const { pane, name } = await openMaker(page);
        // The maker asks its form token as it opens; the fish goes once the token is old enough (`take` in
        // src/tank/client/client.ts): sent before, the clip would show the pane waiting
        const opened = Date.now();
        await name.fill(MADE.name);
        await settled(pane);
        await page.waitForTimeout(Math.max(TOKEN_MIN_AGE_MS - (Date.now() - opened), 0));
        // The way's draw held as tank-maker.spec.ts holds it, until the fish is in the water; the tank's own draws
        // from the seed again then
        await page.evaluate((value) => (window as Held).hold(value), WAY[way]);
        const at = seconds();
        await pane.getByRole('button', { name: en.maker.send }).click();
        await page.locator('.tank .fish-own').waitFor({ state: 'attached' });
        await page.evaluate(() => (window as Held).hold());
        // Until the fish is wholly in sight, placed (its transform drawn): in from a side, it cruises hidden a moment
        // first (LAUNCH.in in src/tank/world/ways/launch.ts), then comes in slowly: about 7 s here, 20 to spare
        await page.waitForFunction(
            () => {
                const fish = document.querySelector('.tank .fish-own')?.closest<HTMLElement>('.fish');
                const box = fish?.getBoundingClientRect();
                return !!box && fish?.style.transform !== '' && box.left >= 0 && box.right <= innerWidth;
            },
            undefined,
            { timeout: 20_000 }
        );
        const length = LEAD + Math.max(LENGTH, seconds() + SEEN - at);
        await keep(page, seconds, { name: `made-${way}`, from: at - LEAD, length, width: MADE_WHOLE });
    });

test.describe('as the page arrives', () => {
    test.use({ descent: true });

    test('the page arriving from above the water', async ({ page }) => {
        const seconds = await stopwatch(page);
        await prepare(page);
        await page.goto('/', { waitUntil: 'commit' });
        await page.locator('.descent-sky > *').first().waitFor({ state: 'attached' });
        const at = seconds();
        await page.locator('.tank.arrived').waitFor({ timeout: 15_000 });
        await keep(page, seconds, { name: 'arriving', from: at, length: seconds() + TAIL - at, width: ARRIVAL_WHOLE });
    });
});

test('a pinch eaten', async ({ page }) => {
    const seconds = await stopwatch(page);
    await open(page, undefined, FEEDING_SEED);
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
    // Off the water: a fish coming under the mouse would show its card
    await page.mouse.move(drop.x, 0);
    const box = (await (
        await page.waitForFunction(() => (window as typeof window & { eatenAt: () => unknown }).eatenAt(), undefined, {
            timeout: 20_000
        })
    ).jsonValue()) as DOMRect;
    const eaten = seconds();
    // From the press to the crumb eaten; the crop across between the drop and that crumb, down from the surface, where
    // the pinch falls in, whatever depth the crumb was eaten at
    const size = { width: 640, height: 360 };
    const middle = { x: (drop.x + box.x + box.width / 2) / 2, y: tank.y + size.height / 2 };
    await keep(page, seconds, {
        name: 'feeding',
        from: at - LEAD,
        length: eaten + TAIL - (at - LEAD),
        crop: around(page, middle, size),
        width: FEEDING_WHOLE
    });
});

test('a half-turn', async ({ page }) => {
    test.setTimeout(90_000);
    const seconds = await stopwatch(page);
    await open(page);
    // A near fish's, the biggest: one has turned within seconds in every run, a minute is room to spare
    const box = await (
        await page.waitForFunction(
            () => document.querySelector('.plane-near .fish-turning')?.getBoundingClientRect().toJSON(),
            undefined,
            { timeout: 60_000 }
        )
    ).jsonValue();
    const at = seconds();
    await keep(page, seconds, {
        name: 'half-turn',
        from: at - LEAD,
        length: LEAD + LENGTH,
        crop: around(page, { x: box.x + box.width / 2, y: box.y + box.height / 2 }, { width: 480, height: 270 })
    });
});

test('an octopus passing by, touched', async ({ page }) => {
    // Its wait, the longest before it speaks (visits.ts, talk.ts) and the clip after it
    test.setTimeout(90_000);
    const seconds = await stopwatch(page);
    await prepare(page, undefined, OCTOPUS_SEED);
    await page.goto('/');
    await page.locator('.passer-line').waitFor({ timeout: 60_000 });
    const said = seconds();
    // Its line read, then the press, the ink seen as it spreads
    const [reads, spreads] = [1.2, 2.5];
    await page.waitForTimeout(reads * 1000);
    const { x, y } = await page.locator('.passer').evaluate((passer) => {
        const { x: left, y: top } = passer.getBoundingClientRect();
        return { x: left, y: top };
    });
    await page.mouse.click(x, y);
    // One of several things it may do when touched: without it, this visit changed, and another seed is to be found
    await page.locator('.passer-ink').waitFor({ state: 'attached', timeout: 1000 });
    await keep(page, seconds, {
        name: 'passing',
        from: said - LEAD,
        length: LEAD + reads + spreads,
        crop: around(page, { x, y }, { width: 440, height: 330 })
    });
});

for (const [weather, seed] of Object.entries(WEATHER_SEEDS))
    test(`${weather} at the surface`, async ({ page }) => {
        const seconds = await stopwatch(page);
        await prepare(page, undefined, seed);
        await page.goto('/');
        await untilDrawn(page, await castSize(page));
        // Along the surface, between the words and the bar's controls
        await keep(page, seconds, {
            name: weather,
            from: seconds(),
            length: LENGTH,
            crop: around(page, { x: page.viewportSize()!.width / 2, y: 0 }, { width: 410, height: 110 })
        });
    });

/** A close look at the water's life: two side by side in the docs. */
const WATER = { width: 410, height: 232 };

test('a current passing', async ({ page }) => {
    // The longest wait for the first (CURRENT in src/tank/world/sim/currents.ts), and the clip after it
    test.setTimeout(90_000);
    const seconds = await stopwatch(page);
    await prepare(page);
    await page.goto('/');
    await page.locator('.tank .carried').first().waitFor({ state: 'attached', timeout: 70_000 });
    const screen = page.viewportSize()!;
    // On the seabed, where the plants lean, once its front is there
    await keep(page, seconds, {
        name: 'current',
        from: seconds() + 1.5,
        length: LENGTH + 1,
        crop: around(page, { x: screen.width * 0.83, y: screen.height }, WATER)
    });
});

test('the plankton under the mouse', async ({ page }) => {
    const seconds = await stopwatch(page);
    await prepare(page);
    // No fish: the mouse would hold each it meets, its card over the water
    await answer(page, { fish: [] });
    const script = page.waitForResponse(LATER.waterLife);
    await page.goto('/');
    await script;
    const screen = page.viewportSize()!;
    const middle = { x: screen.width * 0.72, y: screen.height * 0.6 };
    // Round and round in the open water, a press on the way
    const from = seconds();
    for (let angle = 0; seconds() < from + LENGTH; angle += 0.12) {
        await page.mouse.move(middle.x + 130 * Math.cos(angle), middle.y + 60 * Math.sin(2 * angle));
        await page.waitForTimeout(16);
    }
    await page.mouse.click(middle.x, middle.y);
    await keep(page, seconds, {
        name: 'plankton',
        from,
        length: LENGTH + 1,
        crop: around(page, middle, WATER)
    });
});

test('the newest fish taken away: its postcard in each theme, its sticker', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: en.tank.list }).click();
    const save = async (format: string, file: keyof typeof STILLS) => {
        await page.getByRole('button', { name: en.tank.download, exact: true }).click();
        const saved = await downloaded(page, () => page.getByRole('button', { name: format }).click());
        await saved.saveAs(resolve(CLIPS, file));
    };
    await save(en.tank.formats.picture, 'postcard.png');
    await save(en.tank.formats.sticker, 'sticker.png');
    await page.locator("[data-theme-id='daylight']").click();
    await save(en.tank.formats.picture, 'postcard-daylight.png');
});

/** Where a crop of `length` about `middle` starts, moved inside `room` where it would cross an edge. */
const inside = (middle: number, length: number, room: number) =>
    Math.round(Math.min(Math.max(middle - length / 2, 0), room - length));

/** A box of this size about `middle`, inside the screen: a close look's crop. */
function around(page: Page, middle: { x: number; y: number }, size: { width: number; height: number }): Clip['crop'] {
    const screen = page.viewportSize() ?? size;
    return { ...size, x: inside(middle.x, size.width, screen.width), y: inside(middle.y, size.height, screen.height) };
}
