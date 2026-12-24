import { describe, expect, it } from 'vitest';
import type { Random } from '../../world/chance.ts';
import { seeded } from '../../world/chance.ts';
import { GRID } from '../grid.ts';
import { anemoneShape, anglesOf } from '../pieces.ts';
import { THINGS } from '../things.ts';
import * as garden from './garden.ts';
import type { Model } from './model.ts';
import { tintsOf } from './tints.ts';
import type { Tint } from './tints.ts';

const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);

/** What a floor draws in low poly, by name, and the most it may take, in pixels across and up: about what its twin in
 * pixels or in characters does, so it fits the floor's room. A piece that comes in several sizes is at its largest. */
const MODELS: Record<string, { make: (random: Random) => Model; most: readonly [number, number] }> = {
    crab: { make: THINGS.crab.facets, most: [44, 36] },
    hermit: { make: THINGS.hermit.facets, most: [34, 20] },
    shrimp: { make: THINGS.shrimp.facets, most: [56, 42] },
    snail: { make: THINGS.snail.facets, most: [35, 24] },
    seahorse: { make: THINGS.seahorse.facets, most: [21, 38] },
    clam: { make: THINGS.clam.facets, most: [31, 26] },
    scallop: { make: THINGS.scallop.facets, most: [32, 22] },
    cockle: { make: THINGS.cockle.facets, most: [24, 15] },
    spiral: { make: THINGS.spiral.facets, most: [25, 15] },
    urchin: { make: THINGS.urchin.facets, most: [32, 18] },
    pebbles: { make: THINGS.pebbles.facets, most: [44, 11] },
    bottle: { make: THINGS.bottle.facets, most: [15, 42] },
    anchor: { make: THINGS.anchor.facets, most: [30, 37] },
    chest: { make: THINGS.chest.facets, most: [36, 29] },
    starfish: { make: garden.starfish, most: [27, 27] },
    coral: { make: (random) => garden.coral(random, 1), most: [84, 86] },
    seaFan: { make: (random) => garden.seaFan(random, 1), most: [100, 70] },
    tubes: { make: (random) => garden.tubes(random, 1), most: [58, 74] },
    seaFlowers: { make: (random) => garden.seaFlowers(random, 1), most: [64, 56] },
    worm: { make: (random) => garden.worm(random, 2), most: [17, 36] }
};
/** Each drawn from every seed, by name. */
const DRAWN = Object.entries(MODELS).map(([name, { make }]): [string, Model[]] => [
    name,
    SEEDS.map((seed) => make(seeded(seed)))
]);
const of = (name: string) => DRAWN.find(([each]) => each === name)![1];
const tintsIn = (model: Model, pose: number) => model.poses[pose]!.faces.map(({ colour }) => colour);
/** How many of a pose's faces are gold; how many bottles hold something of this tint. */
const gold = (model: Model, pose: number) => tintsIn(model, pose).filter((tint) => tint === 'gold').length;
const holds = (tint: Tint) => of('bottle').filter((model) => tintsIn(model, 0).includes(tint)).length;
/** How high a piece of this size stands, on average. */
const tall = (make: (random: Random, size: number) => Model, size: number) =>
    SEEDS.reduce((sum, seed) => sum + make(seeded(seed), size).poses[0].high, 0) / SEEDS.length;

describe('the seabed’s low poly models', () => {
    it('stand on the sand, every pose whole in the one box round all of them', () => {
        for (const [name, models] of DRAWN)
            for (const [at, { poses }] of models.entries()) {
                const [{ wide, high }] = poses;
                const points = poses.flatMap(({ faces }) => faces.flatMap((face) => face.points));
                for (const pose of poses) expect([pose.wide, pose.high], `${name} ${at}`).toEqual([wide, high]);
                expect(Math.min(...points.flatMap(([x, y]) => [x, y])), `${name} ${at}`).toBeGreaterThan(0);
                expect(Math.max(...points.map(([x]) => x)), `${name} ${at}`).toBeLessThan(wide);
                expect(Math.max(...points.map(([, y]) => y)), `${name} ${at}`).toBeCloseTo(high, 9);
            }
    });

    it('are drawn the same from one seed, and never twice alike from forty', () => {
        for (const [name, models] of DRAWN) {
            expect(new Set(models.map((model) => JSON.stringify(model.poses))).size, name).toBe(SEEDS.length);
            expect(MODELS[name]!.make(seeded(7)), name).toEqual(models[6]);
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

    it('show what they hold as they open: a clam its pearl, a chest more of its gold', () => {
        for (const model of of('clam')) {
            expect(tintsIn(model, 0)).not.toContain('pearl');
            expect(tintsIn(model, 1)).toContain('pearl');
        }
        for (const model of of('chest')) expect(gold(model, 1)).toBeGreaterThan(gold(model, 0));
    });

    it('leave some of a bottle’s chances to chance: corked or open, a drink, a message or nothing in it', () => {
        for (const tint of ['cork', 'drink', 'paper'] as const) {
            expect(holds(tint), tint).toBeGreaterThan(2);
            expect(holds(tint), tint).toBeLessThan(SEEDS.length - 2);
        }
    });

    it('grow with the size told: corals, sea fans, sponge tubes and flowers', () => {
        for (const make of [garden.coral, garden.seaFan, garden.tubes, garden.seaFlowers]) {
            expect(tall(make, 0.5)).toBeGreaterThan(tall(make, 0) * 1.1);
            expect(tall(make, 1)).toBeGreaterThan(tall(make, 0.5) * 1.1);
        }
    });

    it('raise a worm’s plume over a tube as many rows high as told', () => {
        for (const seed of SEEDS)
            for (const rows of [1, 2, 3]) {
                const { high } = garden.worm(seeded(seed), rows).poses[0];
                expect(high).toBeGreaterThan(rows * GRID.line);
                expect(high).toBeLessThan((rows + 1) * GRID.line);
            }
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
                // Its foot in the middle of its box's foot
                const feet = solid.faces.flatMap(({ points }) => points).filter(([, y]) => y > solid.high - 1);
                expect(feet.length, `${seed} ${i}`).toBeGreaterThan(0);
            });
        }
    });
});

describe('the tints of the seabed’s low poly models', () => {
    it('give a thing the hue told, its tips one near it or across from it, else any', () => {
        const hues = SEEDS.map((seed) => tintsOf(seeded(seed)).body.night.h);
        expect(new Set(hues).size).toBeGreaterThan(30);
        const tips = SEEDS.map((seed) => {
            const { body, tip } = tintsOf(seeded(seed), 200);
            expect([body.night.h, body.day.h]).toEqual([200, 200]);
            return (tip.night.h - 200 + 360) % 360;
        });
        expect(new Set(tips).size).toBe(4);
    });

    it('keep what has a colour in nature near it, each a little its own', () => {
        const wood = SEEDS.map((seed) => tintsOf(seeded(seed)).wood.night);
        expect(new Set(wood.map(({ h }) => h)).size).toBe(SEEDS.length);
        for (const { h, l } of wood) {
            expect(Math.abs(h - 48)).toBeLessThanOrEqual(14);
            expect(Math.abs(l - 0.5)).toBeLessThanOrEqual(0.035 + 1e-9);
        }
    });

    it('name every colour a model’s faces take', () => {
        const paints = tintsOf(seeded(1));
        for (const [name, models] of DRAWN)
            for (const tint of new Set(
                models.flatMap((model) => model.poses.flatMap((_, pose) => tintsIn(model, pose)))
            ))
                expect(paints[tint], `${name} ${tint}`).toBeDefined();
    });
});
