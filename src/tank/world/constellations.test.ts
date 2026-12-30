// The constellations of a night (src/tank/world/constellations.ts), invented or real. Painted:
// e2e/tank-descent.spec.ts.
import { describe, expect, it } from 'vitest';
import { seeded } from './chance.ts';
import type { Random } from './chance.ts';
import { CELL, INVENTED, REAL_CHANCE, constellations, invented, real, seen } from './constellations.ts';
import type { Constellation } from './constellations.ts';
import { ASCII_ONLY, MOTIF_STYLES, mixOf } from './mix.ts';
import type { Mix, MotifStyle } from './mix.ts';
import { ATLAS } from './star-atlas.ts';
import { STAR } from './stars.ts';
import type { Place } from './stars.ts';

/** A computer's sky, a wide phone's and a narrow one's, in pixels. */
const SKIES = [
    { wide: 1440, high: 250 },
    { wide: 412, high: 280 },
    { wide: 320, high: 170 }
];
const ROOMS = [
    { wide: 342, high: 192 },
    { wide: 152, high: 125 }
];
const SEEDS = Array.from({ length: 300 }, (_, at) => at + 1);
/** Everything in one style. */
const ONLY: Record<MotifStyle, Mix> = {
    ascii: ASCII_ONLY,
    pixel: { ...ASCII_ONLY, ascii: 0, pixel: 1 },
    facets: { ...ASCII_ONLY, ascii: 0, facets: 1 }
};

/** These draws first, then this seed's: the first says whether the first constellation is a real one, the second
 * which. */
function after(draws: readonly number[], seed: number): Random {
    const random = seeded(seed);
    const left = [...draws];
    return () => left.shift() ?? random();
}
/** The draws that make the first constellation this one of the atlas. */
const which = (at: number) => [0, (at + 0.5) / ATLAS.length];
const placeOf = (name: string) => ATLAS.findIndex((each) => each.name === name);
const known = (name: string) => ATLAS[placeOf(name)]!;

const far = ([x, y]: Place, [u, v]: Place) => Math.hypot(u - x, v - y);
/** How far each two stars are, over the farthest two: a shape, whatever its size, its place and its way up. */
function shape(places: readonly Place[]): number[] {
    const apart = places.flatMap((a, at) => places.slice(at + 1).map((b) => far(a, b)));
    const most = Math.max(...apart);
    return apart.map((each) => each / most);
}
const starsOf = ({ stars }: Constellation) => stars.map(({ x, y }): Place => [x, y]);
/** Whether two shapes are one, to a thousandth. */
const isSame = (one: readonly number[], other: readonly number[]) =>
    one.length === other.length && one.every((each, at) => Math.abs(each - other[at]!) < 1e-3);
const SHAPES = ATLAS.map((asterism) => shape(seen(asterism)));
/** Whether a constellation is one of the 88. */
function isReal(one: Constellation): boolean {
    const own = shape(starsOf(one));
    return SHAPES.some((each) => isSame(own, each));
}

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

