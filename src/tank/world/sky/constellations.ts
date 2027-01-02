// The constellations of a night (docs/adr/0083-a-night-sky-never-twice-the-same.md): most invented, a few stars or
// twenty set one after another by rules and ranges, never the same twice; the others each one of the 88 real ones
// (star-atlas.ts), its true shape, any way up and of any size. Their lines are in characters, in pixels or in low poly
// by the visit's mix, as each of their stars is. In pixels, across and down. Pure: constellations-view.ts paints them.
import { between, drawCount, drawUpTo, within } from '../chance.ts';
import type { Random, Range } from '../chance.ts';
import { GLYPHS, glyph } from '../glyphs.ts';
import { MOTIF_STYLES, styleOf } from '../mix.ts';
import type { Mix, MotifStyle } from '../mix.ts';
import { fixed } from './sky-shapes.ts';
import { ATLAS } from './star-atlas.ts';
import type { Asterism, Link } from './star-atlas.ts';
import { STAR, drawStar } from './stars.ts';
import type { Star } from './stars.ts';
import type { Place } from '../geometry.ts';
import { clamp } from '../geometry.ts';

/** Stars joined by lines, each star as bright as `lights` has it, from 0 to 1. */
interface Figure {
    places: readonly Place[];
    links: readonly Link[];
    lights: readonly number[];
}

/** A constellation's lines, by their style: a character, how large it is and the middle of each; or a path to fill. */
export type Lines =
    | { style: 'ascii'; dot: string; size: number; middles: Place[] }
    | { style: Exclude<MotifStyle, 'ascii'>; path: string };

/** A constellation where it is in the sky, from its left and its top: its size; its lines; and its stars, their middles
 * from its own left and top. */
export interface Constellation {
    left: number;
    top: number;
    wide: number;
    high: number;
    lines: Lines;
    stars: (Star & { x: number; y: number })[];
}

/** The sky's part for each constellation, in pixels: at least so wide, so a narrow sky shows fewer, and as much wider
 * than another as `uneven`; from the top, over the horizon's haze, a share of the sky's height, none where that is
 * lower than `low`; so large at most in a sky as wide as `usual`, more in a wider one; and so far from its edges, for
 * the stars on its own (the widest: STAR in stars.ts). */
const PART = {
    least: 170,
    uneven: [0.2, 1],
    over: 0.84,
    low: 80,
    most: { wide: 400, high: 230 },
    usual: 1440,
    edge: 9
} as const;

/** An invented one: how many stars; how far each is from the one before it, in pixels at the least, and at the most a
 * share of what would fill its room; how even its steps are; how far its way tries to turn at each star at most, either
 * way, in radians, and how often it starts again from an earlier star, a branch, both drawn once for each; how near two
 * stars, or a star and a line of others, may be, a share of a step and in pixels; how often the last tries to join an
 * earlier one, a loop, and from how far, in steps; how many times a star is tried before the constellation goes
 * without; how much fainter stars outnumber bright ones (the power a draw is raised to). */
export const INVENTED = {
    stars: [4, 20],
    step: { least: 17, fill: 0.72 },
    even: [0.7, 1.4],
    turn: [0.15, 1.8],
    branch: [0, 0.5],
    apart: 0.65,
    aside: 8,
    loop: 0.4,
    near: 1.7,
    tries: 60,
    faint: [0.5, 2.2]
} as const;

/** How often a constellation is a real one; and how long its lines are on average, in pixels, from a small one to a
 * large one, as far as its part of the sky lets it: one of two stars does not cross the whole of it. */
const REAL_CHANCE = 0.35;
const LONG = [14, 80] as const;
/** The magnitude that gives no light, and how many brighter gives all of it: the atlas's stars are between. */
const MAGNITUDES = { dark: 6, span: 7.5 } as const;

/** Places turned round (0, 0) by an angle, in radians. */
const turned = (places: readonly Place[], angle: number): Place[] =>
    places.map(([x, y]) => [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle)]);

