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

/** A place in pixels. */
const small = ([x, y]: readonly [number, number, ...unknown[]]): Place => [x / PIXEL, y / PIXEL];

/** Where a point falls beside a limb: how far from its line, as a share of its half width there, and which way. */
function besideLimb(line: readonly Place[], widths: readonly number[], x: number, y: number) {
    let best = { far: Infinity, across: [0, 0] as Place };
    for (let at = 1; at < line.length; at++) {
        const [ax, ay] = line[at - 1]!;
        const [bx, by] = line[at]!;
        const long = (bx - ax) ** 2 + (by - ay) ** 2 || 1;
        const along = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long));
        const [offX, offY] = [x - ax - (bx - ax) * along, y - ay - (by - ay) * along];
        const half = Math.max(THIN, widths[at - 1]! + (widths[at]! - widths[at - 1]!) * along);
        const far = Math.hypot(offX, offY) / half;
        if (far < best.far) best = { far, across: [offX / half, offY / half] };
    }
    return best;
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
    // Each pixel of a box round these places whose middle is on the part: `on` gives the way its surface looks there
    const fill = (
        places: readonly Place[],
        more: number,
        tint: Tint,
        on: (x: number, y: number) => Place | undefined
    ) => {
        const { flat, calm } = paints[tint];
        const [across, down] = [places.map(([x]) => x), places.map(([, y]) => y)];
        const [fromX, toX] = [Math.floor(Math.min(...across) - more), Math.ceil(Math.max(...across) + more)];
        const [fromY, toY] = [Math.floor(Math.min(...down) - more), Math.ceil(Math.max(...down) + more)];
        for (let y = fromY; y < toY; y++)
            for (let x = fromX; x < toX; x++) {
                const lean = on(x + 0.5, y + 0.5);
                if (!lean) continue;
                const [leanX, leanY] = lean;
                const out = Math.sqrt(Math.max(0.04, 1 - leanX ** 2 - leanY ** 2));
                put(x - left, y - top, tint, flat ?? stepAt([leanX, leanY, out], light, calm));
            }
    };
    for (const part of parts) {
        if (part.kind === 'hull') {
            const outline = part.outline.map(small);
            const [across, down] = [outline.map(([x]) => x), outline.map(([, y]) => y)];
            const [midX, midY] = [across, down].map((all) => (Math.min(...all) + Math.max(...all)) / 2);
            const [halfX, halfY] = [across, down].map((all) => (Math.max(...all) - Math.min(...all)) / 2 || 1);
            fill(outline, 0, part.tint, (x, y) =>
                isInside(outline, x, y) ? [((x - midX!) / halfX!) * 0.92, ((y - midY!) / halfY!) * 0.92] : undefined
            );
        } else if (part.kind === 'limb') {
            const [line, widths] = [part.line.map(small), part.widths.map((width) => width / PIXEL)];
            fill(line, Math.max(THIN, ...widths), part.tint, (x, y) => {
                const { far, across } = besideLimb(line, widths, x, y);
                return far <= 1 ? across : undefined;
            });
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
