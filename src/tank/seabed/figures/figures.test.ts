import { describe, expect, it } from 'vitest';
import { seeded } from '../../world/chance.ts';
import type { Random } from '../../world/chance.ts';
import type { Rows } from '../../pixel-art/rows.ts';
import { tubeShape } from '../pieces.ts';
import type { Figure } from '../pixels.ts';
import { THINGS } from '../things.ts';
import { starFigure, starShape, tubeFigure } from '../twins.ts';
import * as animals from './animals.ts';
import * as shells from './shells.ts';
import * as shrimpFile from './shrimp.ts';
import * as wreck from './wreck.ts';

const { clam, pebbles } = shells;
const { shrimp } = shrimpFile;
const { bottle, chest } = wreck;
const SHAPES = { ...animals.SHAPES, ...shells.SHAPES, ...shrimpFile.SHAPES, ...wreck.SHAPES };

/** Every figure drawn, by name: each a generator. */
const MAKERS = Object.entries(THINGS).map(([name, { pixel }]): [string, (random: Random) => Figure] => [name, pixel]);
const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);
/** Each figure drawn from every seed, by name. */
const DRAWN = new Map(MAKERS.map(([name, make]) => [name, SEEDS.map((seed) => make(seeded(seed)))]));
/** Every figure from every seed, with the twins in pixels, each named. */
const ALL: [string, Figure][] = [
    ...[...DRAWN].flatMap(([name, list]) => list.map((figure, i): [string, Figure] => [`${name} ${i + 1}`, figure])),
    ...SEEDS.flatMap((seed): [string, Figure][] => [
        [`starfish ${seed}`, starFigure(starShape(seeded(seed)), (seed * 37) % 360)],
        [`tubes ${seed}`, tubeFigure(tubeShape(seeded(seed), (seed % 5) / 4), (seed * 53) % 360)]
    ])
];

/** The most a figure may take, in pixels across and down: about its hand-drawn size, so it fits the floor's room. */
const BOUNDS: Readonly<Record<string, { wide: number; high: number }>> = {
    anchor: { wide: 15, high: 18 },
    bottle: { wide: 9, high: 26 },
    chest: { wide: 18, high: 14 },
    clam: { wide: 15, high: 13 },
    cockle: { wide: 11, high: 7 },
    crab: { wide: 22, high: 12 },
    hermit: { wide: 14, high: 10 },
    pebbles: { wide: 23, high: 6 },
    scallop: { wide: 17, high: 11 },
    seahorse: { wide: 10, high: 18 },
    shrimp: { wide: 28, high: 21 },
    snail: { wide: 16, high: 12 },
    spiral: { wide: 11, high: 11 },
    urchin: { wide: 17, high: 9 }
};

/** The letters a figure fills its outline with: each pixel of them closed in, by an outline or by its own kind. */
const INSIDE: Readonly<Record<string, string>> = {
    // Its ring's band round the hole, as drawn
    anchor: 'l',
    clam: 'ls',
    cockle: 'ls',
    crab: 'rl',
    hermit: 'slr',
    scallop: 'ls',
    seahorse: 'yl',
    shrimp: 'rLdqkK',
    snail: 'sl',
    spiral: 'ls',
    urchin: 'pl'
};

/** The figures `name` draws from every seed. */
function drawnBy(name: string): Figure[] {
    return DRAWN.get(name)!;
}

/** Whether every pixel of these letters has no clear pixel and no edge across from it: its outline is closed. */
function closed(rows: Rows, letters: string): boolean {
    const at = (x: number, y: number) => rows[y]?.[x] ?? '.';
    return rows.every((row, y) =>
        Array.from(row).every(
            (letter, x) =>
                !letters.includes(letter) ||
                [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)].every((next) => next !== '.')
        )
    );
}

/** Whether a drawing is the same mirrored. */
function symmetric(rows: Rows): boolean {
    return rows.every((row) => row === Array.from(row).toReversed().join(''));
}

/** How far a drawing's pixels reach across a row, from the first to the last. */
function reach(row: string): number {
    return row.replaceAll('.', ' ').trim().length;
}

/** The first row a letter is drawn on. */
function topOf(rows: Rows, letter: string): number {
    return rows.findIndex((row) => row.includes(letter));
}

