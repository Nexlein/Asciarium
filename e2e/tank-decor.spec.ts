// The tank's decor (src/tank/), as the production build serves it: each visit draws its looks anew, the decor moves,
// the light glints and follows the theme, the anemones let bubbles out, the planes drift against a mouse, the styles
// hold what the code draws with, the pause stops every frame, and the words keep under the bar.
import type { Page } from '@playwright/test';
import { en } from '../src/i18n/en.ts';
import { OVERHANG, SURFACE } from '../src/tank/screen/bounds.ts';
import { DRAWN } from '../src/tank/draw/water/decor.ts';
import { FONT } from '../src/tank/draw/water/light.ts';
import { DRIFT, PARALLAX } from '../src/tank/draw/parallax.ts';
import { NAME } from '../src/tank/draw/fish/fish-sizes.ts';
import { PHONE } from '../src/tank/world/screen-kind.ts';
import { ordinary } from '../tests/fixtures.ts';
import { answer } from './answers.ts';
import { expect, test } from './fixtures.ts';
import {
    QUIET,
    TEXT_SPACING,
    addRules,
    animations,
    countFrames,
    light,
    nextFrames,
    seedRandom,
    seedSequence,
    simWait
} from './tank.ts';

/** The name under the visitor's fish at this size, as fish-sizes.ts measures it: family (its quotes left out), weight,
 * size and letter spacing, as the page computes them. */
const nameFont = (size: number) => [
    NAME.family.replaceAll('"', ''),
    String(NAME.weight),
    `${size}px`,
    `${size * NAME.spacing}px`
];

test('each visit draws the stalks, the rays and the surface anew, the stalks drawn in the mono font', async ({
    page
}) => {
    const looks = [];
    for (const value of [0.2, 0.8]) {
        await seedRandom(page, value);
        await page.goto('/');
        looks.push(
            await page.evaluate(() => ({
                stalks: [...document.querySelectorAll<HTMLElement>('.kelp-far, .kelp-front')].map(
                    ({ textContent, style }) => `${style.left}|${textContent}`
                ),
                facets: document.querySelectorAll('.kelp .facet').length,
                rays: [...document.querySelectorAll<HTMLElement>('.ray')].map(({ style }) => style.cssText),
                // Its characters, or its drawings
                surface: document.querySelector('.tank-wave')!.innerHTML
            }))
        );
    }
    const [one, other] = looks;
    for (const part of ['stalks', 'rays', 'surface'] as const) expect(one![part], part).not.toEqual(other![part]);
    for (const stalk of one!.stalks) expect(stalk.split('|')[1]).toMatch(/^[()[\]{}\n]+$/);
    // The other visit's in low poly
    expect(one!.facets).toBe(0);
    expect(other!.facets).toBeGreaterThan(4);
});

test('the stalks come in each style, their pixels whole ones of the page, their foot in the middle of their column', async ({
    page
}) => {
    // Wide, a phone has none; still, so upright, for their columns to measure as they are
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const styles = new Set<string>();
    for (const seed of [1, 2, 3, 4, 5, 6]) {
        await seedSequence(page, seed);
        await page.goto('/');
        const stalks = await page.evaluate(() =>
            [...document.querySelectorAll<HTMLElement>('.kelp-far, .kelp-front')].map((stalk) => {
                const svg = stalk.querySelector('svg');
                if (!svg) return { style: 'ascii', scale: [1, 1], off: 0 };
                const [, , across, down] = svg.getAttribute('viewBox')!.split(' ').map(Number);
                const column = document.createElement('span');
                column.textContent = 'x';
                stalk.append(column);
                const wide = column.getBoundingClientRect().width;
                column.remove();
                const [width, height] = [Number(svg.getAttribute('width')), Number(svg.getAttribute('height'))];
                return {
                    style: svg.matches('.relief') ? 'pixel' : 'facets',
                    scale: [width / across!, height / down!],
                    off: parseFloat(getComputedStyle(svg).marginLeft) + width / 2 - wide / 2
                };
            })
        );
        expect(stalks.length).toBeGreaterThanOrEqual(2);
        for (const { style, scale, off } of stalks) {
            styles.add(style);
            expect(scale[0]).toBeCloseTo(scale[1]!, 1);
            if (style === 'pixel') expect(scale[0]).toBe(Math.round(scale[0]!));
            expect(Math.abs(off)).toBeLessThan(0.2);
        }
    }
    expect(styles).toEqual(new Set(['ascii', 'pixel', 'facets']));
});

