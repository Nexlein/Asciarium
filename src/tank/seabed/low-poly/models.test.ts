import { describe, expect, it } from 'vitest';
import { spanOf } from '../../../../tests/shapes.ts';
import { keysOf } from '../../../../shared/json.ts';
import { areaOf } from '../../low-poly/solids.ts';
import type { Random } from '../../world/chance.ts';
import { seeded } from '../../world/chance.ts';
import { GRID } from '../grid.ts';
import { anemoneShape, anglesOf } from '../pieces.ts';
import { THINGS } from '../things.ts';
import type { Kind } from '../things.ts';
import * as garden from './garden.ts';
import { grass, kelp } from './landscape.ts';
import { eye, framed } from './model.ts';
import type { Faces, Model } from './model.ts';
import { spire } from './shells.ts';
import { tintsOf } from './tints.ts';
import type { Tint } from './tints.ts';

const tenth = (share: number) => Math.round(10 * share);
const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);

/** The most a model may take, in pixels across and up: about what its twin in pixels or in characters does, so it fits
 * the floor's room. */
type Bounds = readonly [wide: number, high: number];

/** The creatures and things' own. */
const BOUNDS: Record<Kind, Bounds> = {
    crab: [44, 36],
    hermit: [34, 20],
    shrimp: [56, 42],
    snail: [35, 24],
    seahorse: [21, 38],
    clam: [31, 26],
    scallop: [32, 22],
    cockle: [24, 15],
    spiral: [25, 15],
    urchin: [32, 18],
    pebbles: [44, 11],
    bottle: [18, 42],
    anchor: [30, 37],
    chest: [36, 29]
};

/** How many rows high the kelp is drawn here. */
const KELP_ROWS = 10;

/** What a floor draws in low poly, by name, with its bounds; a piece that comes in several sizes at its largest. */
const MODELS: Record<string, { make: (random: Random) => Model; most: Bounds }> = {
    ...Object.fromEntries(keysOf(BOUNDS).map((kind) => [kind, { make: THINGS[kind].facets, most: BOUNDS[kind] }])),
    starfish: { make: garden.starfish, most: [27, 27] },
    coral: { make: (random) => garden.coral(random, 1), most: [84, 86] },
    seaFan: { make: (random) => garden.seaFan(random, 1), most: [100, 70] },
    tubes: { make: (random) => garden.tubes(random, 1), most: [69, 74] },
    seaFlowers: { make: (random) => garden.seaFlowers(random, 1), most: [64, 56] },
    worm: { make: (random) => garden.worm(random, 2), most: [17, 36] },
    kelp: { make: (random) => kelp(random, KELP_ROWS * GRID.line, false), most: [34, (KELP_ROWS + 1.5) * GRID.line] },
    grass: { make: (random) => grass(random, 1), most: [64, 42] }
};
/** Each drawn from every seed, by name. */
const DRAWN = Object.entries(MODELS).map(([name, { make }]): [string, Model[]] => [
    name,
    SEEDS.map((seed) => make(seeded(seed)))
]);
/** What a model looks like whatever its size: where its faces' points lie in its box, to a tenth of it. */
const outlineOf = ({ poses: [{ wide, high, faces }] }: Model) =>
    JSON.stringify(
        faces.map(({ colour, points }) => [colour, points.map(([x, y]) => [x / wide, y / high].map(tenth))])
    );
const of = (name: string) => DRAWN.find(([each]) => each === name)![1];
const tintsIn = (model: Model, pose: number) => model.poses[pose]!.faces.map(({ colour }) => colour);
/** Those of a pose's faces in this tint. */
const partOf = (model: Model, pose: number, tint: Tint) =>
    model.poses[pose]!.faces.filter(({ colour }) => colour === tint);
