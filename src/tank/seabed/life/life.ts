// The seabed's life (docs/adr/0028-the-seabed-is-drawn-at-random.md): what the composer let move does, each at its own
// tempo, by Web Animations the compositor runs, as the decor's (src/tank/draw/water/decor.ts). A pose shows in turn
// with the other by its opacity; nothing is rewritten while it moves. Reduced motion leaves the seabed as drawn, the
// crab gone (crab.ts); the pause holds every animation where it is. The crab, the snails and the shrimps eat the crumbs
// left on the sand (docs/adr/0086-the-water-is-alive.md).
import { endless, holdAll, motionPaused, prefersReducedMotion } from '../../../ui/motion.ts';
import { between, within } from '../../world/chance.ts';
import { startCrab } from './crab.ts';
import { startCrawler } from './crawler.ts';
import type { DrawnSeabed, Posed } from '../drawn.ts';
import type { Grazed, Grazer, Morsel } from './grazing.ts';
import type { Living } from '../types.ts';

/** Each motion's length in milliseconds at the middle tempo: the quickest and the slowest take TEMPO times it
 * (paced). */
const PACE = {
    sway: 6000,
    tentacle: 3500,
    snail: 36_000,
    seahorse: 3200,
    plume: 7000,
    clam: 12_000,
    eyes: 5000,
    bloom: 9000,
    hermit: 11_000,
    chest: 14_000,
    glow: 11_000,
    crabStep: 130,
    shrimp: 5200,
    shrimpStep: 180
} as const;

/** The share of its time a posed thing shows its first pose: a plume out, a clam or a chest shut, eyes open; each
 * strays from it by up to POSE_STRAY of what is left, so no two keep time. */
const FIRST_POSE: Readonly<Record<Posed['kind'], number>> = {
    plume: 0.7,
    clam: 0.55,
    eyes: 0.94,
    bloom: 0.7,
    hermit: 0.75,
    chest: 0.8
};
/** How far a posed thing's share strays either side, a share of what its first pose leaves. */
const POSE_STRAY = 0.5;

/** A motion's length at the quickest tempo and at the slowest, a share of its PACE. */
const TEMPO = { quickest: 0.6, slowest: 1.4 } as const;

/** How far a drifting hue strays either side, in degrees. */
const DRIFT = 35;
/** How far kelp and grass lean from their foot, in degrees. */
const LEAN = { kelp: [4, 7], grass: [7, 10] } as const;
/** An anemone's tentacles: how far they swing either way, in degrees, and how far each trails its neighbour, as a
 * share of the swing. */
const TENTACLE = { swing: [6, 12], wave: [0.12, 0.26] } as const;
/** How far a seahorse bobs, in pixels. */
const BOB = [4, 8] as const;
/** How fast each creeps to a crumb, in pixels a second. */
const CREEPS = { snail: [9, 24], shrimp: [26, 60] } as const;

/** A motion's length at this thing's tempo. */
function paced(base: number, { tempo }: Pick<Living, 'tempo'>): number {
    return base * (TEMPO.slowest - (TEMPO.slowest - TEMPO.quickest) * tempo);
}

/** Keyframes that show an element for the first `share` of the time, hide it for the rest; or the other way. */
function shown(share: number, first: boolean): Keyframe[] {
    const [on, off] = first ? [1, 0] : [0, 1];
    return [
        { opacity: on, offset: 0 },
        { opacity: on, offset: share },
        { opacity: off, offset: share },
        { opacity: off, offset: 1 }
    ];
}

export interface Life {
    /** Follows the pause, reduced motion and whether the seabed is in sight: call it when any changes. */
    sync(): void;
    /** Ends every motion: the seabed is drawn again, or taken out. */
    stop(): void;
    /** What the crab, the snails and the shrimps do of the crumbs on the sand now. */
    graze(morsels: readonly Morsel[]): Grazed;
}

