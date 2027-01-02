// The crab (docs/adr/0028-the-seabed-is-drawn-at-random.md): it crosses the floor a step a column, in bursts with short
// rests, stops longer once on the way with its claws up, and stays away a while, each crossing drawn anew. Crumbs left
// on the sand may call it (docs/adr/0086-the-water-is-alive.md): it hurries to the nearest, from where it is or back in
// from a side, stops there, claws up, then goes on to the next; and it eats any it walks over, a snail's too.
import { endless, holdAll } from '../../../ui/motion.ts';
import { between, drawCount, drawOne, within } from '../../world/chance.ts';
import type { DrawnSeabed } from '../drawn.ts';
import { reaches, whim } from './grazing.ts';
import type { Grazed, Grazer, Morsel, Spot, Way } from './grazing.ts';

/** Where on its way the crab stops, as a share of its crossing, and for how long, in milliseconds, drawn for each
 * crossing; and how long it stays away between crossings. */
const HALT = { at: [0.3, 0.7], for: [1800, 3400] } as const;
const AWAY = [25_000, 60_000] as const;
/** Its bursts, in steps, and its rests between them, in milliseconds. */
const BURST = [3, 9] as const;
const REST = [200, 900] as const;
/** How long its steps and its rests take on its way to a crumb, a share of what they usually do. */
const HURRY = [0.2, 0.45] as const;

interface Step {
    at: number;
    rest: number;
}

/** Its steps across so many columns: when it reaches each, and how long it rests there, in milliseconds; it stops long
 * at the column `halt.column`, for `halt.for`. */