test('the surface comes in each style, past both sides of the widest screens as it drifts', async ({ page }) => {
    const WIDEST = 5120;
    await page.setViewportSize({ width: WIDEST, height: 900 });
    const styles = new Set<string>();
    for (let seed = 1; styles.size < 3 && seed <= 12; seed++) {
        await seedSequence(page, seed);
        await page.goto('/');
        const { style, left, right, length, high } = await page.evaluate((characters) => {
            const wave = document.querySelector('.tank-wave')!;
            const { left: from, right: to, height } = wave.getBoundingClientRect();
            const path = wave.querySelector('path')?.getAttribute('d');
            // Two of its lengths side by side, or its characters: as far as it drifts before it starts again
            const lengths = wave.children.length || wave.textContent.length / characters;
            return {
                // Pixels are squares, their sides level; flats, slanted
                style: path ? (path.includes('h') ? 'pixel' : 'facets') : 'ascii',
                left: from,
                right: to,
                length: (to - from) / lengths,
                high: height
            };
        }, DRAWN.wave.length);
        styles.add(style);
        expect(left).toBeLessThanOrEqual(1);
        // Drifted by a whole length, it still reaches the other side
        expect(right - left - length).toBeGreaterThan(WIDEST);
        expect(length).toBeCloseTo(DRAWN.wave.length * 9, 0);
        expect(high).toBeLessThan(40);
    }
    expect(styles.size).toBe(3);
});

test('the rays slant, and the surface drifts, one way or the other from visit to visit', async ({ page }) => {
    const seen = { rays: new Set<number>(), surface: new Set<string>() };
    for (let visit = 1; visit <= 12 && seen.rays.size + seen.surface.size < 4; visit++) {
        await seedSequence(page, visit);
        await page.goto('/');
        const { rays, surface } = await page.evaluate(() => ({
            rays: [...document.querySelectorAll<HTMLElement>('.ray')].map((ray) => ({
                slant: Number.parseFloat(ray.style.rotate),
                from: ray.style.right ? 'right' : 'left'
            })),
            surface: document.querySelector('.tank-wave')!.getAnimations()[0]!.effect!.getTiming().direction!
        }));
        const ways = new Set(rays.map(({ slant }) => Math.sign(slant)));
        // All one way, placed from the side their feet lean to
        expect(ways.size).toBe(1);
        const [way] = [...ways] as [number];
        for (const { from } of rays) expect(from).toBe(way > 0 ? 'left' : 'right');
        seen.rays.add(way);
        seen.surface.add(surface);
    }
    expect(seen).toEqual({ rays: new Set([1, -1]), surface: new Set(['normal', 'reverse']) });
});

test('each visit keeps some of the rays and stalks: fewer rays on a phone, and no stalk out of focus there', async ({
    page
}) => {
    const shown = (part: string) => page.locator(`${part}:visible`).count();
    const counts = { wide: new Set<number>(), phone: new Set<number>(), stalks: new Set<string>() };
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
        await seedSequence(page, seed);
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.goto('/');
        counts.wide.add(await shown('.ray'));
        counts.stalks.add(`${await shown('.kelp-far')} ${await shown('.kelp-front')}`);
        await page.setViewportSize({ width: 390, height: 844 });
        counts.phone.add(await shown('.ray'));
        expect([await shown('.kelp-far'), await shown('.kelp-front')]).toEqual([0, 0]);
    }
    for (const [drawn, least, most] of [
        [counts.wide, 3, 5],
        [counts.phone, 1, 2]
    ] as const) {
        expect(drawn.size).toBeGreaterThan(1);
        expect(Math.min(...drawn)).toBeGreaterThanOrEqual(least);
        expect(Math.max(...drawn)).toBeLessThanOrEqual(most);
    }
    expect(counts.stalks.size).toBeGreaterThan(1);
    for (const stalks of counts.stalks) expect(stalks).toMatch(/^[12] [12]$/);
});

