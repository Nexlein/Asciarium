// What the tank's browser tests share (the tank-*.spec.ts files, and the clips of clips.spec.ts): how many fish the
// device shows, reading the page's animations, the light's canvas and a fish's transform, where a pointer reaches a
// fish and waiting till it can, waits in the tank's own time and playing it, a quiet time for what must not happen,
// counting animation frames and waiting for the next ones, a tank booted the same on every run, whether a card covers
// the words, text spaced out, a page loaded under the visitor's pause, an Escape that ends a composition, a pane slid
// in, opening the maker and sending a fish, the draw that sends a made fish one way, and the one that dresses the
// owner's in each style. Each of those tests answers the API itself where it draws fish (answers.ts), as the preview's
// store is shared by every test, and fails on a console error or a CSP violation (fixtures.ts).
import type { Download, Locator, Page } from '@playwright/test';
import type { Dictionary } from '../src/i18n/en.ts';
import { en } from '../src/i18n/en.ts';
import { HANDHELD } from '../src/tank/world/screen-kind.ts';
import { CAST_SIZE } from '../src/tank/world/school/school.ts';
import { LAUNCH } from '../src/tank/world/ways/launch.ts';
import { PAUSE_KEY } from '../src/ui/motion.ts';
import { expect } from './fixtures.ts';

/** How many fish this device shows: a phone's either way up (device() in src/tank/screen/screen.ts). */
export async function castSize(page: Page): Promise<number> {
    const phone = await page.evaluate((query) => matchMedia(query).matches, HANDHELD);
    return CAST_SIZE[phone ? 'phone' : 'wide'];
}

/** The middle of a fish when a pointer reaches it there, with neither the words nor another fish over it; undefined
 * otherwise. For a fish's `evaluate`. */
export function reachedMiddle(fish: Element): { x: number; y: number } | undefined {
    const box = fish.getBoundingClientRect();
    const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    return document.elementFromPoint(middle.x, middle.y)?.closest('.fish') === fish ? middle : undefined;
}

/** How many times slower than the clock the tank's world may run in CI: it moves on by the time between frames, at
 * most MAX_GAP a frame (`advance`, src/tank/world/sim/world.ts), and WebKit there, short of frames, runs it at half
 * speed or less. A wait written in the clock's seconds for what the world counts in its own fails there. */
const SLOWEST_WORLD = 3;

/** An expect `timeout` for what the tank's world takes this many of its own seconds to do (a fish coming in, a
 * launch, a bubble): expect's usual five seconds, and those seconds at the slowest engine's speed on top. */
export const simWait = (seconds: number) => ({ timeout: Math.ceil(5000 + seconds * SLOWEST_WORLD * 1000) });

/** How long to wait for a fish just made to be in, the maker's pane gone, whichever way it goes, drawn at random: the
 * slowest way's time, swum off from the preview and coasting out (src/tank/world/ways/launch.ts). */
export const LET_GO = simWait(LAUNCH.swim.took[1] + LAUNCH.coast);

/** Plays the paused clock (bootPaused) until this reads `value`, `step` seconds at a time: for what the tank's world
 * does within `seconds` of its own. */
export const playUntil = <T>(page: Page, read: () => Promise<T>, value: T, seconds: number, step = 1) =>
    expect
        .poll(async () => (await page.clock.runFor(step * 1000), read()), { ...simWait(seconds), intervals: [0] })
        .toBe(value);

/** How long a test watches for what must not happen (a frame, a crumb, a card, a click): a frame already asked for, a
 * timer due at once and an event on its way all come within it. Such a wait can miss a bug, never fail falsely. */
export const QUIET = 500;

/** Waits for two of the page's frames: a frame asked for before this call has run by then. The page's clock must run
 * (not paused). */
export const nextFrames = (page: Page) =>
    page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));

/** The middle of the first of these fish the pointer can reach there: a fish swimming behind the words cannot be
 * looked at. A still one (reduced motion, the pause) may never come out: reach it through its row in the list, or
 * give several. */
export async function reach(fish: Locator): Promise<{ x: number; y: number }> {
    let point: { x: number; y: number } | undefined;
    await expect
        .poll(
            async () => {
                for (const one of await fish.all()) {
                    point = await one.evaluate(reachedMiddle);
                    if (point) return true;
                }
                return false;
            },
            // Out from behind the words, or the next of several
            simWait(4)
        )
        .toBe(true);
    return point ?? { x: 0, y: 0 };
}

/** Where an element is drawn now: its transform. */
export const transform = (locator: Locator) => locator.evaluate((element) => (element as HTMLElement).style.transform);

