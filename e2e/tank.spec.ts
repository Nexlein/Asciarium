// The tank (src/tank/), as the production build serves it: the decor moves, the light glints and follows the theme,
// the anemones let bubbles out; the fish from the API swim, the visitor's with its name; the pause and reduced motion
// stop every frame; without JavaScript the decor still shows. The API is answered here: the preview's store is shared
// by every test. Every test also fails on a console error or a CSP violation (fixtures.ts).
import type { Page } from '@playwright/test';
import type { Fish } from '../shared/fish.ts';
import { en } from '../src/i18n/en.ts';
import { fr } from '../src/i18n/fr.ts';
import { NEMO } from '../tests/fixtures.ts';
import { expect, test } from './fixtures.ts';

/** `count` fish as the API lists them, the highest number first: fish n is named "Fish n". */
const latest = (count: number): Fish[] =>
    Array.from({ length: count }, (_, i) => {
        const n = count - 1 - i;
        return {
            ...NEMO,
            id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
            number: n,
            name: `Fish ${n}`,
            createdAt: '2026-12-06T09:30:00.000Z'
        };
    });

/** Answers the tank's two questions: the list, and the visitor's own fish. */
async function answer(page: Page, list: { status?: number; fish?: Fish[] }, own?: Fish): Promise<void> {
    await page.route('**/api/fish', (route) =>
        route.fulfill({ status: list.status ?? 200, json: list.fish ? { fish: list.fish } : { error: 'unavailable' } })
    );
    await page.route('**/api/me', (route) =>
        route.fulfill({ json: own ? { status: 'swimming', fish: own } : { status: 'none' } })
    );
}

/** How many fish a screen this wide shows (CAST_SIZE in src/tank/school.ts). */
const castSize = (page: Page) => ((page.viewportSize()?.width ?? 1280) <= 640 ? 10 : 24);

/** Counts the animation frames the page asks for, from its first script on (the portfolio's pause test). */
async function countFrames(page: Page): Promise<() => Promise<number>> {
    await page.addInitScript(() => {
        const w = window as unknown as { frameCount: number };
        w.frameCount = 0;
        const raf = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = (callback) => (w.frameCount++, raf(callback));
    });
    return () => page.evaluate(() => (window as unknown as { frameCount: number }).frameCount);
}

/** The decor's Web Animations, by state. */
const animations = (page: Page) =>
    page.evaluate(() => {
        const all = document.getAnimations();
        return {
            all: all.length,
            running: all.filter((animation) => animation.playState === 'running').length,
            paused: all.filter((animation) => animation.playState === 'paused').length
        };
    });

/** The light's canvas: how many pixels it lit, and the colour of the most opaque one. */
const light = (page: Page) =>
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

test('the pause holds every frame and the decor where they are, and lets them go again', async ({ page }) => {
    const frames = await countFrames(page);
    await page.goto('/');
    await expect.poll(frames).toBeGreaterThan(10);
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
    await expect.poll(frames).toBeGreaterThan(held + 10);
    expect((await animations(page)).paused).toBe(0);
});

test.describe('the fish', () => {
    test("swim from the API's list, the visitor's with its name, and the tank says how many and who", async ({
        page
    }) => {
        const fish = latest(30);
        await answer(page, { fish }, fish[20]);
        await page.goto('/');
        const size = castSize(page);
        await expect(page.locator('.tank .fish')).toHaveCount(size);
        await expect(page.locator('.fish-own')).toHaveText('Fish 9');
        await expect(page.locator('.intro-count')).toHaveText(`${size} fish`);
        await expect(page.locator('.intro-described')).toHaveText(
            new RegExp(`^${size} fish swim in the tank, among them Fish 9, Fish 29 and Fish \\d+\\.$`)
        );
    });

    test('in French, the words are French', async ({ page }) => {
        await answer(page, { fish: latest(2) });
        await page.goto('/fr/');
        await expect(page.locator('.intro-count')).toHaveText('2 poissons');
        await expect(page.locator('.intro-described')).toHaveText(
            "2 poissons nagent dans l'aquarium : Fish 1 et Fish 0."
        );
    });

    test('move while the tank runs, and stand still under the pause', async ({ page }) => {
        await answer(page, { fish: latest(5) });
        await page.goto('/');
        const first = page.locator('.tank .fish').first();
        const transform = () => first.evaluate((element) => (element as HTMLElement).style.transform);
        const before = await transform();
        await expect.poll(transform).not.toBe(before);
        await page.getByRole('button', { name: en.controls.pause }).click();
        await page.waitForTimeout(200);
        const held = await transform();
        await page.waitForTimeout(500);
        expect(await transform()).toBe(held);
    });

    test('an empty tank says so', async ({ page }) => {
        await answer(page, { fish: [] });
        await page.goto('/');
        await expect(page.locator('.intro-count')).toHaveText(en.tank.empty);
        await expect(page.locator('.intro-described')).toHaveText(en.tank.empty);
        await expect(page.locator('.tank .fish')).toHaveCount(0);
    });

    test.describe('when the list cannot be had', () => {
        // The browser logs the failed request itself
        test.use({ allowedErrors: [/503/] });

        test('the tank says so, in each language', async ({ page }) => {
            await answer(page, { status: 503 });
            await page.goto('/');
            await expect(page.locator('.intro-count')).toHaveText(en.tank.error);
            await page.goto('/fr/');
            await expect(page.locator('.intro-count')).toHaveText(fr.tank.error);
            await expect(page.locator('.tank .fish')).toHaveCount(0);
        });
    });
});

test.describe('with reduced motion', () => {
    test.use({ reducedMotion: 'reduce' });

    test('nothing moves: no frame, no animation, no bubble; the light and the fish are drawn once, still', async ({
        page
    }) => {
        const frames = await countFrames(page);
        await answer(page, { fish: latest(5) });
        await page.goto('/');
        await expect(page.locator('.tank .fish')).toHaveCount(5);
        await expect(page.locator('.tank .fish').first()).toHaveCSS('transform', /matrix/);
        await expect.poll(async () => (await light(page)).lit).toBeGreaterThan(0);
        await page.waitForTimeout(500);
        expect(await frames()).toBe(0);
        expect((await animations(page)).all).toBe(0);
        await expect(page.locator('.tank .bubble, .tank .snow')).toHaveCount(0);
    });
});

test('reduced motion turned on mid-visit stops the decor and takes the bubbles away', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.tank .bubble').first()).toBeAttached({ timeout: 10_000 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(page.locator('.tank .bubble, .tank .snow')).toHaveCount(0);
    expect((await animations(page)).all).toBe(0);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect.poll(async () => (await animations(page)).running).toBeGreaterThan(0);
    await expect(page.locator('.tank .bubble').first()).toBeAttached({ timeout: 10_000 });
});

test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    test('the decor shows, still', async ({ page }) => {
        await page.goto('/');
        for (const part of ['.tank-wave', '.dunes', '.rock-left', '.anemone-1', '.kelp-1', '.ray'])
            await expect(page.locator(part).first(), part).toBeVisible();
        await expect(page.locator('.tank .bubble, .tank .snow')).toHaveCount(0);
    });
});
