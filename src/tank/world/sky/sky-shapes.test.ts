// The shapes of the arrival's sky (src/tank/world/sky/sky-shapes.ts), and what they are in characters. In pixels and in
// low poly: src/tank/pixel-art/sky.test.ts, src/tank/low-poly/sky.test.ts.
import { describe, expect, it } from 'vitest';
import { seeded } from '../chance.ts';
import { GLYPHS } from '../glyphs.ts';
import {
    birdText,
    cloudText,
    drawBird,
    drawCloud,
    drawCraters,
    drawSun,
    dropGlyph,
    inCharacters,
    meteorText,
    moonShape,
    sunShape,
    wavesPath
} from './sky-shapes.ts';
import type { Shape } from './sky-shapes.ts';

const SEEDS = Array.from({ length: 80 }, (_, at) => at + 1);
/** Places all over a square, from -1 to 1 either way. */
const PLACES = Array.from({ length: 41 }, (_, x) =>
    Array.from({ length: 41 }, (_y, y) => [x / 20 - 1, y / 20 - 1] as const)
).flat();
/** How much of the disc 1 round a shape covers. */
function covered(isIn: Shape, where: (x: number, y: number) => boolean = () => true): number {
    const disc = PLACES.filter(([x, y]) => Math.hypot(x, y) <= 1 && where(x, y));
    return disc.filter(([x, y]) => isIn(x, y)).length / disc.length;
}
const right = (x: number) => x > 0.1;
const left = (x: number) => x < -0.1;
/** The left of a box, up to 6 pixels. */
const half: Shape = (x) => x < 6;
/** The numbers of a path. */
const numbersOf = (path: string) => Array.from(path.matchAll(/-?\d+(?:\.\d+)?/g), Number);

describe('the sun', () => {
    it('is a disc with its rays round it, none past its edge, each sun its own', () => {
        for (const seed of SEEDS) {
            const sun = drawSun(seeded(seed));
            const isIn = sunShape(sun);
            expect(isIn(0, 0)).toBe(true);
            expect(sun.rays.length).toBeGreaterThanOrEqual(7);
            for (const { angle, from, to } of sun.rays) {
                expect(from).toBeGreaterThan(sun.disc);
                expect(to).toBeGreaterThan(from);
                expect(to).toBeLessThanOrEqual(1);
                const at = (out: number) => isIn(Math.cos(angle) * out, Math.sin(angle) * out);
                expect(at((from + to) / 2)).toBe(true);
                // Clear sky between the disc and the ray, and past it
                expect(at((sun.disc + from) / 2)).toBe(false);
                expect(at(to + 0.01)).toBe(false);
            }
        }
        expect(new Set(SEEDS.map((seed) => JSON.stringify(drawSun(seeded(seed))))).size).toBe(SEEDS.length);
    });
});

describe('the moon', () => {
    it('is dark when new, half lit at its quarters, all lit when full', () => {
        for (const [age, share] of [
            [0, 0],
            [0.25, 0.5],
            [0.5, 1],
            [0.75, 0.5]
        ] as const)
            expect(Math.abs(covered(moonShape(age, false)) - share), String(age)).toBeLessThan(0.06);
        expect(covered(moonShape(0.1, false))).toBeLessThan(covered(moonShape(0.2, false)));
    });

    it('is lit on the right as it waxes and on the left as it wanes, the other way in the southern half', () => {
        for (const age of [0.1, 0.2, 0.3, 0.45]) {
            expect(covered(moonShape(age, false), right)).toBeGreaterThan(covered(moonShape(age, false), left));
            expect(covered(moonShape(1 - age, false), left)).toBeGreaterThan(covered(moonShape(1 - age, false), right));
            for (const [x, y] of PLACES)
                expect(moonShape(age, true)(x, y), `${age} ${x} ${y}`).toBe(moonShape(age, false)(-x, y));
        }
    });

    it('has seas and craters, never all of it, each moon its own', () => {
        const shares = SEEDS.map((seed) => covered(drawCraters(seeded(seed))));
        expect(Math.min(...shares)).toBeGreaterThan(0);
        expect(Math.max(...shares)).toBeLessThan(0.45);
        expect(new Set(shares.map((share) => share.toFixed(3))).size).toBeGreaterThan(SEEDS.length / 3);
    });
});

