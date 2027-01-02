// What stands in the arrival's sky and on its sea, as shapes any style can draw
// (docs/adr/0084-the-whole-sky-in-three-styles.md): the sun and its rays, the moon as its age lights it, a cloud, a
// bird's wings, waves; and what they are in characters. In pixels: src/tank/pixel-art/sky.ts; in low poly:
// src/tank/low-poly/sky.ts; in the page: src/tank/draw/arrival/sky-view.ts. Pure: no page.
import { drawCount, drawOne, within } from '../chance.ts';
import type { Random } from '../chance.ts';
import { GLYPHS, glyph } from '../glyphs.ts';
import type { MotifStyle } from '../mix.ts';
import type { Place } from '../geometry.ts';

/** Whether a place is in a shape. */
export type Shape = (x: number, y: number) => boolean;

/** The sun, its middle at 0 and its longest ray 1 long: how many rays; how wide its disc is; how far off it a ray
 * starts, how long each is, and how thick, half of it. */
const SUN = { rays: [7, 15], disc: [0.4, 0.62], off: [0.06, 0.14], long: [0.55, 1], thick: [0.035, 0.075] } as const;

export interface Sun {
    disc: number;
    thick: number;
    rays: { angle: number; from: number; to: number }[];
}

export function drawSun(random: Random): Sun {
    const disc = within(random, SUN.disc);
    const [count, turn, from] = [drawCount(random, SUN.rays), random() * Math.PI, disc + within(random, SUN.off)];
    return {
        disc,
        thick: within(random, SUN.thick),
        rays: Array.from({ length: count }, (_, at) => ({
            angle: turn + (at * 2 * Math.PI) / count,
            from,
            to: from + (1 - from) * within(random, SUN.long)
        }))
    };
}

export const sunShape =
    ({ disc, thick, rays }: Sun): Shape =>
    (x, y) =>
        Math.hypot(x, y) <= disc ||
        rays.some(({ angle, from, to }) => {
            const along = x * Math.cos(angle) + y * Math.sin(angle);
            const aside = Math.abs(y * Math.cos(angle) - x * Math.sin(angle));
            return along >= from && along <= to && aside <= thick;
        });

/** The moon's edge of light: which side is lit, 1 the right, -1 the left, and how far across the dark reaches toward
 * it, a share of the disc's half width there, from 1 at the new moon to -1 at the full one. Lit on the right as it
 * waxes, seen from the northern half; the other way from the southern. */
export function moonLight(age: number, southern: boolean): { side: 1 | -1; dark: number } {
    return { side: age < 0.5 === southern ? -1 : 1, dark: Math.cos(2 * Math.PI * age) };
}

/** What is lit of the moon at an age (0 new, 0.5 full), its middle at 0, its edge 1 away. */
export function moonShape(age: number, southern: boolean): Shape {
    const { side, dark } = moonLight(age, southern);
    return (x, y) => {
        const half = Math.sqrt(Math.max(1 - y * y, 0));
        return Math.abs(x) <= half && side * x > dark * half;
    };
}

/** A cloud, in pixels: how large its bumps are, those in its middle larger; how far on the next one is, a share of
 * their size; how much of a bump lies under its middle. */
const CLOUD = { bump: [15, 32], swell: 0.35, on: [0.75, 1.25], under: 0.35 } as const;

export interface Cloud {
    wide: number;
    high: number;
    /** Its top and its foot at a place across it; both on its foot past its sides. */
    spanAt: (x: number) => [top: number, foot: number];
}

