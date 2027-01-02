// What grows on the seabed, in pixels that take the visit's light (docs/adr/0085-the-whole-seabed-in-three-styles.md):
// its poses as reliefs (src/tank/low-poly/relief.ts), in its tints (src/tank/low-poly/tints.ts). Pure: no page.
import type { Limb } from '../../low-poly/solids.ts';
import type { Place } from '../../world/geometry.ts';
import { reliefsOf } from '../../low-poly/relief.ts';
import type { Relief, Stroke } from '../../low-poly/relief.ts';
import { within } from '../../world/chance.ts';
import type { Random } from '../../world/chance.ts';
import type { Tint } from '../../low-poly/tints.ts';

/** A thing that grows: its poses, the same size, the first the one it stands in; the hue its own colour comes in, any
 * unless told. It looks the same from either side. */
export interface Growth {
    reliefs: readonly [Relief<Tint>, ...Relief<Tint>[]];
    facing: 'front';
    hue?: number;
    /** It stands on the sand, none of it under. */
    sinks?: undefined;
}

/** These poses, each its strokes, as a thing that grows. */
export const grown = (...poses: Parameters<typeof reliefsOf<Tint>>): Growth => ({
    reliefs: reliefsOf(...poses),
    facing: 'front'
});

/** How far a fine line leans, a share of how far it lies down, and how far off that it may, across and down: two side
 * by side stand apart. */
const FINE = { slope: 0.5, stray: [-0.22, 0.42] } as const;

/** Limbs in this colour too fine for their round to show, each lit as one: straight up, it looks at the viewer; the
 * more it lies down, the more it looks up, away from where it goes. */
export const fineStrokes = (random: Random, tint: Tint, limbs: readonly Limb[]): Stroke<Tint>[] =>
    limbs.map(({ line, widths }) => {
        const [[fromX, fromY], [toX, toY]] = [line[0]!, line.at(-1)!];
        const long = Math.hypot(toX - fromX, toY - fromY) || 1;
        const [aside, up] = [(toX - fromX) / long, Math.abs(toY - fromY) / long];
        const { slope, stray } = FINE;
        const lean = [
            -aside * up * slope + within(random, stray),
            -Math.abs(aside) * slope + within(random, stray)
        ] as const;
        return { line, widths, tint, lean };
    });

/** A limb folded along its line, as low poly has it, each half lit as one: too narrow for its round to show, yet wide
 * enough for two tones: the whole of it in the lower half's, or the right's, and the other half over it. Each leans
 * `fold` off it. */
export function foldedStrokes(tint: Tint, { line, widths }: Limb, fold: number): Stroke<Tint>[] {
    const [[fromX, fromY], [toX, toY]] = [line[0]!, line.at(-1)!];
    const long = Math.hypot(toX - fromX, toY - fromY) || 1;
    // Off its line, up when it lies, to its left when it goes straight up
    const over = toX < fromX ? -1 : 1;
    const [acrossX, acrossY] = [(over * (toY - fromY)) / long, (over * (fromX - toX)) / long];
    const half = line.map(([x, y], at): Place => [x + (acrossX * widths[at]!) / 2, y + (acrossY * widths[at]!) / 2]);
    return [
        { tint, line, widths, lean: [-acrossX * fold, -acrossY * fold] },
        { tint, line: half, widths: widths.map((width) => width / 2), lean: [acrossX * fold, acrossY * fold] }
    ];
}

/** Limbs in this colour. */
export const strokesOf = (tint: Tint, limbs: readonly Limb[]): Stroke<Tint>[] =>
    limbs.map((limb) => ({ ...limb, tint }));
