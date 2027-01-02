// A night's stars (src/tank/world/sky/stars.ts): each its own look, a brighter one larger and clearer, the loose ones
// spread another way each night. Painted: e2e/tank-descent.spec.ts.
import { describe, expect, it } from 'vitest';
import { seeded } from '../chance.ts';
import { MOTIF_STYLES, mixOf } from '../mix.ts';
import { STAR, drawStar, drawStars } from './stars.ts';

const NIGHTS = Array.from({ length: 400 }, (_, at) => at + 1);
const mean = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

/** How near each star's nearest is on average, a share of the sky. */
const crowded = (stars: readonly { across: number; up: number }[]) =>
    mean(
        stars.map((a) =>
            Math.min(...stars.map((b) => (a === b ? Infinity : Math.hypot(a.across - b.across, a.up - b.up))))
        )
    );

describe('drawStar', () => {
    it('is larger and clearer the brighter it is, within the ranges, a little more or less', () => {
        const random = seeded(1);
        for (const kind of ['loose', 'joined'] as const) {
            const drawn = (light: number) => NIGHTS.map((night) => drawStar(random, mixOf(night), light, kind));
            const [faint, bright] = [drawn(0), drawn(1)];
            const [least, most] = STAR.size[kind];
            for (const { size, clear } of [...faint, ...bright]) {
                expect(size).toBeGreaterThanOrEqual(least * STAR.stray[0]);
                expect(size).toBeLessThanOrEqual(most * STAR.stray[1]);
                expect(clear).toBeGreaterThanOrEqual(STAR.clear[0] * STAR.stray[0]);
                expect(clear).toBeLessThanOrEqual(1);
            }
            expect(mean(bright.map(({ size }) => size))).toBeGreaterThan(2 * mean(faint.map(({ size }) => size)));
            expect(mean(bright.map(({ clear }) => clear))).toBeGreaterThan(2 * mean(faint.map(({ clear }) => clear)));
        }
    });

    it('comes in every style, blue or gold, still or twinkling to a dimmer light, never two alike', () => {
        const random = seeded(2);
        const drawn = NIGHTS.map((night) => drawStar(random, mixOf(night), 0.5, 'loose'));
        for (const style of MOTIF_STYLES)
            expect(drawn.filter((star) => star.style === style).length).toBeGreaterThan(NIGHTS.length / 6);
        const twinkling = drawn.flatMap(({ clear, twinkle }) => (twinkle ? [{ clear, ...twinkle }] : []));
        // Fewer than half: each that does is one more thing for a slow computer to move
        expect(Math.abs(twinkling.length / drawn.length - 0.3)).toBeLessThan(0.08);
        for (const { clear, dim, took } of twinkling) {
            expect(dim).toBeLessThan(clear);
            expect(took).toBeGreaterThanOrEqual(STAR.took[0]);
        }
        expect(Math.max(...twinkling.map(({ wait }) => wait))).toBeLessThanOrEqual(1.5);
        const chromas = drawn.map(({ chroma }) => chroma);
        expect(Math.min(...chromas)).toBeLessThan(0.01);
        expect(Math.max(...chromas)).toBeGreaterThan(0.05);
        expect(Math.max(...chromas)).toBeLessThanOrEqual(0.07);
        const blue = drawn.filter(({ hue }) => hue >= STAR.hues.blue[0]).length / drawn.length;
        expect(blue).toBeGreaterThan(0.55);
        expect(blue).toBeLessThan(0.85);
        expect(new Set(drawn.map((star) => JSON.stringify(star))).size).toBe(drawn.length);
    });
});

describe('drawStars', () => {
    it('puts as many as told, all in the sky', () => {
        for (const night of NIGHTS) {
            const stars = drawStars(seeded(night), mixOf(night), night % 60);
            expect(stars).toHaveLength(night % 60);
            for (const { across, up } of stars) {
                expect(Math.min(across, up)).toBeGreaterThanOrEqual(0);
                expect(Math.max(across, up)).toBeLessThanOrEqual(1);
            }
        }
    });

    it('spreads them another way each night: far apart or gathered, mostly faint or many bright', () => {
        const nights = NIGHTS.map((night) => drawStars(seeded(night), mixOf(night), 60));
        const apart = nights.map(crowded);
        expect(Math.max(...apart)).toBeGreaterThan(1.8 * Math.min(...apart));
        // No heap: a star with four others on top of it, on a phone's narrow sky
        const heaps = nights.filter((stars) =>
            stars.some(
                (a) =>
                    stars.filter(
                        (b) => Math.hypot((a.across - b.across) * 390, (a.up - b.up) * 230) < (a.size + b.size) / 2
                    ).length > 5
            )
        );
        expect(heaps.length / nights.length).toBeLessThan(0.02);
        const sizes = nights.map((stars) => mean(stars.map(({ size }) => size)));
        expect(Math.max(...sizes)).toBeGreaterThan(1.4 * Math.min(...sizes));
    });
});