/** How far places reach: their left and top, their width and height. */
function boxOf(places: readonly Place[]): { left: number; top: number; wide: number; high: number } {
    const [xs, ys] = [places.map(([x]) => x), places.map(([, y]) => y)];
    const [left, top] = [Math.min(...xs), Math.min(...ys)];
    return { left, top, wide: Math.max(...xs) - left, high: Math.max(...ys) - top };
}

const RADIANS = Math.PI / 180;

/** Stars as the eye sees them round their middle, north up and east to the left, flat as a picture (the stereographic
 * projection, which keeps the shape of the longest, a quarter of the way round the sky), in any unit. */
export function seen({ stars }: Asterism): Place[] {
    const angles = stars.map(({ ascension, declination }) => [ascension * RADIANS, declination * RADIANS] as const);
    // The middle as a direction, not a mean of numbers: some have stars on either side of 0 hours
    const sum = (part: (east: number, up: number) => number) => angles.reduce((all, [e, u]) => all + part(e, u), 0);
    const [x, y] = [sum((e, u) => Math.cos(u) * Math.cos(e)), sum((e, u) => Math.cos(u) * Math.sin(e))];
    const [middle, high] = [
        Math.atan2(y, x),
        Math.atan2(
            sum((_, u) => Math.sin(u)),
            Math.hypot(x, y)
        )
    ];
    return angles.map(([ascension, up]) => {
        const east = ascension - middle;
        const depth = 1 + Math.sin(high) * Math.sin(up) + Math.cos(high) * Math.cos(up) * Math.cos(east);
        return [
            (-Math.cos(up) * Math.sin(east)) / depth,
            (Math.sin(high) * Math.cos(up) * Math.cos(east) - Math.cos(high) * Math.sin(up)) / depth
        ];
    });
}

/** The room a constellation has, in pixels: how wide and how high its stars may spread. */
type Room = Record<'wide' | 'high', number>;

/** A real constellation, any way up and of any size the room allows. */
export function real(random: Random, asterism: Asterism, room: Room): Figure {
    const { stars, links } = asterism;
    const places = turned(seen(asterism), random() * 2 * Math.PI);
    const { wide, high } = boxOf(places);
    const long = links.reduce((sum, [from, to]) => sum + apart(places[from]!, places[to]!), 0) / links.length;
    const largest = Math.min(room.wide / wide, room.high / high, LONG[1] / long);
    const size = between(random, Math.min(LONG[0] / long, largest), largest);
    return {
        places: places.map(([x, y]) => [x * size, y * size]),
        links,
        lights: stars.map(({ magnitude }) => (MAGNITUDES.dark - magnitude) / MAGNITUDES.span)
    };
}

/** How far apart two places are. */
const apart = ([x, y]: Place, [u, v]: Place) => Math.hypot(u - x, v - y);

