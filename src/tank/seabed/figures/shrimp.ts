// The shrimp of the seabed in pixel art (docs/adr/0049-a-cuter-shrimp-that-walks-on-its-legs.md), long, a little curled
// or curled up, on its legs as it walks. Its low poly twin: ../low-poly/animals.ts. Pure: no page.
import { keysOf } from '../../../../shared/json.ts';
import { drawCount, drawWeighted, within } from '../../world/chance.ts';
import type { Random, Range } from '../../world/chance.ts';
import type { Figure } from '../pixels.ts';
import { spot, where, ring, framed } from './sheet.ts';
import type { Sheet } from './sheet.ts';

/** The ranges each is drawn within, in pixels unless said: a count is a whole number, each as likely, the ends
 * included; a size or an angle any number between. */
export const SHAPES = {
    /** A shrimp: its head's radius and its tail's at its end; its spine's length, longer by up to `longer` as far as
     * it curls; how far it bends curled up (degrees), and how far a little curled, a share of that; its tail's
     * segments, and its fan's rows; its legs, and a little curled one's, whose lifted head end leaves only two columns
     * under its chest as low as its belly, and their length; how far its feelers reach forward, rise over its head
     * and arch back, or, curled up, rise `low` and sweep `forward` instead; the inner one that share as long or, curled
     * up, its far end `apart` rows under the outer one's. */
    shrimp: {
        head: [3.2, 3.6],
        tail: [1.2, 1.6],
        length: [13, 15],
        longer: [3, 5],
        bend: [190, 215],
        bent: [0.25, 0.45],
        segments: [4, 6],
        fan: [3, 4],
        legs: [2, 3],
        bentLegs: [2, 2],
        leg: [2, 3],
        reach: [3, 5],
        rise: [6, 8],
        back: [10, 13],
        low: [3.5, 5],
        forward: [6, 9],
        inner: [0.7, 0.8],
        apart: [2, 3]
    }
} as const satisfies Record<string, Record<string, Range>>;

/** How often a shrimp is drawn each way, from 0 to 1: long and straight, a little curled, or curled up, which
 * rests where it lies. */
const SHRIMP = { long: 0.4, bent: 0.4, curled: 0.2 } as const;

/** How a walking shrimp's head end is lifted till its tail is no lower than its belly, in degrees: a step at a time,
 * up to `most`. */
const HEAD_LIFT = { step: 2, most: 50 } as const;

/** How a shrimp's body is drawn from its sizes. Along its spine, as shares of its length: its head and chest the first
 * `fore`, its tail bent from `bends` on, the spine traced at `points` points. Across it, from its back at -1 to its
 * belly at 1: darker past `belly`, pale short of `back` on its head and every other segment of its tail, a line at the
 * first `line` of each segment. Its fan's pixels `fan` apart sideways; its cap from `cap[0]` to `cap[1]` columns over
 * its head; its eye `ahead` and `up` of its head's radius from its middle. A walker's inner feeler `behind` columns
 * back and its far end `higher` rows up; each feeler traced in `steps`. Its legs every `apart` columns, from column
 * `from` back. `fore` stays one number: it sets where a little curled shrimp's belly row ends, which its two legs
 * (`bentLegs`) were found for; a range would need that re-proved at both its ends. */
const SHRIMP_BODY = {
    fore: 0.3,
    bends: 0.35,
    points: 80,
    belly: 0.45,
    back: -0.3,
    line: 0.14,
    fan: 0.8,
    cap: [-2, 1],
    eye: { ahead: 0.25, up: 0.35 },
    inner: { behind: 2, higher: 1 },
    steps: 100,
    legs: { from: -1, apart: 2 }
} as const;

/** A shrimp's sizes as drawn, its angles in radians. */
interface ShrimpSizes {
    head: number;
    tail: number;
    length: number;
    bend: number;
    segments: number;
    fan: number;
}

/** A shrimp's body, its head round 0, 0 and its spine out to the right, the head end lifted by `lift` (radians):
 * round and straight over its head and chest, then bent down by `bend` and thinning to its tail, its fan at the end;
 * a pale back on every other segment, a darker belly, a line between segments and a cap over its head; its outline
 * comes after. */
