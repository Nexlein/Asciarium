// The seabed's life (life.ts), on made-up elements, without a DOM library: only what the composer let move moves, the
// pause and a seabed out of sight hold it, reduced motion stops it and sends the crab away, and what moves on the sand
// eats there. The browser tests (e2e/tank-seabed.spec.ts) run it in the page.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { seeded } from '../../world/chance.ts';
import type { Living } from '../types.ts';
import type { DrawnSeabed } from '../drawn.ts';
import { Part } from './fixture.ts';
import { startLife } from './life.ts';

const motion = vi.hoisted(() => ({ paused: false, reduced: false }));
vi.mock('../../../ui/motion.ts', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../../../ui/motion.ts')>()),
    motionPaused: () => motion.paused,
    prefersReducedMotion: () => motion.reduced
}));
// The real endless reads the pause from the page (html.still): a made-up page that holds the test's pause
vi.stubGlobal('document', {
    documentElement: { classList: { contains: (name: string) => name === 'still' && motion.paused } }
});

const living = (moves: boolean): Living => ({ col: 0, row: 0, moves, tempo: 0.5 });

/** A snail 40 px wide, on level sand, that roams 14 px to its right from 300 px across; or a shrimp. */
const snail = (moves: boolean) => {
    const way = Array.from({ length: 200 }, (_, col) => ({ x: (col - 20) * 7, y: 0 }));
    const foot = { x: 300, y: 0 };
    return { living: living(moves), element: new Part(), foot, isLeftward: false, wide: 40, reach: 14, way };
};

/** A seabed of a moving stalk, a still one, an anemone of three tentacles, and a crab ten columns across, along the
 * sand or two rows up over a rock. */
function seabed() {
    const [moving, still, element, walk, halt, left, right] = Array.from({ length: 7 }, () => new Part());
    const tentacles = [new Part(), new Part(), new Part()];
    const drawn = {
        sways: [
            { living: living(true), element: moving, kind: 'kelp' },
            { living: living(false), element: still, kind: 'grass' }
        ],
        anemones: [{ living: living(true), tentacles }],
        posed: [],
        snails: [],
        seahorses: [],
        shrimps: [],
        glows: [],
        crab: {
            element,
            walk,
            halt,
            steps: [left, right],
            ways: [
                Array.from({ length: 10 }, (_, i) => ({ x: i * 7, y: 0 })),
                Array.from({ length: 10 }, (_, i) => ({ x: i * 7, y: -24 }))
            ],
            wide: 70,
            tempo: 0.5
        },
        remove: () => undefined
    } as unknown as DrawnSeabed;
    return { drawn, moving: moving!, still: still!, tentacles, crab: element!, halt: halt! };
}

const all = (parts: Part[]) => parts.flatMap(({ live }) => live);