/** A cloud of `bumps` bumps on a flat foot, `size` times as large as is usual. */
export function drawCloud(random: Random, bumps: number, size: number): Cloud {
    let right = 0;
    const rounds = Array.from({ length: bumps }, (_, at) => {
        const middle = Math.sin((Math.PI * (at + 0.5)) / bumps);
        const radius = size * within(random, CLOUD.bump) * (1 + CLOUD.swell * (middle - 1));
        const x = at === 0 ? radius : right + radius * within(random, CLOUD.on);
        right = x;
        return { x, radius };
    });
    const high = Math.max(...rounds.map(({ radius }) => radius * (1 + CLOUD.under)));
    const reach = Math.max(...rounds.map(({ x, radius }) => x + radius));
    return {
        wide: reach,
        high,
        spanAt(x) {
            const spans = rounds.flatMap((round) => {
                const half = Math.sqrt(round.radius ** 2 - (x - round.x) ** 2);
                const middle = high - round.radius * CLOUD.under;
                return half > 0 ? [[middle - half, Math.min(middle + half, high)] as const] : [];
            });
            if (spans.length === 0) return [high, high];
            return [Math.min(...spans.map(([top]) => top)), Math.max(...spans.map(([, foot]) => foot))];
        }
    };
}

/** A bird seen far off: how far its wings reach either side, and how high, in pixels; how bent they are, from straight
 * up to down again at their tips. */
const BIRD = { reach: [4, 9], rise: [2, 5], bend: [0.5, 0.95] } as const;

/** A bird's wings: its body at 0, each wing as far out as `reach`; how high it is that far from the body. */
export interface Bird {
    reach: number;
    rise: number;
    heightAt: (out: number) => number;
}

/** A bird `size` times as large as is usual. */
export function drawBird(random: Random, size: number): Bird {
    const [reach, rise] = [BIRD.reach, BIRD.rise].map((range) => size * within(random, range)) as [number, number];
    const bend = within(random, BIRD.bend);
    return { reach, rise, heightAt: (out) => rise * Math.sin((Math.abs(out) / reach) * Math.PI * bend) };
}

/** Characters from the lightest to the densest. */
const RAMP = ' .:+*#@';
/** Where a character's place is looked at, as shares of it: how much of it is in the shape says which it is. */
const LOOKED = [1 / 8, 3 / 8, 5 / 8, 7 / 8] as const;

/** A shape in characters, `wide` by `high` pixels, each `cell` large and as dense as the shape fills its place. */
export function inCharacters(isIn: Shape, wide: number, high: number, cell: { wide: number; high: number }): string {
    return Array.from({ length: Math.ceil(high / cell.high) }, (_row, down) =>
        Array.from({ length: Math.ceil(wide / cell.wide) }, (_column, across) => {
            const seen = LOOKED.flatMap((y) =>
                LOOKED.filter((x) => isIn((across + x) * cell.wide, (down + y) * cell.high))
            );
            return RAMP[Math.ceil((seen.length / LOOKED.length ** 2) * (RAMP.length - 1))];
        }).join('')
    ).join('\n');
}

/** How long a cloud's bumps are, in characters, and what their tops are drawn with; a bird's wings, and how often a
 * bird is seen without them. */
const HUMP = { long: [2, 6], tops: ['-', '~', '='] } as const;
const WINGS = ['~', '^', '-'] as const;
const WINGLESS = 0.3;

/** A cloud of `bumps` humps, each of its own length, in three lines of characters. */
export function cloudText(random: Random, bumps: number): string {
    const top = drawOne(random, HUMP.tops);
    const line = ` ${Array.from({ length: bumps }, () => `.${top.repeat(drawCount(random, HUMP.long))}.`).join('')}`;
    return `${line}\n(${' '.repeat(line.length - 1)})\n \`${'-'.repeat(line.length - 3)}'`;
}

/** A bird, seen far off: a body under its wings, or the body alone. */
export function birdText(random: Random): string {
    const wing = drawOne(random, WINGS);
    return random() < WINGLESS ? 'v' : `${wing}v${wing}`;
}

/** Past how much the rain slants, either way, its drops lean: a slash to the left, below 0, or to the right. */
const LEAN = 0.12;

/** A rain drop's character as far as the rain slants: a slash leaning the way it falls, or straight down; alike either
 * way, as the wind blows either way. */
export function dropGlyph(slant: number): string {
    if (slant < -LEAN) return '/';
    return slant > LEAN ? '\\' : '|';
}