/** How far a place is from the line between two others. */
function aside([x, y]: Place, [a, b]: Place, [c, d]: Place): number {
    const along = ((x - a) * (c - a) + (y - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2);
    const at = clamp(along);
    return Math.hypot(x - a - at * (c - a), y - b - at * (d - b));
}

/** Which side of the line between two places a third is on: 1, -1, or 0 on it. */
const sideOf = (from: Place, to: Place, at: Place) =>
    Math.sign((to[0] - from[0]) * (at[1] - from[1]) - (to[1] - from[1]) * (at[0] - from[0]));

/** Whether the lines from a to b and from c to d cross; two from one star do not. */
function cross(a: Place, b: Place, c: Place, d: Place): boolean {
    return sideOf(a, b, c) * sideOf(a, b, d) < 0 && sideOf(c, d, a) * sideOf(c, d, b) < 0;
}

/** An invented constellation: each star set some way on from the last, or from an earlier one, clear of the others and
 * of their lines, no line crossing another, within the room; now and then closed into a loop. */
export function invented(random: Random, room: Room): Figure {
    const { stars, step, even, near, loop, tries } = INVENTED;
    const count = drawCount(random, stars);
    // As far from one star to the next as the room allows for so many, or nearer
    const stride = between(
        random,
        step.least,
        Math.max(step.least, step.fill * Math.sqrt((room.wide * room.high) / count))
    );
    const [turn, branch] = [within(random, INVENTED.turn), within(random, INVENTED.branch)];
    const places: [Place, ...Place[]] = [[0, 0]];
    const links: Link[] = [];
    /** Whether a line from a star to a place, a star or a new one, keeps clear of every other star and line. */
    const isClear = (from: number, to: Place) =>
        links.every(([a, b]) => !cross(places[a]!, places[b]!, places[from]!, to)) &&
        places.every((star, at) => at === from || star === to || aside(star, places[from]!, to) >= INVENTED.aside);
    const isFree = (place: Place) =>
        places.every((star) => apart(star, place) >= stride * INVENTED.apart) &&
        links.every(([a, b]) => aside(place, places[a]!, places[b]!) >= INVENTED.aside);
    const isWithin = (place: Place) => {
        const { wide, high } = boxOf([...places, place]);
        return wide <= room.wide && high <= room.high;
    };
    let heading = random() * 2 * Math.PI;
    for (let more = count - 1; more > 0; more--)
        for (let left = tries; left > 0; left--) {
            // Shut in where it is, it goes on from another star
            const isBranch = random() < branch || left < tries / 2;
            const last = places.length - 1;
            const from = isBranch && last > 0 ? drawUpTo(random, last - 1) : last;
            const way = heading + between(random, -turn, turn);
            const far = stride * within(random, even);
            const [x, y] = places[from]!;
            const place: Place = [x + Math.cos(way) * far, y + Math.sin(way) * far];
            if (!isWithin(place) || !isFree(place) || !isClear(from, place)) {
                // Another way altogether: turned back from the room's edge, it would never get off it
                heading = random() * 2 * Math.PI;
                continue;
            }
            links.push([from, places.length]);
            places.push(place);
            heading = way;
            break;
        }
    if (random() < loop) {
        const last = places.length - 1;
        const before = links.at(-1)?.[0];
        const other = places.findIndex(
            (star, at) =>
                at !== last && at !== before && apart(star, places[last]!) <= near * stride && isClear(last, star)
        );
        if (other >= 0) links.push([last, other]);
    }
    const faint = within(random, INVENTED.faint);
    return { places, links, lights: places.map(() => random() ** faint) };
}

/** How a line is drawn, in each style: how far apart the middles of its dots or dashes are, in pixels; how long a dash
 * is, a share of that; how thick, in pixels, or how large a dot's character is; and how clear of a star they keep. A
 * pixel of a line is one of its style's (PIXEL in src/tank/pixel-art/rows.ts). */
const DASHES: Record<MotifStyle, { every: Range; long: Range; thick: Range }> = {
    ascii: { every: [6, 15], long: [0, 0], thick: [9, 15] },
    pixel: { every: [5, 11], long: [0, 0], thick: [2, 2] },
    facets: { every: [7, 26], long: [0.45, 0.85], thick: [1.1, 2.4] }
};
const CLEAR_OF_STAR = 2;

/** A dash of a line: its middle, and half of it, as far across and down as the line goes there. */
interface Dash {
    middle: Place;
    half: Place;
}

/** The dashes of a figure's lines, clear of its stars, `every` pixels, each `long` pixels, or as long as fits between
 * two stars close together. */
function dashesOf(
    places: readonly Place[],
    links: readonly Link[],
    sizes: readonly number[],
    every: number,
    long: number
) {
    return links.flatMap(([from, to]): Dash[] => {
        const [[x, y], [u, v]] = [places[from]!, places[to]!];
        const far = apart([x, y], [u, v]);
        const starts = sizes[from]! / 2 + CLEAR_OF_STAR;
        const free = far - sizes[to]! / 2 - CLEAR_OF_STAR - starts;
        if (free <= 0) return [];
        const dash = Math.min(long, free);
        const steps = Math.floor((free - dash) / every);
        // The dashes in the middle of what is free, as clear of one star as of the other
        const first = starts + (free - steps * every) / 2;
        const [across, down] = [(u - x) / far, (v - y) / far];
        return Array.from({ length: steps + 1 }, (_, step) => {
            const at = first + step * every;
            return { middle: [x + across * at, y + down * at], half: [(across * dash) / 2, (down * dash) / 2] };
        });
    });
}

/** A dash in pixels: a square on their grid. */
const square = ({ middle: [x, y] }: Dash, side: number): string =>
    `M${Math.floor(x / side) * side} ${Math.floor(y / side) * side}h${side}v${side}h${-side}z`;

/** A dash in low poly: a sliver, thickest at its middle. */
function sliver({ middle: [x, y], half: [across, down] }: Dash, thick: number): string {
    const share = thick / 2 / Math.hypot(across, down);
    const corners: Place[] = [
        [x - across, y - down],
        [x - down * share, y + across * share],
        [x + across, y + down],
        [x + down * share, y - across * share]
    ];
    return `M${corners.map((corner) => corner.map(fixed).join(' ')).join('L')}z`;
}

/** How much of the way between two stars the two may cover, half of each: none hides another, both made smaller alike,
 * so the brighter stays the larger; two closer still are as wide as the faintest. */
const ROOMY = 0.5;

/** A figure as it is drawn: its stars, its lines in the style it draws, its box a little wider all round, for the
 * stars on its edge. */
function dressed(random: Random, mix: Mix, { places, links, lights }: Figure): Omit<Constellation, 'left' | 'top'> {
    const { left, top, wide, high } = boxOf(places);
    const box = { wide: wide + 2 * PART.edge, high: high + 2 * PART.edge };
    const put = places.map(([x, y]): Place => [x - left + PART.edge, y - top + PART.edge]);
    const drawn = lights.map((light) => drawStar(random, mix, light, 'joined'));
    const fits = drawn.map(({ size }, at) => {
        const near = drawn.map((other, each) =>
            each === at ? 1 : (ROOMY * apart(put[at]!, put[each]!)) / ((size + other.size) / 2)
        );
        return Math.max(size * Math.min(1, ...near), STAR.size.loose[0]);
    });
    const stars = drawn.map((star, at) => Object.assign(star, { x: put[at]![0], y: put[at]![1], size: fits[at]! }));
    const style = styleOf(mix, random, MOTIF_STYLES);
    const every = within(random, DASHES[style].every);
    const dashes = dashesOf(
        put,
        links,
        stars.map(({ size }) => size),
        every,
        every * within(random, DASHES[style].long)
    );
    const thick = within(random, DASHES[style].thick);
    const lines: Lines =
        style === 'ascii'
            ? { style, dot: glyph(random, GLYPHS.starline), size: thick, middles: dashes.map(({ middle }) => middle) }
            : {
                  style,
                  path: dashes.map((dash) => (style === 'pixel' ? square(dash, thick) : sliver(dash, thick))).join('')
              };
    return { ...box, lines, stars };
}

/** At most `count` constellations in a sky of this size, in pixels, side by side: invented, or now and then a real one,
 * each of the 88 as likely, none twice. */
export function constellations(random: Random, count: number, sky: Room, mix: Mix): Constellation[] {
    const high = sky.high * PART.over;
    if (high < PART.low) return [];
    const parts = Math.min(count, Math.max(1, Math.floor(sky.wide / PART.least)));
    const larger = Math.max(sky.wide / PART.usual, 1);
    // Each as wide as the least, and its own share of the rest
    const shares = Array.from({ length: parts }, () => within(random, PART.uneven));
    const rest = (sky.wide - parts * PART.least) / shares.reduce((sum, share) => sum + share, 0);
    const left = [...ATLAS];
    let from = 0;
    return shares.map((share) => {
        const part = PART.least + share * rest;
        const room = {
            wide: Math.min(part - 2 * PART.edge, PART.most.wide * larger),
            high: Math.min(high - 2 * PART.edge, PART.most.high * larger)
        };
        const isReal = random() < REAL_CHANCE;
        const figure = isReal
            ? real(random, left.splice(drawUpTo(random, left.length - 1), 1)[0]!, room)
            : invented(random, room);
        const drawn = dressed(random, mix, figure);
        const place = {
            left: from + random() * (part - drawn.wide),
            top: random() * (high - drawn.high)
        };
        from += part;
        return Object.assign(drawn, place);
    });
}
