import { describe, expect, it } from 'vitest';
import { seeded } from '../chance.ts';
import { GLYPHS } from '../glyphs.ts';
import { blow, bubbleLooks, bubbleMouth, bubbleWait, setVents } from './bubbles.ts';
import { addFish } from './entering.ts';
import { TANK, run } from './fixture.ts';
import { STEP } from './place.ts';
import type { Bubble, Depth } from './types.ts';
import { advance, createWorld } from './world.ts';

/** A plain bubble, as a fish blows it. */
const BLOWN = { marked: false, gold: false, touched: false } as const;

/** What a bubble that does not rise shows, `risen` of the way up from 450 px under the surface, `late` its own. */
function shownAt(risen: number, late: number): string | undefined {
    const world = createWorld(1, TANK);
    world.bubbles.push({
        id: 1,
        x: 300,
        y: 480 - risen * 450,
        glyph: '.',
        looks: '.°oO*',
        glow: 0.5,
        marked: false,
        gold: false,
        from: 480,
        life: 0,
        rise: 0,
        start: 1,
        speedUp: 0,
        phase: 0,
        swayRate: 0,
        swayAcross: 0,
        carried: 0,
        late,
        pops: 1,
        popping: undefined
    });
    run(world, STEP);
    return world.bubbles[0]?.glyph;
}

/** What `value` gives of these bubbles, on average. */
const mean = (of: readonly Bubble[], value: (bubble: Bubble) => number) =>
    of.reduce((sum, bubble) => sum + value(bubble), 0) / of.length;

/** Those of the bubbles that pop near the surface. */
const topmost = (popping: { y: number }[]) => popping.filter(({ y }) => y < 100);