/** The first column a letter is drawn in, from the left. */
function column(rows: Rows, letter: string): number {
    return Math.min(...rows.map((row) => row.indexOf(letter)).filter((x) => x >= 0));
}

/** How many pixels of a letter a drawing has. */
function countIn(rows: Rows, letter: string): number {
    return rows.join('').split(letter).length - 1;
}

describe('every figure', () => {
    it('is drawn by a generator, no fixed drawing left', () => {
        expect(MAKERS.map(([name]) => name).toSorted()).toEqual(Object.keys(BOUNDS).toSorted());
        for (const value of Object.values({ ...animals, ...shells, ...shrimpFile, ...wreck }))
            expect(typeof value === 'object' && 'poses' in value).toBe(false);
    });

    it('has poses of one size, each standing on its foot row, no clear column at its sides', () => {
        for (const [name, { poses }] of ALL) {
            const [first] = poses;
            for (const rows of poses) {
                expect(rows, name).toHaveLength(first.length);
                for (const row of rows) expect(row, name).toHaveLength(first[0]!.length);
                // None hangs over the sand
                expect(rows.at(-1), name).toMatch(/[^.]/);
            }
            // Its width is what it shows
            const all = poses.flat();
            expect(
                all.some((row) => row[0] !== '.'),
                name
            ).toBe(true);
            expect(
                all.some((row) => row.at(-1) !== '.'),
                name
            ).toBe(true);
        }
    });

    it('colours every letter it draws, each once, in a dye or fixed', () => {
        for (const [name, { poses, dyes, fixed = {} }] of ALL) {
            const letters = new Set(poses.flatMap((rows) => rows.flatMap((row) => Array.from(row))));
            letters.delete('.');
            const coloured = [...dyes.flatMap(({ tones }) => Object.keys(tones)), ...Object.keys(fixed)];
            expect(new Set(coloured).size, name).toBe(coloured.length);
            for (const letter of letters) expect(coloured, `${name} ${letter}`).toContain(letter);
            for (const [letter, value] of Object.entries(fixed))
                expect(value, `${name} ${letter}`).toMatch(/^#[0-9a-f]{6}$/);
            for (const { hues } of dyes) for (const [from, to] of hues) expect(from, name).toBeLessThan(to);
        }
    });

    it('stays within its size, in pixels', () => {
        for (const [name, list] of DRAWN)
            for (const { poses } of list) {
                expect(poses[0][0]!.length, name).toBeLessThanOrEqual(BOUNDS[name]!.wide);
                expect(poses[0].length, name).toBeLessThanOrEqual(BOUNDS[name]!.high);
            }
    });

    it('is drawn the same from one seed, and in many ways from forty', () => {
        for (const [name, make] of MAKERS) {
            expect(make(seeded(7)), name).toEqual(make(seeded(7)));
            const looks = new Set(drawnBy(name).map(({ poses }) => poses.map((rows) => rows.join('/')).join('|')));
            expect(looks.size, name).toBeGreaterThanOrEqual(8);
        }
    });

    // Their parts drawn, not only their sizes (docs/adr/0060-figures-drawn-from-enough-parts-to-seldom-repeat.md);
    // the pebbles aside: one small pebble is drawn often, and is only a pebble. A test each: together they can pass
    // the time limit on a busy machine
    it.each(MAKERS.filter(([name]) => name !== 'pebbles'))(
        'draws the %s in so many ways that one seldom comes back',
        (_, make) => {
            const counts = new Map<string, number>();
            for (let seed = 1; seed <= 400; seed++) {
                const key = make(seeded(seed))
                    .poses.map((rows) => rows.join('/'))
                    .join('|');
                counts.set(key, (counts.get(key) ?? 0) + 1);
            }
            expect(counts.size).toBeGreaterThan(100);
            expect(Math.max(...counts.values()) / 400).toBeLessThanOrEqual(0.03);
        }
    );

    it('draws the bottle in each of its widths', () => {
        const widths = new Set(Array.from({ length: 400 }, (_, seed) => bottle(seeded(seed + 1)).poses[0][0]!.length));
        expect(widths).toEqual(new Set([7, 8, 9]));
    });

    it('keeps a part within what holds it, by its ranges', () => {
        // A clam's pearl no taller than it gapes, an anchor's flukes three rows under its stock at least
        expect(SHAPES.clam.pearl[1]).toBeLessThanOrEqual(SHAPES.clam.gape[0]);
        expect(SHAPES.anchor.curve[1]).toBeLessThanOrEqual(SHAPES.anchor.shank[0] - 3);
        // A cockle's ribs fan from under the middle of its first row, so its two sides stay alike
        expect(SHAPES.cockle.hinge[0]).toBeGreaterThan(-0.5);
    });

    it('closes its outline round what it is filled with', () => {
        for (const [name, letters] of Object.entries(INSIDE))
            for (const { poses } of drawnBy(name)) {
                // A crab's open pincer, when it stops, shows the water between its points
                const shown = name === 'crab' ? poses.slice(0, 2) : poses;
                for (const rows of shown) expect(closed(rows, letters), `${name}\n${rows.join('\n')}`).toBe(true);
            }
    });

    it('sinks only a thing that lies still, its top always out', () => {
        for (const [name, figure] of ALL) {
            expect(figure.sinks ?? 0, name).toBeLessThan(figure.poses[0].length / 2);
            if (figure.sinks) expect(figure.poses.length === 1 || name.startsWith('chest'), name).toBe(true);
        }
    });
});

describe('the still things', () => {
    it('draws a cockle, a scallop and an anchor the same mirrored, the shells ribbed', () => {
        for (const name of ['cockle', 'scallop', 'anchor'])
            for (const { poses } of drawnBy(name)) expect(symmetric(poses[0]), name).toBe(true);
        for (const name of ['cockle', 'scallop'])
            for (const { poses } of drawnBy(name)) {
                // Ribs: light and shade take turns across it
                expect(
                    poses[0].some((row) => /s+l+s|l+s+l/.test(row)),
                    name
                ).toBe(true);
            }
    });

    it('coils a spiral shell inside its outline', () => {
        for (const { poses } of drawnBy('spiral')) {
            const rows = poses[0];
            // Outline pixels clear of the water all round: the coil
            const coil = rows.flatMap((row, y) =>
                Array.from(row).filter(
                    (letter, x) =>
                        letter === 'o' &&
                        [row[x - 1], row[x + 1], rows[y - 1]?.[x], rows[y + 1]?.[x]].every(
                            (next) => next && next !== '.'
                        )
                )
            );
            expect(coil.length).toBeGreaterThanOrEqual(3);
        }
    });

    it('opens a ring at an anchor’s top, its arms up to its flukes', () => {
        for (const { poses } of drawnBy('anchor')) {
            const rows = poses[0];
            // The ring's hole, its band either side
            expect(rows.slice(0, 4).some((row) => /m\.m/.test(row))).toBe(true);
            // Its arms reach wider than its ring, up from its foot
            expect(Math.max(...rows.slice(-6).map(reach))).toBeGreaterThan(reach(rows[0]!));
        }
    });

    it('spines an urchin round its top, as many as it draws', () => {
        for (const { poses } of drawnBy('urchin')) {
            const spines = countIn(poses[0], 's');
            expect(spines).toBeGreaterThanOrEqual(SHAPES.urchin.spines[0]);
            expect(spines).toBeLessThanOrEqual(SHAPES.urchin.spines[1] * SHAPES.urchin.spine[1]);
            // None under its foot row
            expect(poses[0].at(-1)).not.toContain('s');
        }
        expect(new Set(drawnBy('urchin').map(({ poses }) => countIn(poses[0], 's'))).size).toBeGreaterThan(5);
    });
});

describe('the creatures', () => {
    it('shuts a clam, then opens it on its pearl, its bottom shell still', () => {
        for (const { poses } of drawnBy('clam')) {
            const [shut, open] = poses;
            expect(shut.join('')).not.toMatch(/[dw]/);
            expect(open!.join('')).toContain('w');
            expect(open!.join('')).toContain('d');
            expect(open!.slice(-2)).toEqual(shut.slice(-2));
            expect(symmetric(shut) && symmetric(open!)).toBe(true);
        }
    });

    it('draws a crab the same mirrored, its legs one way then the other, its claws up when it stops', () => {
        for (const { poses } of drawnBy('crab')) {
            expect(poses).toHaveLength(3);
            for (const rows of poses) expect(symmetric(rows)).toBe(true);
            const [walk, step, halt] = poses;
            // A step moves its legs only
            expect(step!.slice(0, -2)).toEqual(walk.slice(0, -2));
            expect(step!.slice(-2)).not.toEqual(walk.slice(-2));
            // Its claws higher when it stops, its eyes on top, a pair of them
            expect(topOf(halt!, 'r')).toBeLessThan(topOf(walk, 'r'));
            expect(countIn(walk, 'k')).toBe(2);
            expect(countIn(walk, 'w')).toBe(2);
            // Each eye on its stalk, over the outline of its shell
            for (const rows of poses)
                for (const [y, row] of rows.entries())
                    for (const [x, letter] of Array.from(row).entries())
                        if (letter === 'w')
                            expect(
                                rows
                                    .slice(y + 1)
                                    .map((under) => under[x])
                                    .join('')
                            ).toMatch(/^o{2,}[lr]/);
        }
    });

    it('peeks a hermit crab out of its shell, then has it gone in', () => {
        for (const { poses } of drawnBy('hermit')) {
            const [out, gone] = poses;
            for (const letter of ['r', 'w', 'k']) {
                expect(out.join('')).toContain(letter);
                expect(gone!.join('')).not.toContain(letter);
            }
            // Its shell dropped a row onto the sand, in the same columns
            for (const [y, row] of gone!.entries())
                for (const [x, letter] of Array.from(row).entries())
                    if (letter !== '.') expect(out[y - 1]![x], `${x} ${y}`).toBe(letter);
        }
    });

    it('faces a snail, a shrimp and a seahorse the way they are drawn to face', () => {
        for (const { poses, facing } of drawnBy('snail')) {
            expect(facing).toBe('left');
            // Its neck and feelers before its shell
            expect(column(poses[0], 'b')).toBeLessThan(column(poses[0], 's'));
        }
        for (const { poses, facing } of drawnBy('shrimp')) {
            expect(facing).toBe('left');
            // Its eye in the front half of its body, its feelers aside
            const body = poses[0].flatMap((row) => Array.from(row).flatMap((letter, x) => (letter === 'o' ? [x] : [])));
            expect(column(poses[0], 'k')).toBeLessThan((Math.min(...body) + Math.max(...body)) / 2);
        }
        for (const { poses, facing } of drawnBy('seahorse')) {
            expect(facing).toBe('right');
            expect(countIn(poses[0], 'k')).toBe(1);
            // Its snout out past its eye
            const eye = poses[0].findIndex((row) => row.includes('k'));
            const snout = Math.max(...poses[0].slice(eye, eye + 3).map((row) => row.lastIndexOf('y')));
            expect(snout).toBeGreaterThan(poses[0][eye]!.indexOf('k') + 2);
            expect(poses[0].join('')).toContain('f');
        }
    });
});

/** How many rows the far end of a curled shrimp's inner feeler lies under its outer one's, in the frontmost column
 * where both end. */
function feelersApart(rows: Rows): number {
    const front = Math.min(...rows.map((row) => row.indexOf('a')).filter((at) => at >= 0));
    const down = rows.map((row) => row[front]);
    return down.indexOf('A') - down.indexOf('a');
}

/** Rules a walking shrimp keeps in each pose: its feet the lowest row and only legs on it, each leg hanging from
 * its outline or the leg above, three rows of legs at most, and nothing of its body or tail lower than the
 * outline under its belly, just over its legs. */
function walksOnItsLegs(rows: Rows): void {
    const drawing = rows.join('\n');
    expect(rows.at(-1), drawing).toMatch(/^[g.]+$/);
    expect(countIn([rows.at(-1)!], 'g'), drawing).toBeGreaterThanOrEqual(2);
    for (const [y, row] of rows.entries())
        for (const [x, letter] of Array.from(row).entries())
            if (letter === 'g' && y < rows.length - 1) expect(rows[y - 1]![x], drawing).toMatch(/[og]/);
    const legged = rows.flatMap((row, y) => (row.includes('g') ? [y] : []));
    expect(legged.length, drawing).toBeLessThanOrEqual(3);
    const lowest = rows.findLastIndex((row) => /[^g.]/.test(row));
    expect(lowest, drawing).toBe(legged[0]! - 1);
}

describe('shrimp', () => {
    /** Shrimps from more seeds, enough to count how often each way is drawn. */
    const shrimps = Array.from({ length: 400 }, (_, i) => shrimp(seeded(i + 1)));
    const walkers = shrimps.filter(({ poses }) => poses.length > 1);
    /** Shrimps drawn each way with every range at one of its ends, at random: the first draw picks the way. */
    const extremes = (['long', 'bent', 'curled'] as const).map((way, at): [string, Figure[]] => [
        way,
        Array.from({ length: 150 }, (_, seed) => {
            const pick = seeded(seed + 1);
            let first = true;
            return shrimp(() => {
                if (!first) return pick() < 0.5 ? 0 : 0.999_99;
                first = false;
                return [0, 0.6, 0.999_99][at]!;
            });
        })
    ]);

    it('takes as many draws whichever way it is drawn, so the floor draws the same after it', () => {
        const taken = new Set<number>();
        for (const at of [0, 1, 2])
            for (let seed = 1; seed <= 150; seed++) {
                const pick = seeded(seed);
                let draws = 0;
                shrimp(() => {
                    draws++;
                    return draws === 1 ? [0, 0.6, 0.999_99][at]! : pick() < 0.5 ? 0 : 0.999_99;
                });
                taken.add(draws);
            }
        expect(taken.size).toBe(1);
    });

    it('walks on its legs, its feet the lowest row, its tail no lower than its belly', () => {
        for (const { poses } of walkers) for (const rows of poses) walksOnItsLegs(rows);
    });

    it('keeps its rules and its bounds with every range at its ends, never stood on end', () => {
        for (const [way, drawn] of extremes)
            for (const { poses } of drawn) {
                expect(poses, way).toHaveLength(way === 'curled' ? 1 : 2);
                for (const rows of poses) {
                    // A walker lies along the sand, never stood on end, its head lifted enough at every end
                    if (way !== 'curled') {
                        walksOnItsLegs(rows);
                        expect(rows.length, way).toBeLessThan(rows[0]!.length);
                    } else expect([2, 3], way).toContain(feelersApart(rows));
                    expect(rows[0]!.length, way).toBeLessThanOrEqual(BOUNDS.shrimp!.wide);
                    expect(rows.length, way).toBeLessThanOrEqual(BOUNDS.shrimp!.high);
                }
            }
    });

    it('stands on as many legs as it draws, at each end of its way’s range', () => {
        for (const [way, drawn] of extremes) {
            if (way === 'curled') continue;
            const [fewest, most] = way === 'long' ? SHAPES.shrimp.legs : SHAPES.shrimp.bentLegs;
            for (const { poses } of drawn)
                for (const rows of poses) expect([fewest, most], way).toContain(countIn([rows.at(-1)!], 'g'));
            const feet = new Set(drawn.map(({ poses }) => countIn([poses[0].at(-1)!], 'g')));
            expect(feet, way).toEqual(new Set([fewest, most]));
        }
    });

    it('steps its feet a pixel back or forward, nothing else moved', () => {
        for (const { poses } of walkers) {
            expect(poses).toHaveLength(2);
            const [stand, step] = poses;
            expect(step!.slice(0, -1)).toEqual(stand.slice(0, -1));
            expect(step!.at(-1)).not.toEqual(stand.at(-1));
            expect(countIn([step!.at(-1)!], 'g')).toBe(countIn([stand.at(-1)!], 'g'));
        }
    });

    it('rests curled up in one still pose, without legs, its feelers swept forward and apart, about one in five', () => {
        const curled = shrimps.filter(({ poses }) => poses.length === 1);
        for (const { poses } of curled) {
            expect(poses[0].join('')).not.toContain('g');
            // Ahead of its face, the frontmost of it, their far ends two or three rows apart, never one beak
            expect(poses[0].some((row) => row[0] === 'a')).toBe(true);
            expect([2, 3]).toContain(feelersApart(poses[0]));
        }
        expect(curled.length / shrimps.length).toBeGreaterThan(0.14);
        expect(curled.length / shrimps.length).toBeLessThan(0.26);
    });

    it('has one eye, two pixels tall, its top lighter, two feelers, and a banded tail', () => {
        for (const { poses } of shrimps) {
            const rows = poses[0];
            expect(countIn(rows, 'k')).toBe(1);
            expect(countIn(rows, 'K')).toBe(1);
            const eye = topOf(rows, 'K');
            expect(rows[eye + 1]!.indexOf('k')).toBe(rows[eye]!.indexOf('K'));
            expect(countIn(rows, 'A')).toBeGreaterThan(0);
            expect(countIn(rows, 'q')).toBeGreaterThan(2);
            expect(countIn(rows, 'd')).toBeGreaterThan(2);
        }
        // A walker's feelers arch over its head, the highest of it, the inner one shorter
        for (const { poses } of walkers) {
            expect(topOf(poses[0], 'a')).toBe(0);
            expect(countIn(poses[0], 'a')).toBeGreaterThan(countIn(poses[0], 'A'));
        }
    });

    it('stands its legs out from its outline and keeps them darker than its belly', () => {
        const { tones } = shrimps[0]!.dyes[0];
        expect(tones.g!.l).toBeGreaterThan(tones.o!.l + 0.15);
        expect(tones.g!.l).toBeLessThan(tones.d!.l);
    });
});

describe('bottle', () => {
    it('is drawn long or short, corked or open, empty, part full or with a message', () => {
        const bottles = SEEDS.map((seed) => bottle(seeded(seed)).poses[0]);
        expect(new Set(bottles.map((rows) => rows.length)).size).toBeGreaterThan(5);
        for (const [letter, what] of [
            ['c', 'a cork'],
            ['r', 'a message'],
            ['f', 'something in it']
        ]) {
            const holding = bottles.filter((rows) => rows.some((row) => row.includes(letter!)));
            expect(holding.length, what).toBeGreaterThan(0);
            expect(holding.length, what).toBeLessThan(bottles.length);
        }
        // A message only behind a cork
        for (const rows of bottles) if (rows.some((row) => row.includes('r'))) expect(rows.join('')).toContain('c');
    });

    it('keeps its shine beside its message, however wide it is', () => {
        for (let seed = 1; seed <= 400; seed++)
            for (const row of bottle(seeded(seed)).poses[0])
                if (/[pPr]/.test(row)) expect(row[1], `seed ${seed}: ${row}`).toBe('l');
    });
});

describe('clam', () => {
    it('lights the top of its top shell and keeps a row of it shaded, however much of it is lit', () => {
        for (let seed = 1; seed <= 400; seed++) {
            const [shut] = clam(seeded(seed)).poses;
            // Its top shell's rows each one tone, down to its lip, frilled in both
            const lip = shut.findIndex((row) => row.includes('l') && row.includes('s'));
            const shell = shut.slice(0, lip).filter((row) => /[ls]/.test(row));
            expect(shell[0], `seed ${seed}`).not.toContain('s');
            expect(shell.at(-1), `seed ${seed}`).not.toContain('l');
        }
    });
});

describe('pebbles', () => {
    it('lays one to three, each of its own size', () => {
        const drawn = SEEDS.map((seed) => pebbles(seeded(seed)).poses[0]);
        // Pebbles a clear column apart: as many as the foot row has runs
        const counts = drawn.map((rows) => rows.at(-1)!.split('.').filter(Boolean).length);
        expect(new Set(counts)).toEqual(new Set([1, 2, 3]));
        expect(new Set(drawn.map((rows) => rows.join('\n'))).size).toBeGreaterThan(30);
    });
});

describe('chest', () => {
    it('is drawn shut, then its lid lifted on its gold, of a drawn size, sunk as it may be', () => {
        const chests = SEEDS.map((seed) => chest(seeded(seed)));
        for (const figure of chests) {
            expect(figure.poses).toHaveLength(2);
            const [shut, open] = figure.poses;
            expect(shut[0]).toMatch(/^\.+$/);
            expect(open!.join('')).toContain('i');
            expect(figure.sinks).toBeGreaterThan(0);
        }
        expect(new Set(chests.map(({ poses }) => poses[0].join('/'))).size).toBeGreaterThanOrEqual(8);
    });
});
