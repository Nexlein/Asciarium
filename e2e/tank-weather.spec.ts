// The weather at the water's surface, seen from under it (docs/adr/0082-weather-at-the-surface.md), as the production
// build serves it: rings where the rain lands, flakes that melt, ice that floats by; held as the tank is, only the ice
// in reduced motion; its script asked for under rain and snow alone. The draws: src/tank/world/surface.test.ts.
import type { Page } from '@playwright/test';
import { en } from '../src/i18n/en.ts';
import { ICE } from '../src/tank/world/surface.ts';
import { expect, test } from './fixtures.ts';
import { QUIET, nextFrames, seedRandom, simWait } from './tank.ts';

/** The script of the weather at the surface. */
const SCRIPT = /\/assets\/surface-view-[^/]+\.js$/;

/** Opens the page under rain: a summer's day, the draws high (WEATHER, src/tank/world/sky.ts). */
async function openInRain(page: Page) {
    await page.clock.setFixedTime(new Date(2026, 6, 13, 12));
    await seedRandom(page, 0.9);
    await page.goto('/');
    await expect(page.locator('.tank')).toHaveAttribute('data-weather', 'rain');
}

/** Opens the page under snow, with ice on the water: two days after Christmas, the draws high. */
async function openOnIce(page: Page) {
    await page.clock.setFixedTime(new Date(2026, 11, 27, 12));
    await seedRandom(page, 0.85);
    await page.goto('/');
    await expect(page.locator('.tank')).toHaveAttribute('data-weather', 'snow');
    await expect(page.locator('.weather-floe').first()).toBeAttached();
}

test('rain rings the surface for the visit, by the waves, clear of the bar’s words, its rings wider then gone', async ({
    page
}) => {
    await openInRain(page);
    const rings = page.locator('.tank-weather > .weather-ring');
    await expect(rings.first()).toBeAttached(simWait(3));
    // Where their letters start, not their boxes, taller for a finger
    const words = await page.locator('.bar-controls').evaluate((bar) => {
        const letters = document.createRange();
        letters.selectNodeContents(bar);
        return Math.min(...[...letters.getClientRects()].filter(({ height }) => height < 30).map(({ top }) => top));
    });
    // The same ring from its start to its end, in the frames it shows in
    const looks = await page.evaluate(async () => {
        const layer = document.querySelector('.tank-weather')!;
        const next = await new Promise<HTMLElement>((found) => {
            new MutationObserver((changes, watcher) => {
                const [added] = changes.flatMap(({ addedNodes }) => [...addedNodes]);
                if (!(added instanceof HTMLElement)) return;
                watcher.disconnect();
                found(added);
            }).observe(layer, { childList: true });
        });
        const seen: { wide: number; bottom: number; opacity: number }[] = [];
        while (next.isConnected) {
            const { width, bottom } = next.getBoundingClientRect();
            seen.push({ wide: width, bottom, opacity: Number(next.style.opacity) });
            await new Promise(requestAnimationFrame);
        }
        return seen;
    });
    expect(looks.length).toBeGreaterThan(1);
    expect(looks.at(-1)!.wide).toBeGreaterThan(looks[0]!.wide);
    expect(looks.at(-1)!.opacity).toBeLessThan(looks[0]!.opacity);
    for (const { bottom } of looks) expect(bottom).toBeLessThanOrEqual(words + 1);
});

test('the pause holds the rain where it is, and lets it go again', async ({ page }) => {
    await openInRain(page);
    const pieces = () =>
        page
            .locator('.tank-weather')
            .evaluate((layer) => [...layer.children].map((piece) => (piece as HTMLElement).style.cssText).join('\n'));
    await expect.poll(pieces, simWait(3)).not.toBe('');
    const pause = page.getByRole('button', { name: en.controls.pause });
    await pause.click();
    // The frame already asked for may still run, then nothing more
    await nextFrames(page);
    const held = await pieces();
    await page.waitForTimeout(QUIET);
    expect(await pieces()).toBe(held);
    await pause.click();
    await expect.poll(pieces, simWait(3)).not.toBe(held);
});

