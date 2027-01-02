// Corals that branch, sea fans and sea flowers in pixels (docs/adr/0085-the-whole-seabed-in-three-styles.md), each
// drawn from rules and ranges (docs/adr/0030-the-decor-is-generated-from-rules.md), about as large as its characters
// are (src/tank/seabed/pieces.ts). Lengths in CSS pixels, up from 0 at the sand. Pure: no page.
import { upFrom } from '../../low-poly/solids.ts';
import type { Limb } from '../../low-poly/solids.ts';
import type { Place } from '../../world/geometry.ts';
import type { Stroke } from '../../low-poly/relief.ts';
import { drawCount, within } from '../../world/chance.ts';
import type { Random } from '../../world/chance.ts';
import type { Tint } from '../../low-poly/tints.ts';
import * as plants from '../plants.ts';
import { fineStrokes, grown, strokesOf } from './growth.ts';
import type { Growth } from './growth.ts';
import { clamp } from '../../world/geometry.ts';

/** A round blob, half as wide as told. */
const blob = (middle: Place, half: number): Limb => ({ line: [middle, middle], widths: [half, half] });

/** A branching coral in its own colour, a knob of its tips' at each end; its trunk, the last of its limbs, is round. */
export function coral(random: Random, size: number): Growth {
    const { limbs, tips, knob } = plants.coral(random, size);
    const knobs = tips.map((tip) => blob(tip, knob));
    const strokes = [
        ...fineStrokes(random, 'body', limbs.slice(0, -1)),
        ...strokesOf('body', limbs.slice(-1)),
        ...strokesOf('tip', knobs)
    ];
    return grown([strokes]);
}

/** A sea fan's ribs, how many leave the foot, how far off its place each stands and how far apart a fork's two go, for
 * the room it has; how often each forks and how far along, how far each reaches for the
 * whole, how thick the first are, half of it, and how much of that is left at a rib's end and past a fork; and the bars
 * from rib to rib, how far apart, the first so many times as far, and how much each strays. */
const FAN = {
    ribs: {
        count: [3, 4],
        off: [-0.15, 0.15],
        part: [0.4, 0.6],
        forks: [1, 2],
        at: [0.3, 0.55],
        reach: [0.8, 1],
        half: [1.5, 2.1],
        end: 0.75,
        past: 0.72
    },
    bars: { apart: [5, 9], first: 1.6, stray: { ring: [0.8, 1.2], each: [-1.5, 1.5] } }
} as const;

/** A place on a rib, and how far it is from the foot's top. */
interface Knot {
    at: Place;
    far: number;
}

/** Where a rib is this far out: on the stretch between two of its knots, no further than its last. */
function alongRib(knots: readonly Knot[], far: number): Place {
    const to = knots.findIndex((knot, at) => at > 0 && (knot.far >= far || at === knots.length - 1));
    const [from, end] = [knots[to - 1]!, knots[to]!];
    const share = clamp((far - from.far) / (end.far - from.far));
    return [from.at[0] + (end.at[0] - from.at[0]) * share, from.at[1] + (end.at[1] - from.at[1]) * share];
}

