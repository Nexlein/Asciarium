// The plankton that glows (docs/adr/0086-the-water-is-alive.md): in a dark theme, what stirs the water, a pointer or a
// fish that darts off, lights it for a moment along its way, and all round where it is pressed. Here, where its sparks
// come and how each one looks; the page draws them (src/tank/draw/water/plankton-view.ts). Pure: no page.
import { between, drawCount, within } from './chance.ts';
import type { Random } from './chance.ts';

interface Place {
    x: number;
    y: number;
}

/** A spark: where it lights and where it drifts to, in pixels; its hue, how large it is, times its usual size, how wide
 * its halo is, in pixels, and how clear it is at its brightest, 0 to 1; how long it waits, and lasts, in seconds, and
 * when it is at its brightest, a share of that. */
export interface Spark {
    from: Place;
    to: Place;
    hue: number;
    size: number;
    halo: number;
    clear: number;
    wait: number;
    lasts: number;
    peak: number;
}

/** What a visit's plankton is drawn from: its hue, from green to violet, how far a spark strays from it, in degrees,
 * and how sparse it is, times the usual. */
const GLOW = { hue: [150, 285], strays: [8, 45], sparse: [0.7, 1.6] } as const;
/** A spark's ranges. Along a way: how far apart two are, and how far off it each lights, in pixels; where the water is
 * pressed: how many, and how far round. How it drifts, across and down, in pixels; the rest as Spark has them. */
const SPARK = {
    apart: [7, 26],
    off: [0, 24],
    burst: { count: [8, 20], far: [4, 64] },
    drifts: { x: [-18, 18], y: [-22, 12] },
    size: [0.6, 1.7],
    halo: [12, 46],
    clear: [0.55, 1],
    wait: [0, 0.3],
    lasts: [0.7, 2.6],
    peak: [0.08, 0.35]
} as const;

/** The plankton of a visit: its hue, how far a spark strays from it, and how sparse it is. */
interface Glow {
    hue: number;
    strays: number;
    sparse: number;
}

export function drawGlow(random: Random): Glow {
    return {
        hue: within(random, GLOW.hue),
        strays: within(random, GLOW.strays),
        sparse: within(random, GLOW.sparse)
    };
}

/** A spark about `off` pixels from here, any way round. */
function sparkBy(random: Random, { hue, strays }: Glow, { x, y }: Place, off: number): Spark {
    const angle = between(random, 0, 2 * Math.PI);
    const from = { x: x + Math.cos(angle) * off, y: y + Math.sin(angle) * off };
    return {
        from,
        to: { x: from.x + within(random, SPARK.drifts.x), y: from.y + within(random, SPARK.drifts.y) },
        hue: hue + between(random, -strays, strays),
        size: within(random, SPARK.size),
        halo: within(random, SPARK.halo),
        clear: within(random, SPARK.clear),
        wait: within(random, SPARK.wait),
        lasts: within(random, SPARK.lasts),
        peak: within(random, SPARK.peak)
    };
}

/** The sparks along a way through the water, the first `until` pixels in; and how far past its end the next one is. */
export function sparksAlong(
    random: Random,
    glow: Glow,
    from: Place,
    to: Place,
    until: number
): { sparks: Spark[]; until: number } {
    const far = Math.hypot(to.x - from.x, to.y - from.y);
    const sparks: Spark[] = [];
    let at = until;
    for (; at < far; at += within(random, SPARK.apart) * glow.sparse) {
        const [x, y] = [from.x + ((to.x - from.x) * at) / far, from.y + ((to.y - from.y) * at) / far];
        sparks.push(sparkBy(random, glow, { x, y }, within(random, SPARK.off)));
    }
    return { sparks, until: at - far };
}

/** The sparks all round where the water is pressed. */
export function sparksRound(random: Random, glow: Glow, at: Place): Spark[] {
    const length = Math.round(drawCount(random, SPARK.burst.count) / glow.sparse);
    return Array.from({ length }, () => sparkBy(random, glow, at, within(random, SPARK.burst.far)));
}
