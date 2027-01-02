// The constellations of a night (src/tank/world/sky/constellations.ts), invented or real. Painted:
// e2e/tank-descent.spec.ts.
import { describe, expect, it } from 'vitest';
import { seeded } from '../chance.ts';
import type { Random } from '../chance.ts';
import { INVENTED, constellations, invented, real, seen } from './constellations.ts';
import type { Constellation } from './constellations.ts';
import { ASCII_ONLY, MOTIF_STYLES, mixOf } from '../mix.ts';
import type { Mix, MotifStyle } from '../mix.ts';
import { ATLAS } from './star-atlas.ts';
import type { Place } from '../geometry.ts';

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

/** These draws first, then this seed's: the first says how wide the first constellation's part of the sky is, where
 * there is one alone, the second whether it is a real one, the third which. */
function after(draws: readonly number[], seed: number): Random {
    const random = seeded(seed);
    const left = [...draws];
    return () => left.shift() ?? random();
}
/** The draws that make the first constellation this one of the atlas. */
const which = (at: number) => [0.5, 0, (at + 0.5) / ATLAS.length];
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
const pathOf = ({ lines }: Constellation) => (lines.style === 'ascii' ? '' : lines.path);
function dashesOf({ lines }: Constellation): Place[] {
    if (lines.style === 'ascii') return lines.middles;
    return lines.path
        .split('z')
        .filter(Boolean)
        .map((path): Place => {
            const numbers = Array.from(path.matchAll(/-?\d+(?:\.\d+)?/g), Number);
            // A square starts at its corner, then says its side; a sliver is its four corners
            if (lines.style === 'pixel') return [numbers[0]! + numbers[2]! / 2, numbers[1]! + numbers[2]! / 2];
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
                // To a rounding: a figure may take all the height there is
                let right = -1e-9;
                for (const { left, top, wide, high, stars } of drawn) {
                    expect(left).toBeGreaterThanOrEqual(right);
                    right = left + wide;
                    expect(top).toBeGreaterThanOrEqual(-1e-9);
                    expect(top + high).toBeLessThanOrEqual(sky.high * 0.85);
                    for (const { x, y, size } of stars) {
                        expect(Math.min(x, y)).toBeGreaterThanOrEqual(size / 2);
                        expect(x + size / 2).toBeLessThanOrEqual(wide);
                        expect(y + size / 2).toBeLessThanOrEqual(high);
                    }
                }
                expect(right).toBeLessThanOrEqual(sky.wide + 1e-9);
            }
    });

    it('gives them more room in a very wide sky, and one more room than another', () => {
        const widest = (sky: (typeof SKIES)[number]) =>
            Math.max(
                ...SEEDS.flatMap((seed) => constellations(seeded(seed), 4, sky, ASCII_ONLY)).map(({ wide }) => wide)
            );
        expect(widest({ wide: 2560, high: 600 })).toBeGreaterThan(1.3 * widest({ wide: 1280, high: 600 }));
        // Side by side in equal parts, none would start past the first half of its own
        const second = SEEDS.map((seed) => constellations(seeded(seed), 2, SKIES[0]!, ASCII_ONLY)[1]!.left);
        expect(Math.min(...second)).toBeLessThan(SKIES[0]!.wide * 0.45);
    });

    it('draws none in a sky too low for one', () => {
        expect(constellations(seeded(1), 4, { wide: 900, high: 60 }, ASCII_ONLY)).toEqual([]);
        expect(constellations(seeded(1), 4, { wide: 0, high: 0 }, ASCII_ONLY)).toEqual([]);
    });

    it('draws a real one now and then, each of the 88 in its turn', () => {
        const drawn = SEEDS.flatMap((seed) => constellations(seeded(seed), 4, SKIES[0]!, ASCII_ONLY));
        expect(Math.abs(drawn.filter(isReal).length / drawn.length - 0.35)).toBeLessThan(0.05);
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
            expect(new Set(drawn.map((each) => JSON.stringify(each[part]))).size, part).toBe(drawn.length);
        for (const style of MOTIF_STYLES) {
            expect(drawn.filter((each) => each.lines.style === style).length).toBeGreaterThan(SEEDS.length / 6);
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
            expect(one!.lines.style).toBe(style);
            // On a line, or a pixel off it
            for (const dash of dashes) expect(Math.min(...joined.map(([a, b]) => aside(dash, a, b)))).toBeLessThan(2);
            // Two stars far enough apart always have some of it between them
            for (const [a, b] of joined.filter(([from, to]) => far(from, to) > 24))
                expect(Math.min(...dashes.map((dash) => aside(dash, a, b)))).toBeLessThan(2);
        }
    });

    it.each(MOTIF_STYLES)(
        'fills a line from one star to the other, its dashes evenly apart, near or far: %s',
        (style) => {
            const gaps = SEEDS.slice(0, 80).map((seed) => {
                // The Lesser Dog: two stars, one line
                const [dog] = constellations(after(which(placeOf('CMi')), seed), 1, SKIES[0]!, ONLY[style]);
                const [from, to] = dog!.stars.map(({ x, y, size }) => ({ size, at: [x, y] as const }));
                const dashes = dashesOf(dog!);
                const apart = dashes.slice(1).map((dash, at) => far(dash, dashes[at]!));
                const free = far(from!.at, to!.at) - (from!.size + to!.size) / 2;
                if (apart.length === 0) return 0;
                const every = apart.reduce((sum, each) => sum + each, 0) / apart.length;
                for (const each of apart) expect(Math.abs(each - every)).toBeLessThan(3);
                expect(dashes.length * every).toBeGreaterThan(free - 2 * every - 6);
                expect(dashes.length * every).toBeLessThan(free + every);
                return every;
            });
            const some = gaps.filter((gap) => gap > 0);
            expect(some.length).toBeGreaterThan(20);
            expect(Math.max(...some)).toBeGreaterThan(1.6 * Math.min(...some));
        }
    );

    it('draws a dash closed: a square in pixels, a sliver along its line in low poly', () => {
        for (const seed of SEEDS.slice(0, 40)) {
            const [pixel, facets] = (['pixel', 'facets'] as const).map(
                (style) => constellations(after(which(placeOf('CMi')), seed), 1, SKIES[0]!, ONLY[style])[0]!
            );
            expect(pathOf(pixel!)).toMatch(/^(M\d+ \d+h2v2h-2z)+$/);
            const [a, b] = starsOf(facets!) as [Place, Place];
            for (const path of pathOf(facets!).split('z').filter(Boolean)) {
                const [x, y, , , u, v] = Array.from(path.matchAll(/-?\d+(?:\.\d+)?/g), Number);
                const [dash, line] = [[u! - x!, v! - y!] as const, [b[0] - a[0], b[1] - a[1]] as const];
                const turn = (dash[0] * line[1] - dash[1] * line[0]) / Math.hypot(...dash) / Math.hypot(...line);
                expect(Math.abs(turn)).toBeLessThan(0.1);
            }
        }
    });

    it('has each star as large as it is bright: Sirius the largest of its own', () => {
        const at = placeOf('CMa');
        const dogs = SEEDS.map((seed) => constellations(after(which(at), seed), 1, SKIES[0]!, mixOf(seed))[0]!);
        const mean = (star: number) => dogs.reduce((sum, { stars }) => sum + stars[star]!.size, 0) / dogs.length;
        const { stars } = ATLAS[at]!;
        const order = stars.map((_, star) => star).toSorted((a, b) => stars[a]!.magnitude - stars[b]!.magnitude);
        expect(stars[order[0]!]!.magnitude).toBeLessThan(-1);
        for (const star of order.slice(1)) expect(mean(order[0]!)).toBeGreaterThan(1.2 * mean(star));
    });

    it('hides no star behind another, but one of a double star, both as faint as can be', () => {
        for (const seed of SEEDS)
            for (const { stars } of constellations(seeded(seed), 4, SKIES[1]!, mixOf(seed)))
                for (const [at, one] of stars.entries())
                    for (const other of stars.slice(at + 1)) {
                        const apart = far([one.x, one.y], [other.x, other.y]);
                        // From one's middle to the other's, half of each at most
                        if (apart > 2) expect((one.size + other.size) / 2).toBeLessThanOrEqual(apart + 1e-9);
                        else expect(Math.max(one.size, other.size)).toBeLessThanOrEqual(2);
                    }
    });
});

