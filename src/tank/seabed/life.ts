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
    bloom: 9000,
    hermit: 11_000,
    glow: 9000,
    crabStep: 130,
    /** The crab stays away this long between crossings. */
    crabAway: 40_000,
    shrimp: 2600,
    shrimpStep: 180
} as const;

/** The share of its time a posed thing shows its first pose: a plume out, a clam shut, eyes open. */
const FIRST_POSE: Readonly<Record<Posed['kind'], number>> = {
    plume: 0.7,
    clam: 0.55,
    eyes: 0.94,
    bloom: 0.7,
    hermit: 0.75
};

/** How far a drifting hue strays either side, in degrees. */
const DRIFT = 35;
/** The share of its crossing at which the crab stops, and how long it stops for, in milliseconds. */
const HALT = { at: 0.45, for: 2600 } as const;
/** The crab's bursts, in steps, and its rests between them, in milliseconds. */
const BURST = { least: 3, most: 9 } as const;
const REST = { least: 200, most: 900 } as const;

/** The crab's way across, a step a column: when it reaches each, and how long it rests there; and when its long stop
 * starts. */
function scuttle(count: number, step: number) {
    const steps: { index: number; at: number; rest: number }[] = [];
    const stop = Math.round((count - 1) * HALT.at);
    let time = 0;
    let burst = 0;
    let halt = 0;
    for (let index = 0; index < count; index++) {
        let rest = 0;
        if (index === stop) {
            rest = HALT.for;
            halt = time;
        } else if (--burst <= 0) {
            burst = Math.round(between(Math.random, BURST.least, BURST.most));
            rest = between(Math.random, REST.least, REST.most);
        }
        steps.push({ index, at: time, rest });
        time += rest + step;
    }
    return { steps, halt };
}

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

/** Keyframes that show an element only while the crab stops, from `from` for `hold` of the time; or all but then. */
function stopped(from: number, hold: number, during: boolean): Keyframe[] {
    const [on, off] = during ? [1, 0] : [0, 1];
    return [
        { opacity: off, offset: 0 },
        { opacity: off, offset: from },
        { opacity: on, offset: from },
        { opacity: on, offset: from + hold },
        { opacity: off, offset: from + hold },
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
        for (const { living, elements } of drawn.glows)
            if (living.moves) {
                const duration = paced(PACE.glow, living);
                const delay = -between(Math.random, 0, 2 * duration);
                for (const element of elements)
                    running.push(
                        endless(
                            element,
                            [{ filter: `hue-rotate(${-DRIFT}deg)` }, { filter: `hue-rotate(${DRIFT}deg)` }],
                            { duration, delay, direction: 'alternate', easing: 'ease-in-out' }
                        )
                    );
            }
        for (const { living, element, steps, reach } of drawn.shrimps)
            if (living.moves) {
                swing(element, ['translateX(0)', `translateX(${reach.toFixed(1)}px)`], paced(PACE.shrimp, living));
                steps.forEach((step, i) =>
                    running.push(endless(step, shown(0.5, i === 0), { duration: PACE.shrimpStep * 2 }))
                );
            }
        for (const { living, element } of drawn.seahorses)
            if (living.moves) swing(element, ['translateY(0)', 'translateY(-6px)'], paced(PACE.seahorse, living));
        const { crab } = drawn;
        if (crab) {
            // Across along the sand line a column a step, its legs one way then the other with each, in bursts with
            // short rests; once on the way it stops longer with its claws up. Then away a while.
            const { steps, halt } = scuttle(crab.path.length, paced(PACE.crabStep, crab));
            const end = steps.at(-1)!.at;
            const total = end + PACE.crabAway;
            const at = (time: number) => time / total;
            const keyframes: Keyframe[] = [];
            const legs: [Keyframe[], Keyframe[]] = [[], []];
            for (const { index, at: time, rest } of steps) {
                const { x, y } = crab.path[index]!;
                const transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
                keyframes.push({ transform, offset: at(time) });
                if (rest) keyframes.push({ transform, offset: at(time + rest) });
                legs.forEach((frames, pose) =>
                    frames.push({ opacity: index % 2 === pose ? 1 : 0, offset: at(time), easing: 'step-end' })
                );
            }
            keyframes.push({ ...keyframes.at(-1)!, offset: 1 });
            for (const frames of legs) frames.push({ ...frames.at(-1)!, offset: 1 });
            const timing = { duration: total, delay: -between(Math.random, 0, total) };
            crab.element.hidden = false;
            running.push(
                endless(crab.element, keyframes, timing),
                endless(crab.walk, stopped(at(halt), at(HALT.for), false), timing),
                endless(crab.halt, stopped(at(halt), at(HALT.for), true), timing),
                ...crab.steps.map((step, pose) => endless(step, legs[pose]!, timing))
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
