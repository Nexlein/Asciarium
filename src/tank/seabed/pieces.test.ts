import { describe, expect, it } from 'vitest';
import { seeded } from '../world/chance.ts';
import { GLYPHS } from '../world/glyphs.ts';
import { hasClass, textOf, widthOf } from './grid.ts';
import type { Sprite } from './grid.ts';
import {
    anemoneShape,
    anglesOf,
    bush,
    fan,
    flowers,
    grass,
    rock,
    starfish,
    trinket,
    tubeShape,
    tubes
} from './pieces.ts';

/** Each piece that takes a size, by name. */
const SIZED = {
    bush,
    fan,
    tubes,
    grass,
    flowers: (random: () => number, size: number) => flowers(random, size).open,
    rock: (random: () => number, size: number) => rock(random, size, false).sprite
};
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

/** Every row as long as the others: the grid stays aligned. */
function rectangular(sprite: Sprite): boolean {
    return sprite.length > 0 && sprite.every((line) => line.length === sprite[0]!.length);
}

/** Whether a drawing has cells that take a hue. */
function tinted(sprite: Sprite): boolean {
    return sprite.flat().some((cell) => hasClass(cell, 'tint'));
}

describe('every piece', () => {
    it('is a rectangle of characters with something drawn on its top and bottom rows', () => {
        const all = [
            ...Object.values(SIZED).flatMap((make) =>
                SEEDS.flatMap((seed) => [0, 0.5, 1].map((size) => make(seeded(seed), size)))
            ),
            ...SEEDS.flatMap((seed) => [
                trinket(seeded(seed), seed % 2 === 0),
                flowers(seeded(seed), 1).shut,
                starfish(seeded(seed))
            ])
        ];
        for (const sprite of all) {
            expect(rectangular(sprite), textOf(sprite)).toBe(true);
            expect(
                sprite[0]!.some((cell) => cell.ch !== ' '),
                textOf(sprite)
            ).toBe(true);
            expect(
                sprite.at(-1)!.some((cell) => cell.ch !== ' '),
                textOf(sprite)
            ).toBe(true);
        }
    });

    it('draws the same for the same seed, and grows with its size within its bounds', () => {
        // The largest a piece may be, rows by columns: the floor stays low and light
        const MOST: Record<string, readonly [rows: number, cols: number]> = {
            bush: [8, 15],
            fan: [5, 15],
            tubes: [6, 15],
            grass: [4, 9],
            flowers: [5, 11],
            rock: [10, 34]
        };
        for (const [name, make] of Object.entries(SIZED)) {
            expect(textOf(make(seeded(9), 0.5))).toBe(textOf(make(seeded(9), 0.5)));
            for (const seed of SEEDS) {
                const small = make(seeded(seed), 0);
                const large = make(seeded(seed), 1);
                const [rows, cols] = MOST[name]!;
                expect(large.length, name).toBeLessThanOrEqual(rows);
                expect(widthOf(large), name).toBeLessThanOrEqual(cols);
                expect(small.length * widthOf(small), name).toBeLessThanOrEqual(large.length * widthOf(large));
            }
        }
    });

    it('is built from rules, not picked from a few shapes: forty seeds draw nearly as many shapes', () => {
        const forty = Array.from({ length: 40 }, (_, i) => i + 1);
        const shapes = (make: (random: () => number) => Sprite) =>
            new Set(forty.map((seed) => textOf(make(seeded(seed))))).size;
        for (const [name, make] of Object.entries(SIZED))
            expect(
                shapes((random) => make(random, 0.5)),
                name
            ).toBeGreaterThanOrEqual(30);
        // One or a few characters: fewer shapes to take, still never one of a few
        expect(shapes((random) => trinket(random, true))).toBeGreaterThanOrEqual(5);
        expect(shapes((random) => trinket(random, false))).toBeGreaterThanOrEqual(15);
    });

    it('draws a starfish as one star character, any of them: its arms only in pixels', () => {
        const drawn = new Set(Array.from({ length: 40 }, (_, i) => textOf(starfish(seeded(i + 1)))));
        expect([...drawn].toSorted()).toEqual(Array.from(GLYPHS.star).toSorted());
    });

    it('marks the living ones to take a hue, and leaves the rest in the theme', () => {
        for (const make of [bush, fan, tubes, SIZED.flowers]) expect(tinted(make(seeded(1), 1))).toBe(true);
        for (const seed of SEEDS) expect(tinted(starfish(seeded(seed)))).toBe(true);
        for (const sprite of [rock(seeded(1), 1, false).sprite, grass(seeded(1), 1)])
            expect(tinted(sprite)).toBe(false);
    });
});

