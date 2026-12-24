// A creature that passes by in pixel art: its parts laid on a grid of square pixels, each pixel at the tone the light
// gives it, as if the part it is on were round. Pure: no page.
import { stepAt } from '../low-poly/light.ts';
import type { Light } from '../low-poly/light.ts';
import type { Place } from '../low-poly/solids.ts';
import type { Paint, Step } from '../low-poly/tones.ts';
import { PIXEL } from '../pixel-art/rows.ts';
import type { Tint } from '../seabed/low-poly/tints.ts';
import { isInside } from './parts.ts';
import type { Part } from './parts.ts';

/** A pixel: its colour, and its tone. */
interface Dot {
    tint: Tint;
    step: Step;
}

/** A drawing: its corner and its size in pixels, and its pixels, row after row, none where it is clear. */
export interface Pixelled {
    left: number;
    top: number;
    wide: number;
    high: number;
    dots: readonly (Dot | undefined)[];
}

/** The least half width of a line, in pixels, for it to hold together. */
const THIN = 0.55;

/** How far a hull's surface leans away at its edge, 1 for side on. */
const ROUND = 0.92;

/** A place in pixels. */
const small = ([x, y]: readonly [number, number, ...unknown[]]): Place => [x / PIXEL, y / PIXEL];

/** The pixels whose middle is on a limb: of each, where it falls beside the limb's line, across and down, as shares of
 * its half width there. A stretch of the line at a time, only the pixels round it are looked at: a thread is long and
 * thin. */
function besideLimb(line: readonly Place[], widths: readonly number[]): { x: number; y: number; lean: Place }[] {
    const nearest = new Map<string, { x: number; y: number; far: number; lean: Place }>();
    for (let at = 1; at < line.length; at++) {
        const [[ax, ay], [bx, by]] = [line[at - 1]!, line[at]!];
        const [from, to] = [widths[at - 1]!, widths[at]!];
        const long = (bx - ax) ** 2 + (by - ay) ** 2 || 1;
        const more = Math.max(THIN, from, to);
        const [right, foot] = [Math.ceil(Math.max(ax, bx) + more), Math.ceil(Math.max(ay, by) + more)];
        for (let y = Math.floor(Math.min(ay, by) - more); y < foot; y++)
            for (let x = Math.floor(Math.min(ax, bx) - more); x < right; x++) {
                const [offX, offY] = [x + 0.5 - ax, y + 0.5 - ay];
                const along = Math.min(1, Math.max(0, (offX * (bx - ax) + offY * (by - ay)) / long));
                const half = Math.max(THIN, from + (to - from) * along);
                const [leanX, leanY] = [(offX - (bx - ax) * along) / half, (offY - (by - ay) * along) / half];
                const far = leanX * leanX + leanY * leanY;
                const key = `${x} ${y}`;
                if (far <= 1 && far < (nearest.get(key)?.far ?? Infinity))
                    nearest.set(key, { x, y, far, lean: [leanX, leanY] });
            }
    }
    return [...nearest.values()];
}

/** These parts in pixels, in this light, in colours whose tone may be held. */
export function pixelsOf(
    parts: readonly Part[],
    paints: Readonly<Record<Tint, Pick<Paint, 'flat' | 'calm'>>>,
    light: Light
): Pixelled {
    const reach = parts.flatMap((part): Place[] => {
        if (part.kind === 'hull') return part.outline.map(small);
        const places = part.kind === 'limb' ? part.line : [part.at];
        const more = (part.kind === 'limb' ? Math.max(...part.widths) : part.size) / PIXEL + 1;
        return places.map(small).flatMap(([x, y]): Place[] => [
            [x - more, y - more],
            [x + more, y + more]
        ]);
    });
    const [xs, ys] = [reach.map(([x]) => x), reach.map(([, y]) => y)];
    const [left, top] = [Math.floor(Math.min(...xs)), Math.floor(Math.min(...ys))];
    const [wide, high] = [Math.ceil(Math.max(...xs)) - left, Math.ceil(Math.max(...ys)) - top];
    const dots: (Dot | undefined)[] = Array.from({ length: wide * high });
    const put = (x: number, y: number, tint: Tint, step: Step) => {
        if (x >= 0 && y >= 0 && x < wide && y < high) dots[y * wide + x] = { tint, step };
    };
    // A pixel of a part, its surface looking this way there, out toward the viewer where it does not lean
    const lit = (x: number, y: number, tint: Tint, [leanX, leanY]: Place) => {
        const { flat, calm } = paints[tint];
        const out = Math.sqrt(Math.max(0.04, 1 - leanX ** 2 - leanY ** 2));
        put(x - left, y - top, tint, flat ?? stepAt([leanX, leanY, out], light, calm));
    };
    for (const part of parts) {
        if (part.kind === 'hull') {
            const outline = part.outline.map(small);
            const [across, down] = [outline.map(([x]) => x), outline.map(([, y]) => y)];
            const [fromX, toX, fromY, toY] = [across, down].flatMap((all) => [Math.min(...all), Math.max(...all)]) as [
                number,
                number,
                number,
                number
            ];
            const [halfX, halfY] = [(toX - fromX) / 2 || 1, (toY - fromY) / 2 || 1];
            for (let y = Math.floor(fromY); y < toY; y++)
                for (let x = Math.floor(fromX); x < toX; x++)
                    if (isInside(outline, x + 0.5, y + 0.5))
                        lit(x, y, part.tint, [
                            ((x + 0.5 - fromX) / halfX - 1) * ROUND,
                            ((y + 0.5 - fromY) / halfY - 1) * ROUND
                        ]);
        } else if (part.kind === 'limb') {
            const widths = part.widths.map((width) => width / PIXEL);
            for (const { x, y, lean } of besideLimb(part.line.map(small), widths)) lit(x, y, part.tint, lean);
        } else if (part.kind === 'mark') {
            const [x, y] = small(part.at).map(Math.floor);
            const size = Math.max(1, Math.round((part.size * 1.4) / PIXEL));
            for (let at = 0; at < size * size; at++)
                put(x! + (at % size) - left, y! + Math.floor(at / size) - top, part.tint, paints[part.tint].flat ?? 4);
        } else {
            const [x, y] = small(part.at).map(Math.round);
            const size = Math.max(2, Math.round((part.size * 1.7) / PIXEL));
            const from = [x! - Math.floor(size / 2) - left, y! - Math.floor(size / 2) - top] as const;
            const heart = Math.max(1, Math.floor(size / 2));
            for (let row = 0; row < size; row++)
                for (let column = 0; column < size; column++) {
                    const corner = size > 3 && (row === 0 || row === size - 1) && (column === 0 || column === size - 1);
                    if (corner) continue;
                    const inHeart = row >= size - heart - 1 && row < size - 1 && column >= size - heart;
                    const isGlint = row === (size > 3 ? 1 : 0) && column === (size > 3 ? 1 : 0);
                    const isWhite = part.look === 'pale' ? !inHeart : isGlint;
                    put(from[0] + column, from[1] + row, isWhite ? 'white' : 'dark', 3);
                }
        }
    }
    return { left, top, wide, high, dots };
}

/** A drawing's pixels as paths, one for each colour at each tone, a run of pixels at a time. */
export function runsOf({ wide, dots }: Pixelled): { tint: Tint; step: Step; d: string }[] {
    const paths = new Map<string, { tint: Tint; step: Step; d: string }>();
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