/** How many of a pose's faces are gold; how many bottles hold something of this tint. */
const gold = (model: Model, pose: number) => tintsIn(model, pose).filter((tint) => tint === 'gold').length;
const holds = (tint: Tint) => of('bottle').filter((model) => tintsIn(model, 0).includes(tint)).length;
/** How high a piece of this size stands, on average. */
const tall = (make: (random: Random, size: number) => Model, size: number) =>
    SEEDS.reduce((sum, seed) => sum + make(seeded(seed), size).poses[0].high, 0) / SEEDS.length;

/** The middle of what these faces reach across. */
const middle = (faces: Faces) => {
    const across = faces.flatMap(({ points }) => points.map(([x]) => x));
    return (Math.min(...across) + Math.max(...across)) / 2;
};
/** How wide a claw is over its last three pixels, its fingers' ends. */
const openAt = (claw: Faces) => {
    const points = claw.flatMap((face) => face.points);
    const top = Math.min(...points.map(([, y]) => y));
    const across = points.filter(([, y]) => y < top + 3).map(([x]) => x);
    return Math.max(...across) - Math.min(...across);
};
/** How much lower a model's right end is than its left, over its width: the highest point of each. */
const slope = ({ poses: [{ wide, faces }] }: Model) => {
    const points = faces.flatMap((face) => face.points);
    const [left, right] = [Math.min, Math.max].map((most) => {
        const end = most(...points.map(([x]) => x));
        return Math.min(...points.flatMap(([x, y]) => (Math.abs(x - end) < 1e-6 ? [y] : [])));
    });
    return (right! - left!) / wide;
};
/** The way a fan leans: the middle of the angles of its ribs round the point they all share; 0 once it leans so far
 * that the sand covers that point. */
const fanned = ({ poses: [{ faces }] }: Model) => {
    const ribs = faces.slice(2).map(({ points }) => points);
    const [x, y] = ribs[0]![0]!;
    const angles = ribs.flatMap((points) => points.slice(1).map((point) => Math.atan2(point[0] - x, y - point[1])));
    return (Math.min(...angles) + Math.max(...angles)) / 2;
};
/** The middle of these points, across. */
const acrossOf = (points: readonly (readonly number[])[]) => points.reduce((sum, [x]) => sum + x!, 0) / points.length;
/** The way a sea fan leans: how far its stalk's top is right of its foot, beside how high it is. */
const stalkLean = ({ poses: [{ faces, high }] }: Model) => {
    const points = faces.filter((face) => face.points.some(([, y]) => y > high - 1)).flatMap((face) => face.points);
    const top = Math.min(...points.map(([, y]) => y));
    const [tip, foot] = [points.filter(([, y]) => y < top + 1), points.filter(([, y]) => y > high - 1)];
    return (acrossOf(tip) - acrossOf(foot)) / (high - top);
};
/** The claws of a crab, left and right, drawn before its eyes: how high they reach, and how large they are. */
const claws = (model: Model, pose: number) => {
    const { wide, faces } = model.poses[pose]!;
    const eyes = faces.findIndex(({ colour }) => colour === 'white');
    const arms = faces.slice(0, eyes).filter(({ colour }) => colour === 'body');
    return [-1, 1].map((side) => {
        const own = arms.filter(({ points }) => side * (points[0]![0] - wide / 2) > 0);
        return {
            top: Math.min(...own.flatMap(({ points }) => points.map(([, y]) => y))),
            area: own.reduce((sum, { points }) => sum + areaOf(points), 0),
            open: openAt(own)
        };
    });
};
/** How many faces in this tint the models of a kind have. */
const seen = (name: string, tint: Tint) => new Set(of(name).map((model) => partOf(model, 0, tint).length));

/** How many times the least of these the most is. */
const spread = (values: readonly number[]) => Math.max(...values) / Math.min(...values);
/** How many flowers a bed has: a knob of five faces at the heart of each. */
const flowersIn = (bed: Model) => partOf(bed, 0, 'tip').length / 5;