/** Sets the seabed's living things moving, while `inSight` says it is in sight. */
export function startLife(drawn: DrawnSeabed, inSight: () => boolean): Life {
    let running: Animation[] = [];
    let isAlive = false;
    /** The crab, the snails and the shrimps. */
    let grazers: Grazer[] = [];
    const random = Math.random;
    const isHeld = () => motionPaused() || !inSight();
    // To and fro between two keyframes, from a point of its own in the swing, or `delay` in
    const swing = (
        element: Element,
        [from, to]: [Keyframe, Keyframe],
        duration: number,
        delay = -between(random, 0, 2 * duration)
    ) => running.push(endless(element, [from, to], { duration, delay, direction: 'alternate', easing: 'ease-in-out' }));

    const start = () => {
        isAlive = true;
        for (const { living, element, kind } of drawn.sways)
            if (living.moves) {
                const angle = within(random, LEAN[kind]);
                swing(
                    element,
                    [{ transform: `skewX(${-angle}deg)` }, { transform: `skewX(${angle}deg)` }],
                    paced(PACE.sway, living)
                );
            }
        // Tentacles sway from their foot, a wave running along each anemone, one way or the other
        for (const { living, tentacles } of drawn.anemones) {
            if (!living.moves) continue;
            const duration = paced(PACE.tentacle, living);
            const phase = between(random, 0, 2 * duration);
            const angle = within(random, TENTACLE.swing);
            const wave = within(random, TENTACLE.wave);
            const isLeftward = random() < 0.5;
            tentacles.forEach((tentacle, i) =>
                swing(
                    tentacle,
                    [{ transform: `rotate(${-angle}deg)` }, { transform: `rotate(${angle}deg)` }],
                    duration,
                    -(phase + (isLeftward ? i : tentacles.length - 1 - i) * duration * wave)
                )
            );
        }
        for (const { kind, living, poses } of drawn.posed) {
            if (!living.moves) continue;
            const duration = paced(PACE[kind], living);
            const delay = -between(random, 0, duration);
            const usual = FIRST_POSE[kind];
            const share = usual + between(random, -POSE_STRAY, POSE_STRAY) * (1 - usual);
            poses.forEach((pose, i) => running.push(endless(pose, shown(share, i === 0), { duration, delay })));
        }
        for (const kind of ['snail', 'shrimp'] as const)
            for (const crawler of drawn[`${kind}s`])
                if (crawler.living.moves) {
                    const round = paced(PACE[kind], crawler.living);
                    grazers.push(startCrawler(crawler, { round, speed: CREEPS[kind] }, isHeld));
                }
        for (const { living, elements } of drawn.glows)
            if (living.moves) {
                const duration = paced(PACE.glow, living);
                const delay = -between(random, 0, 2 * duration);
                for (const element of elements)
                    swing(
                        element,
                        [{ filter: `hue-rotate(${-DRIFT}deg)` }, { filter: `hue-rotate(${DRIFT}deg)` }],
                        duration,
                        delay
                    );
            }
        for (const { living, steps } of drawn.shrimps)
            if (living.moves) {
                const step = paced(PACE.shrimpStep, living);
                steps.forEach((legs, i) => running.push(endless(legs, shown(0.5, i === 0), { duration: 2 * step })));
            }
        for (const { living, element } of drawn.seahorses)
            if (living.moves)
                swing(
                    element,
                    [{ transform: 'translateY(0)' }, { transform: `translateY(${-within(random, BOB)}px)` }],
                    paced(PACE.seahorse, living)
                );
        const { crab } = drawn;
        if (crab) grazers.push(startCrab(crab, paced(PACE.crabStep, crab), isHeld));
    };

    const stop = () => {
        for (const animation of running) animation.cancel();
        running = [];
        for (const grazer of grazers) grazer.stop();
        grazers = [];
        isAlive = false;
    };

    const sync = () => {
        if (prefersReducedMotion()) return stop();
        if (!isAlive) start();
        const isPaused = isHeld();
        holdAll(running, isPaused);
        for (const grazer of grazers) grazer.hold(isPaused);
    };

    const graze = (morsels: readonly Morsel[]): Grazed => {
        const all = grazers.map((grazer) =>
            grazer.graze(morsels, (morsel, wide) =>
                grazers.some((other) => other !== grazer && other.keeps(morsel, wide))
            )
        );
        return { eaten: all.flatMap(({ eaten }) => eaten), awaited: all.flatMap(({ awaited }) => awaited) };
    };

    sync();
    return { sync, stop, graze };
}
