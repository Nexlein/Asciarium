// The constellations of a clear night, invented or now and then real (src/tank/world/constellations.ts). Painted:
// e2e/tank-descent.spec.ts.
import { describe, expect, it } from 'vitest';
import { seeded } from './chance.ts';
import type { Random } from './chance.ts';
import { CELL_RATIO, REAL, REAL_CHANCE, constellations, invented } from './constellations.ts';
import type { Constellation } from './constellations.ts';
import { GLYPHS } from './glyphs.ts';

const ROOMS = [
    { columns: 30, rows: 10 },
    { columns: 19, rows: 8 }
];
const SEEDS = Array.from({ length: 300 }, (_, at) => at + 1);

/** These draws first, then this seed's. The first says whether the first constellation is a real one, the second
 * which. */
function after(draws: readonly number[], seed: number): Random {
    const random = seeded(seed);
    const left = [...draws];
    return () => left.shift() ?? random();
}

/** A sequence that makes the first constellation a real one, then this seed's. */
const sure = (seed: number) => after([0], seed);

/** A real one the way up it is seen, without its lean. */
function upright(name: string, southern: boolean): Constellation['stars'] {
    const known = REAL.filter(({ half }) => half === 'both' || half === (southern ? 'south' : 'north'));
    const which = (known.findIndex((each) => each.name === name) + 0.5) / known.length;
    return constellations(after([0, which, 0.5], 1), 1, ROOMS[0]!, southern)[0]!.stars;
}

type Place = readonly [number, number];
/** Whether the lines from a to b and from c to d cross, by where they meet along each. */
function meet([a, b]: readonly [Place, Place], [c, d]: readonly [Place, Place]): boolean {
    const [ab, cd] = [
        [b[0] - a[0], b[1] - a[1]],
        [d[0] - c[0], d[1] - c[1]]
    ] as const;
    const turn = ab[0] * cd[1] - ab[1] * cd[0];
    if (turn === 0) return false;
    const [x, y] = [c[0] - a[0], c[1] - a[1]];
    const along = [(x * cd[1] - y * cd[0]) / turn, (x * ab[1] - y * ab[0]) / turn];
    return along.every((share) => share > 1e-6 && share < 1 - 1e-6);
}

/** How far apart its two farthest stars are over its two nearest, whatever its size and its lean. */
function spread({ stars }: Constellation): number {
    const apart = stars.flatMap((a, at) =>
        stars.slice(at + 1).map((b) => Math.hypot(a.column - b.column, (a.row - b.row) * CELL_RATIO))
    );
    return Math.max(...apart) / Math.min(...apart);
}