function shrimpBody({ head, tail, length, bend, segments, fan }: ShrimpSizes, lift: number): Sheet {
    const { fore, bends, points } = SHRIMP_BODY;
    const spine: { x: number; y: number; radius: number; along: number; heading: number }[] = [];
    let [x, y, heading] = [0, 0, lift];
    for (let i = 0; i <= points; i++) {
        const along = i / points;
        if (along > bends) heading = lift - (bend * (along - bends)) / (1 - bends);
        const radius = along < fore ? head : head + ((tail - head) * (along - fore)) / (1 - fore);
        spine.push({ x, y, radius, along, heading });
        x += (length / points) * Math.cos(heading);
        y -= (length / points) * Math.sin(heading);
    }
    // Each pixel lit by the point of the spine it lies closest to, for that point's thickness; keyed by number here,
    // this runs for each lift tried
    const nearest = new Map<number, { px: number; py: number; share: number; point: (typeof spine)[number] }>();
    for (const point of spine)
        for (let py = Math.floor(point.y - point.radius); py <= Math.ceil(point.y + point.radius); py++)
            for (let px = Math.floor(point.x - point.radius); px <= Math.ceil(point.x + point.radius); px++) {
                const share = Math.sqrt((px - point.x) ** 2 + (py - point.y) ** 2) / point.radius;
                if (share > 1) continue;
                const held = nearest.get(py * 1000 + px);
                if (!held || share < held.share) nearest.set(py * 1000 + px, { px, py, share, point });
            }
    const body: Sheet = new Map();
    for (const { px, py, point } of nearest.values()) {
        const key = spot(px, py);
        // From its back, -1, to its belly, 1; and which segment of its tail, counted from its chest
        const across =
            ((px - point.x) * Math.sin(point.heading) + (py - point.y) * Math.cos(point.heading)) / point.radius;
        const segment = ((point.along - fore) / (1 - fore)) * segments;
        const tailward = point.along > fore;
        if (across > SHRIMP_BODY.belly) body.set(key, 'd');
        else if (tailward && segment % 1 < SHRIMP_BODY.line) body.set(key, 'q');
        else if (across < SHRIMP_BODY.back && (!tailward || Math.floor(segment) % 2 === 0)) body.set(key, 'L');
        else body.set(key, 'r');
    }
    // Its fan, wider each row out from its tail's end, banded at its edges
    const end = spine.at(-1)!;
    const [ux, uy, vx, vy] = [
        Math.cos(end.heading),
        -Math.sin(end.heading),
        Math.sin(end.heading),
        Math.cos(end.heading)
    ];
    for (let out = 0; out < fan; out++)
        for (let side = -out - 1; side <= out + 1; side++) {
            if (out === 0 && Math.abs(side) > 1) continue;
            const key = spot(
                Math.round(end.x + ux * (end.radius + out) + vx * side * SHRIMP_BODY.fan),
                Math.round(end.y + uy * (end.radius + out) + vy * side * SHRIMP_BODY.fan)
            );
            if (!body.has(key)) body.set(key, Math.abs(side) === out + 1 ? 'q' : 'L');
        }
    // Its cap, over the top of its head
    for (let cap = SHRIMP_BODY.cap[0]; cap <= SHRIMP_BODY.cap[1]; cap++) body.set(spot(cap, Math.round(-head)), 'r');
    return body;
}

/** The lowest row a sheet draws in each of its columns. */
function bottoms(sheet: Sheet): Map<number, number> {
    const out = new Map<number, number>();
    for (const key of sheet.keys()) {
        const [x, y] = where(key);
        out.set(x, Math.max(y, out.get(x) ?? y));
    }
    return out;
}

/** A walking shrimp's body as drawn, the lowest row it draws in each column, and its belly's under its head. */
interface Standing {
    body: Sheet;
    bottom: Map<number, number>;
    belly: number;
}

/** A walking shrimp's body, its head end lifted the least of `HEAD_LIFT`'s steps that keeps all of its body and tail
 * no lower than its belly under its head, found by halves: a shrimp lifted more clears too. Tried without its outline,
 * which lowers each column by a row alike. Should no step clear, it is lifted `most`. */
function standing(sizes: ShrimpSizes): Standing {
    const liftedBy = (step: number) => {
        const body = shrimpBody(sizes, (step * HEAD_LIFT.step * Math.PI) / 180);
        return { body, bottom: bottoms(body) };
    };
    const level = liftedBy(0);
    // Its belly's lowest under its head, which a lift leaves where it is
    const belly = Math.max(level.bottom.get(-1)!, level.bottom.get(1)!);
    const clear = ({ bottom }: { bottom: Map<number, number> }) => Math.max(...bottom.values()) <= belly;
    if (clear(level)) return { ...level, belly };
    let [low, high] = [0, HEAD_LIFT.most / HEAD_LIFT.step];
    let best = liftedBy(high);
    while (high - low > 1) {
        const middle = Math.floor((low + high) / 2);
        const tried = liftedBy(middle);
        if (clear(tried)) [high, best] = [middle, tried];
        else low = middle;
    }
    return { ...best, belly };
}

/** A shrimp, its head on the left, cute rather than true: a thick body in segments, a dark eye, two long feelers
 * arched back over its head, a fan at its tail. Long or a little curled, it walks: its legs under its head, its feet
 * the lowest row, its head end lifted just enough to keep its tail no lower than its belly. Curled up, it rests where
 * it lies, without legs, its feelers swept forward. */