describe('invented', () => {
    type Drawn = ReturnType<typeof invented>;
    const figures = ROOMS.flatMap((room) => SEEDS.map((seed) => ({ room, ...invented(seeded(seed), room) })));

    const share = (is: (figure: Drawn) => boolean) => figures.filter(is).length / figures.length;

    it('has from four to twenty stars, each number now and then', () => {
        const counts = figures.map(({ places }) => places.length);
        expect(new Set(counts)).toEqual(new Set(Array.from({ length: 17 }, (_, at) => 4 + at)));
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
        expect(loops).toBeGreaterThan(0.08);
        expect(loops).toBeLessThan(0.4);
        expect(branches).toBeGreaterThan(0.3);
        expect(branches).toBeLessThan(0.95);
    });

    it('goes straight on or winds, some stars bright and some faint, more or fewer of them from one to another', () => {
        // The middle one of its turns, each way as much, in radians: with one turn for all of them, hardly any would be
        // under 0.3
        const turns = figures
            .filter(({ places }) => places.length >= 12)
            .map(({ places }) => {
                const ways = places.slice(1).map(([x, y], at) => Math.atan2(y - places[at]![1], x - places[at]![0]));
                const each = ways.slice(1).map((way, at) => 2 * Math.abs(Math.asin(Math.sin((way - ways[at]!) / 2))));
                return each.toSorted((a, b) => a - b)[Math.floor(each.length / 2)]!;
            });
        expect(turns.filter((turn) => turn < 0.3).length / turns.length).toBeGreaterThan(0.03);
        expect(turns.filter((turn) => turn > 1).length / turns.length).toBeGreaterThan(0.2);
        const means = figures.map(({ lights }) => lights.reduce((sum, light) => sum + light, 0) / lights.length);
        expect(Math.min(...means)).toBeLessThan(0.3);
        expect(Math.max(...means)).toBeGreaterThan(0.6);
        for (const { lights } of figures) expect(new Set(lights).size).toBe(lights.length);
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

    it('is the sky seen from its middle, flat: every distance of all 88, those either side of 0 hours too', () => {
        const RADIANS = Math.PI / 180;
        type Way = readonly [number, number, number];
        const dot = (a: Way, b: Way) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
        for (const asterism of ATLAS) {
            const ways = asterism.stars.map(({ ascension, declination }): Way => {
                const [east, up] = [ascension * RADIANS, declination * RADIANS];
                return [Math.cos(up) * Math.cos(east), Math.cos(up) * Math.sin(east), Math.sin(up)];
            });
            const sum = ([0, 1, 2] as const).map((axis) => ways.reduce((all, way) => all + way[axis], 0));
            const long = Math.hypot(...sum);
            const middle = sum.map((each) => each / long) as unknown as Way;
            const places = seen(asterism);
            for (const [at, one] of ways.entries())
                for (const [other, two] of ways.entries()) {
                    // What a chord of the sphere becomes, seen from the point across it
                    const chord = Math.hypot(one[0] - two[0], one[1] - two[1], one[2] - two[2]);
                    const flat = chord / Math.sqrt((1 + dot(one, middle)) * (1 + dot(two, middle)));
                    expect(Math.abs(far(places[at]!, places[other]!) - flat), asterism.name).toBeLessThan(1e-9);
                }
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
