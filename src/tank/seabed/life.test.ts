// The seabed's life (life.ts), on made-up elements, without a DOM library: only what the composer let move moves,
// the pause and a seabed out of sight hold it, reduced motion stops it and sends the crab away, and each crossing of
// the crab gives way to a new one. The browser tests (e2e/tank-seabed.spec.ts) run it in the page.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { seeded } from '../world/chance.ts';
import type { Living } from './types.ts';
import type { DrawnSeabed } from './draw.ts';
import { startLife } from './life.ts';

const motion = vi.hoisted(() => ({ paused: false, reduced: false }));
vi.mock('../../ui/motion.ts', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../../ui/motion.ts')>()),
    motionPaused: () => motion.paused,
    prefersReducedMotion: () => motion.reduced
}));
// The real endless reads the pause from the page (html.still): a made-up page that holds the test's pause
vi.stubGlobal('document', {
    documentElement: { classList: { contains: (name: string) => name === 'still' && motion.paused } }
});

/** What life.ts touches of an animation. */
class Motion {
    playState: 'running' | 'paused' | 'idle' = 'running';
    onfinish: (() => void) | null = null;
    readonly keyframes: Keyframe[];
    readonly duration: number;
    readonly delay: number | undefined;
    constructor(keyframes: Keyframe[], options?: KeyframeAnimationOptions) {
        this.keyframes = keyframes;
        this.duration = Number(options?.duration ?? 0);
        this.delay = options?.delay;
    }
    pause() {
        this.playState = 'paused';
    }
    play() {
        this.playState = 'running';
    }
    cancel() {
        this.playState = 'idle';
    }
}

/** What life.ts touches of an element: its animations, and whether it is hidden. */
class Part {
    hidden = true;
    readonly motions: Motion[] = [];
    animate(keyframes: Keyframe[], options?: KeyframeAnimationOptions) {
        const animation = new Motion(keyframes, options);
        this.motions.push(animation);
        return animation;
    }
    /** Its animations not cancelled. */
    get live() {
        return this.motions.filter(({ playState }) => playState !== 'idle');
    }
}

const living = (moves: boolean): Living => ({ col: 0, row: 0, moves, tempo: 0.5 });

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

    it('starts a new crossing once one ends, the old one let go', () => {
        const { drawn, crab } = seabed();
        startLife(drawn, () => true);
        const [first] = crab.live;
        first!.onfinish!();
        expect(first!.playState).toBe('idle');
        expect(crab.live).toHaveLength(1);
        expect(crab.live[0]).not.toBe(first);
        // Its stop and its time away drawn anew: another timing on the way
        expect(crab.live[0]!.keyframes.map(({ offset }) => offset)).not.toEqual(
            first!.keyframes.map(({ offset }) => offset)
        );
    });

    it('crosses along the sand some times and over the rocks others, either way', () => {
        vi.spyOn(Math, 'random').mockImplementation(seeded(1));
        const { drawn, crab } = seabed();
        startLife(drawn, () => true);
        const crossings = Array.from({ length: 40 }, () => {
            const [animation] = crab.live;
            animation!.onfinish!();
            return String(animation!.keyframes[0]!.transform);
        });
        vi.restoreAllMocks();
        expect(new Set(crossings)).toEqual(
            new Set([
                'translate(0.0px, 0.0px)',
                'translate(63.0px, 0.0px)',
                'translate(0.0px, -24.0px)',
                'translate(63.0px, -24.0px)'
            ])
        );
    });

    it('stops the crab for a time of its own on each crossing, within its range', () => {
        vi.spyOn(Math, 'random').mockImplementation(seeded(4));
        const { drawn, crab, halt } = seabed();
        startLife(drawn, () => true);
        const stops = Array.from({ length: 60 }, () => {
            // The claws up from the third keyframe's offset to the fourth's, shares of the crossing's time
            const [up] = halt.live;
            const [, , from, to] = up!.keyframes.map(({ offset }) => Number(offset));
            const stop = (to! - from!) * up!.duration;
            crab.live[0]!.onfinish!();
            return stop;
        });
        vi.restoreAllMocks();
        expect(Math.min(...stops)).toBeGreaterThanOrEqual(1800);
        expect(Math.max(...stops)).toBeLessThanOrEqual(3400);
        expect(Math.max(...stops) - Math.min(...stops)).toBeGreaterThan(800);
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