describe('a cloud', () => {
    it('is whole from one side to the other, flat on its foot, within its box, wider with more bumps', () => {
        const wide = [1, 3, 6].map((bumps) => {
            const drawn = SEEDS.map((seed) => {
                const cloud = drawCloud(seeded(seed), bumps, 1);
                for (let x = 0.5; x < cloud.wide - 0.5; x++) {
                    const [top, foot] = cloud.spanAt(x);
                    expect(top).toBeGreaterThanOrEqual(-1e-9);
                    expect(foot).toBeGreaterThan(top);
                    expect(foot).toBeLessThanOrEqual(cloud.high + 1e-9);
                }
                // Nothing of it past its sides
                for (const x of [-1, cloud.wide + 1]) expect(cloud.spanAt(x)).toEqual([cloud.high, cloud.high]);
                expect(cloud.spanAt(cloud.wide / 2)[1]).toBeCloseTo(cloud.high, 6);
                return cloud.wide;
            });
            expect(new Set(drawn).size).toBe(drawn.length);
            return drawn.reduce((sum, each) => sum + each, 0);
        });
        expect(wide[1]!).toBeGreaterThan(1.5 * wide[0]!);
        expect(wide[2]!).toBeGreaterThan(1.5 * wide[1]!);
    });

    it('is as many times larger as it looks', () => {
        const [one, two] = [1, 2].map((size) => drawCloud(seeded(4), 3, size));
        expect(two!.wide).toBeCloseTo(2 * one!.wide, 6);
        expect(two!.high).toBeCloseTo(2 * one!.high, 6);
    });

    it('is closed in characters, of as many humps, its three lines about as long', () => {
        const random = seeded(5);
        const tops = new Set<string>();
        for (const bumps of Array.from({ length: 60 }, (_, at) => 1 + (at % 6))) {
            const [top, middle, bottom] = cloudText(random, bumps).split('\n') as [string, string, string];
            expect(top.match(/\.([-~=])\1+\./g)).toHaveLength(bumps);
            tops.add(top[2]!);
            expect(middle).toMatch(/^\( +\)$/);
            expect(bottom).toMatch(/^ `-+'$/);
            expect(Math.abs(middle.length - top.length)).toBeLessThanOrEqual(1);
            expect(bottom.length).toBe(top.length);
        }
        expect(tops).toEqual(new Set(['-', '~', '=']));
    });
});

describe('a bird', () => {
    it('has two wings alike, up from its body, each bird its own', () => {
        for (const seed of SEEDS) {
            const { reach, rise, heightAt } = drawBird(seeded(seed), 1);
            expect(heightAt(0)).toBe(0);
            for (const out of [0.3, 0.6, 1]) {
                expect(heightAt(-out * reach)).toBe(heightAt(out * reach));
                expect(heightAt(out * reach)).toBeGreaterThan(0);
                expect(heightAt(out * reach)).toBeLessThanOrEqual(rise);
            }
        }
        const texts = new Set(SEEDS.map((seed) => birdText(seeded(seed))));
        expect(texts).toEqual(new Set(['v', '~v~', '^v^', '-v-']));
    });
});

describe('what falls and flies, in characters', () => {
    it('leans a drop of rain alike either way, straight down between', () => {
        for (const slant of [0, 0.05, 0.1, 0.12, 0.2, 0.35])
            expect(dropGlyph(-slant) === '|').toBe(dropGlyph(slant) === '|');
        expect([-0.2, -0.125, 0.1, 0.125, 0.2].map(dropGlyph)).toEqual(['/', '/', '|', '\\', '\\']);
    });

    it('draws a shooting star’s tail behind its head, longer or shorter', () => {
        const texts = SEEDS.map((seed) => meteorText(seeded(seed)));
        for (const text of texts) expect(text).toMatch(/^([-=~·])\1{2,6}[^-=~]$/);
        expect(new Set(texts.map((text) => text.length))).toEqual(new Set([4, 5, 6, 7, 8]));
    });

    it('writes a shape as dense as it fills each character’s place, blank where it is not', () => {
        expect(inCharacters(half, 16, 8, { wide: 4, high: 4 })).toBe('@*  \n@*  '.replaceAll('*', '+'));
        expect(inCharacters(() => false, 8, 8, { wide: 4, high: 4 })).toBe('  \n  ');
    });
});

describe('a line of water', () => {
    it.each(['pixel', 'facets'] as const)('is as long as its characters, blank where they are: %s', (style) => {
        const [wide, high] = [9, 15];
        expect(wavesPath('  ', style, wide, high)).toBe('');
        // Every character the surface and the sea are written with
        for (const char of `${GLYPHS.wave}=`) {
            const path = wavesPath(`  ${char} `, style, wide, high);
            const closed = path.split('z').filter(Boolean);
            expect(closed.length, char).toBeGreaterThan(0);
            const starts = closed.map((each) => numbersOf(each));
            for (const [x, y] of starts as [number, number][]) {
                expect(x, char).toBeGreaterThanOrEqual(2 * wide);
                expect(x, char).toBeLessThanOrEqual(3 * wide);
                expect(y, char).toBeGreaterThan(0);
                expect(y, char).toBeLessThan(high);
            }
        }
    });

    it.each([0, 0.25])('goes up, then down in a wave, level in a dash, its characters spread by %s', (spread) => {
        for (const high of [7, 11, 15, 19, 23]) {
            const wide = (0.6 + spread) * high;
            // In pixels, how high each square is; in low poly, how high the middle of each sliver is
            const heights = (char: string, style: 'pixel' | 'facets') =>
                wavesPath(char, style, wide, high)
                    .split('z')
                    .filter(Boolean)
                    .map((shape) => numbersOf(shape)[style === 'pixel' ? 1 : 3]!);
            const squares = heights('~', 'pixel');
            const [start] = squares;
            const up = squares.findIndex((at) => at < start!);
            const down = squares.findIndex((at) => at > start!);
            expect(up, `up at ${high}`).toBeGreaterThan(0);
            expect(down, `down at ${high}`).toBeGreaterThan(up);
            expect(new Set(heights('-', 'pixel')).size).toBe(1);
            const [first, second] = heights('~', 'facets');
            expect(second! - first!).toBeGreaterThan(0.2 * high);
        }
    });
});
