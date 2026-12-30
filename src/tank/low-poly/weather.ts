// The weather at the water's surface in low poly (docs/adr/0082-weather-at-the-surface.md): a ring of rain, a
// snowflake, a floe of ice, drawn as the tank's other motifs are (motifs.ts), a unit a CSS pixel. Apart from them, so
// only a visit with rain or snow loads them (src/tank/draw/surface-view.ts). Pure: no page.
import { drawCount, within } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';
import { flats } from './motifs.ts';
import type { Motif, MotifTint } from './motifs.ts';
import { cap, facesOf, quad, ring, roundAt } from './solids.ts';
import type { Point } from './solids.ts';

/** A ring on the water: its sides, how even it is, how high, as a share of its width, and how far in its inner edge
 * is, a share of its radius. */
const RIPPLE = { sides: [8, 11], stray: 0.05, flat: 0.3, inner: 0.76 } as const;

/** A ring on the water, `radius` pixels to either side, flat as it is seen from under: a rim cut in flats. */
export function ripple(random: Random, radius: number): Motif {
    const { sides, stray, flat, inner } = RIPPLE;
    const down = radius * flat;
    const [across, high] = [radius / (1 + stray), down / (1 + stray)];
    const edge = ring(random, [radius, down, 0], {
        across,
        down: high,
        sides: drawCount(random, sides),
        turn: random() * Math.PI,
        stray
    });
    const inside = edge.map(([x, y]): Point => [
        radius + (x - radius) * inner,
        down + (y - down) * inner,
        radius * (1 - inner)
    ]);
    return { wide: 2 * radius, high: 2 * down, faces: facesOf('own', flats(edge, inside)) };
}

/** A snowflake: how far out the corners between its six arms are, as shares of its radius. */
const FLAKE = { arms: 6, between: [0.3, 0.55] } as const;

/** A snowflake `radius` pixels round: a star of six arms, cut to its middle. */
export function flake(random: Random, radius: number): Motif {
    const { arms, between } = FLAKE;
    const turn = random() * Math.PI;
    const short = radius * within(random, between);
    const star = Array.from({ length: 2 * arms }, (_, at) =>
        roundAt([radius, radius], turn + (at * Math.PI) / arms, at % 2 ? short : radius)
    );
    return { wide: 2 * radius, high: 2 * radius, faces: facesOf('own', cap(star, [radius, radius, radius / 2])) };
}

/** A floe: about how wide each of its blocks is, in pixels; how high the snow on it is, and how deep each block goes,
 * as shares of its height; how much of that its sides have; how far a corner strays across, a share of a block, and
 * out, a share of its height. */
const FLOE = { block: 16, snow: [0.12, 0.26], deep: [0.55, 1], side: 0.45, stray: 0.25, out: [-1, 1] } as const;

/** A floe `wide` pixels by `high`: a strip of snow over blocks of ice, each its own depth, shallow at its sides. */
export function floe(random: Random, wide: number, high: number): Motif {
    const blocks = Math.max(2, Math.round(wide / FLOE.block));
    const size = wide / blocks;
    const cuts = Array.from({ length: blocks + 1 }, (_, at) => {
        const isSide = at === 0 || at === blocks;
        const x = isSide ? at * size : (at + within(random, [-FLOE.stray, FLOE.stray])) * size;
        const snow = high * within(random, FLOE.snow);
        // The foot of a side is further in than its top
        const foot = isSide ? (at === 0 ? 1 : -1) * size * FLOE.stray : 0;
        const deep = high * within(random, FLOE.deep) * (isSide ? FLOE.side : 1);
        return {
            top: [x, 0, 0] as Point,
            snow: [x, snow, high * within(random, FLOE.out)] as Point,
            foot: [x + foot, Math.max(deep, snow + 1), high * within(random, FLOE.out)] as Point
        };
    });
    const strips = (from: 'top' | 'snow', to: 'snow' | 'foot') =>
        cuts.slice(1).flatMap((cut, at) => quad(cuts[at]![from], cut[from], cut[to], cuts[at]![to]));
    return {
        wide,
        high,
        faces: facesOf<MotifTint>('own', strips('snow', 'foot')).concat(facesOf('light', strips('top', 'snow')))
    };
}