describe('constellations', () => {
    it('keeps each in its room, its stars in it, its lines as many characters as it has rows and columns', () => {
        for (const room of ROOMS)
            for (const seed of SEEDS)
                for (const draw of [seeded(seed), sure(seed)])
                    for (const { columns, rows, lines, stars } of constellations(draw, 2, room, seed % 2 === 0)) {
                        expect(columns).toBeLessThanOrEqual(room.columns);
                        expect(rows).toBeLessThanOrEqual(room.rows);
                        const text = lines.split('\n');
                        expect(text).toHaveLength(rows);
                        for (const row of text) expect(row).toHaveLength(columns);
                        for (const { glyph, column, row } of stars) {
                            expect(GLYPHS.starhead).toContain(glyph);
                            expect(column).toBeGreaterThanOrEqual(0);
                            expect(row).toBeGreaterThanOrEqual(0);
                            // The character under a star, and no dot of a line in it
                            expect(text[Math.min(Math.floor(row + 0.5), rows - 1)]![Math.round(column)]).toBe(' ');
                        }
                    }
    });

    it('invents four to eight stars, clear of one another, all joined, no line crossing another', () => {
        const figures = SEEDS.flatMap((seed) => ROOMS.map((room) => invented(seeded(seed), room)));
        for (const { places, links } of figures) {
            expect(places.length).toBeGreaterThanOrEqual(4);
            expect(places.length).toBeLessThanOrEqual(8);
            for (const [at, [x, y]] of places.entries())
                for (const [u, v] of places.slice(at + 1)) expect(Math.hypot(x - u, y - v)).toBeGreaterThanOrEqual(3.2);
            // Each star joined to one before it, then maybe a loop: a line of its own, not one drawn twice
            links.slice(0, places.length - 1).forEach(([from, to], at) => {
                expect(to).toBe(at + 1);
                expect(from).toBeLessThan(to);
            });
            const lines = links.map(([from, to]) => [places[from]!, places[to]!] as const);
            for (const [at, line] of lines.entries())
                for (const other of lines.slice(at + 1)) expect(meet(line, other)).toBe(false);
            expect(new Set(links.map((link) => link.toSorted((a, b) => a - b).join(' '))).size).toBe(links.length);
        }
        const share = (is: (figure: (typeof figures)[number]) => boolean) => figures.filter(is).length / figures.length;
        const loops = share(({ places, links }) => links.length === places.length);
        const branches = share(({ links }) => links.some(([from, to], at) => at > 0 && from < to - 1));
        for (const some of [loops, branches]) {
            expect(some).toBeGreaterThan(0.1);
            expect(some).toBeLessThan(0.9);
        }
    });

    it('dots a line between each two stars it joins, on the way from one to the other', () => {
        const [figure] = constellations(after([0, 0.9, 0.5], 1), 1, ROOMS[0]!, true);
        const { stars, lines } = figure!;
        const { joined } = REAL.find(({ name }) => name === 'the Scorpion')!;
        expect(stars).toHaveLength(9);
        const dots = lines
            .split('\n')
            .flatMap((text, row) => Array.from(text, (dot, column) => ({ dot, column, row })));
        for (const { column, row } of dots.filter(({ dot }) => dot !== ' ')) {
            // Within a character of one of the lines
            const near = joined.split(' ').map((pair) => {
                const [a, b] = [stars[Number(pair[0])]!, stars[Number(pair[1])]!];
                const [wide, high] = [b.column - a.column, (b.row - a.row) * CELL_RATIO];
                const [x, y] = [column - a.column, (row - a.row) * CELL_RATIO];
                const along = Math.min(Math.max((x * wide + y * high) / (wide ** 2 + high ** 2), 0), 1);
                return Math.hypot(x - along * wide, y - along * high);
            });
            expect(Math.min(...near)).toBeLessThan(1.2);
        }
        expect(dots.filter(({ dot }) => dot !== ' ').length).toBeGreaterThan(8);
    });

    it('invents another each time', () => {
        const drawn = SEEDS.map((seed) => JSON.stringify(constellations(seeded(seed), 1, ROOMS[0]!, false)));
        expect(new Set(drawn).size).toBe(drawn.length);
    });

    it('draws a real one now and then, one a night at most', () => {
        // The Scorpion alone has nine stars
        const nines = (draw: number) =>
            SEEDS.filter((seed) => constellations(after([draw], seed), 1, ROOMS[0]!, true)[0]!.stars.length === 9);
        expect(nines(REAL_CHANCE - 1e-6).length).toBeGreaterThan(SEEDS.length / 5);
        expect(nines(REAL_CHANCE)).toEqual([]);
        // Every draw a 0, each would be real: only the first is, which has a known number of stars
        const [first, ...others] = constellations(() => 0, 3, ROOMS[0]!, false);
        expect(first!.stars).toHaveLength(REAL[0]!.stars.length);
        for (const other of others) expect(other.stars.length).not.toBe(REAL[0]!.stars.length);
    });

    it('shows each half of the world its own real ones', () => {
        for (const [half, southern] of [
            ['north', false],
            ['south', true]
        ] as const) {
            const seen = SEEDS.map((seed) => constellations(sure(seed), 1, ROOMS[0]!, southern)[0]!.stars.length);
            const known = REAL.filter((each) => each.half === half || each.half === 'both');
            expect(new Set(seen), half).toEqual(new Set(known.map(({ stars }) => stars.length)));
        }
    });

    it('draws Orion as each half sees it: Betelgeuse up on the left in the north, the other way in the south', () => {
        for (const southern of [false, true]) {
            const stars = upright('Orion', southern);
            const [betelgeuse, rigel] = [stars[0]!, stars[6]!];
            expect(betelgeuse.row < rigel.row).toBe(!southern);
            expect(betelgeuse.column < rigel.column).toBe(!southern);
        }
    });

    it('draws the Southern Cross head up, its brighter arm on the left: seen facing south, round its pole', () => {
        const [foot, head, left, right] = upright('the Southern Cross', true);
        expect(head!.row).toBeLessThan(foot!.row);
        expect(left!.column).toBeLessThan(right!.column);
    });

    it('draws a real one with its true shape: the Southern Cross about as wide as high, whatever its lean', () => {
        const crosses = SEEDS.map((seed) => constellations(sure(seed), 1, ROOMS[0]!, true)[0]!).filter(
            ({ stars }) => stars.length === 4
        );
        expect(crosses.length).toBeGreaterThan(50);
        // Six degrees from head to foot, a little under three between its two nearest
        for (const cross of crosses) {
            expect(spread(cross)).toBeGreaterThan(1.5);
            expect(spread(cross)).toBeLessThan(2.6);
        }
    });
});

describe('REAL', () => {
    it('joins stars it has, all of them, once a pair', () => {
        for (const { name, stars, joined } of REAL) {
            const pairs = joined.split(' ');
            expect(new Set(pairs).size, name).toBe(pairs.length);
            const used = new Set(pairs.flatMap((pair) => Array.from(pair, Number)));
            expect(
                [...used].toSorted((a, b) => a - b),
                name
            ).toEqual(stars.map((_, at) => at));
        }
    });
});