/** A sea fan: ribs that fork on their way out from its foot, in its own colour, and finer bars across them. */
export function seaFan(random: Random, size: number): Growth {
    const { ribs: rib, bars } = FAN;
    const { reach, spread, lean, foot } = plants.seaFan(random, size);
    const root: Place = [0, -foot.high];
    const ribs: Limb[] = [];
    // On from a rib's last knot, this way, in radians off straight up, with this much room either side of it: to its
    // end, or to where it forks. Each end's own knots, from the foot
    const grow = (knots: readonly Knot[], angle: number, room: number, forks: number, half: number): Knot[][] => {
        const from = knots.at(-1)!;
        const to = reach * within(random, rib.reach);
        const far = forks ? from.far + (to - from.far) * within(random, rib.at) : to;
        const at = upFrom(root, angle, far);
        const reached = [...knots, { at, far }];
        ribs.push({ line: [from.at, at], widths: [half, half * rib.end] });
        if (!forks) return [reached];
        return [-1, 1].flatMap((side) =>
            grow(reached, angle + side * room * within(random, rib.part), room / 2, forks - 1, half * rib.past)
        );
    };
    const count = drawCount(random, rib.count);
    const [forks, half, room] = [drawCount(random, rib.forks), within(random, rib.half), spread / count];
    const ends = Array.from({ length: count }, (_, at) =>
        grow([{ at: root, far: 0 }], lean - spread + (2 * at + 1 + within(random, rib.off)) * room, room, forks, half)
    ).flat();
    // Rings of bars, further and further out, each from a rib to the next while both go that far
    const lattice: Limb[] = [];
    const apart = within(random, bars.apart);
    for (let ring = apart * bars.first; ring < reach; ring += apart * within(random, bars.stray.ring))
        for (const [at, end] of ends.slice(1).entries()) {
            const beside = ends[at]!;
            if (ring > Math.min(end.at(-1)!.far, beside.at(-1)!.far)) continue;
            const far = ring + within(random, bars.stray.each);
            lattice.push({ line: [alongRib(beside, far), alongRib(end, far)], widths: [0, 0] });
        }
    const strokes = [
        ...fineStrokes(random, 'under', lattice),
        ...fineStrokes(random, 'body', ribs),
        ...strokesOf('body', [{ line: [[0, 0], root], widths: [foot.half, foot.half] }])
    ];
    return grown([strokes]);
}

/** A sea flower: half its stem's width at its foot, and its leaf's where it is widest; its petals, how long, how many,
 * half their width and how far each leans out from the heart; its heart; its bud, shut, and the tip of it. */
const FLOWER = {
    stem: [0.9, 2],
    leaf: [1.5, 2.1],
    petals: { reach: [4, 6], count: [4, 7], half: [1.4, 2.1], out: 0.6 },
    heart: [1.3, 2],
    bud: { half: [1.8, 2.8], high: [5, 8], tip: [0.7, 1.2] }
} as const;

/** One of a bed's sea flowers, open and shut on the same stalk. */
function seaFlower(
    random: Random,
    { stem: line, tint, leaf }: plants.Flower
): { open: Stroke<Tint>[]; shut: Stroke<Tint>[] } {
    const { petals, bud } = FLOWER;
    const [, middle, head] = line;
    const thick = within(random, FLOWER.stem);
    const stem: Limb[] = [{ line, widths: [thick, thick * 0.9, thick * 0.8] }];
    if (leaf) {
        const at = (across: number, down: number): Place => [middle[0] + leaf[0] * across, middle[1] + leaf[1] * down];
        // Out, then up
        stem.push({ line: [middle, at(0.57, 0.3), at(1, 1)], widths: [0.6, within(random, FLOWER.leaf), 0.3] });
    }
    const stalk = fineStrokes(random, 'leaf', stem);
    const [reach, half, turn] = [within(random, petals.reach), within(random, petals.half), random() * Math.PI];
    const count = drawCount(random, petals.count);
    const round = Array.from({ length: count }, (_, petal): Stroke<Tint> => {
        const angle = turn + (petal * 2 * Math.PI) / count;
        // Each looks out from the heart
        return {
            tint,
            line: [upFrom(head, angle, 1.5), upFrom(head, angle, reach)],
            widths: [half * 0.8, half],
            lean: upFrom([0, 0], angle, petals.out)
        };
    });
    const [fat, long] = [within(random, bud.half), within(random, bud.high)];
    const top: Place = [head[0], head[1] - long];
    const closed: Limb = { line: [head, [head[0], head[1] - long / 2], top], widths: [fat * 0.7, fat, 0.8] };
    return {
        open: [...stalk, ...round, ...strokesOf('tip', [blob(head, within(random, FLOWER.heart))])],
        shut: [...stalk, ...strokesOf(tint, [closed]), ...strokesOf('tip', [blob(top, within(random, bud.tip))])]
    };
}

/** A bed of sea flowers, open, and shut. */
export function seaFlowers(random: Random, size: number): Growth {
    const bed = plants.seaFlowers(random, size).map((flower) => seaFlower(random, flower));
    return grown([bed.flatMap(({ open }) => open), bed.flatMap(({ shut }) => shut)]);
}
