// The tank's decor (src/tank/), as the production build serves it: the decor moves, the light glints and follows the
// theme, the anemones let bubbles out, the planes drift against a mouse, the styles hold what the code draws with, the
// pause stops every frame, and the words keep under the bar.
import { en } from '../src/i18n/en.ts';
import { SURFACE } from '../src/tank/decor.ts';
import { FONT } from '../src/tank/light.ts';
import { DRIFT, PARALLAX } from '../src/tank/parallax.ts';
import { NAME, OVERHANG } from '../src/tank/render.ts';
import { PHONE } from '../src/tank/screen.ts';
import { latest } from '../tests/fixtures.ts';
import { answer } from './answers.ts';
import { expect, test } from './fixtures.ts';
import { TEXT_SPACING, addRules, animations, countFrames, light } from './tank.ts';

/** The name under the visitor's fish at this size, as render.ts measures it: family (its quotes left out), weight, size
 * and letter spacing, as the page computes them. */
const nameFont = (size: number) => [
    NAME.family.replaceAll('"', ''),
    String(NAME.weight),
    `${size}px`,
    `${size * NAME.spacing}px`
];

test('the decor moves, the light glints and the anemones let bubbles out', async ({ page }) => {
    await page.goto('/');
    await expect.poll(async () => (await animations(page)).running).toBeGreaterThan(0);
    await expect.poll(async () => (await light(page)).lit).toBeGreaterThan(0);
    await expect(page.locator('.tank .bubble').first()).toBeAttached({ timeout: 10_000 });
    await expect(page.locator('.tank .snow').first()).toBeAttached();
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

test('the planes drift against a mouse, the near ones most', async ({ page, isMobile }) => {
    test.skip(isMobile, 'a mouse');
    await page.goto('/');
    const tank = await page.locator('.tank').boundingBox();
    if (!tank) throw new Error('no tank');
    // The mouse at the tank's right edge, low in the water: the planes ease left and up, PARALLAX px at most for a drift
    // of 1 (docs/design.md, "The tank's look"), the near ones most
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
    await expect.poll(moved, { timeout: 10_000 }).toEqual(settled);
});

test("the styles hold what the code draws with: the planes and their overhang, a phone, the name under your fish, the surface, the light's font", async ({
    page
}) => {
    const fish = latest(3);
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
    await page.waitForTimeout(200);
    const held = await frames();
    await page.waitForTimeout(500);
    expect(await frames()).toBe(held);

    await pause.click();
    await expect.poll(frames).toBeGreaterThan(held + RUNNING);
    expect((await animations(page)).paused).toBe(0);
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

test('the tank grows with its words, and lays itself out again: text spaced out once the page is in', async ({
    page
}) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/');
    // The tank's height, and the light's canvas, laid out to it: one pixel per CSS pixel on a phone (light.ts)
    const heights = () =>
        page.evaluate(() => ({
            tank: document.querySelector('.tank')?.clientHeight ?? 0,
            light: document.querySelector<HTMLCanvasElement>('.tank-light')?.height ?? 0
        }));
    // Laid out to the tank, once the fonts are in
    const laidOut = async (taller = 0) => {
        const now = await heights();
        return now.light === now.tank && now.tank > taller;
    };
    await page.evaluate(() => document.fonts.ready);
    await expect.poll(laidOut).toBe(true);
    const before = await heights();
    // Spaced out: the words grow, the tank with them, and the light is laid out to it again
    await page.evaluate(addRules, TEXT_SPACING);
    await expect.poll(() => laidOut(before.tank)).toBe(true);
});