describe('bubbles', () => {
    it('sets vents and lets their bubbles out without changing the fish the world draws next', () => {
        const calm = createWorld(7, TANK);
        const vented = createWorld(7, TANK);
        setVents(vented, [
            { x: 100, y: 650 },
            { x: 300, y: 650 }
        ]);
        // Long enough for every vent to blow, as it may before the fish list arrives
        run(vented, 8);
        expect(vented.bubbles.length).toBeGreaterThan(0);
        expect(Array.from({ length: 5 }, () => vented.random())).toEqual(
            Array.from({ length: 5 }, () => calm.random())
        );
    });

    it('lets the fish swim the same whenever the page lays the vents out, however many bubbles they have out', () => {
        const vents = Array.from({ length: 6 }, (_, i) => ({ x: 100 + 150 * i, y: 650 }));
        // A minute of steps, the vents laid out again at one of them, as a font come in or a resize does
        const swum = (relaidAt?: number) => {
            const world = createWorld(7, TANK);
            for (let i = 0; i < 8; i++) addFish(world, { id: `f${i}`, width: 80, height: 18, count: 8, depth: 1 });
            setVents(world, vents);
            for (let step = 0; step < 60 / STEP; step++) {
                if (step === relaidAt) setVents(world, vents);
                advance(world, STEP);
            }
            return { fish: world.fish.map(({ x, y }) => [x, y]), next: world.random() };
        };
        expect(swum(12)).toEqual(swum());
    });

    it('grow as they rise, and pop at the surface', () => {
        const world = createWorld(1, TANK);
        blow(world, 300, 480, BLOWN, world.random);
        const [bubble] = world.bubbles as [Bubble];
        Object.assign(bubble, { pops: 1, looks: '.°oO*' });
        const glyphs: string[] = [];
        run(world, 30, () => {
            if (world.bubbles.includes(bubble) && glyphs.at(-1) !== bubble.glyph) glyphs.push(bubble.glyph);
        });
        expect(glyphs.join('')).toBe('.°oO*');
        expect(world.bubbles).not.toContain(bubble);
    });

    it('pop at the surface, but for some on their way, anywhere on it', () => {
        const world = createWorld(6, TANK);
        // Where each popped, a share of its way up
        const popped = new Map<number, number>();
        for (let burst = 0; burst < 40; burst++) {
            for (let k = 0; k < 10; k++) blow(world, 100 + 100 * k, 480, BLOWN, world.random);
            run(world, 24, () => {
                for (const { id, y, popping } of world.bubbles)
                    if (popping !== undefined && !popped.has(id)) popped.set(id, (480 - y) / 450);
            });
        }
        const early = [...popped.values()].filter((risen) => risen < 0.97);
        expect(popped.size).toBe(400);
        expect(Math.abs(early.length / popped.size - world.bubbling.early)).toBeLessThan(0.06);
        expect(Math.min(...early)).toBeGreaterThanOrEqual(0.25);
        expect(Math.max(...early) - Math.min(...early)).toBeGreaterThan(0.4);
    });

    it("are not the same mix twice: how often each kind comes, and pops on its way, is the visit's own", () => {
        const visits = Array.from({ length: 60 }, (_, seed) => createWorld(seed + 1, TANK).bubbling);
        const early = visits.map((visit) => visit.early);
        expect(Math.min(...early)).toBeGreaterThanOrEqual(0.08);
        expect(Math.max(...early)).toBeLessThanOrEqual(0.32);
        expect(Math.max(...early) - Math.min(...early)).toBeGreaterThan(0.18);
        // The share of the large ones, the last kind
        const large = visits.map(
            ({ kinds }) => kinds.at(-1)!.weight / kinds.reduce((sum, { weight }) => sum + weight, 0)
        );
        expect(Math.max(...large)).toBeGreaterThan(Math.min(...large) * 2);
    });

    it('set off gently, from rest, each in its own time', () => {
        const world = createWorld(3, TANK);
        for (let k = 0; k < 12; k++) blow(world, 100 + 100 * k, 690, BLOWN, world.random);
        const all = [...world.bubbles];
        run(world, STEP);
        for (const { from, y, rise } of all) expect(from - y).toBeLessThan(rise * STEP * 0.05);
        run(world, 2);
        for (const { y, rise, id } of all) {
            const was = y;
            const now = world.bubbles.find((bubble) => bubble.id === id);
            if (!now || now.popping !== undefined) continue;
            run(world, STEP);
            expect(was - now.y).toBeGreaterThanOrEqual(rise * STEP);
        }
        expect(new Set(all.map(({ start }) => start.toFixed(1))).size).toBeGreaterThan(4);
    });

    it('each draw their looks: round things growing a step or two at a time, then a star', () => {
        const random = seeded(3);
        const round = Array.from(GLYPHS.round);
        const sizesOf = (look: string) => Array.from(look.slice(0, 4), (ch) => round.indexOf(ch));
        const looks = Array.from({ length: 200 }, () => bubbleLooks(random, { first: [0, 2], step: [1, 2] }));
        for (const look of looks) {
            const sizes = sizesOf(look);
            expect(sizes[0]).toBeLessThan(3);
            for (let i = 1; i < 4; i++) expect(sizes[i]! - sizes[i - 1]!).toBeOneOf([1, 2]);
            expect(GLYPHS.star).toContain(look[4]);
        }
        expect(new Set(looks).size).toBeGreaterThan(30);
        // One that starts large stops at the largest there is
        const large = Array.from({ length: 50 }, () => sizesOf(bubbleLooks(random, { first: [4, 4], step: [2, 2] })));
        for (const sizes of large) expect(sizes.at(-1)).toBe(round.length - 1);
    });

    it('come in kinds: slow beads that stay small, usual ones, and large ones that wobble up fast', () => {
        const world = createWorld(2, TANK);
        const bubbles = Array.from({ length: 400 }, () => {
            world.bubbles = [];
            blow(world, 300, 480, BLOWN, world.random);
            return world.bubbles[0]!;
        });
        const round = Array.from(GLYPHS.round);
        const largest = ({ looks }: Bubble) => round.indexOf(looks[3]!);
        const slow = bubbles.filter(({ rise }) => rise < 34);
        const fast = bubbles.filter(({ rise }) => rise > 52);
        for (const some of [slow, fast]) expect(some.length).toBeGreaterThan(30);
        expect(mean(fast, largest)).toBeGreaterThan(mean(slow, largest) + 2);
        expect(mean(fast, ({ swayAcross }) => swayAcross)).toBeGreaterThan(
            mean(slow, ({ swayAcross }) => swayAcross) + 8
        );
    });

    it.each([
        [0.115, '.'],
        [0.125, '°']
    ])('show a bubble risen %s of the way as %s: the dot ends a little past a tenth', (risen, glyph) => {
        expect(shownAt(risen, 0)).toBe(glyph);
    });

    it("pop at the foot of the bar's controls where they rise beneath them, at the surface elsewhere", () => {
        const world = createWorld(1, { ...TANK, bar: { left: 200, right: 400, bottom: 70 } });
        setVents(world, [
            { x: 300, y: 650 },
            { x: 800, y: 650 }
        ]);
        const popped = new Map<number, { x: number; y: number }>();
        run(world, 30, () => {
            for (const { id, x, y, popping } of world.bubbles)
                if (popping !== undefined && !popped.has(id)) popped.set(id, { x, y });
        });
        const under = [...popped.values()].filter(({ x }) => x < 500);
        const open = [...popped.values()].filter(({ x }) => x >= 500);
        expect(under.length).toBeGreaterThan(0);
        expect(open.length).toBeGreaterThan(0);
        // But for those that pop on their way
        expect(topmost(under).length).toBeGreaterThan(0);
        expect(topmost(open).length).toBeGreaterThan(0);
        for (const { y } of topmost(under)) {
            expect(y).toBeGreaterThan(60);
            expect(y).toBeLessThanOrEqual(70);
        }
        expect(Math.min(...open.map(({ y }) => y))).toBeLessThanOrEqual(30);
    });

    it('come from middle and near fish, never from far ones', () => {
        const far = createWorld(1, TANK);
        for (let i = 0; i < 6; i++) addFish(far, { id: `f${i}`, width: 80, height: 18, count: 8, depth: 0 });
        run(far, 60);
        expect(far.bubbles).toEqual([]);

        const near = createWorld(1, TANK);
        for (let i = 0; i < 6; i++)
            addFish(near, { id: `f${i}`, width: 80, height: 18, count: 8, depth: (1 + (i % 2)) as Depth });
        let seen = 0;
        run(near, 60, () => (seen = Math.max(seen, near.bubbles.length)));
        expect(seen).toBeGreaterThan(0);
    });

    it('are 50 at most, and the newest fish always finds room for its own', () => {
        const world = createWorld(1, TANK);
        setVents(
            world,
            Array.from({ length: 20 }, (_, i) => ({ x: 60 + i * 60, y: 650 }))
        );
        for (let i = 0; i < 20; i++) addFish(world, { id: `f${i}`, width: 80, height: 18, count: 8, depth: 2 });
        addFish(world, { id: 'newest', width: 80, height: 18, count: 8, depth: 1, marked: true });
        // Marked bubbles that came in while the tank was too full for an ordinary one (20)
        let squeezedIn = 0;
        let before = 0;
        run(world, 60, () => {
            expect(world.bubbles.length).toBeLessThanOrEqual(50);
            if (before >= 20)
                squeezedIn += world.bubbles.filter((bubble) => bubble.marked && bubble.life <= STEP).length;
            before = world.bubbles.length;
        });
        expect(squeezedIn).toBeGreaterThan(0);
    });

    it.each([
        [0.115, -0.01, '°'],
        [0.125, 0.01, '.']
    ])('show a bubble risen %s of the way, %s late, by its own stages', (risen, late, glyph) => {
        expect(shownAt(risen, late)).toBe(glyph);
    });

    it('each draw a rise, a speed-up, a sway and a lateness of their own, within their ranges', () => {
        const seen: Bubble[] = [];
        for (let seed = 0; seed < 12; seed++) {
            const world = createWorld(seed, TANK);
            setVents(
                world,
                Array.from({ length: 6 }, (_, i) => ({ x: 100 + 150 * i, y: 650 }))
            );
            run(world, 12, () => {
                for (const bubble of world.bubbles) if (bubble.life <= STEP) seen.push(bubble);
            });
        }
        expect(seen.length).toBeGreaterThan(200);
        const bounds = {
            rise: [20, 74],
            speedUp: [0.05, 0.11],
            swayRate: [1.2, 5.5],
            swayAcross: [6, 44],
            late: [-0.08, 0.08]
        } as const;
        for (const [key, [least, most]] of Object.entries(bounds)) {
            const values = seen.map((bubble) => bubble[key as keyof typeof bounds]);
            expect(Math.min(...values)).toBeGreaterThanOrEqual(least);
            expect(Math.max(...values)).toBeLessThanOrEqual(most);
            // Spread over the range, not one value
            expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan((most - least) / 2);
        }
    });

    it("wait their own time: a stream from the newest fish, a rush as the owner's comes in, else now and then", () => {
        const random = seeded(5);
        for (let i = 0; i < 500; i++) {
            const stream = bubbleWait({ marked: true, fanfare: 0 }, random);
            const rush = bubbleWait({ marked: false, fanfare: 3 }, random);
            const now = bubbleWait({ marked: false, fanfare: 0 }, random);
            expect(rush).toBeGreaterThanOrEqual(0.04);
            expect(rush).toBeLessThanOrEqual(0.16);
            expect(stream).toBeGreaterThanOrEqual(0.5);
            expect(stream).toBeLessThanOrEqual(1.7);
            expect(now).toBeGreaterThanOrEqual(5);
            expect(now).toBeLessThanOrEqual(22);
        }
    });

    it('leave a vent every 2.2 to 6 seconds, the first within its wait and a half, in bursts of one to six', () => {
        for (let seed = 0; seed < 20; seed++) {
            const world = createWorld(seed, TANK);
            setVents(world, [{ x: 300, y: 650 }]);
            const [vent] = world.vents;
            expect(vent!.every).toBeGreaterThanOrEqual(2.2);
            expect(vent!.every).toBeLessThanOrEqual(6);
            expect(vent!.next).toBeLessThanOrEqual(1.5 * vent!.every);
        }
        const world = createWorld(3, TANK);
        setVents(world, [{ x: 300, y: 650 }]);
        const bursts: number[] = [];
        run(world, 200, () => {
            const fresh = world.bubbles.filter((bubble) => bubble.life <= STEP);
            if (fresh.length) bursts.push(fresh.length);
            // Up to 6 px right of the vent, and a step's sway
            for (const { x } of fresh) {
                expect(x).toBeGreaterThanOrEqual(299.5);
                expect(x).toBeLessThanOrEqual(306.5);
            }
        });
        expect(new Set(bursts)).toEqual(new Set([1, 2, 3, 4, 5, 6]));
    });

    it("rise in gold all along the owner's fish as it comes in, once half of it shows, a number drawn each time", () => {
        const counts = new Set<number>();
        const spread: number[] = [];
        for (let seed = 0; seed < 40; seed++) {
            const world = createWorld(seed, TANK);
            const size = { width: 108, height: 18, count: 9, head: 3, depth: 1 } as const;
            const facing = seed % 2 ? 'right' : 'left';
            const from = { way: 'in', middle: 400, facing, beyond: 30, after: 0.5 } as const;
            const fish = addFish(world, { ...size, id: 'owner', dress: seed }, from);
            // At either wall, a little less than half of it in the water
            fish.x = facing === 'right' ? TANK.left - 60 : TANK.right - 48;
            const due = fish.fanfare;
            counts.add(due);
            // Where each bubble starts along its line, 0 to 1
            const along: number[] = [];
            run(world, 8, () => {
                const inWater = Math.min(fish.x + fish.width, TANK.right) - Math.max(fish.x, TANK.left);
                if (inWater < fish.width / 2 - 1) expect(world.bubbles).toEqual([]);
                for (const { x, gold } of world.bubbles.filter(({ life }) => life <= STEP)) {
                    expect(gold).toBe(true);
                    along.push((x - fish.x) / fish.width);
                    // In the water, but for a step's sway; one from its mouth, just ahead of it, may follow
                    if (fish.fanfare === 0) continue;
                    expect(x).toBeGreaterThan(TANK.left - 1);
                    expect(x).toBeLessThan(TANK.right + 1);
                }
            });
            expect(fish.fanfare).toBe(0);
            // One or two from its mouth may follow
            expect(along.length).toBeGreaterThanOrEqual(due);
            expect(along.length).toBeLessThanOrEqual(due + 5);
            spread.push(Math.max(...along) - Math.min(...along));
        }
        // Along half of it at first, then all of it
        expect(Math.min(...spread)).toBeGreaterThan(0.3);
        expect(Math.max(...spread)).toBeGreaterThan(0.9);
        // Ten to twenty
        expect(Math.min(...counts)).toBeGreaterThanOrEqual(10);
        expect(Math.max(...counts)).toBeLessThanOrEqual(20);
        expect(counts.size).toBeGreaterThan(6);
    });

    it('find room past the ordinary ones for a creature the visitor touched, up to thirty', () => {
        const world = createWorld(1, TANK);
        const blowTen = (touched: boolean) => {
            for (let i = 0; i < 10; i++) blow(world, 400, 500, { marked: false, gold: false, touched }, world.random);
            return world.bubbles.length;
        };
        expect([false, false, false].map(blowTen)).toEqual([10, 20, 20]);
        expect([true, true].map(blowTen)).toEqual([30, 30]);
    });

    it("find room for all the owner's gold, in a tank as full as it gets of the others' bubbles", () => {
        const size = { width: 80, height: 18, count: 8 } as const;
        for (let seed = 0; seed < 12; seed++) {
            const world = createWorld(seed, TANK);
            const vents = Array.from({ length: 20 }, (_, i) => ({ x: 60 + i * 60, y: 650 }));
            setVents(world, vents);
            for (let i = 0; i < 20; i++) addFish(world, { ...size, id: `f${i}`, depth: 2 });
            addFish(world, { ...size, id: 'newest', depth: 1, marked: true });
            run(world, 20);
            const king = addFish(world, { ...size, id: 'owner', depth: 1, dress: seed });
            const due = king.fanfare;
            let risen = 0;
            run(world, 8, () => {
                risen += world.bubbles.filter(({ gold, life }) => gold && life <= STEP).length;
            });
            expect(king.fanfare).toBe(0);
            expect(risen, `seed ${seed}`).toBeGreaterThanOrEqual(due);
        }
    });

    it('gives any other fish its bubbles without gold', () => {
        const world = createWorld(4, TANK);
        const fish = addFish(world, { id: 'a', width: 80, height: 18, count: 8, depth: 1, marked: true });
        run(world, 20);
        expect(fish.fanfare).toBe(0);
        expect(world.bubbles.length).toBeGreaterThan(3);
        expect(world.bubbles.filter(({ gold }) => gold)).toEqual([]);
    });

    it("come from a fish's head, just above its top, the way it heads", () => {
        const fish = { x: 100, y: 200, width: 80 };
        expect(bubbleMouth(fish, true)).toEqual({ x: 180, y: 198 });
        expect(bubbleMouth(fish, false)).toEqual({ x: 92, y: 198 });
    });
});