test('the decor’s stalks keep their line height under the visitor’s text spacing', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(addRules, TEXT_SPACING);
    const heights = await page.evaluate(() =>
        [...document.querySelectorAll('.kelp-far, .kelp-front')].map((stalk) => {
            const { fontSize, lineHeight } = getComputedStyle(stalk);
            return parseFloat(lineHeight) / parseFloat(fontSize);
        })
    );
    expect(heights.length).toBeGreaterThan(0);
    for (const height of heights) expect(height).toBeCloseTo(0.92, 2);
});

test('the decor moves, the light glints and the anemones let bubbles out', async ({ page }) => {
    await page.goto('/');
    await expect.poll(async () => (await animations(page)).running).toBeGreaterThan(0);
    await expect.poll(async () => (await light(page)).lit).toBeGreaterThan(0);
    await expect(page.locator('.tank .bubble').first()).toBeAttached(simWait(3));
    await expect(page.locator('.tank .snow').first()).toBeAttached();
});

test('the snow keeps its count through a resize, its specks drawn again', async ({ page }) => {
    await page.goto('/');
    const snow = page.locator('.tank .snow');
    await expect(snow.first()).toBeAttached();
    const count = await snow.count();
    await snow.first().evaluate((speck) => (speck.dataset['before'] = ''));
    const size = page.viewportSize()!;
    await page.setViewportSize({ width: size.width - 10, height: size.height });
    await expect(page.locator('.tank .snow[data-before]')).toHaveCount(0);
    await expect(snow).toHaveCount(count);
});

test('the light takes the colour of the theme picked', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/');
    await expect.poll(async () => (await light(page)).lit).toBeGreaterThan(0);
    const midnight = (await light(page)).colour;
    await page.getByRole('button', { name: en.themes.daylight }).click();
    await expect
        .poll(async () => {
            const daylight = (await light(page)).colour;
            return daylight.reduce((sum, channel, i) => sum + Math.abs(channel - (midnight[i] ?? 0)), 0);
        })
        .toBeGreaterThan(60);
});

test('the planes drift against a mouse, the near ones most', async ({ page, desktopOnly }) => {
    desktopOnly('a mouse');
    await page.goto('/');
    const tank = await page.locator('.tank').boundingBox();
    if (!tank) throw new Error('no tank');
    // The mouse at the tank's right edge, low in the water: the planes ease left and up, PARALLAX px at most for a
    // drift of 1 (docs/design/tank.md, "The tank's look"), the near ones most
    const toward = { x: ((tank.width - 2) / tank.width) * 2 - 1, y: 0.8 };
    await page.mouse.move(tank.x + tank.width - 2, tank.y + tank.height * 0.9);
    const moved = () =>
        page.evaluate(
            (planes) =>
                planes.map((plane) => {
                    const element = document.querySelector(`.${plane}`);
                    const { m41, m42 } = new DOMMatrix(element ? getComputedStyle(element).transform : 'none');
                    return [m41, m42];
                }),
            Object.keys(DRIFT)
        );
    // They ease there, ever closer: each within half a pixel, however slow the frames
    const settled = Object.values(DRIFT).map((drift) => [
        expect.closeTo(-PARALLAX.x * drift * toward.x, 0),
        expect.closeTo(-PARALLAX.y * drift * toward.y, 0)
    ]);
    await expect.poll(moved, simWait(2)).toEqual(settled);
});