/** Whether the card, while it shows, covers the words, or the list of fish or the hint under them. */
export const cardCoversList = (page: Page) =>
    page.evaluate(() => {
        const card = document.querySelector('.card');
        if (!card?.checkVisibility({ visibilityProperty: true })) return false;
        const { left, right, top, bottom } = card.getBoundingClientRect();
        return [
            ...document.querySelectorAll('.intro-fish, .fish-list, .hint, .intro-art, .intro-title, .intro-text')
        ].some((part) => {
            const box = part.getBoundingClientRect();
            return box.width > 0 && left < box.right && box.left < right && top < box.bottom && box.top < bottom;
        });
    });

/** The decor's Web Animations, by state. */
export const animations = (page: Page) =>
    page.evaluate(() => {
        const all = document.getAnimations();
        return {
            all: all.length,
            running: all.filter((animation) => animation.playState === 'running').length,
            paused: all.filter((animation) => animation.playState === 'paused').length
        };
    });

/** The light's canvas: how many pixels it lit, and the colour of the most opaque one. */
export const light = (page: Page) =>
    page.evaluate(() => {
        const canvas = document.querySelector<HTMLCanvasElement>('.tank-light')!;
        const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
        let lit = 0;
        let top = 3;
        for (let i = 3; i < data.length; i += 4) {
            const alpha = data[i] ?? 0;
            if (alpha === 0) continue;
            lit++;
            if (alpha > (data[top] ?? 0)) top = i;
        }
        return { lit, colour: [...data.subarray(top - 3, top)] };
    });

/** Counts the animation frames the page asks for, from its first script on (nextFrames' two among them). */
export async function countFrames(page: Page): Promise<() => Promise<number>> {
    await page.addInitScript(() => {
        let count = 0;
        const raf = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = (callback) => (count++, raf(callback));
        Object.defineProperty(window, 'frameCount', { get: () => count });
    });
    return () => page.evaluate<number>('frameCount');
}

/** The day the tests count to, as noon in Paris (pair it with `timezoneId: 'Europe/Paris'`): the page's dates and its
 * days in the tank are then the same on every machine. Its 50 ms start the arrival half way up its range (--high,
 * vite-plugins/head.ts). */
const DAY = new Date('2026-12-09T12:00:00.050+01:00');

/** The fixed day (DAY). Only Date is fixed: the frames go on. */
export const useFixedDay = (page: Page) => page.clock.setFixedTime(DAY);

/** The visitor's pause on as the page loads: every fish waits where it starts, and nothing plays. An init script: call
 * it before `goto`. */
export const pauseFirst = (page: Page) => page.addInitScript((key) => localStorage.setItem(key, '1'), PAUSE_KEY);

/** One seed for the tank (src/tank/tank.ts, the maker): every draw at random gives `value`, so a fish drawn once swims
 * where the test expects it, not behind the words. An init script: call it before `goto`. */
export const seedRandom = (page: Page, value = 0.5) =>
    page.addInitScript((fixed) => {
        Math.random = () => fixed;
    }, value);

/** A seeded random for the tank: its draws differ, as on a visit, and are the same on every run (mulberry32, as
 * `seeded` in src/tank/world/chance.ts). With `low`, that share of them come under a twentieth, so that what is rare
 * comes often. An init script: call it before `goto`. */
export const seedSequence = (page: Page, seed: number, low = 0) =>
    page.addInitScript(
        ([start, share]) => {
            let state = start;
            Math.random = () => {
                state = (state + 0x6d_2b_79_f5) | 0;
                let t = Math.imul(state ^ (state >>> 15), 1 | state);
                t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
                const drawn = ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
                return drawn < share ? (drawn / share) * 0.05 : drawn;
            };
        },
        [seed, low] as const
    );

/** The tank booted the same way on every run: its draws seeded (seedSequence), on the fixed day (DAY), and its clock
 * paused before the page loads. The page loads and the fish come in, drawn where they start; then only the time a
 * test runs (`page.clock.runFor`) moves them, so each run plays the same frames and the same draws, on any machine.
 * Call it before `goto`; `page.clock.resume()` lets the clock run on the machine's time again. */
export async function bootPaused(page: Page, seed: number): Promise<void> {
    await seedSequence(page, seed);
    // Installed a second before DAY, so the pause is never in the past: the clock runs on from the install (Firefox got
    // past DAY before the pause)
    await page.clock.install({ time: DAY.getTime() - 1000 });
    await page.clock.pauseAt(DAY);
}

/** The scripts the page asks for after its own: the creatures that pass by and the water's life once it has arrived,
 * sooner or later, so that with them each run on a paused clock would differ; what paints a file once a menu opens. */
