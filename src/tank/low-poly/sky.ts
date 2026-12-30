// The arrival's sky in low poly (docs/adr/0084-the-whole-sky-in-three-styles.md), from its shapes
// (src/tank/world/sky-shapes.ts): a cloud, a bird, a drop of rain, a shooting star, the sun, the moon, a rainbow; drawn
// as the tank's other motifs are (motifs.ts), a unit a CSS pixel. Pure: no page.
import { drawCount, within } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';
import { RAINBOW, moonLight, moonShape } from '../world/sky-shapes.ts';
import type { Bird, Cloud, Sun } from '../world/sky-shapes.ts';
import { star } from './motifs.ts';
import type { Motif, MotifTint } from './motifs.ts';
import { cap, clockwise, facesOf, limb, mesh, moved, quad, ring, roundAt } from './solids.ts';
import type { Place, Point } from './solids.ts';

/** A cloud: how wide each of its slices is, in pixels; where its ridge runs, a share of the way down, and how far out,
 * a share of its height. */
const CLOUD = { slice: [8, 15], ridge: [0.35, 0.65], out: [0.1, 0.5] } as const;

/** A cloud cut in slices, a ridge along its middle. */
export function cloud(random: Random, { wide, high, spanAt }: Cloud): Motif {
    const slices = Math.max(3, Math.round(wide / within(random, CLOUD.slice)));
    const cuts = Array.from({ length: slices + 1 }, (_, at) => {
        // Just inside its sides, where it has a span
        const x = Math.min(Math.max((at / slices) * wide, 0.5), wide - 0.5);
        const [top, foot] = spanAt(x) ?? [high, high];
        const ridge = top + (foot - top) * within(random, CLOUD.ridge);
        return [
            [x, top, 0],
            [x, ridge, high * within(random, CLOUD.out)],
            [x, foot, 0]
        ] as const satisfies Point[];
    });
    return { wide, high, faces: facesOf('own', slats(cuts)) };
}

/** Quads between each two cuts beside each other, from point to point down them. */
function slats(cuts: readonly (readonly Point[])[]): Point[][] {
    return cuts
        .slice(1)
        .flatMap((cut, at) =>
            cut.slice(1).flatMap((foot, row) => quad(cuts[at]![row]!, cut[row]!, foot, cuts[at]![row + 1]!))
        );
}

/** How thick a bird's wings are at its body, and at their tips, half of it, in pixels. */
const WING = { body: 1.3, tip: 0.3 } as const;

/** A bird: a limb from wing to wing. */
export function bird({ reach, rise, heightAt }: Bird): Motif {
    const outs = [-1, -0.5, 0, 0.5, 1];
    const top = rise + WING.body;
    const line = outs.map((out): Place => [reach + out * reach, top - heightAt(out * reach)]);
    const widths = outs.map((out) => WING.body + Math.abs(out) * (WING.tip - WING.body));
    return { wide: 2 * reach, high: top + WING.body, faces: facesOf('own', limb(line, widths)) };
}

/** A drop of rain, in pixels: how long, how wide, and where it is widest, a share of the way down. */
const DROP = { long: [6, 13], wide: [1.2, 2.4], widest: 0.75 } as const;

/** A drop of rain, falling straight down, `size` times as large as is usual: a sliver, widest near its foot. */
export function drop(random: Random, size: number): Motif {
    const [long, wide] = [size * within(random, DROP.long), size * within(random, DROP.wide)];
    const down = long * DROP.widest;
    const ridge: Point = [wide / 2, down, wide];
    const round: Point[] = [
        [wide / 2, 0, 0],
        [wide, down, 0],
        [wide / 2, long, 0],
        [0, down, 0]
    ];
    return { wide, high: long, faces: facesOf('own', cap(round, ridge)) };
}

/** A shooting star, in pixels: its tail, and its head's radius. */
const METEOR = { tail: [22, 48], head: [3, 5.5] } as const;

/** A shooting star flying right, `size` times as large as is usual: a long sliver to its head. */
export function meteor(random: Random, size: number): Motif {
    const [tail, radius] = [size * within(random, METEOR.tail), size * within(random, METEOR.head)];
    const head = star(random, radius);
    const back: Point = [0, radius, 0];
    const [over, under]: [Point, Point] = [
        [tail, radius / 2, 0],
        [tail, radius * 1.5, 0]
    ];
    const ridge: Point = [tail, radius, radius / 2];
    return {
        wide: tail + 2 * radius,
        high: 2 * radius,
        faces: facesOf<MotifTint>('own', [
            [back, over, ridge],
            [back, ridge, under]
        ]).concat(moved(head.faces, ([x, y, z]) => [x + tail, y, z]))
    };
}