test("the styles hold what the code draws with: the planes and their overhang, a phone, the name under your fish, the surface, the light's font", async ({
    page
}) => {
    const fish = ordinary(3);
    await answer(page, { fish }, fish[1]);
    await page.setViewportSize({ width: 641, height: 800 });
    await page.goto('/');
    await expect(page.locator('.fish-own')).toBeAttached();
    const styled = () =>
        page.evaluate((phone) => {
            const planes = [...document.querySelectorAll('.plane')];
            const name = document.querySelector('.fish-own');
            const font = name ? getComputedStyle(name) : undefined;
            const surface = document.querySelector('.tank-surface');
            const mono = getComputedStyle(document.documentElement).getPropertyValue('--font-mono');
            return {
                phone: matchMedia(phone).matches,
                planes: planes.map((plane) => [...plane.classList].find((part) => part !== 'plane')),
                insets: planes.map((plane) => {
                    const { top, right, bottom, left } = getComputedStyle(plane);
                    return [top, right, bottom, left];
                }),
                name: [font?.fontFamily.replaceAll(/["']/g, ''), font?.fontWeight, font?.fontSize, font?.letterSpacing],
                surface: surface && getComputedStyle(surface).height,
                mono: mono.replaceAll(/["']/g, '').trim()
            };
        }, PHONE);
    const planes = Object.keys(DRIFT);
    expect(await styled()).toEqual({
        phone: false,
        planes,
        insets: planes.map(() => Array(4).fill(`-${OVERHANG}px`)),
        name: nameFont(NAME.size.wide),
        surface: `${SURFACE}px`,
        mono: FONT.replace(/^\S+ \S+ /, '').replaceAll('"', '')
    });
    // One pixel narrower: a phone for the code and for the styles alike
    await page.setViewportSize({ width: 640, height: 800 });
    expect(await styled()).toMatchObject({ phone: true, name: nameFont(NAME.size.phone) });
});

test('the pause holds every frame and the decor where they are, and lets them go again', async ({ page }) => {
    // A few frames show the tank runs: WebKit headless on Linux, beside other tests, draws as few as 3 a second
    const RUNNING = 3;
    const frames = await countFrames(page);
    await page.goto('/');
    await expect.poll(frames).toBeGreaterThan(RUNNING);
    const pause = page.getByRole('button', { name: en.controls.pause });

    await pause.click();
    await expect.poll(async () => (await animations(page)).running).toBe(0);
    expect((await animations(page)).paused).toBeGreaterThan(0);
    // The frame already asked for may still run, then nothing more
    await nextFrames(page);
    const held = await frames();
    await page.waitForTimeout(QUIET);
    expect(await frames()).toBe(held);

    await pause.click();
    await expect.poll(frames).toBeGreaterThan(held + RUNNING);
    expect((await animations(page)).paused).toBe(0);
});

/** A frame's fish, written down, and whether its time was skewed. */
interface Shot {
    skewed: boolean;
    fish: string;
}
/** The page's window, as the frames write them down. */
type Shooting = typeof window & { skew: number; shots: Shot[] };

test('the first frame after the pause moves nothing: the time it was held does not count', async ({ page }) => {
    // Every frame's time is skewed by `skew`, as if the pause had lasted a minute; each frame writes down the fish
    await page.addInitScript(() => {
        const w = window as Shooting;
        w.skew = 0;
        w.shots = [];
        const raf = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = (callback) =>
            raf((now) => {
                callback(now + w.skew);
                const fish = [...document.querySelectorAll<HTMLElement>('.tank .fish')].map((f) => f.style.transform);
                w.shots.push({ skewed: w.skew > 0, fish: fish.join() });
            });
    });
    await answer(page, { fish: ordinary(5) });
    await page.goto('/');
    await expect(page.locator('.tank .fish')).toHaveCount(5);
    const pause = page.getByRole('button', { name: en.controls.pause });
    await pause.click();
    await expect.poll(async () => (await animations(page)).running).toBe(0);
    await nextFrames(page);
    // The fish as the pause left them, drawn level outside any frame (school.settle): the frame before the first skewed
    await page.evaluate(() => {
        const w = window as Shooting;
        const fish = [...document.querySelectorAll<HTMLElement>('.tank .fish')].map((f) => f.style.transform);
        w.shots.push({ skewed: false, fish: fish.join() });
        w.skew = 60_000;
    });
    await pause.click();
    const shots = () => page.evaluate<Shot[]>('shots');
    await expect.poll(async () => (await shots()).filter(({ skewed }) => skewed).length).toBeGreaterThan(2);
    const all = await shots();
    const first = all.findIndex(({ skewed }) => skewed);
    expect(all[first]?.fish).toBe(all[first - 1]?.fish);
});

test('the tank runs when one call of its observer brings an old entry and then the latest', async ({ page }) => {
    // Every entry for the tank comes after a stale one that says it is out of sight: the last one tells
    await page.addInitScript(() => {
        const Real = window.IntersectionObserver;
        window.IntersectionObserver = class extends Real {
            constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
                let tank = false;
                super((entries, observer) => {
                    const stale = { isIntersecting: false } as IntersectionObserverEntry;
                    callback(tank ? [stale, ...entries] : entries, observer);
                }, options);
                const observe = this.observe.bind(this);
                this.observe = (target) => {
                    tank ||= target.classList.contains('tank');
                    observe(target);
                };
            }
        };
    });
    const frames = await countFrames(page);
    await page.goto('/');
    await expect.poll(frames).toBeGreaterThan(3);
});

test('the words keep under the bar, however tall larger text makes it', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    // A visitor's larger text: twice the root size, then a resize, which lays the tank out again
    await page.evaluate(() => document.documentElement.style.setProperty('font-size', '200%'));
    await page.setViewportSize({ width: 376, height: 812 });
    const bar = page.locator('.bar');
    await expect
        .poll(async () => {
            const under = await bar.boundingBox();
            const title = await page.locator('.intro-title').boundingBox();
            return (title?.y ?? 0) - ((under?.y ?? 0) + (under?.height ?? Infinity));
        })
        .toBeGreaterThanOrEqual(0);
});

/** The tank's height, and the light's canvas, laid out to it: one pixel per CSS pixel on a phone (light.ts). */
const heightsOf = (page: Page) =>
    page.evaluate(() => ({
        tank: document.querySelector('.tank')?.clientHeight ?? 0,
        light: document.querySelector<HTMLCanvasElement>('.tank-light')?.height ?? 0
    }));

test('the tank grows with its words, and lays itself out again: text spaced out once the page is in', async ({
    page
}) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/');
    // Laid out to the tank, once the fonts are in
    const laidOut = async (taller = 0) => {
        const now = await heightsOf(page);
        return now.light === now.tank && now.tank > taller;
    };
    await page.evaluate(() => document.fonts.ready);
    await expect.poll(laidOut).toBe(true);
    const before = await heightsOf(page);
    // Spaced out: the words grow, the tank with them, and the light is laid out to it again
    await page.evaluate(addRules, TEXT_SPACING);
    await expect.poll(() => laidOut(before.tank)).toBe(true);
});

test('the tank lays itself out again when only its size changes: no window resize, no font', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    await expect.poll(async () => (await heightsOf(page)).light).toBe((await heightsOf(page)).tank);
    // A font that comes in lays the tank out again too (after RELAYOUT_WAIT): let the last one come first
    await page.waitForTimeout(500);
    const before = await heightsOf(page);
    // A taller block of words, in the visitor's own style sheet
    await page.evaluate(addRules, '.intro-text { margin-bottom: 200px !important }');
    await expect.poll(async () => (await heightsOf(page)).tank).toBeGreaterThan(before.tank);
    const grown = (await heightsOf(page)).tank;
    await expect.poll(async () => (await heightsOf(page)).light).toBe(grown);
});