function scuttle(columns: number, halt: { column: number; for: number }, step: number, hurry: number): Step[] {
    const steps: Step[] = [];
    let time = 0;
    let burst = 0;
    for (let column = 0; column < columns; column++) {
        let rest = 0;
        if (column === halt.column) rest = halt.for;
        else if (--burst <= 0) {
            burst = drawCount(Math.random, BURST);
            rest = hurry * within(Math.random, REST);
        }
        steps.push({ at: time, rest });
        time += rest + hurry * step;
    }
    return steps;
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

/** The column of a path that brings a creature so wide nearest a crumb. */
function columnBy(path: Way, wide: number, morsel: Morsel): number {
    const away = ({ x }: Spot) => Math.abs(x + wide / 2 - morsel.x);
    return path.reduce((best, spot, column) => (away(spot) < away(path[best]!) ? column : best), 0);
}

/** The keyframes of a crossing that takes `total` milliseconds, its time away with it: where it is, held there once
 * across; and its legs, one way then the other with each step. */
function walked(path: Way, steps: readonly Step[], total: number): { keyframes: Keyframe[]; legs: Keyframe[][] } {
    const keyframes: Keyframe[] = [];
    const legs: Keyframe[][] = [[], []];
    steps.forEach(({ at, rest }, index) => {
        const { x, y } = path[index]!;
        const transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
        keyframes.push({ transform, offset: at / total });
        if (rest) keyframes.push({ transform, offset: (at + rest) / total });
        legs.forEach((frames, pose) =>
            frames.push({ opacity: index % 2 === pose ? 1 : 0, offset: at / total, easing: 'step-end' })
        );
    });
    for (const frames of [keyframes, ...legs]) frames.push({ ...frames.at(-1)!, offset: 1 });
    return { keyframes, legs };
}

/** Sends the crab across, a step in `step` milliseconds, held where it is while `isHeld` says so; stopped, it is off
 * the floor. */
export function startCrab(crab: NonNullable<DrawnSeabed['crab']>, step: number, isHeld: () => boolean): Grazer {
    const random = Math.random;
    let animations: Animation[] = [];
    const wants = whim(random);
    /** Its way now, and the whole one it is a part of, from side to side; and when it looks for crumbs: all along, or
     * once it has stopped at the one it goes to. */
    let crossing: { path: Way; whole: Way; steps: Step[]; delay: number; looksAt: number };
    /** The whole ways across, each from one side and from the other. */
    const crossings = crab.ways.flatMap((way) => [way, way.toReversed()]);

    /** Along this path: over the sand line or the rocks, its legs one way then the other with each step. Then away a
     * while, off the floor, until the next crossing takes over, either way. The first starts somewhere along its way.
     */
    const cross = (path: Way, { isFirst = false, hurry = 1, goal = -1 } = {}) => {
        const whole = crossings.includes(path) ? path : crossing.whole;
        const column = goal < 0 ? Math.round((path.length - 1) * within(random, HALT.at)) : goal;
        const halt = { column, for: within(random, HALT.for) };
        const steps = scuttle(path.length, halt, step, hurry);
        const total = steps.at(-1)!.at + within(random, AWAY);
        const at = (time: number) => time / total;
        const { keyframes, legs } = walked(path, steps, total);
        const delay = isFirst ? -between(random, 0, total) : 0;
        // Once, held at its end, away off the floor, until the next crossing takes over
        const timing: KeyframeAnimationOptions = { duration: total, delay, iterations: 1, fill: 'forwards' };
        const { at: stops } = steps[column]!;
        const next = [
            endless(crab.element, keyframes, timing),
            endless(crab.walk, stopped(at(stops), at(halt.for), false), timing),
            endless(crab.halt, stopped(at(stops), at(halt.for), true), timing),
            ...crab.steps.map((legsOf, pose) => endless(legsOf, legs[pose]!, timing))
        ];
        for (const animation of animations) animation.cancel();
        animations = next;
        crossing = { path, whole, steps, delay, looksAt: goal < 0 ? 0 : stops + halt.for };
        // Out of sight, it waits there with the rest
        if (isHeld()) for (const animation of next) animation.pause();
        next[0]!.onfinish = () => {
            if (animations === next) cross(drawOne(random, crossings)!);
        };
    };

    /** Where it stands, none when it is away; and the ways on from there: to either side, or in from one. */
    const standing = (time: number): { here?: Spot; ways: () => Way[] } => {
        const { path, whole, steps } = crossing;
        if (time >= steps.at(-1)!.at) return { ways: () => crossings };
        const column = Math.max(
            steps.findLastIndex(({ at }) => at <= time),
            0
        );
        const [from, to] = [steps[column]!, steps[column + 1]!];
        const left = from.at + from.rest;
        const far = Math.max(time - left, 0) / (to.at - left);
        const [last, next] = [path[column]!, path[column + 1]!];
        const here = { x: last.x + (next.x - last.x) * far, y: last.y + (next.y - last.y) * far };
        return {
            here,
            // All the way to that side, however it came here: it leaves the floor there
            ways: () => [
                [here, ...whole.filter(({ x }) => x > here.x).toSorted((one, other) => one.x - other.x)],
                [here, ...whole.filter(({ x }) => x < here.x).toSorted((one, other) => other.x - one.x)]
            ]
        };
    };

    /** Hurries to the nearest of these crumbs along one of these ways: those it will reach, and in how long. None while
     * all of them are up on a rock and it walks the sand. */
    const goFor = (morsels: readonly Morsel[], ways: readonly Way[]): Grazed['awaited'] => {
        const meals = (path: Way) =>
            morsels
                .map((morsel) => ({ id: morsel.id, column: columnBy(path, crab.wide, morsel), morsel }))
                .filter(({ column, morsel }) => reaches(path[column]!, crab.wide, morsel));
        const [nearest] = ways
            .flatMap((path) => meals(path).map(({ column }) => ({ path, column })))
            .toSorted((one, other) => one.column - other.column);
        if (!nearest) return [];
        cross(nearest.path, { hurry: within(random, HURRY), goal: nearest.column });
        return meals(nearest.path).map(({ id, column }) => ({ id, seconds: crossing.steps[column]!.at / 1000 }));
    };

    crab.element.hidden = false;
    cross(drawOne(random, crossings)!, { isFirst: true });

    return {
        graze(morsels) {
            const isCalled = wants(morsels);
            if (morsels.length === 0) return { eaten: [], awaited: [] };
            const time = Number(animations[0]!.currentTime ?? 0) - crossing.delay;
            const { here, ways } = standing(time);
            const isEaten = (morsel: Morsel) => here !== undefined && reaches(here, crab.wide, morsel);
            const eaten = morsels.filter(isEaten).map(({ id }) => id);
            // One it goes to first: it stops there before it looks for another
            if (!isCalled || time < crossing.looksAt) return { eaten, awaited: [] };
            const left = morsels.filter(({ id }) => !eaten.includes(id));
            return { eaten, awaited: goFor(left, ways()) };
        },
        // It passes by: it keeps no crumb from the others, nor they from it
        keeps: () => false,
        hold: (held) => holdAll(animations, held),
        stop() {
            for (const animation of animations) animation.cancel();
            crab.element.hidden = true;
        }
    };
}
