// A drawing in pixels that stands in the visit's light (docs/adr/0085-the-whole-seabed-in-three-styles.md): each pixel
// has its colour's name and the way its surface leans there, as a face of a low poly thing has
// (docs/adr/0075-low-poly.md), so a thing takes the same light and the same colours in either style, in both themes.
// What passes by is lit so too (src/tank/passers/draw/pixels.ts). Pure: no page.
import { stepAt } from './light.ts';
import type { Light } from './light.ts';
import { boundsOf } from './solids.ts';
import type { Limb } from './solids.ts';
import type { Place } from '../world/geometry.ts';
import type { Paint, Step } from './tones.ts';
import { mapAll } from '../world/chance.ts';
import { PIXEL } from '../pixel-art/rows.ts';
import { clamp } from '../world/geometry.ts';

/** A pixel lit: its colour, and its tone. */
export interface Dot<Colour extends string = string> {
    tint: Colour;
    step: Step;
}

/** A pixel not lit yet: its colour, and how far its surface leans, across and down, 1 for side on; or the tone it keeps
 * in any light. */
export type Grain<Colour extends string = string> = { tint: Colour } & ({ lean: Place } | { step: Step });

/** A drawing, its size in pixels, and its pixels, row after row, none where it is clear. */
export interface Relief<Colour extends string = string> {
    wide: number;
    high: number;
    grains: readonly (Grain<Colour> | undefined)[];
}

/** The least half width of a line, in pixels, for it to hold together. */
const THIN = 0.55;
/** The least a surface looks at the viewer, however far it leans, squared. */
const FRONT = 0.04;
/** More than any drawing has rows or columns: a pixel's two numbers as one, quicker to look up than words. */
const SPAN = 2 ** 16;

/** What a colour's tone depends on besides the light. */
type Tones<Colour extends string> = Readonly<Record<Colour, Pick<Paint, 'flat' | 'calm'>>>;

/** A pixel's tone in this light: its colour's own if that is held, else its own, else what its surface takes, leaning
 * as far as it does. */
export function toneOf<Colour extends string>(grain: Grain<Colour>, paints: Tones<Colour>, light: Light): Step {
    const { flat, calm } = paints[grain.tint];
    if (flat !== undefined) return flat;
    if ('step' in grain) return grain.step;
    const [x, y] = grain.lean;
    return stepAt([x, y, Math.sqrt(Math.max(FRONT, 1 - x ** 2 - y ** 2))], light, calm);
}

/** The pixels whose middle is on a limb, its line and its half widths in pixels: of each, where it falls beside the
 * limb's line, across and down, as shares of its half width there. A stretch of the line at a time, only the pixels
 * round it are looked at: a thread is long and thin. */
export function besideLimb({ line, widths }: Limb): { x: number; y: number; lean: Place }[] {
    const nearest = new Map<number, { x: number; y: number; far: number; lean: Place }>();
    for (let at = 1; at < line.length; at++) {
        const [[ax, ay], [bx, by]] = [line[at - 1]!, line[at]!];
        const [from, to] = [widths[at - 1]!, widths[at]!];
        const long = (bx - ax) ** 2 + (by - ay) ** 2 || 1;
        const more = Math.max(THIN, from, to);
        const [right, foot] = [Math.ceil(Math.max(ax, bx) + more), Math.ceil(Math.max(ay, by) + more)];
        for (let y = Math.floor(Math.min(ay, by) - more); y < foot; y++)
            for (let x = Math.floor(Math.min(ax, bx) - more); x < right; x++) {
                const [offX, offY] = [x + 0.5 - ax, y + 0.5 - ay];
                const along = clamp((offX * (bx - ax) + offY * (by - ay)) / long);
                const half = Math.max(THIN, from + (to - from) * along);
                const [leanX, leanY] = [(offX - (bx - ax) * along) / half, (offY - (by - ay) * along) / half];
                const far = leanX * leanX + leanY * leanY;
                const key = y * SPAN + x;
                if (far <= 1 && far < (nearest.get(key)?.far ?? Infinity))
                    nearest.set(key, { x, y, far, lean: [leanX, leanY] });
            }
    }
    return [...nearest.values()];
}

/** A limb and its colour, a unit a CSS pixel; how far the whole of it leans, where it is too fine for its round to
 * show. */
export type Stroke<Colour extends string = string> = Limb & { tint: Colour; lean?: Place };

/** These poses in pixels, each its strokes in the order they are painted, up from 0 where they stand: in the one box
 * round all of them, or in one whose foot has 0 in its middle, what the page leans it round, for `rooted`. */
export function reliefsOf<Colour extends string>(
    poses: readonly [readonly Stroke<Colour>[], ...(readonly Stroke<Colour>[])[]],
    isRooted = false
): [Relief<Colour>, ...Relief<Colour>[]] {
    const drawn = mapAll(poses, (strokes) => {
        const pixels = strokes.flatMap(({ tint, line, widths, lean: whole }) => {
            const limb = {
                line: line.map(([x, y]): Place => [x / PIXEL + 0.5, y / PIXEL]),
                widths: widths.map((width) => width / PIXEL)
            };
            return besideLimb(limb).map(({ x, y, lean }) => ({ x, y, tint, lean: whole ?? lean }));
        });
        // What would hang under its foot is in the sand
        return pixels.filter(({ y }) => y < 0);
    });
    const [left, top, right] = boundsOf(drawn.flat().map(({ x, y }): Place => [x, y]));
    // Its middle on 0: as many columns either side of the one it stands on
    const reach = Math.max(-left, right);
    const from = isRooted ? -reach : left;
    const [wide, high] = [(isRooted ? reach : right) - from + 1, -top];
    return mapAll(drawn, (pixels): Relief<Colour> => {
        const grains: (Grain<Colour> | undefined)[] = Array.from({ length: wide * high });
        for (const { x, y, tint, lean } of pixels) grains[(y - top) * wide + x - from] = { tint, lean };
        return { wide, high, grains };
    });
}

/** A relief's pixels in this light. */
export const lit = <Colour extends string>(
    { wide, grains }: Relief<Colour>,
    paints: Tones<Colour>,
    light: Light
): { wide: number; dots: (Dot<Colour> | undefined)[] } => ({
    wide,
    dots: grains.map((grain) => grain && { tint: grain.tint, step: toneOf(grain, paints, light) })
});

/** A drawing's pixels, `wide` of them a row, as paths, one for each colour at each tone, a run of pixels at a time. */
export function runsOf<Colour extends string>({
    wide,
    dots
}: {
    wide: number;
    dots: readonly (Dot<Colour> | undefined)[];
}): (Dot<Colour> & { d: string })[] {
    const paths = new Map<string, Dot<Colour> & { d: string }>();
    for (let at = 0; at < dots.length;) {
        const dot = dots[at];
        let end = at + 1;
        while (end % wide && dots[end]?.tint === dot?.tint && dots[end]?.step === dot?.step) end++;
        if (dot) {
            const key = `${dot.tint} ${dot.step}`;
            const path = paths.get(key) ?? { ...dot, d: '' };
            path.d += `M${at % wide} ${Math.floor(at / wide)}h${end - at}v1h${at - end}z`;
            paths.set(key, path);
        }
        at = end;
    }
    return [...paths.values()];
}