describe('tubes', () => {
    it('make any of their pipes the tallest, the others shorter by more or less', () => {
        const drawn = Array.from({ length: 80 }, (_, i) =>
            tubeShape(seeded(i + 1), 1).pipes.map(({ height }) => height)
        );
        const tallest = drawn.map((heights) => heights.indexOf(Math.max(...heights)));
        expect(new Set(tallest)).toEqual(new Set([0, 1, 2, 3]));
        const shares = drawn.flatMap((heights) => heights.map((height) => height / Math.max(...heights)));
        expect(new Set(shares.map((share) => share.toFixed(2))).size).toBeGreaterThan(5);
    });
});

describe('rock', () => {
    it('comes flat or tall for its width, not only small or large', () => {
        const shares = Array.from({ length: 80 }, (_, i) => {
            const { profile } = rock(seeded(i + 1), 0.8, false);
            return Math.max(...profile) / profile.length;
        });
        expect(Math.min(...shares)).toBeLessThan(0.17);
        expect(Math.max(...shares)).toBeGreaterThan(0.25);
    });

    it('gives its height at every column, and a cave only when asked and big enough', () => {
        const big = rock(seeded(3), 1, true);
        expect(big.profile).toHaveLength(widthOf(big.sprite));
        expect(big.cave).toBeDefined();
        const { col, width } = big.cave!;
        expect(
            big.sprite
                .at(-1)!
                .slice(col, col + width)
                .every((cell) => cell.cls === 'cave')
        ).toBe(true);
        expect(rock(seeded(3), 1, false).cave).toBeUndefined();
        expect(rock(seeded(3), 0, true).cave).toBeUndefined();
    });
});

describe('anemoneShape', () => {
    it('fans out five to nine tentacles, up to 66 degrees either side and three rows long, its bead drawn', () => {
        const shapes = Array.from({ length: 60 }, (_, i) => anemoneShape(seeded(i + 1)));
        expect(new Set(shapes.map(({ tentacles }) => tentacles))).toEqual(new Set([5, 6, 7, 8, 9]));
        for (const { spread, length } of shapes) {
            expect(spread).toBeLessThanOrEqual(66);
            expect(length).toBeLessThanOrEqual(3);
        }
        expect(new Set(shapes.map(({ bead, core }) => bead + core)).size).toBeGreaterThan(10);
    });

    it('fans its tentacles out left to right, none past its spread, each a little off its even place', () => {
        for (let seed = 1; seed <= 60; seed++) {
            const shape = anemoneShape(seeded(seed));
            const { tentacles, spread } = shape;
            const gap = (2 * spread) / (tentacles - 1);
            const angles = anglesOf(shape);
            expect(angles).toHaveLength(tentacles);
            const strays = angles.map((angle, i) => (angle + spread) / gap - i);
            for (const stray of strays) expect(Math.abs(stray)).toBeLessThanOrEqual(0.25 + 1e-9);
            expect(Math.max(...angles.map(Math.abs))).toBeLessThanOrEqual(spread);
            for (const [i, angle] of angles.slice(1).entries())
                expect(angle - angles[i]!).toBeGreaterThanOrEqual(gap / 2 - 1e-9);
            expect(new Set(strays.slice(1, -1).map((stray) => stray.toFixed(3))).size).toBeGreaterThan(1);
        }
    });
});
