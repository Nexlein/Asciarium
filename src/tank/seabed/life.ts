// The seabed's life (docs/adr/0028-the-seabed-is-drawn-at-random.md): what the composer let move does, each at its
// own tempo, by Web Animations the compositor runs, as the decor's (src/tank/draw/decor.ts). A pose shows in turn with
// the other by its opacity; nothing is rewritten while it moves. Reduced motion leaves the seabed as drawn, the crab
// gone; the pause holds every animation where it is.
import { endless, motionPaused, prefersReducedMotion } from '../../ui/motion.ts';
import { between, drawCount, drawOne, within } from '../world/chance.ts';
import type { Living } from './types.ts';
import type { DrawnSeabed, Posed, Way } from './draw.ts';

/** Each motion's length in milliseconds at the middle tempo: the quickest and the slowest take TEMPO times it
 * (paced). */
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
    chest: 14_000,
    glow: 11_000,
    crabStep: 130,
    shrimp: 2600,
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
/** The share of its round a snail or a shrimp rests at each end, from none to this. */
const REST_AT_END = 0.25;
/** Where on its way the crab stops, as a share of its crossing, and for how long, in milliseconds, drawn for each
 * crossing; and how long it stays away between crossings. */
const HALT = { at: [0.3, 0.7], for: [1800, 3400] } as const;
const AWAY = [25_000, 60_000] as const;
/** The crab's bursts, in steps, and its rests between them, in milliseconds. */
const BURST = [3, 9] as const;
const REST = [200, 900] as const;

/** The crab's way across, a step a column: when it reaches each, and how long it rests there; and when its long stop
 * starts, `halt.at` of the way across, for `halt.for` milliseconds. */
function scuttle(count: number, step: number, halt: { at: number; for: number }) {
    const steps: { index: number; at: number; rest: number }[] = [];
    const stop = Math.round((count - 1) * halt.at);
    let time = 0;
    let burst = 0;
    let stopsAt = 0;
    for (let index = 0; index < count; index++) {
        let rest = 0;
        if (index === stop) {
            rest = halt.for;
            stopsAt = time;
        } else if (--burst <= 0) {
            burst = drawCount(Math.random, BURST);
            rest = within(Math.random, REST);
        }
        steps.push({ index, at: time, rest });
        time += rest + step;
    }
    return { steps, halt: stopsAt };
}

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
    /** Follows the pause, reduced motion and whether the seabed is in sight: call it when any changes. */
    sync(): void;
    /** Ends every motion: the seabed is drawn again, or taken out. */
    stop(): void;
}

/** Sets the seabed's living things moving, while `inSight` says it is in sight. */
export function startLife(drawn: DrawnSeabed, inSight: () => boolean): Life {
    let running: Animation[] = [];
    const random = Math.random;
    // To and fro between two keyframes, from a point of its own in the swing, or `delay` in
    const swing = (
        element: Element,
        [from, to]: [Keyframe, Keyframe],
        duration: number,
        delay = -between(random, 0, 2 * duration)
    ) => running.push(endless(element, [from, to], { duration, delay, direction: 'alternate', easing: 'ease-in-out' }));
    // Out to `to` and back, resting a while at each end: a round takes twice `duration`
    const roam = (element: Element, to: string, duration: number) => {
        const [out, back] = [between(random, 0, REST_AT_END), between(random, 0, REST_AT_END)];
        const way = (1 - out - back) / 2;
        const easing = 'ease-in-out';
        running.push(
            endless(
                element,
                [
                    { transform: 'translateX(0)', offset: 0, easing },
                    { transform: 'translateX(0)', offset: out, easing },
                    { transform: to, offset: out + way, easing },
                    { transform: to, offset: out + way + back, easing },
                    { transform: 'translateX(0)', offset: 1 }
                ],
                { duration: 2 * duration, delay: -between(random, 0, 2 * duration) }
            )
        );
    };

    const start = () => {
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
        for (const { living, element, reach } of drawn.snails)
            if (living.moves) roam(element, `translateX(${reach.toFixed(1)}px)`, paced(PACE.snail, living));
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
        for (const { living, element, steps, reach } of drawn.shrimps)
            if (living.moves) {
                roam(element, `translateX(${reach.toFixed(1)}px)`, paced(PACE.shrimp, living));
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
        if (!crab) return;
        crab.element.hidden = false;
        // Across a column a step, along the sand line or over the rocks, its legs one way then the other with each, in
        // bursts with short rests; once on the way it stops longer with its claws up. Then away a while, and back
        // across, either way: each crossing drawn anew. The first starts somewhere along its way
        let crossing: Animation[] = [];
        const cross = (path: Way, first: boolean) => {
            const stop = { at: within(random, HALT.at), for: within(random, HALT.for) };
            const { steps, halt } = scuttle(path.length, paced(PACE.crabStep, crab), stop);
            const end = steps.at(-1)!.at;
            const total = end + within(random, AWAY);
            const at = (time: number) => time / total;
            const keyframes: Keyframe[] = [];
            const legs: [Keyframe[], Keyframe[]] = [[], []];
            for (const { index, at: time, rest } of steps) {
                const { x, y } = path[index]!;
                const transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
                keyframes.push({ transform, offset: at(time) });
                if (rest) keyframes.push({ transform, offset: at(time + rest) });
                legs.forEach((frames, pose) =>
                    frames.push({ opacity: index % 2 === pose ? 1 : 0, offset: at(time), easing: 'step-end' })
                );
            }
            keyframes.push({ ...keyframes.at(-1)!, offset: 1 });
            for (const frames of legs) frames.push({ ...frames.at(-1)!, offset: 1 });
            // Once, held at its end, away off the floor, until the next crossing takes over
            const timing: KeyframeAnimationOptions = {
                duration: total,
                delay: first ? -between(random, 0, total) : 0,
                iterations: 1,
                fill: 'forwards'
            };
            const next = [
                endless(crab.element, keyframes, timing),
                endless(crab.walk, stopped(at(halt), at(stop.for), false), timing),
                endless(crab.halt, stopped(at(halt), at(stop.for), true), timing),
                ...crab.steps.map((step, pose) => endless(step, legs[pose]!, timing))
            ];
            for (const animation of crossing) animation.cancel();
            running = [...running.filter((animation) => !crossing.includes(animation)), ...next];
            crossing = next;
            // Out of sight, it waits there with the rest
            if (!inSight()) for (const animation of next) animation.pause();
            next[0]!.onfinish = () => {
                if (!running.includes(next[0]!)) return;
                const way = drawOne(random, crab.ways);
                cross(random() < 0.5 ? way : way.toReversed(), false);
            };
        };
        cross(drawOne(random, crab.ways), true);
    };

    const stop = () => {
        for (const animation of running) animation.cancel();
        running = [];
        if (drawn.crab) drawn.crab.element.hidden = true;
    };

    const sync = () => {
        if (prefersReducedMotion()) return stop();
        if (running.length === 0) start();
        const paused = motionPaused() || !inSight();
        for (const animation of running)
            if (paused) animation.pause();
            else animation.play();
    };

    sync();
    return { sync, stop };
}