test('snow melts under the surface, and ice floats by on some visits', async ({ page }) => {
    await openOnIce(page);
    // Flakes large and small, however they are drawn: a character's font, or a drawing's width
    const sizes = { ascii: new Set<string>(), pixel: new Set<string>(), facets: new Set<string>() };
    const fewest = async () => {
        const seen = await page.locator('.weather-flake').evaluateAll((all) =>
            (all as HTMLElement[]).map(({ style, firstElementChild: drawing }) => {
                if (!drawing) return ['ascii', style.fontSize] as const;
                const isPixel = drawing.querySelector('path')!.getAttribute('d')!.includes('h');
                return [isPixel ? 'pixel' : 'facets', drawing.getAttribute('width')!] as const;
            })
        );
        for (const [style, size] of seen) sizes[style].add(size);
        return Math.min(...Object.values(sizes).map(({ size }) => size));
    };
    await expect.poll(fewest, simWait(6)).toBeGreaterThan(1);
    const floe = page.locator('.weather-floe').first();
    const before = await floe.evaluate((ice) => ice.style.transform);
    await expect.poll(() => floe.evaluate((ice) => ice.style.transform), simWait(1)).not.toBe(before);
    // Never a wider page: the ice leaves by the sides, past the tank's edge
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test('with motion reduced, the ice is there, still, and nothing falls', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openOnIce(page);
    const pieces = page.locator('.tank-weather > *');
    const floes = page.locator('.weather-floe');
    const where = () => floes.evaluateAll((all) => all.map((ice) => (ice as HTMLElement).style.transform));
    const before = await where();
    await page.waitForTimeout(QUIET);
    expect(await where()).toEqual(before);
    await expect(pieces).toHaveCount(before.length);
});

test('motion reduced during the visit takes away what falls, not the ice', async ({ page }) => {
    await openOnIce(page);
    const flakes = page.locator('.weather-flake');
    await expect(flakes.first()).toBeAttached(simWait(3));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(flakes).toHaveCount(0);
    await expect(page.locator('.weather-floe').first()).toBeAttached();
});

test('the ice stays on the water as the window narrows, held still too', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const { height } = page.viewportSize()!;
    await page.setViewportSize({ width: 1000, height });
    await openOnIce(page);
    const farthest = () =>
        page
            .locator('.weather-floe')
            .evaluateAll((all) => Math.max(...all.map((ice) => new DOMMatrix((ice as HTMLElement).style.transform).e)));
    const narrow = 360;
    expect(await farthest()).toBeGreaterThan(narrow + ICE.past);
    await page.setViewportSize({ width: narrow, height });
    await expect.poll(farthest).toBeLessThanOrEqual(narrow + ICE.past);
});

test('under a dry sky, the script of the weather is never asked for', async ({ page }) => {
    const asked: string[] = [];
    page.on('request', (request) => asked.push(request.url()));
    await seedRandom(page, 0.5);
    await page.goto('/');
    await expect(page.locator('.tank')).toHaveAttribute('data-weather', 'clouds');
    await expect.poll(() => asked.some((url) => url.includes('/assets/passers-'))).toBe(true);
    expect(asked.filter((url) => SCRIPT.test(url))).toEqual([]);
    await expect(page.locator('.tank-weather > *')).toHaveCount(0);
});

test.describe('without its script', () => {
    test.use({ allowedErrors: [/surface-view-|Failed to load resource|ERR_FAILED/] });

    test('the tank goes on, only its light dimmer', async ({ page }) => {
        await page.route(SCRIPT, (route) => route.abort());
        await openInRain(page);
        await expect(page.locator('.tank .bubble').first()).toBeAttached(simWait(3));
        await expect(page.locator('.tank-weather > *')).toHaveCount(0);
        await expect(page.locator('.tank-rays')).toHaveCSS('opacity', '0.45');
    });
});

test('in forced colours, the weather takes the grey of quiet text, as the waves do', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await openOnIce(page);
    const colours = await page
        .locator('.tank-weather > *, .tank-surface')
        .evaluateAll((all) => all.map((each) => getComputedStyle(each).color));
    expect(colours.length).toBeGreaterThan(1);
    expect(new Set(colours).size).toBe(1);
});