describe('the seabed’s low poly models', () => {
    it('stand on the sand, every pose whole in the one box round all of them', () => {
        for (const [name, models] of DRAWN)
            for (const [at, { poses }] of models.entries()) {
                const [{ wide, high }] = poses;
                const points = poses.flatMap(({ faces }) => faces.flatMap((face) => face.points));
                for (const pose of poses) expect([pose.wide, pose.high], `${name} ${at}`).toEqual([wide, high]);
                expect(Math.min(...points.flatMap(([x, y]) => [x, y])), `${name} ${at}`).toBeGreaterThan(0);
                expect(Math.max(...points.map(([x]) => x)), `${name} ${at}`).toBeLessThan(wide);
                // Each pose on the sand, to a line's width: a leg lifted, the others stand
                for (const { faces } of poses) {
                    const foot = Math.max(...faces.flatMap((face) => face.points.map(([, y]) => y)));
                    expect(foot, `${name} ${at}`).toBeLessThanOrEqual(high);
                    expect(foot, `${name} ${at}`).toBeGreaterThan(high - 0.25);
                }
            }
    });

    it('are drawn the same from one seed, and seldom the same again from another, their size apart', () => {
        for (const [name, models] of DRAWN) {
            expect(MODELS[name]!.make(seeded(7)), name).toEqual(models[6]);
            expect(new Set(models.map(outlineOf)).size, name).toBeGreaterThan(0.7 * SEEDS.length);
        }
    });

    it('take no more room than told, some smaller, some larger', () => {
        for (const [name, models] of DRAWN) {
            const [most, highest] = MODELS[name]!.most;
            const wide = models.map(({ poses: [{ wide: each }] }) => each);
            expect(Math.max(...wide), name).toBeLessThanOrEqual(most);
            expect(Math.max(...models.map(({ poses: [{ high }] }) => high)), name).toBeLessThanOrEqual(highest);
            expect(Math.max(...wide) / Math.min(...wide), name).toBeGreaterThan(1.1);
        }
    });

    it('move from pose to pose, those that move, and hold still the rest', () => {
        const count = Object.fromEntries(
            DRAWN.map(([name, models]) => [name, new Set(models.map(({ poses }) => poses.length))])
        );
        expect(count).toEqual({
            ...Object.fromEntries(DRAWN.map(([name]) => [name, new Set([1])])),
            // Two steps and a halt
            crab: new Set([3]),
            // Walking, or curled up at rest
            shrimp: new Set([1, 2]),
            hermit: new Set([2]),
            clam: new Set([2]),
            chest: new Set([2]),
            seaFlowers: new Set([2]),
            worm: new Set([2])
        });
        for (const [name, models] of DRAWN)
            for (const { poses } of models)
                expect(new Set(poses.map((pose) => JSON.stringify(pose))).size, name).toBe(poses.length);
    });

    it('have an eye, those that see, but for a hermit crab gone in', () => {
        for (const name of ['crab', 'hermit', 'shrimp', 'seahorse'])
            for (const model of of(name))
                expect(tintsIn(model, 0), name).toEqual(expect.arrayContaining(['white', 'dark']));
        for (const model of of('hermit')) expect(tintsIn(model, 1)).not.toContain('white');
    });

    it('look out of the middle of a pale eye, a little ahead', () => {
        // The white is cut in six: its flats lie this near its middle
        const flat = 3 * Math.cos(Math.PI / 6);
        for (const seed of SEEDS) {
            const dark = eye(seeded(seed), [10, 20], 3, 'pale').find(({ colour }) => colour === 'dark')!;
            for (const [x, y] of dark.points) expect(Math.hypot(x - 10, y - 20), `${seed}`).toBeLessThan(flat);
            const ahead = dark.points.reduce((sum, [x]) => sum + x - 10, 0) / dark.points.length;
            expect(ahead, `${seed}`).toBeGreaterThan(0.3);
        }
    });

    it('may lie sunk in the sand by a share of their height, those that lie still', () => {
        for (const [name, models] of DRAWN)
            for (const { sinks = 0, poses } of models)
                if (sinks) expect(sinks / poses[0].high, name).toBeGreaterThan(0.1);
        const still = DRAWN.filter(([, models]) => models.some(({ sinks }) => sinks)).map(([name]) => name);
        expect(still).toEqual(['scallop', 'cockle', 'spiral', 'pebbles', 'bottle', 'anchor', 'chest']);
    });

    it('show what they hold as they open: a clam its pearl, a chest more of its gold', () => {
        for (const model of of('clam')) {
            expect(tintsIn(model, 0)).not.toContain('pearl');
            expect(tintsIn(model, 1)).toContain('pearl');
        }
        for (const model of of('chest')) expect(gold(model, 1)).toBeGreaterThan(gold(model, 0));
    });

    it('keep a clam’s dark inside between its shells, its corners in the lower one', () => {
        for (const [at, model] of of('clam').entries()) {
            const inside = partOf(model, 1, 'deep');
            const foot = Math.max(...inside.flatMap(({ points }) => points.map(([, y]) => y)));
            const [left, right] = spanOf(inside, 1, foot - 1e-6)!;
            const [from, to] = spanOf(partOf(model, 1, 'body'), 1, foot - 1e-6)!;
            expect(left, `${at}`).toBeGreaterThanOrEqual(from);
            expect(right, `${at}`).toBeLessThanOrEqual(to);
        }
    });

    it('wind a spire in whorls that bulge, each narrower than the one before', () => {
        for (const seed of SEEDS) {
            // Lying level: one side of it, from its mouth to its tip
            const faces = spire(seeded(seed), [0, 0], { long: 15, wide: 6, tilt: 0 });
            const side = new Map(faces.flat().flatMap(([x, y, out]) => (out === 0 && y > 0 ? [[x, y]] : [])));
            const line = [...side].toSorted(([one], [other]) => one - other).map(([, y]) => y);
            const bulges = line.filter((y, at) => y > (line[at - 1] ?? y) && y > (line[at + 1] ?? y));
            expect([4, 5], `${seed}`).toContain(bulges.length);
            expect(bulges).toEqual(bulges.toSorted((one, other) => other - one));
        }
    });

    it('carry a snail’s shell on its foot, and root a seahorse’s fins in its back', () => {
        for (const [at, model] of of('snail').entries()) {
            const lowest = partOf(model, 0, 'body')
                .flatMap(({ points }) => points)
                .reduce((low, point) => (point[1] > low[1] ? point : low));
            const [top] = spanOf(partOf(model, 0, 'under'), 0, lowest[0])!;
            expect(lowest[1], `${at}`).toBeGreaterThanOrEqual(top);
        }
        // Its fins lie under the rest: drawn first
        for (const [at, model] of of('seahorse').entries())
            for (const { points } of partOf(model, 0, 'under').slice(0, 2)) {
                const root = points.reduce((most, point) => (point[0] > most[0] ? point : most));
                const [back] = spanOf(partOf(model, 0, 'body'), 1, root[1])!;
                expect(root[0], `${at}`).toBeGreaterThanOrEqual(back);
            }
    });

    it('face the way they say: their eyes, or a snail’s foot, ahead of what they carry', () => {
        for (const [name, facing, ahead, behind] of [
            ['hermit', 'right', 'white', 'shell'],
            ['snail', 'right', 'under', 'body'],
            ['seahorse', 'right', 'white', 'under'],
            ['shrimp', 'left', 'white', 'body']
        ] as const)
            for (const [at, model] of of(name).entries()) {
                expect(model.facing, name).toBe(facing);
                const off = middle(partOf(model, 0, ahead)) - middle(partOf(model, 0, behind));
                expect(facing === 'right' ? off : -off, `${name}, ${at}`).toBeGreaterThan(1);
            }
    });

    it('hold a crab’s claws higher as it stops, each its own way, one larger than the other or neither', () => {
        const larger = of('crab').map((model, at) => {
            const [walking, stopped] = [claws(model, 0), claws(model, 2)];
            for (const side of [0, 1]) expect(stopped[side]!.top, `${at}`).toBeLessThan(walking[side]!.top);
            expect(stopped[0]!.top, `${at}`).not.toBeCloseTo(stopped[1]!.top, 2);
            const side = Math.round(4 * Math.log2(walking[0]!.area / walking[1]!.area));
            // Of one size, they would open as wide if they opened alike
            if (!side) expect(walking[0]!.open, `${at}`).not.toBeCloseTo(walking[1]!.open, 2);
            return side;
        });
        expect(new Set(larger.map(Math.sign))).toEqual(new Set([-1, 0, 1]));
    });

    it('come in each of their variants: a shell coiled or a spire, a star of five arms or six, a leaf or none', () => {
        for (const [name, tint] of [
            ['hermit', 'shell'],
            ['snail', 'body']
        ] as const) {
            // A coil is closed on one point by eight faces round it
            const coiled = of(name).filter((model) => {
                const [, , top] = partOf(model, 0, tint)[0]!.points;
                const round = partOf(model, 0, tint).slice(0, 8);
                return round.every(({ points }) => String(points[2]) === String(top));
            });
            expect(coiled.length, name).toBeGreaterThan(5);
            expect(coiled.length, name).toBeLessThan(SEEDS.length - 3);
        }
        expect(seen('starfish', 'body')).toEqual(new Set([10, 12]));
        expect(seen('coral', 'tip').size).toBeGreaterThan(3);
        // Alone, a flower has one heart: a knob of five faces
        const alone = SEEDS.map((seed) => garden.seaFlowers(seeded(seed), 0)).filter((bed) => flowersIn(bed) === 1);
        expect(new Set(alone.map((bed) => partOf(bed, 0, 'leaf').length)).size).toBe(2);
    });

    it('come small and large, a creature as a chest', () => {
        for (const [name, times] of [
            ['crab', 1.45],
            ['hermit', 1.55],
            ['snail', 1.7],
            ['seahorse', 1.4],
            ['clam', 1.5],
            ['chest', 1.3]
        ] as const)
            expect(spread(of(name).map(({ poses: [{ high }] }) => high)), name).toBeGreaterThan(times);
    });

    it('open a sea fan more or less wide', () => {
        const shapes = SEEDS.map((seed) => garden.seaFan(seeded(seed), 1).poses[0]).map(
            ({ wide, high }) => wide / high
        );
        expect(spread(shapes)).toBeGreaterThan(1.5);
    });

    it('stand sea flowers in beds of one to four, more in a larger one, some of a bed’s in a colour beside its own', () => {
        const [small, large] = [0, 1].map((size) => SEEDS.map((seed) => garden.seaFlowers(seeded(seed), size)));
        expect(new Set(small!.map(flowersIn))).toEqual(new Set([1, 2]));
        expect(new Set(large!.map(flowersIn))).toEqual(new Set([2, 3, 4]));
        const petals = large!.map((bed) => (['body', 'petal'] as const).map((tint) => partOf(bed, 0, tint).length));
        for (const [name, isSo] of [
            ['of its own colour', ([, beside]: number[]) => !beside],
            ['of two', ([own, beside]: number[]) => own && beside]
        ] as const)
            expect(petals.filter((bed) => isSo(bed)).length, name).toBeGreaterThan(2);
        // Shut, each flower keeps its colour
        for (const bed of large!)
            for (const tint of ['body', 'petal'] as const)
                expect(partOf(bed, 1, tint).length > 0, tint).toBe(partOf(bed, 0, tint).length > 0);
    });

    it('lean as far as told, cut flat on the sand, each pose the same', () => {
        const corners = [
            [-5, 0, 0],
            [-5, -10, 0],
            [5, -10, 0],
            [5, 0, 0]
        ] as const;
        const box: Faces = [{ points: corners, colour: 'wood' }];
        const { poses } = framed([box, box], 'front', { lean: 0.2 });
        expect(poses[1]).toEqual(poses[0]);
        const [{ wide, high, faces }] = poses;
        // The foot's right corner under the sand, the left one on it, the furthest left of all
        expect(high).toBeCloseTo(10 * Math.cos(0.2) + 0.25, 6);
        expect(wide).toBeGreaterThan(10 * Math.cos(0.2) + 10 * Math.sin(0.2));
        const { points } = faces[0]!;
        const foot = points.filter(([, y]) => Math.abs(y - high) < 1e-9).map(([x]) => x);
        expect(Math.max(...foot) - Math.min(...foot)).toBeGreaterThan(9.9);
        expect(Math.min(...foot)).toBeCloseTo(Math.min(...points.map(([x]) => x)), 6);
        expect(framed([box], 'front').poses[0].high).toBeCloseTo(10.25, 6);
    });

    it('lean, what lies still, one way or the other', () => {
        const leans = {
            // Each side the same but for how it leans: how much lower its right end is than its left
            ...Object.fromEntries(['bottle', 'anchor', 'chest', 'clam'].map((name) => [name, of(name).map(slope)])),
            // Its ribs open as far either side of the way it leans, whatever their lengths
            ...Object.fromEntries(['scallop', 'cockle'].map((name) => [name, of(name).map(fanned)])),
            // Its stalk's two sides, drawn first
            seaFan: of('seaFan').map(stalkLean)
        };
        for (const [name, all] of Object.entries(leans)) {
            expect(all.filter((lean) => lean > 0.01).length, name).toBeGreaterThan(SEEDS.length / 5);
            expect(all.filter((lean) => lean < -0.01).length, name).toBeGreaterThan(SEEDS.length / 5);
        }
    });

    it('stand an urchin’s spines each a little out of its place', () => {
        for (const [at, model] of of('urchin').entries()) {
            const angles = partOf(model, 0, 'under').map(({ points: [, foot, tip] }) =>
                Math.atan2(tip![1] - foot![1], tip![0] - foot![0])
            );
            const turns = [...new Set(angles.map((angle) => angle.toFixed(6)))].map(Number);
            const gaps = turns.slice(1).map((angle, index) => angle - turns[index]!);
            expect(Math.min(...gaps), `${at}`).toBeGreaterThan(0);
            expect(Math.max(...gaps) / Math.min(...gaps), `${at}`).toBeGreaterThan(1.3);
        }
    });

    it('leave some of a bottle’s chances to chance: corked or open, a drink, a message or nothing in it', () => {
        for (const tint of ['cork', 'drink', 'paper'] as const) {
            expect(holds(tint), tint).toBeGreaterThan(2);
            expect(holds(tint), tint).toBeLessThan(SEEDS.length - 2);
        }
    });

    it('grow with the size told: corals, sea fans, sponge tubes, flowers and grass', () => {
        for (const make of [garden.coral, garden.seaFan, garden.tubes, garden.seaFlowers, grass]) {
            expect(tall(make, 0.5)).toBeGreaterThan(tall(make, 0) * 1.1);
            expect(tall(make, 1)).toBeGreaterThan(tall(make, 0.5) * 1.1);
        }
    });

    it('grow kelp as high as told, a little over it by its last leaf, in one leaf’s colour near and another far', () => {
        for (const seed of SEEDS)
            for (const rows of [4, 9, 14])
                for (const [isFar, tint] of [
                    [false, 'leaf'],
                    [true, 'farLeaf']
                ] as const) {
                    const model = kelp(seeded(seed), rows * GRID.line, isFar);
                    expect(model.poses[0].high).toBeGreaterThan(rows * GRID.line);
                    expect(model.poses[0].high).toBeLessThan((rows + 1.5) * GRID.line);
                    expect(new Set(tintsIn(model, 0))).toEqual(new Set([tint]));
                    // Its foot in the middle of its box, which the page leans it from
                    const [left, right] = spanOf(model.poses[0].faces, 1, model.poses[0].high - 0.5)!;
                    expect((left + right) / 2).toBeCloseTo(model.poses[0].wide / 2, 0);
                }
    });

    it('grow leaves all the way up a stalk of kelp', () => {
        for (const seed of SEEDS) {
            const [{ high, faces }] = kelp(seeded(seed), 14 * GRID.line, false).poses;
            // In each third of its height, wider somewhere than any stalk is thick
            for (const third of [0, 1, 2]) {
                const widths = Array.from({ length: 20 }, (_, at) => {
                    const [left, right] = spanOf(faces, 1, 1 + ((third + at / 20) / 3) * (high - 2))!;
                    return right - left;
                });
                expect(Math.max(...widths), `${seed}, ${third}`).toBeGreaterThan(5);
            }
        }
    });

    it('grow more blades in the largest tuft of grass than in any of the smallest, not always as many', () => {
        // As many faces to each blade
        const [smallest, largest] = [0, 1].map((size) =>
            SEEDS.map((seed) => grass(seeded(seed), size).poses[0].faces.length)
        );
        expect(Math.min(...largest!)).toBeGreaterThan(Math.max(...smallest!));
        for (const counts of [smallest, largest]) expect(new Set(counts).size).toBeGreaterThan(1);
    });

    it('raise a worm’s plume over a tube as many rows high as told', () => {
        for (const seed of SEEDS)
            for (const rows of [1, 2, 3]) {
                const { high } = garden.worm(seeded(seed), rows).poses[0];
                expect(high).toBeGreaterThan(rows * GRID.line);
                expect(high).toBeLessThan((rows + 1) * GRID.line);
            }
    });

    it('stand an anemone on a body low or tall, narrow or wide at its foot', () => {
        const bodies = SEEDS.map((seed) => garden.anemone(seeded(seed), anemoneShape(seeded(seed))).body);
        const highs = bodies.map(({ high }) => high);
        const feet = bodies.map(({ faces, wide, high }) => {
            const [left, right] = spanOf(faces, 1, high - 0.5)!;
            return (right - left) / wide;
        });
        expect(spread(highs)).toBeGreaterThan(1.35);
        expect(spread(feet)).toBeGreaterThan(1.3);
    });

    it('stand an anemone’s tentacles in its body, as many as its shape has, each leaning its way from its foot', () => {
        for (const seed of SEEDS) {
            const shape = anemoneShape(seeded(seed));
            const { tentacles, body } = garden.anemone(seeded(seed), shape);
            const angles = anglesOf(shape);
            expect(tentacles).toHaveLength(angles.length);
            tentacles.forEach(({ solid, at }, i) => {
                const tip = solid.faces.find(({ colour }) => colour === 'tip');
                const lean = tip!.points[0]![0] - solid.wide / 2;
                expect(Math.abs(at), `${seed} ${i}`).toBeLessThan(body.wide / 2);
                if (Math.abs(angles[i]!) > 8) expect(Math.sign(lean), `${seed} ${i}`).toBe(Math.sign(angles[i]!));
                // Its foot, from side to side, over the middle of its box's: what the page turns it round
                const [left, right] = spanOf(solid.faces, 1, solid.high - 0.01)!;
                expect(left, `${seed} ${i}`).toBeLessThan(solid.wide / 2 + 0.1);
                expect(right, `${seed} ${i}`).toBeGreaterThan(solid.wide / 2 - 0.1);
            });
        }
    });
});