describe('startLife', () => {
    beforeEach(() => {
        motion.paused = false;
        motion.reduced = false;
    });

    it('moves only what the composer let move, and sends the crab across', () => {
        const { drawn, moving, still, tentacles, crab } = seabed();
        startLife(drawn, () => true);
        expect(moving.live).toHaveLength(1);
        expect(still.live).toHaveLength(0);
        expect(all(tentacles)).toHaveLength(3);
        expect(crab.hidden).toBe(false);
        expect(crab.live).toHaveLength(1);
    });

    it('holds every motion while paused or out of sight, and lets them go again', () => {
        const { drawn, moving, tentacles, crab } = seabed();
        let inSight = true;
        const life = startLife(drawn, () => inSight);
        const parts = [moving, ...tentacles, crab];
        motion.paused = true;
        life.sync();
        expect(new Set(all(parts).map(({ playState }) => playState))).toEqual(new Set(['paused']));
        motion.paused = false;
        inSight = false;
        life.sync();
        expect(new Set(all(parts).map(({ playState }) => playState))).toEqual(new Set(['paused']));
        inSight = true;
        life.sync();
        expect(new Set(all(parts).map(({ playState }) => playState))).toEqual(new Set(['running']));
    });

    it('runs a wave along an anemone, some to its left, some to its right, each tentacle already swaying', () => {
        const ways = Array.from({ length: 40 }, () => {
            const { drawn, tentacles } = seabed();
            startLife(drawn, () => true);
            const delays = all(tentacles).map(({ delay }) => delay ?? 0);
            expect(Math.max(...delays)).toBeLessThanOrEqual(0);
            const [first, middle, last] = delays;
            expect(middle! - first!).toBeCloseTo(last! - middle!, 6);
            return Math.sign(last! - first!);
        });
        for (const way of [-1, 1]) expect(ways.filter((each) => each === way).length).toBeGreaterThan(5);
    });

    it('stops everything under reduced motion, the crab away', () => {
        const { drawn, moving, tentacles, crab } = seabed();
        motion.reduced = true;
        startLife(drawn, () => true);
        expect(all([moving, ...tentacles, crab])).toHaveLength(0);
        expect(crab.hidden).toBe(true);
    });

    it('stops what moves as soon as less motion is asked for, the crab and the snails too', () => {
        const { drawn, moving, tentacles, crab } = seabed();
        const walker = snail(true);
        const life = startLife({ ...drawn, snails: [walker] } as unknown as DrawnSeabed, () => true);
        const parts = [moving, ...tentacles, crab, walker.element];
        for (const part of parts) expect(part.live).toHaveLength(1);
        motion.reduced = true;
        life.sync();
        expect(all(parts)).toHaveLength(0);
        expect(crab.hidden).toBe(true);
    });

    it('starts held while paused, and holds a new crossing begun then', () => {
        const { drawn, moving, tentacles, crab } = seabed();
        motion.paused = true;
        startLife(drawn, () => true);
        expect(new Set(all([moving, ...tentacles, crab]).map(({ playState }) => playState))).toEqual(
            new Set(['paused'])
        );
        // The crossing after it, begun still paused: only the pause holds it, not the sight
        crab.live[0]!.onfinish!();
        expect(crab.live.map(({ playState }) => playState)).toEqual(['paused']);
    });

    it('has the snails and the shrimps that move eat the crumbs under them, till it stops', () => {
        const under = [{ id: 0, x: 327, y: 0 }];
        const [still, moving] = [false, true].map((moves) =>
            Object.assign(snail(moves), { steps: [new Part(), new Part()] })
        );
        for (const [there, eats] of [
            [{ snails: [snail(true)] }, true],
            [{ shrimps: [moving] }, true],
            [{ snails: [snail(false)], shrimps: [still] }, false]
        ] as const) {
            const { drawn } = seabed();
            const life = startLife(Object.assign(drawn, { crab: undefined }, there), () => true);
            expect(life.graze(under).eaten).toEqual(eats ? [0] : []);
            life.stop();
            expect(life.graze(under)).toEqual({ eaten: [], awaited: [] });
        }
    });

    it('has one of them alone go for the crumbs at one place, the others leave them to it', () => {
        const goers = Array.from({ length: 20 }, (_, at) => {
            vi.spyOn(Math, 'random').mockImplementation(seeded(at));
            const { drawn } = seabed();
            const [one, other] = [snail(true), snail(true)];
            other.foot.x += 160;
            // Halfway between the two, as near to each
            const crumb = { id: 0, x: one.foot.x + one.wide / 2 + 80, y: 0 };
            const life = startLife(Object.assign(drawn, { crab: undefined, snails: [one, other] }), () => true);
            const { awaited } = life.graze([crumb]);
            const later = life.graze([crumb]);
            life.stop();
            vi.restoreAllMocks();
            return awaited.length + later.awaited.length;
        });
        expect(Math.max(...goers)).toBe(1);
        expect(goers.filter((count) => count === 1).length).toBeGreaterThan(10);
    });

    it('has the crab eat those a snail keeps, and any of them those under it, however near the next one', () => {
        const { drawn } = seabed();
        const [one, other] = [snail(true), snail(true)];
        // So near that each keeps the other's crumbs from it
        other.foot.x += one.wide / 2;
        const under = [one, other].map(({ foot, wide }, id) => ({ id, x: foot.x + wide / 2, y: 0 }));
        const life = startLife(Object.assign(drawn, { crab: undefined, snails: [one, other] }), () => true);
        expect(new Set(life.graze(under).eaten)).toEqual(new Set([0, 1]));
        life.stop();
        const called = Array.from({ length: 20 }, (_, at) => {
            vi.spyOn(Math, 'random').mockImplementation(seeded(at));
            const alone = seabed();
            const slow = snail(true);
            // Where the crab passes
            slow.foot.x = 40;
            const beside = { id: 0, x: slow.foot.x + slow.wide * 0.9, y: 0 };
            const both = startLife(Object.assign(alone.drawn, { snails: [slow] }), () => true);
            // The snail, called, awaits one; the crab too
            const { awaited, eaten } = both.graze([beside]);
            both.stop();
            vi.restoreAllMocks();
            return awaited.length + eaten.length;
        });
        expect(Math.max(...called)).toBe(2);
    });

    it('holds a new crossing begun out of sight', () => {
        const { drawn, crab } = seabed();
        let inSight = true;
        const life = startLife(drawn, () => inSight);
        inSight = false;
        life.sync();
        crab.live[0]!.onfinish!();
        expect(crab.live.map(({ playState }) => playState)).toEqual(['paused']);
    });
});
