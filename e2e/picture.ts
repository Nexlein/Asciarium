// The tank held still for a picture, the same on every run: fish of every kind, the theme set and the page's random
// fixed before any script, then a wait until the fish swim and the fonts are in. Shared by the visual tests
// (visual.spec.ts) and the share previews (scripts/brand-images.ts), whose contexts reduce motion: nothing then moves
// by itself.
import type { Page } from '@playwright/test';
import type { Fish } from '../shared/fish.ts';
import { BODIES, EYES, SIZES, TAILS } from '../shared/fish.ts';
import { seeded } from '../src/tank/sim.ts';
import type { Theme } from '../src/ui/themes.ts';
import { latest } from './answers.ts';

/** `count` fish as latest() lists them, each of random parts and colours, now and then the text's own (ink): the same
 * fish on every call, so a picture changes only when the page does. */
export function varied(count: number): Fish[] {
    const random = seeded(2026);
    const pick = <T>(list: readonly [T, ...T[]]): T => list[Math.floor(random() * list.length)] ?? list[0];
    const colour = () => (random() < 0.15 ? 'ink' : Math.floor(random() * 360));
    return latest(count).map((fish) =>
        Object.assign(fish, {
            tail: pick(TAILS),
            body: pick(BODIES),
            eye: pick(EYES),
            size: pick(SIZES),
            colours: { tail: colour(), body: colour(), eye: colour() }
        })
    );
}

/** An init script, run before the page's own: the theme as the bar stores it, and Math.random fixed, so the tank
 * draws its fish from the same seed and the decor from the same numbers. */
export function settle(theme: Theme): void {
    localStorage.setItem('theme', theme);
    Math.random = () => 0.5;
}

/** Waits until `count` fish swim in the tank and every font is in. */
export async function untilDrawn(page: Page, count: number): Promise<void> {
    await page
        .locator('.tank .fish')
        .nth(count - 1)
        .waitFor({ state: 'attached' });
    // A string: the scripts' types know no document
    await page.waitForFunction("document.fonts.status === 'loaded'");
}