/** A shooting star's tail in characters: how many, and which. */
const TAIL = { long: [3, 7], drawn: ['-', '=', '~', '·'] } as const;

/** A shooting star flying right: its tail, then its head. */
export const meteorText = (random: Random): string =>
    drawOne(random, TAIL.drawn).repeat(drawCount(random, TAIL.long)) + glyph(random, GLYPHS.starhead);

/** Each character of the water as strokes: where each starts and how long it is, shares of its place; how high its
 * ends and its middle are, from the top, shares of its height. */
const STROKES: Readonly<Record<string, readonly { from: number; long: number; ends: number; middle: number }[]>> = {
    '~': [
        { from: 0, long: 0.5, ends: 0.5, middle: 0.38 },
        { from: 0.5, long: 0.5, ends: 0.5, middle: 0.62 }
    ],
    '-': [{ from: 0.15, long: 0.7, ends: 0.5, middle: 0.5 }],
    '=': [
        { from: 0.1, long: 0.8, ends: 0.38, middle: 0.38 },
        { from: 0.1, long: 0.8, ends: 0.62, middle: 0.62 }
    ],
    _: [{ from: 0, long: 1, ends: 0.8, middle: 0.8 }],
    '.': [{ from: 0.4, long: 0.2, ends: 0.75, middle: 0.75 }]
};
/** How thick a stroke is, a share of a character's height, and how many pixels a character is high. */
const STROKE = { thick: 0.13, pixels: 8 } as const;

/** A number of a path, to a tenth of a pixel. */
export const fixed = (value: number) => Number(value.toFixed(1));

/** A line of water, characters of the wave, as a path to fill, each `wide` by `high`: squares in pixels, slivers in low
 * poly. */
export function wavesPath(text: string, style: Exclude<MotifStyle, 'ascii'>, wide: number, high: number): string {
    const pixel = high / STROKE.pixels;
    const thick = (STROKE.thick * high) / 2;
    return Array.from(text)
        .flatMap((char, at) =>
            (STROKES[char] ?? []).map(({ from, long, ends, middle }) => {
                const [left, right] = [(at + from) * wide, (at + from + long) * wide];
                if (style === 'facets') {
                    const half = (left + right) / 2;
                    const corners: Place[] = [
                        [left, ends * high],
                        [half, middle * high - thick],
                        [right, ends * high],
                        [half, middle * high + thick]
                    ];
                    return `M${corners.map(([x, y]) => `${fixed(x)} ${fixed(y)}`).join('L')}z`;
                }
                const squares = Math.max(1, Math.round((right - left) / pixel));
                return Array.from({ length: squares }, (_, step) => {
                    // Of two squares, the second is the middle: both at its ends, a wave would be flat
                    const isEnd = step === 0 || (step === squares - 1 && squares > 2);
                    const down = Math.round(((isEnd ? ends : middle) * high) / pixel) * pixel;
                    return `M${fixed(left + step * pixel)} ${fixed(down)}h${fixed(pixel)}v${fixed(pixel)}h${-fixed(pixel)}z`;
                }).join('');
            })
        )
        .join('');
}

/** A rainbow's colours, from its inside out. */
export const RAINBOW = ['#9b6bff', '#5b8cff', '#4fd1a5', '#f5e35b', '#ff9f43', '#ff5e5e'] as const;

/** Craters on a disc 1 round: how many, how far out, how large. */
const CRATERS = { count: [2, 7], out: [0, 0.75], round: [0.08, 0.24] } as const;

/** The moon's seas and craters, as one shape. */
export function drawCraters(random: Random): Shape {
    const rounds = Array.from({ length: drawCount(random, CRATERS.count) }, () => {
        const [angle, out] = [random() * 2 * Math.PI, within(random, CRATERS.out)];
        return { x: Math.cos(angle) * out, y: Math.sin(angle) * out, round: within(random, CRATERS.round) };
    });
    return (x, y) => rounds.some((crater) => Math.hypot(x - crater.x, y - crater.y) <= crater.round);
}
