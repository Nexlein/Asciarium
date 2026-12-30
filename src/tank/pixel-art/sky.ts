// The arrival's sky in pixels (docs/adr/0084-the-whole-sky-in-three-styles.md), from its shapes
// (src/tank/world/sky-shapes.ts): a cloud, a bird, a drop of rain, a shooting star, the sun, the moon, a rainbow; their
// letters tones, as the tank's other motifs' (motifs.ts). Pure: no page.
import { drawCount } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';
import { RAINBOW } from '../world/sky-shapes.ts';
import type { Bird, Cloud, Shape } from '../world/sky-shapes.ts';
import { star } from './motifs.ts';
import { PIXEL, clear, drawn } from './rows.ts';
import type { Rows } from './rows.ts';

/** How deep a cloud's lit top is, and its foot in shade, in CSS pixels. */
const EDGE = { top: 4, foot: 5 } as const;

/** A cloud: lit on its top, its foot in shade. */
export const cloud = ({ wide, high, spanAt }: Cloud): Rows =>
    drawn(Math.floor(wide / PIXEL), Math.floor(high / PIXEL), (x, y) => {
        const [top, foot] = spanAt((x + 0.5) * PIXEL) ?? [Infinity, 0];
        const down = (y + 0.5) * PIXEL;
        if (down < top || down > foot) return '.';
        return down - top < EDGE.top ? 'l' : foot - down < EDGE.foot ? 'd' : 'o';
    });

/** A bird: a pixel for each step out along its wings, its body one lower. */
export function bird({ reach, rise, heightAt }: Bird): Rows {
    const out = Math.floor(reach / PIXEL);
    const most = Math.round(rise / PIXEL);
    const grid = clear(2 * out + 1, most + 2);
    for (let at = -out; at <= out; at++) grid[most - Math.round(heightAt(at * PIXEL) / PIXEL)]![at + out] = 'o';
    grid[most + 1]![out] = 'o';
    return grid.map((row) => row.join(''));
}

/** A drop of rain, in pixels: how long. */
const DROP = [2, 6] as const;

/** A drop of rain, leaning as the rain slants, `size` times as large as is usual. */
export function drop(random: Random, size: number, slant: number): Rows {
    const long = Math.max(1, Math.round(size * drawCount(random, DROP)));
    const places = Array.from({ length: long }, (_, y) => Math.round(y * slant));
    const left = Math.min(...places);
    return drawn(Math.max(...places) - left + 1, long, (x, y) => (places[y]! - left === x ? 'o' : '.'));
}

/** A shooting star's tail, in pixels, and how far its head's arms reach. */
const METEOR = { tail: [9, 22], arms: [1, 2] } as const;

/** A shooting star flying right, `size` times as large as is usual: its tail breaks up toward its end. */
export function meteor(random: Random, size: number): Rows {
    const tail = Math.round(size * drawCount(random, METEOR.tail));
    const arms = drawCount(random, METEOR.arms);
    const head = star(random, arms);
    const line = Array.from({ length: tail }, (_, x) => (random() < (x + 2) / (tail / 2) ? 'o' : '.')).join('');
    return head.map((row, y) => (y === arms ? line : '.'.repeat(tail)) + row);
}

/** A shape 1 round, `radius` CSS pixels to either side, some of it marked: in another tone, lighter or darker. */
export function round(isIn: Shape, radius: number, marks: { isIn: Shape; tone: 'l' | 'd' }): Rows {
    const side = 2 * Math.ceil(radius / PIXEL);
    const place = (at: number) => ((at + 0.5) * 2) / side - 1;
    return drawn(side, side, (x, y) => {
        if (!isIn(place(x), place(y))) return '.';
        return marks.isIn(place(x), place(y)) ? marks.tone : 'o';
    });
}

/** A rainbow, its outer edge `radius` units from its middle and each of its colours `thick` of them: squares of a
 * unit, joined along their rows, a path for each colour. */
export function rainbow(radius: number, thick: number): { d: string; colour: string }[] {
    const inside = radius - thick * RAINBOW.length;
    return RAINBOW.map((colour, band) => {
        const rows = Array.from({ length: radius }, (_, y) => {
            const up = radius - y - 0.5;
            const [near, far] = [inside + band * thick, inside + (band + 1) * thick].map((out) =>
                Math.round(Math.sqrt(Math.max(out ** 2 - up ** 2, 0)))
            ) as [number, number];
            const long = far - near;
            return long > 0
                ? `M${radius - far} ${y}h${long}v1h-${long}zM${radius + near} ${y}h${long}v1h-${long}z`
                : '';
        });
        return { d: rows.join(''), colour };
    });
}