/** How many sides the sun has, and how uneven they are. */
const SUN = { sides: [8, 13], stray: 0.04 } as const;

/** The sun `radius` pixels round, its rays with it: a cut stone, each ray a sliver. */
export function sun(random: Random, { disc, thick, rays }: Sun, radius: number): Motif {
    const middle: Place = [radius, radius];
    const across = disc * radius;
    const rim = ring(random, [...middle, 0], { across, sides: drawCount(random, SUN.sides), stray: SUN.stray });
    const slivers = rays.flatMap(({ angle, from, to }) => {
        const base = roundAt(middle, angle, from * radius);
        const tip = roundAt(middle, angle, to * radius);
        // Twice as thick at its foot as a ray that is as thick all along
        const [left, right] = [-1, 1].map((side) =>
            roundAt([base[0], base[1]], angle + (side * Math.PI) / 2, 2 * thick * radius)
        );
        const ridge: Point = [base[0], base[1], thick * radius * 2];
        return [
            [left!, tip, ridge],
            [ridge, tip, right!]
        ];
    });
    return {
        wide: 2 * radius,
        high: 2 * radius,
        faces: facesOf('own', [...cap(rim, [...middle, across / 2]), ...slivers])
    };
}

/** The moon: how many sides its lit edge has; how many points stand out of it, and how far, a share of its radius;
 * under this much of light, from 0 to 1, there is none to cut. */
const MOON = { sides: [6, 9], points: [3, 7], out: [0.1, 0.5], least: 0.01 } as const;

/** What is lit of the moon at an age, `radius` pixels round, cut in facets. */
export function moon(random: Random, age: number, southern: boolean, radius: number): Motif {
    const { side, dark } = moonLight(age, southern);
    const box = { wide: 2 * radius, high: 2 * radius };
    if ((1 - dark) / 2 < MOON.least) return { ...box, faces: [] };
    const sides = drawCount(random, MOON.sides);
    // Down its edge, then up the line between its light and its dark
    const angles = Array.from({ length: sides + 1 }, (_, at) => (at / sides - 0.5) * Math.PI);
    const at = (x: number, y: number, z = 0): Point => [radius * (1 + x), radius * (1 + y), z];
    const edge = angles.map((angle) => at(side * Math.cos(angle), Math.sin(angle)));
    const between = angles.slice(1, -1).map((angle) => at(side * dark * Math.cos(angle), Math.sin(angle)));
    const isLit = moonShape(age, southern);
    const inside = Array.from({ length: drawCount(random, MOON.points) }, (): Place => [
        2 * random() - 1,
        2 * random() - 1
    ])
        .filter(([x, y]) => isLit(x, y))
        .map(([x, y]) => at(x, y, radius * within(random, MOON.out)));
    return { ...box, faces: facesOf('own', mesh(clockwise([...edge, ...between.toReversed()]), inside)) };
}

/** How many flats a rainbow's arch is cut in, and how light each is. */
const ARCH = { flats: [9, 16], light: [0.55, 1] } as const;

/** A rainbow `radius` pixels round, each of its colours `thick` pixels: its flats, each a path in its colour. */
export function rainbow(random: Random, radius: number, thick: number): { d: string; colour: string; light: number }[] {
    const flats = drawCount(random, ARCH.flats);
    const inside = radius - thick * RAINBOW.length;
    const place = (at: number, out: number) => {
        const angle = Math.PI * (1 + at / flats);
        return `${(radius + Math.cos(angle) * out).toFixed(1)} ${(radius + Math.sin(angle) * out).toFixed(1)}`;
    };
    return Array.from({ length: flats }, (_, at) => ({ at, light: within(random, ARCH.light) })).flatMap(
        ({ at, light }) =>
            RAINBOW.map((colour, band) => {
                const [near, far] = [inside + band * thick, inside + (band + 1) * thick];
                return {
                    d: `M${place(at, near)}L${place(at, far)}L${place(at + 1, far)}L${place(at + 1, near)}z`,
                    colour,
                    light
                };
            })
    );
}