export function shrimp(random: Random): Figure {
    const shape = SHAPES.shrimp;
    const { way } = drawWeighted(
        random,
        keysOf(SHRIMP).map((name) => ({ way: name, weight: SHRIMP[name] }))
    );
    const curl = way === 'long' ? 0 : way === 'curled' ? 1 : within(random, shape.bent);
    const head = within(random, shape.head);
    const sizes: ShrimpSizes = {
        head,
        tail: within(random, shape.tail),
        length: within(random, shape.length) + curl * within(random, shape.longer),
        bend: (curl * within(random, shape.bend) * Math.PI) / 180,
        segments: drawCount(random, shape.segments),
        fan: drawCount(random, shape.fan)
    };
    const walks = way !== 'curled';
    const legs = drawCount(random, way === 'bent' ? shape.bentLegs : shape.legs);
    // Curled up it has no legs: that draw sets how far apart its feelers' far ends lie instead, so a floor draws as
    // many numbers either way
    const [leg, apart] = walks ? [drawCount(random, shape.leg), 0] : [0, drawCount(random, shape.apart)];
    // Its feelers' far end behind its face, arched back over its head; curled up, lower and ahead of it
    const feelers = {
        reach: within(random, shape.reach),
        rise: within(random, walks ? shape.rise : shape.low),
        back: walks ? within(random, shape.back) : -within(random, shape.forward)
    };
    const inner = within(random, shape.inner);
    // Long or curled up, it draws a little curled one's bend too, unused, last, so every shrimp takes as many draws and
    // each is drawn as it was
    if (way !== 'bent') within(random, shape.bent);
    const stand = walks ? standing(sizes) : undefined;
    const sheet = ring(stand?.body ?? shrimpBody(sizes, 0));
    // Its eye, its top lighter
    const eye = { x: Math.round(-head * SHRIMP_BODY.eye.ahead), y: Math.round(-head * SHRIMP_BODY.eye.up) };
    sheet.set(spot(eye.x, eye.y), 'K');
    sheet.set(spot(eye.x, eye.y + 1), 'k');
    // Its feelers from its face, out forward and up, then on to their far end; the inner one shorter, darker, so one
    // of them shows on either theme's water, its far end a row higher. Curled up, the inner one runs straight from
    // under its eye to `apart` rows under the outer one's far end, so the two spread and never run together as one
    // beak. Its head's front and top lie as far from its middle
    const rim = Math.round(-head);
    const outer = {
        from: { x: rim, y: eye.y },
        pull: { x: rim - feelers.reach, y: rim - feelers.rise },
        to: { x: rim + feelers.back, y: rim - feelers.rise }
    };
    const under = { from: { x: rim, y: eye.y + 1 }, to: { x: outer.to.x, y: outer.to.y + apart } };
    const { behind, higher } = SHRIMP_BODY.inner;
    for (const [{ from, pull, to }, letter] of [
        [outer, 'a'],
        [
            walks
                ? {
                      from: { x: rim + behind, y: eye.y },
                      pull: { x: rim - feelers.reach * inner + behind, y: rim - feelers.rise * inner },
                      to: { x: rim + feelers.back * inner + behind, y: rim - feelers.rise * inner - higher }
                  }
                : { ...under, pull: { x: (under.from.x + under.to.x) / 2, y: (under.from.y + under.to.y) / 2 } },
            'A'
        ]
    ] as const) {
        for (let i = 0; i <= SHRIMP_BODY.steps; i++) {
            const t = i / SHRIMP_BODY.steps;
            const [a, b, c] = [(1 - t) ** 2, 2 * (1 - t) * t, t ** 2];
            const key = spot(
                Math.round(a * from.x + b * pull.x + c * to.x),
                Math.round(a * from.y + b * pull.y + c * to.y)
            );
            if (!sheet.has(key)) sheet.set(key, letter);
        }
    }
    // Its legs every other column from under its eye back, where its belly is lowest, from its outline down `leg` rows
    // to its feet, each foot a pixel back or forward in turn
    const legged = ({ bottom, belly }: Standing, stepped: boolean): Sheet => {
        const pose = new Map(sheet);
        const feet = belly + 1 + leg;
        const { from, apart: every } = SHRIMP_BODY.legs;
        for (const x of Array.from({ length: legs }, (_, i) => from + every * i).filter(
            (at) => bottom.get(at) === belly
        ))
            for (let y = belly + 2; y <= feet; y++) pose.set(spot(y === feet ? x + (stepped ? 1 : -1) : x, y), 'g');
        return pose;
    };
    const poses: [Sheet, ...Sheet[]] = stand ? [legged(stand, false), legged(stand, true)] : [sheet];
    return {
        poses: framed(poses),
        dyes: [
            {
                hues: [
                    [-10, 68],
                    [205, 255]
                ],
                tones: {
                    o: { l: 0.3, c: 0.08, turn: -10 },
                    r: { l: 0.72, c: 0.16 },
                    L: { l: 0.86, c: 0.1, turn: 8 },
                    d: { l: 0.58, c: 0.17, turn: -8 },
                    q: { l: 0.62, c: 0.18, turn: -14 },
                    a: { l: 0.7, c: 0.15 },
                    A: { l: 0.55, c: 0.12, turn: 6 },
                    g: { l: 0.49, c: 0.08, turn: -10 },
                    k: { l: 0.2, c: 0.03, turn: -10 },
                    K: { l: 0.38, c: 0.04, turn: -10 }
                }
            }
        ],
        facing: 'left'
    };
}
