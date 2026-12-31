import { describe, expect, it } from 'vitest';
import { GAITS, MOVES, PATHS, personalityOf } from './personality.ts';
import { TURN_STYLES } from './turns.ts';

/** The personalities of many fish, each from an id of its own. */
const MANY = Array.from({ length: 6000 }, (_, at) =>
    personalityOf({ id: `fish-${at.toString(36)}-${(at * 7919).toString(16)}` })
);

/** How many of MANY have each value `of` gives. */
function shares(of: (personality: (typeof MANY)[number]) => string): Map<string, number> {
    const count = new Map<string, number>();
    for (const personality of MANY) count.set(of(personality), (count.get(of(personality)) ?? 0) + 1);
    return count;
}

/** Every style in `count`, each for a fair share of MANY: four fifths of an even one, at least. */
function expectFair(count: Map<string, number>, styles: readonly string[]): void {
    expect([...count.keys()].toSorted()).toEqual([...styles].toSorted());
    for (const style of styles) expect(count.get(style), style).toBeGreaterThan((MANY.length / styles.length) * 0.8);
}

describe("a fish's personality", () => {
    it('gives each fish its own temper: loners and sociable ones, curious or not, bold or timid', () => {
        for (const trait of ['social', 'curious', 'bold'] as const) {
            const tenths = Array.from({ length: 10 }, () => 0);
            for (const { temper } of MANY) tenths[Math.floor(temper[trait] * 10)]! += 1;
            for (const count of tenths) expect(count, trait).toBeGreaterThan(MANY.length * 0.08);
        }
        for (const { temper } of MANY) expect(temper.stamina).toBeGreaterThanOrEqual(100);
    });

    it('is the same for the same fish, every time and on every screen', () => {
        const id = '8f14e45f-ceea-467a-9575-8d1b6c1f2a3b';
        expect(personalityOf({ id })).toEqual(personalityOf({ id }));
    });

    it("is the owner's fish's own each time it comes, dressed anew: its turns drawn one by one, and more often", () => {
        const dressed = Array.from({ length: 200 }, (_, dress) => personalityOf({ id: 'owner', dress }));
        expect(personalityOf({ id: 'owner', dress: 7 })).toEqual(dressed[7]);
        expect(new Set(dressed.map(({ swim }) => swim.speed)).size).toBe(200);
        expect(new Set(dressed.map(({ swim }) => `${swim.gait} ${swim.path.style}`)).size).toBe(
            GAITS.length * PATHS.length
        );
        for (const { turn, swim } of dressed) {
            expect(turn).toBeUndefined();
            expect(swim.habits.wander).toBeGreaterThanOrEqual(12);
            expect(swim.habits.wander).toBeLessThanOrEqual(35);
        }
    });

    it('gives each turn, gait and path to a fair share of fish', () => {
        expectFair(
            shares(({ turn }) => turn ?? 'drawn each time'),
            TURN_STYLES
        );
        expectFair(
            shares(({ swim }) => swim.gait),
            GAITS
        );
        expectFair(
            shares(({ swim }) => swim.path.style),
            PATHS
        );
    });

    it('likes heights all over the tank, so the fish do not swim in bands', () => {
        const tenths = Array.from({ length: 10 }, () => 0);
        for (const { swim } of MANY) tenths[Math.floor(swim.path.height * 10)]! += 1;
        for (const count of tenths) expect(count).toBeGreaterThan(MANY.length * 0.08);
    });

    it('goes quicker and beats faster the livelier it is', () => {
        const byEnergy = MANY.map(({ swim }) => swim).toSorted((a, b) => a.energy - b.energy);
        const speeds = byEnergy.map((swim) => swim.speed);
        expect(speeds).toEqual(speeds.toSorted((a, b) => a - b));
        expect(speeds[0]).toBeGreaterThanOrEqual(12);
        expect(speeds.at(-1)).toBeLessThanOrEqual(44);
        const [calm, lively] = [byEnergy.slice(0, 600), byEnergy.slice(-600)];
        const mean = (list: typeof calm) => list.reduce((sum, swim) => sum + swim.beat, 0) / list.length;
        expect(mean(lively)).toBeGreaterThan(mean(calm) + 3);
    });

    it('speeds up sooner and darts off harder the livelier it is', () => {
        const byEnergy = MANY.map(({ swim }) => swim).toSorted((a, b) => a.energy - b.energy);
        const [calm, lively] = [byEnergy[0]!, byEnergy.at(-1)!];
        expect(lively.habits.start).toBeLessThan(calm.habits.start);
        expect(lively.habits.dash).toBeGreaterThan(calm.habits.dash);
    });

    it('keeps every setting within what still swims well', () => {
        for (const { swim } of MANY) {
            expect(swim.body.sway).toBeGreaterThanOrEqual(0.04);
            expect(swim.body.sway).toBeLessThanOrEqual(0.2);
            expect(swim.body.head + swim.body.growth).toBeGreaterThan(0);
            expect(swim.beat).toBeGreaterThanOrEqual(4);
            expect(swim.beat).toBeLessThanOrEqual(11.5);
            expect(swim.path.height).toBeGreaterThanOrEqual(0);
            expect(swim.path.height).toBeLessThan(1);
            expect(swim.path.reach).toBeLessThanOrEqual(swim.path.style === 'waves' ? 30 : 10);
            expect(swim.tilt.most).toBeLessThanOrEqual(16);
            expect(swim.mood.swing).toBeLessThanOrEqual(0.35);
            expect(new Set(swim.moves.kinds).size).toBe(2);
            for (const kind of swim.moves.kinds) expect(MOVES).toContain(kind);
            expect(swim.moves.every).toBeGreaterThanOrEqual(30);
            expect(swim.habits.wander).toBeGreaterThanOrEqual(20);
            expect(swim.habits.wander).toBeLessThanOrEqual(90);
            expect(swim.habits.start).toBeGreaterThanOrEqual(0.8);
            expect(swim.habits.start).toBeLessThanOrEqual(2.4);
            expect(swim.strides.glide).toBeLessThan(swim.strides.burst);
        }
    });

    it('gives each fish its own appetite: gluttons, fish that let most crumbs go by, full after two crumbs or three', () => {
        const wants = MANY.map(({ appetite }) => appetite.want);
        expect(wants.filter((want) => want < 0.3).length).toBeGreaterThan(MANY.length * 0.1);
        expect(wants.filter((want) => want > 0.7).length).toBeGreaterThan(MANY.length * 0.1);
        expect(shares(({ appetite }) => String(appetite.bites))).toEqual(
            new Map([
                ['2', expect.any(Number)],
                ['3', expect.any(Number)]
            ])
        );
        for (const { appetite } of MANY) {
            expect(appetite.start).toBeGreaterThan(0);
            expect(appetite.start).toBeLessThanOrEqual(1);
            expect(appetite.rush).toBeGreaterThan(1);
            expect(appetite.sight).toBeGreaterThan(0);
            expect(appetite.regrow).toBeGreaterThan(0);
        }
    });
});
