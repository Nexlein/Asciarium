// A creature's colours as it takes others (docs/adr/0077-passers-by.md): every one of them on its way from what it was
// to what it will be, its hue the shorter way round. Pure: no page.
import type { Lch, Paint } from '../low-poly/tones.ts';
import type { Tint } from '../seabed/low-poly/tints.ts';

export type Paints = Readonly<Record<Tint, Paint>>;

function between({ l, c, h }: Lch, to: Lch, far: number): Lch {
    const turn = ((((to.h - h) % 360) + 540) % 360) - 180;
    return { l: l + (to.l - l) * far, c: c + (to.c - c) * far, h: h + turn * far };
}

/** The colours so far, from 0 to 1, on their way from these to those. */
export function dyed(from: Paints, to: Paints, far: number): Paints {
    if (far <= 0) return from;
    if (far >= 1) return to;
    return Object.fromEntries(
        Object.entries(to).map(([tint, paint]) => {
            const was = from[tint as Tint];
            return [
                tint,
                Object.assign({}, paint, {
                    night: between(was.night, paint.night, far),
                    day: between(was.day, paint.day, far)
                })
            ];
        })
    ) as Paints;
}
