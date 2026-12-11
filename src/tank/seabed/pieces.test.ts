import { describe, expect, it } from 'vitest';
import { seeded } from '../sim.ts';
import { textOf, widthOf } from './grid.ts';
import type { Sprite } from './grid.ts';
import { bottle, brain, bush, edge, fan, flowers, grass, rock, starfish, trinket, tubes } from './pieces.ts';

/** Each piece that takes a size, by name. */
const SIZED = {
    brain,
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
    return sprite.flat().some((cell) => cell.cls.split(' ').includes('tint'));
}

describe('every piece', () => {
    it('is a rectangle of characters with something drawn on its top and bottom rows', () => {
        const all = [
            ...Object.values(SIZED).flatMap((make) =>
                SEEDS.flatMap((seed) => [0, 0.5, 1].map((size) => make(seeded(seed), size)))
            ),
            ...SEEDS.flatMap((seed) => [bottle(seeded(seed)), trinket(seeded(seed)), flowers(seeded(seed), 1).shut]),
            starfish()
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
            brain: [3, 11],
            bush: [8, 15],
            fan: [5, 15],
            tubes: [6, 15],
            grass: [4, 9],
            flowers: [5, 11],
            rock: [8, 34]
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

    it('takes another shape from another seed', () => {
        const pieces = { ...SIZED, bottle, trinket };
        for (const [name, make] of Object.entries(pieces)) {
            const looks = new Set(SEEDS.map((seed) => textOf(make(seeded(seed), 0.5))));
            expect(looks.size, name).toBeGreaterThan(1);
        }
    });

    it('marks the living ones to take a hue, and leaves the rest in the theme', () => {
        for (const make of [brain, bush, fan, tubes, SIZED.flowers]) expect(tinted(make(seeded(1), 1))).toBe(true);
        expect(tinted(starfish())).toBe(true);
        for (const sprite of [rock(seeded(1), 1, false).sprite, bottle(seeded(1)), grass(seeded(1), 1)])
            expect(tinted(sprite)).toBe(false);
    });
});

describe('rock', () => {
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

describe('bottle', () => {
    it('stands upright, its cork on top, its message rolled inside over its foot', () => {
        for (const seed of SEEDS) {
            const sprite = bottle(seeded(seed));
            expect([4, 5]).toContain(sprite.length);
            expect(sprite[0]!.some((cell) => cell.cls === 'cork')).toBe(true);
            expect(textOf([sprite.at(-1)!])).toBe('╰─╯');
            expect(sprite.at(-2)!.some((cell) => cell.cls === 'paper' && cell.ch !== ' ')).toBe(true);
        }
    });
});

describe('edge', () => {
    it('draws a line low or high in its row', () => {
        expect([0, 0.3, 0.6, 0.9].map(edge).join('')).toBe("_.-'");
    });
});