export const LATER = {
    passers: '**/assets/passers-*.js',
    waterLife: '**/assets/water-life-*.js',
    fishFile: '**/assets/fish-file-*.js'
} as const;
/** What the console says as a test keeps one of the tank's scripts out. */
export const KEPT_OUT = /(passers|water-life|surface-view|fish-file)-|Failed to load resource|ERR_FAILED/;

/** Opens this visit (bootPaused) with one of the scripts of LATER kept out, though the page asks for it: its fish swim
 * on all the same, so many seconds. */
export async function swimsWithout(page: Page, script: string, visit: number, seconds: number): Promise<void> {
    let asked = 0;
    await page.route(script, (route) => (asked++, route.abort()));
    await bootPaused(page, visit);
    await page.goto('/');
    const fish = page.locator('.tank .fish').first();
    await expect(fish).toBeAttached();
    await page.clock.runFor(5000);
    await expect.poll(() => asked).toBeGreaterThan(0);
    const from = await transform(fish);
    await page.clock.runFor(seconds * 1000);
    expect(await transform(fish)).not.toBe(from);
}

/** Every draw at random gives this, so the fish made goes into the water one way (src/tank/world/ways/launch.ts): a
 * third of the draws each, in from a side (the left, under one half), swum off from the preview, dived from the surface
 * (facing left, over one half). */
export const WAY = { in: 0.2, swim: 0.5, dive: 0.8 } as const;

/** Each style the owner's fish is drawn in (src/tank/draw/king/king.ts): the draw at random (seedRandom) that dresses
 * the one a link names in it, and what only that style shows, which a test looks for first: a change in what the tank
 * draws, or in what order, may ask for another draw. The visual tests take their visits from them: the floor of the
 * first and of the last holds rocks in low poly. */
export const KING = {
    characters: { draw: 0.35, shows: '[data-bone="rib"]' },
    pixels: { draw: 0.4, shows: '.bone-pixels' },
    facets: { draw: 0.6, shows: '.bone-facets' }
} as const;

/** WCAG 1.4.12's text spacing, as a visitor's own style sheet sets it. */
export const TEXT_SPACING =
    '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important } ' +
    'p { margin-bottom: 2em !important }';

/** Adds these rules to the page, through the CSSOM: the CSP refuses a style element. For page.evaluate or
 * page.addInitScript. */
export function addRules(rules: string): void {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(rules);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
}

/** Escape as a composition ends it (an accent, a kana): marked composing, or 229 as Safari marks it. */
export const composedEscape = (page: Page) =>
    page.evaluate(() => {
        for (const init of [{ isComposing: true }, { keyCode: 229 }])
            document.activeElement?.dispatchEvent(
                new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true, ...init })
            );
    });

/** Waits until this pane has slid in: every animation on it finished. */
export const settled = (pane: Locator) =>
    pane.evaluate((shown) => Promise.all(shown.getAnimations().map((each) => each.finished)));

/** Opens the maker with its button, in these words: the button, the pane and the name's field. */
export async function openMaker(page: Page, words: Dictionary = en) {
    const button = page.getByRole('button', { name: words.maker.make });
    await button.click();
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    const pane = page.getByRole('form', { name: words.maker.title });
    await expect(pane).toBeVisible();
    return { button, pane, name: pane.getByRole('textbox', { name: words.maker.name }) };
}

/** Makes a fish called Bulle in the maker, in these words, and sends it: the pane, on its way out once it swims. */
export async function sendBulle(page: Page, words: Dictionary = en): Promise<Locator> {
    const { pane, name } = await openMaker(page, words);
    await name.fill('Bulle');
    await pane.getByRole('button', { name: words.maker.send }).click();
    return pane;
}

/** The clipboard, as the page writes it: kept on the page's root, or refused when `refused`. The same in every engine,
 * none of which lets a test read the real one alike. */
export const stubClipboard = (page: Page, refused = false) =>
    page.addInitScript((refuse) => {
        Object.defineProperty(navigator, 'clipboard', {
            value: {
                writeText: (text: string) => {
                    if (refuse) return Promise.reject(new DOMException('Refused', 'NotAllowedError'));
                    document.documentElement.dataset['copied'] = text;
                    return Promise.resolve();
                }
            }
        });
    }, refused);

export const copied = (page: Page) => page.evaluate(() => document.documentElement.dataset['copied']);

/** The file that this press downloads. */
export async function downloaded(page: Page, press: () => Promise<void>): Promise<Download> {
    const [file] = await Promise.all([page.waitForEvent('download'), press()]);
    return file;
}
