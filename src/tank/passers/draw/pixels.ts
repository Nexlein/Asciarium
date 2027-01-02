// A creature that passes by in pixel art: its parts laid on a grid of square pixels, each pixel at the tone the light
// gives it, as if the part it is on were round. Pure: no page.
import type { Light } from '../../low-poly/light.ts';
import { boundsOf } from '../../low-poly/solids.ts';
import type { Seen } from '../../low-poly/solids.ts';
import type { Place } from '../../world/geometry.ts';
import type { Paint, Step } from '../../low-poly/tones.ts';
import { besideLimb, toneOf } from '../../low-poly/relief.ts';
import type { Dot } from '../../low-poly/relief.ts';
import { PIXEL } from '../../pixel-art/rows.ts';
import type { Tint } from '../../low-poly/tints.ts';
import { isInside } from '../parts.ts';
import type { Part } from '../parts.ts';

/** A drawing: its corner and its size in pixels, and its pixels, row after row, none where it is clear. */
export interface Pixelled {
    left: number;
    top: number;
    wide: number;
    high: number;
    dots: readonly (Dot<Tint> | undefined)[];
}

/** How far a hull's surface leans away at its edge, 1 for side on. */
const ROUND = 0.92;

/** A place in pixels. */
const small = ([x, y]: Seen): Place => [x / PIXEL, y / PIXEL];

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
    const bounds = boundsOf(reach);
    const [left, top] = [Math.floor(bounds[0]), Math.floor(bounds[1])];
    const [wide, high] = [Math.ceil(bounds[2]) - left, Math.ceil(bounds[3]) - top];
    // Clear all over: made so at once, as each pose asks for a new one
    const dots: (Dot<Tint> | undefined)[] = [];
    dots.length = wide * high;
    const put = (x: number, y: number, tint: Tint, step: Step) => {
        if (x >= 0 && y >= 0 && x < wide && y < high) dots[y * wide + x] = { tint, step };
    };
    // A pixel of a part, its surface leaning this far there
    const lit = (x: number, y: number, tint: Tint, lean: Place) =>
        put(x - left, y - top, tint, toneOf({ tint, lean }, paints, light));
    for (const part of parts) {
        if (part.kind === 'hull') {
            const outline = part.outline.map(small);
            const [fromX, fromY, toX, toY] = boundsOf(outline);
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
            for (const { x, y, lean } of besideLimb({ line: part.line.map(small), widths })) lit(x, y, part.tint, lean);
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
