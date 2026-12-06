// The tank's decor and loop (src/tank/), as the production build serves it: the decor moves, the light glints and
// follows the theme, the anemones let bubbles out; the pause and reduced motion stop every frame; without JavaScript
// the decor still shows. Every test also fails on a console error or a CSP violation (fixtures.ts).
import type { Page } from '@playwright/test';
import { en } from '../src/i18n/en.ts';
import { expect, test } from './fixtures.ts';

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

test.describe('with reduced motion', () => {
    test.use({ reducedMotion: 'reduce' });

    test('nothing moves: no frame, no animation, no bubble; the light shows a still picture', async ({ page }) => {
        const frames = await countFrames(page);
        await page.goto('/');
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
