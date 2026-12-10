// The seabed's life (docs/adr/0028-the-seabed-is-drawn-at-random.md): what the composer let move does, each at its
// own tempo, by Web Animations the compositor runs, as the decor's (src/tank/decor.ts). A pose shows in turn with
// the other by its opacity; nothing is rewritten while it moves. Reduced motion leaves the seabed as drawn, the crab
// gone; the pause holds every animation where it is.
import { motionPaused, prefersReducedMotion } from '../../ui/motion.ts';
import { endless } from '../decor.ts';
import { between } from '../sim.ts';
import type { Living } from './compose.ts';
import type { DrawnSeabed, Posed } from './draw.ts';

/** Each motion's length in milliseconds at the middle tempo: the slowest takes 1.4 times it, the quickest 0.6 (paced). */
const PACE = {
    sway: 6000,
    tentacle: 3500,
    snail: 18_000,
    seahorse: 3200,
    plume: 7000,
    clam: 12_000,
    eyes: 5000,
    crabStep: 520,
    /** The crab crosses in about this long, then stays away this long. */
    crabCross: 28_000,
    crabAway: 40_000
} as const;

/** The share of its time a posed thing shows its first pose: a plume out, a clam shut, eyes open. */
const FIRST_POSE: Readonly<Record<Posed['kind'], number>> = { plume: 0.7, clam: 0.55, eyes: 0.94 };

/** A motion's length at this thing's tempo. */
function paced(base: number, { tempo }: Pick<Living, 'tempo'>): number {
    return base * (1.4 - 0.8 * tempo);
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
    /** Follows the pause and reduced motion: call it when either changes. */
    sync(): void;
    /** Ends every motion: the seabed is drawn again, or taken out. */
    stop(): void;
}

export function startLife(drawn: DrawnSeabed): Life {
    let running: Animation[] = [];
    // To and fro between two transforms, from a point of its own in the swing
    const swing = (element: Element, [from, to]: [string, string], duration: number) =>
        running.push(
            endless(element, [{ transform: from }, { transform: to }], {
                duration,
                delay: -between(Math.random, 0, 2 * duration),
                direction: 'alternate',
                easing: 'ease-in-out'
            })
        );

    const start = () => {
        for (const { living, element, lean } of drawn.sways)
            if (living.moves) {
                const angle = between(Math.random, lean, lean + 3);
                swing(element, [`skewX(${-angle}deg)`, `skewX(${angle}deg)`], paced(PACE.sway, living));
            }
        // Tentacles sway from their foot, a wave running along each anemone
        for (const { living, tentacles } of drawn.anemones) {
            if (!living.moves) continue;
            const duration = paced(PACE.tentacle, living);
            const phase = between(Math.random, 0, 2 * duration);
            tentacles.forEach((tentacle, i) =>
                running.push(
                    endless(tentacle, [{ transform: 'rotate(-9deg)' }, { transform: 'rotate(9deg)' }], {
                        duration,
                        delay: -(phase + i * duration * 0.19),
                        direction: 'alternate',
                        easing: 'ease-in-out'
                    })
                )
            );
        }
        for (const { kind, living, poses } of drawn.posed) {
            if (!living.moves) continue;
            const duration = paced(PACE[kind], living);
            const delay = -between(Math.random, 0, duration);
            poses.forEach((pose, i) =>
                running.push(endless(pose, shown(FIRST_POSE[kind], i === 0), { duration, delay }))
            );
        }
        for (const { living, element, reach } of drawn.snails)
            if (living.moves)
                swing(element, ['translateX(0)', `translateX(${reach.toFixed(1)}px)`], paced(PACE.snail, living));
        for (const { living, element } of drawn.seahorses)
            if (living.moves) swing(element, ['translateY(0)', 'translateY(-6px)'], paced(PACE.seahorse, living));
        const { crab } = drawn;
        if (crab) {
            // Across along the sand line, then away a while
            const cross = paced(PACE.crabCross, crab);
            const share = cross / (cross + PACE.crabAway);
            const last = crab.path.length - 1;
            const keyframes = crab.path.map(({ x, y }, i) => ({
                transform: `translate(${x.toFixed(1)}px, ${y}px)`,
                offset: (i / last) * share
            }));
            keyframes.push({ ...keyframes.at(-1)!, offset: 1 });
            crab.element.hidden = false;
            running.push(
                endless(crab.element, keyframes, {
                    duration: cross + PACE.crabAway,
                    delay: -between(Math.random, 0, cross + PACE.crabAway)
                })
            );
            crab.steps.forEach((step, i) =>
                running.push(endless(step, shown(0.5, i === 0), { duration: PACE.crabStep }))
            );
        }
    };

    const stop = () => {
        for (const animation of running) animation.cancel();
        running = [];
        if (drawn.crab) drawn.crab.element.hidden = true;
    };

    const sync = () => {
        if (prefersReducedMotion()) return stop();
        if (running.length === 0) start();
        const paused = motionPaused();
        for (const animation of running)
            if (paused) animation.pause();
            else animation.play();
    };

    sync();
    return { sync, stop };
}
