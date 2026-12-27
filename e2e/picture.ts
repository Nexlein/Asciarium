// The tank held still for a picture, the same on every run: fish of every kind, the theme set and the page's random
// fixed before any script, then a wait until the fish swim and the fonts are in. Shared by the visual tests
// (visual.spec.ts), the share previews (scripts/brand-images.ts) and the sheets of a fish's picture
// (scripts/fish-picture.ts), whose contexts reduce motion: nothing then moves by itself.
import type { Page } from '@playwright/test';
import type { Fish, FishParts } from '../shared/fish.ts';
import { HUE_MAX } from '../shared/fish.ts';
import { drawOne, drawUpTo, seeded } from '../src/tank/world/chance.ts';
import type { Theme } from '../src/ui/themes.ts';
import { latest } from '../tests/fixtures.ts';

/** The lists of shared/fish.ts as the baselines were drawn from, frozen: a shape or a part added there must not draw
 * other fish into every picture. Each entry still names a part there (the typecheck). */
const DRAWN_FROM = {
    tail: ['><', '}<', ']<', '>=', '>-', '>>'],
    body: ['(', '{', '[', '#', '=', '~'],
    eye: ['°', 'o', 'O', '*', '@', 'x'],
    size: [2, 3, 4]
} as const satisfies { [Part in 'tail' | 'body' | 'eye' | 'size']: readonly FishParts[Part][] };

/** `count` fish as latest() lists them, each of random parts and colours, now and then the text's own (ink): the same
 * fish on every call, so a picture changes only when the page does. */
export function varied(count: number): Fish[] {
    const random = seeded(2026);
    const colour = () => (random() < 0.15 ? 'ink' : drawUpTo(random, HUE_MAX));
    return latest(count).map((fish) =>
        Object.assign(fish, {
            tail: drawOne(random, DRAWN_FROM.tail),
            body: drawOne(random, DRAWN_FROM.body),
            eye: drawOne(random, DRAWN_FROM.eye),
            size: drawOne(random, DRAWN_FROM.size),
            colours: { tail: colour(), body: colour(), eye: colour() }
        })
    );
}

/** An init script, run before the page's own: the theme as the bar stores it, and Math.random fixed at `draw`, so the
 * tank draws its fish from the same seed and the decor from the same numbers. It runs inside the page, so it fixes
 * Math.random itself, as seedRandom (e2e/tank.ts) does. */
export function settle({ theme, draw = 0.5 }: { theme: Theme; draw?: number }): void {
    localStorage.setItem('theme', theme);
    Math.random = () => draw;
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