/** How far a place is from a line between two others. */
function aside([x, y]: Place, [a, b]: Place, [c, d]: Place): number {
    const along = ((x - a) * (c - a) + (y - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2);
    const at = Math.min(Math.max(along, 0), 1);
    return Math.hypot(x - a - at * (c - a), y - b - at * (d - b));
}

/** Which way three places turn: the same however they are turned and sized, the other way in a mirror. */
const turning = ([a, b]: Place, [c, d]: Place, [e, f]: Place) => Math.sign((c - a) * (f - b) - (d - b) * (e - a));

/** The middle of each dash of a constellation's lines. */
function dashesOf({ style, lines }: Constellation): Place[] {
    if (style === 'ascii')
        return lines
            .split('\n')
            .flatMap((row, down) =>
                Array.from(row, (dot, across): Place[] =>
                    dot === ' ' ? [] : [[(across + 0.5) * CELL.wide, (down + 0.5) * CELL.high]]
                ).flat()
            );
    return lines
        .split('z')
        .filter(Boolean)
        .map((path): Place => {
            const numbers = Array.from(path.matchAll(/-?\d+(?:\.\d+)?/g), Number);
            // A square starts at its corner, then says its side; a sliver is its four corners
            if (style === 'pixel') return [numbers[0]! + numbers[2]! / 2, numbers[1]! + numbers[2]! / 2];
            const [xs, ys] = [0, 1].map((from) => numbers.filter((_, at) => at % 2 === from));
            return [xs!.reduce((a, b) => a + b, 0) / 4, ys!.reduce((a, b) => a + b, 0) / 4];
        });
}

describe('constellations', () => {
    it('keeps every star whole in the sky, clear of the horizon, each constellation in its own part of it', () => {
        for (const sky of SKIES)
            for (const seed of SEEDS) {
                const drawn = constellations(seeded(seed), 4, sky, mixOf(seed));
                expect(drawn).toHaveLength(Math.min(4, Math.max(1, Math.floor(sky.wide / 170))));
                let right = 0;
                for (const { left, top, wide, high, stars } of drawn) {
                    expect(left).toBeGreaterThanOrEqual(right);
                    right = left + wide;
                    expect(top).toBeGreaterThanOrEqual(0);
                    expect(top + high).toBeLessThanOrEqual(sky.high * 0.85);
                    for (const { x, y, size } of stars) {
                        expect(Math.min(x, y)).toBeGreaterThanOrEqual(size / 2);
                        expect(x + size / 2).toBeLessThanOrEqual(wide);
                        expect(y + size / 2).toBeLessThanOrEqual(high);
                    }
                }
                expect(right).toBeLessThanOrEqual(sky.wide);
            }
    });

    it('draws none in a sky too low for one', () => {
        expect(constellations(seeded(1), 4, { wide: 900, high: 60 }, ASCII_ONLY)).toEqual([]);
        expect(constellations(seeded(1), 4, { wide: 0, high: 0 }, ASCII_ONLY)).toEqual([]);
    });

    it('draws a real one now and then, each of the 88 in its turn', () => {
        const drawn = SEEDS.flatMap((seed) => constellations(seeded(seed), 4, SKIES[0]!, ASCII_ONLY));
        expect(Math.abs(drawn.filter(isReal).length / drawn.length - REAL_CHANCE)).toBeLessThan(0.05);
        for (const [at, { name }] of ATLAS.entries()) {
            const [first] = constellations(after(which(at), at), 1, SKIES[0]!, ASCII_ONLY);
            expect(isSame(shape(starsOf(first!)), SHAPES[at]!), name).toBe(true);
        }
    });

    it('never draws the same real one twice a night', () => {
        // Every draw a 0: each real, each the first of those left
        const drawn = constellations(() => 0, 4, SKIES[0]!, ASCII_ONLY);
        drawn.forEach((one, at) => expect(isSame(shape(starsOf(one)), SHAPES[at]!), ATLAS[at]!.name).toBe(true));
    });

    it('draws another one each time: its stars, its lines, its size, its place and its style', () => {
        const drawn = SEEDS.map((seed) => constellations(seeded(seed), 1, SKIES[0]!, mixOf(seed))[0]!);
        for (const part of ['left', 'top', 'wide', 'high', 'lines'] as const)
            expect(new Set(drawn.map((each) => each[part])).size, part).toBe(drawn.length);
        for (const style of MOTIF_STYLES) {
            expect(drawn.filter((each) => each.style === style).length).toBeGreaterThan(SEEDS.length / 6);
            expect(drawn.some(({ stars }) => new Set(stars.map((star) => star.style)).size === 3)).toBe(true);
        }
        // From a small one to one five times as wide
        const widths = drawn.map(({ wide }) => wide);
        expect(Math.max(...widths)).toBeGreaterThan(5 * Math.min(...widths));
    });

    it.each(MOTIF_STYLES)('dots or dashes each line between the two stars it joins: %s', (style) => {
        for (const seed of SEEDS.slice(0, 60)) {
            const at = seed % ATLAS.length;
            const [one] = constellations(after(which(at), seed), 1, SKIES[0]!, ONLY[style]);
            const places = starsOf(one!);
            const joined = ATLAS[at]!.links.map(([from, to]) => [places[from]!, places[to]!] as const);
            const dashes = dashesOf(one!);
            expect(one!.style).toBe(style);
            // Within a character of a line, or a pixel or two
            const [off, wide] = style === 'ascii' ? [9.1, 25] : [2, 4];
            for (const dash of dashes) expect(Math.min(...joined.map(([a, b]) => aside(dash, a, b)))).toBeLessThan(off);
            // Two stars far enough apart always have some of it between them
            for (const [a, b] of joined.filter(([from, to]) => far(from, to) > 24))
                expect(Math.min(...dashes.map((dash) => aside(dash, a, b)))).toBeLessThan(wide);
        }
    });

    it('hides no star behind another, but one of a double star, both as faint as can be', () => {
        for (const seed of SEEDS)
            for (const { stars } of constellations(seeded(seed), 4, SKIES[1]!, mixOf(seed)))
                for (const [at, one] of stars.entries())
                    for (const other of stars.slice(at + 1)) {
                        const apart = far([one.x, one.y], [other.x, other.y]);
                        if (apart > 2 * STAR.size.loose[0]) expect((one.size + other.size) / 2).toBeLessThan(apart);
                        else expect(Math.max(one.size, other.size)).toBeLessThanOrEqual(STAR.size.loose[0]);
                    }
    });
});

describe('invented', () => {
    type Drawn = ReturnType<typeof invented>;
    const figures = ROOMS.flatMap((room) => SEEDS.map((seed) => ({ room, ...invented(seeded(seed), room) })));

    const share = (is: (figure: Drawn) => boolean) => figures.filter(is).length / figures.length;

    it('has from four to twenty stars, each number now and then', () => {
        const [least, most] = INVENTED.stars;
        const counts = figures.map(({ places }) => places.length);
        expect(new Set(counts)).toEqual(new Set(Array.from({ length: most - least + 1 }, (_, at) => least + at)));
        // Room enough for them all: as many of ten or more as the draw gives
        expect(counts.filter((count) => count > 12).length / counts.length).toBeGreaterThan(0.38);
    });

    it('sets its stars near one another or far, clear of the others and of their lines, within its room', () => {
        for (const { room, places, links } of figures) {
            const [xs, ys] = [places.map(([x]) => x), places.map(([, y]) => y)];
            expect(Math.max(...xs) - Math.min(...xs)).toBeLessThanOrEqual(room.wide);
            expect(Math.max(...ys) - Math.min(...ys)).toBeLessThanOrEqual(room.high);
            for (const [from, to] of links)
                for (const [at, place] of places.entries())
                    if (at !== from && at !== to)
                        expect(aside(place, places[from]!, places[to]!)).toBeGreaterThanOrEqual(INVENTED.aside - 1e-9);
        }
        const steps = figures.map(({ places, links }) =>
            Math.min(...links.map(([a, b]) => far(places[a]!, places[b]!)))
        );
        expect(Math.min(...steps)).toBeGreaterThan(INVENTED.step.least * INVENTED.apart);
        expect(steps.filter((step) => step < 20).length).toBeGreaterThan(figures.length / 10);
        expect(steps.filter((step) => step > 35).length).toBeGreaterThan(figures.length / 20);
    });

    it('joins them all, once a pair, no line crossing another, some with a branch or a loop', () => {
        for (const { places, links } of figures) {
            // Each star joined to one before it, then maybe a loop
            links.slice(0, places.length - 1).forEach(([from, to], at) => {
                expect(to).toBe(at + 1);
                expect(from).toBeLessThan(to);
            });
            const lines = links.map(([from, to]) => [places[from]!, places[to]!] as const);
            for (const [at, line] of lines.entries())
                for (const other of lines.slice(at + 1)) expect(meet(line, other)).toBe(false);
            expect(new Set(links.map((link) => link.toSorted((a, b) => a - b).join(' '))).size).toBe(links.length);
        }
        const loops = share(({ places, links }) => links.length === places.length);
        const branches = share(({ links }) => links.some(([from, to], at) => at > 0 && from < to - 1));
        for (const some of [loops, branches]) {
            expect(some).toBeGreaterThan(0.05);
            expect(some).toBeLessThan(0.95);
        }
    });
});

describe('real', () => {
    const ROOM = ROOMS[0]!;

    it('is seen from the Earth, north up: Betelgeuse above Rigel and on its left, the Cross’s head above its foot', () => {
        const orion = known('Ori');
        const brightest = orion.stars
            .map(({ magnitude }, at) => ({ magnitude, at }))
            .toSorted((a, b) => a.magnitude - b.magnitude);
        const places = seen(orion);
        const [rigel, betelgeuse] = [places[brightest[0]!.at]!, places[brightest[1]!.at]!];
        expect(betelgeuse[0]).toBeLessThan(rigel[0]);
        expect(betelgeuse[1]).toBeLessThan(rigel[1]);
        const [, , foot, head] = seen(known('Cru'));
        expect(head![1]).toBeLessThan(foot![1]);
    });

    it('keeps the true distances: those of the Plough’s and the Cross’s stars on the sky, to two hundredths', () => {
        const RADIANS = Math.PI / 180;
        for (const name of ['Cru', 'UMa', 'Cas']) {
            const { stars } = known(name);
            const angles = stars.flatMap((a, at) =>
                stars.slice(at + 1).map((b) => {
                    const [up, over] = [a.declination * RADIANS, b.declination * RADIANS];
                    const turn = (a.ascension - b.ascension) * RADIANS;
                    return Math.acos(Math.sin(up) * Math.sin(over) + Math.cos(up) * Math.cos(over) * Math.cos(turn));
                })
            );
            shape(seen(known(name))).forEach((each, at) =>
                expect(Math.abs(each - angles[at]! / Math.max(...angles)), name).toBeLessThan(0.02)
            );
        }
    });

    it('comes any way up and of any size, within its room, never in a mirror', () => {
        const orion = known('Ori');
        const flat = seen(orion);
        const quarters = new Set<number>();
        const sizes = SEEDS.map((seed) => {
            const { places } = real(seeded(seed), orion, ROOM);
            for (let at = 0; at + 2 < places.length; at++)
                expect(turning(places[at]!, places[at + 1]!, places[at + 2]!)).toBe(
                    turning(flat[at]!, flat[at + 1]!, flat[at + 2]!)
                );
            const [a, b] = [places[0]!, places[1]!];
            quarters.add(Math.floor(Math.atan2(b[1] - a[1], b[0] - a[0]) / (Math.PI / 4)));
            return Math.max(...places.map(([x]) => x)) - Math.min(...places.map(([x]) => x));
        });
        expect(quarters.size).toBe(8);
        expect(Math.max(...sizes)).toBeLessThanOrEqual(ROOM.wide);
        expect(Math.max(...sizes)).toBeGreaterThan(1.5 * Math.min(...sizes));
    });

    it('has its brightest stars the brightest', () => {
        const { lights } = real(seeded(1), known('CMa'), ROOM);
        expect(lights.indexOf(Math.max(...lights))).toBe(1);
        for (const asterism of ATLAS)
            for (const light of real(seeded(1), asterism, ROOM).lights) {
                expect(light).toBeGreaterThanOrEqual(0);
                expect(light).toBeLessThanOrEqual(1);
            }
    });
});