/** How far round from one hue to another, whichever way is shorter. */
const apart = (one: number, other: number) => Math.abs(((one - other + 900) % 360) - 180);

describe('the tints of the seabed’s low poly models', () => {
    const COLOURED = SEEDS.map((seed) => tintsOf(seeded(seed)));

    it('give a thing the hue told, its tips one near it or across from it, else any', () => {
        expect(new Set(COLOURED.map(({ body }) => body.night.h)).size).toBeGreaterThan(30);
        const tips = SEEDS.map((seed) => {
            const { body, tip } = tintsOf(seeded(seed), 200);
            expect([body.night.h, body.day.h]).toEqual([200, 200]);
            return apart(tip.night.h, 200);
        });
        for (const far of tips) expect((far > 17 && far < 43) || far > 139, String(far)).toBe(true);
        expect(Math.min(...tips)).toBeLessThan(43);
        expect(Math.max(...tips)).toBeGreaterThan(139);
        expect(new Set(tips).size).toBe(SEEDS.length);
    });

    it('give some of a bed’s flowers a hue beside its own, either way round, as light and as vivid', () => {
        const turns = COLOURED.map(({ body, petal }) => {
            for (const theme of ['night', 'day'] as const)
                expect(petal[theme]).toEqual({ ...body[theme], h: petal[theme].h });
            expect(petal.day.h).toBe(petal.night.h);
            return petal.night.h - body.night.h;
        });
        expect(Math.max(...turns.map(Math.abs))).toBeLessThanOrEqual(40);
        for (const side of [-1, 1]) expect(turns.some((turn) => side * turn > 20)).toBe(true);
    });

    it('keep what has a colour in nature near it, each a little its own', () => {
        const wood = COLOURED.map((tints) => tints.wood.night);
        expect(new Set(wood.map(({ h }) => h)).size).toBe(SEEDS.length);
        for (const { h, l } of wood) {
            expect(apart(h, 48)).toBeLessThanOrEqual(16);
            expect(Math.abs(l - 0.5)).toBeLessThanOrEqual(0.035 + 1e-9);
        }
    });

    it('give a shell, iron, glass and what is in it hues far apart from one thing to the next', () => {
        for (const name of ['shell', 'iron', 'stone', 'ribbon', 'glass', 'drink'] as const) {
            const hues = COLOURED.map((tints) => tints[name].night.h);
            expect(new Set(hues).size, name).toBe(SEEDS.length);
            for (const third of [0, 120, 240])
                expect(
                    hues.some((hue) => apart(hue, third + 60) <= 60),
                    `${name}, ${third}`
                ).toBe(true);
        }
        // A thing's own, whatever the theme; the lip of a shell near it
        for (const { shell, lip, glass, shine } of COLOURED) {
            expect(shell.day.h).toBe(shell.night.h);
            expect(apart(lip.night.h, shell.night.h)).toBeLessThan(20);
            expect(shine.night.h).toBe(glass.night.h);
        }
    });

    it('keep a thing’s hue in its shades: never so grey that they turn blue, but for a pearl or a rock at night', () => {
        const names = ['shell', 'iron', 'stone', 'glass', 'drink', 'paper', 'cork', 'wood', 'leaf', 'farLeaf'] as const;
        for (const tints of COLOURED)
            for (const { night, day } of [
                ...names.map((name) => tints[name]),
                { ...tints.rock, night: tints.rock.day }
            ])
                expect(Math.min(night.c, day.c)).toBeGreaterThanOrEqual(0.05);
    });

    it('make a thing lighter or darker as a whole, and more or less vivid', () => {
        const lights = COLOURED.map(({ body }) => body.night.l);
        expect(Math.max(...lights) - Math.min(...lights)).toBeGreaterThan(0.05);
        // What lives, by more than a thing, and on its own; as much in each theme
        const strays = COLOURED.map(({ body }) => body.night.l - 0.72);
        expect(Math.max(...strays) - Math.min(...strays)).toBeGreaterThan(0.1);
        for (const { body, tip } of COLOURED) {
            expect(body.day.l - 0.55).toBeCloseTo(body.night.l - 0.72, 9);
            // Its tips with it, so they always show on it
            expect(tip.night.l - body.night.l).toBeCloseTo(0.14, 9);
            expect(tip.day.l - body.day.l).toBeCloseTo(0.11, 9);
        }
        for (const side of [-1, 1])
            expect(
                COLOURED.filter(({ wood }, at) => side * strays[at]! > 0.01 && side * (wood.night.l - 0.5) < 0).length
            ).toBeGreaterThan(2);
        for (const name of ['leaf', 'glass'] as const) {
            const vivid = COLOURED.map((tints) => tints[name].night.c);
            expect(Math.max(...vivid) / Math.min(...vivid), name).toBeGreaterThan(1.3);
        }
    });
});
