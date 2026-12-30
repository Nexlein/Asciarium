// The constellations of a clear night (docs/adr/0082-weather-at-the-surface.md): nearly all invented, a few stars set
// one after another by rules and ranges, never the same twice; now and then a real one, of those the visitor's half of
// the world sees, the way up it sees them. A dotted line of characters joins their stars. Pure: descent-view.ts
// paints them.
import { between, drawCount, drawOne, drawUpTo, within } from './chance.ts';
import type { Random } from './chance.ts';
import { GLYPHS, glyph } from './glyphs.ts';

/** A place in the sky, across and down, in characters' widths. */
type Place = readonly [x: number, y: number];
/** Two stars a line joins, by their place in the list. */
type Link = readonly [from: number, to: number];
interface Figure {
    places: readonly Place[];
    links: readonly Link[];
}

/** A constellation in characters: its lines, dotted, a character for each column and row; and its stars, each as far
 * across and down as it is, in columns and rows, twinkling over `twinkle` seconds. */
export interface Constellation {
    columns: number;
    rows: number;
    lines: string;
    stars: { glyph: string; column: number; row: number; twinkle: number }[];
}

/** The room a constellation has, in characters. */
export interface Room {
    columns: number;
    rows: number;
}

/** How long a star's twinkle is, in seconds. */
export const TWINKLE = [0.9, 2.6] as const;

/** How many times as high as wide a character is, as the sky is written (.descent-sky in src/styles/descent.css). */
export const CELL_RATIO = 1.75;

/** An invented one: how many stars; how far each is from the one before it, in characters' widths; how far its way
 * turns there at most, either way, in radians; how near two stars may be; how often the way starts again from an
 * earlier star, a branch; how often the last joins an earlier one, a loop; how many times a star is drawn again when
 * it falls badly, before the constellation goes without. */
const INVENTED = { stars: [4, 8], step: [4, 8.5], turn: 1.25, apart: 3.2, branch: 0.2, loop: 0.4, tries: 12 } as const;

/** How often a constellation is a real one, and how far it leans from upright, either way, in radians. */
export const REAL_CHANCE = 0.1;
const LEAN = 0.6;

/** The real ones: each star's right ascension, in hours, and declination, in degrees (J2000, to the hundredth), the
 * pairs of stars joined, by their place in the list, and which half of the world sees it well. The south sees them
 * facing north, on their heads; but one round its own pole, `upright` even there. */
export const REAL: readonly {
    name: string;
    half: 'north' | 'south' | 'both';
    upright?: true;
    stars: Place[];
    joined: string;
}[] = [
    {
        name: 'the Big Dipper',
        half: 'north',
        stars: [
            [11.06, 61.75],
            [11.03, 56.38],
            [11.9, 53.69],
            [12.26, 57.03],
            [12.9, 55.96],
            [13.4, 54.93],
            [13.79, 49.31]
        ],
        joined: '01 12 23 30 34 45 56'
    },
    {
        name: 'Cassiopeia',
        half: 'north',
        stars: [
            [0.15, 59.15],
            [0.68, 56.54],
            [0.95, 60.72],
            [1.43, 60.24],
            [1.91, 63.67]
        ],
        joined: '01 12 23 34'
    },
    {
        name: 'Orion',
        half: 'both',
        stars: [
            [5.92, 7.41],
            [5.42, 6.35],
            [5.53, -0.3],
            [5.6, -1.2],
            [5.68, -1.94],
            [5.8, -9.67],
            [5.24, -8.2]
        ],
        joined: '01 12 23 34 40 45 56 62'
    },
    {
        name: 'the Southern Cross',
        half: 'south',
        upright: true,
        stars: [
            [12.44, -63.1],
            [12.52, -57.11],
            [12.8, -59.69],
            [12.25, -58.75]
        ],
        joined: '01 23'
    },
    {
        name: 'the Scorpion',
        half: 'south',
        stars: [
            [16.09, -19.81],
            [16.01, -22.62],
            [15.98, -26.11],
            [16.49, -26.43],
            [16.84, -34.29],
            [16.91, -42.36],
            [17.62, -43],
            [17.79, -40.13],
            [17.56, -37.1]
        ],
        joined: '01 12 13 34 45 56 67 78'
    }
];

const RADIANS = Math.PI / 180;

/** Stars as the eye sees them round their middle, north up and east to the left, flat as a picture (the gnomonic
 * projection), in any unit. */
function seen(stars: readonly Place[]): Place[] {
    const middle = (axis: 0 | 1) => stars.reduce((sum, star) => sum + star[axis], 0) / stars.length;
    const [hours, high] = [middle(0), middle(1) * RADIANS];
    return stars.map(([ascension, declination]) => {
        const east = (ascension - hours) * 15 * RADIANS;
        const up = declination * RADIANS;
        const depth = Math.sin(high) * Math.sin(up) + Math.cos(high) * Math.cos(up) * Math.cos(east);
        return [
            (-Math.cos(up) * Math.sin(east)) / depth,
            (Math.sin(high) * Math.cos(up) * Math.cos(east) - Math.cos(high) * Math.sin(up)) / depth
        ];
    });
}

/** Places turned round (0, 0) by an angle, in radians. */
const turned = (places: readonly Place[], angle: number): Place[] =>
    places.map(([x, y]) => [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle)]);

/** How far places reach: their left and top, their width and height. */
function boxOf(places: readonly Place[]): { left: number; top: number; wide: number; high: number } {
    const [xs, ys] = [places.map(([x]) => x), places.map(([, y]) => y)];
    const [left, top] = [Math.min(...xs), Math.min(...ys)];
    return { left, top, wide: Math.max(...xs) - left, high: Math.max(...ys) - top };
}

/** A real constellation, as large as the room allows, the way up this half of the world sees it, give or take. */
function real(random: Random, room: Room, southern: boolean): Figure {
    const half = southern ? 'south' : 'north';
    const known = REAL.filter((each) => each.half === 'both' || each.half === half);
    const { stars, joined, upright } = drawOne(random, known)!;
    const places = turned(seen(stars), (southern && !upright ? Math.PI : 0) + between(random, -LEAN, LEAN));
    const { wide, high } = boxOf(places);
    const size = Math.min((room.columns - 1) / wide, ((room.rows - 1) * CELL_RATIO) / high);
    return {
        places: places.map(([x, y]) => [x * size, y * size]),
        links: joined.split(' ').map((pair) => [Number(pair[0]), Number(pair[1])])
    };
}

/** Whether the lines from a to b and from c to d cross; two from one star do not. */
function cross(a: Place, b: Place, c: Place, d: Place): boolean {
    const side = (from: Place, to: Place, at: Place) =>
        Math.sign((to[0] - from[0]) * (at[1] - from[1]) - (to[1] - from[1]) * (at[0] - from[0]));
    return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

/** An invented constellation: each star set some way on from the last, or from an earlier one, clear of the others, no
 * line crossing another, within the room; now and then closed into a loop. */
export function invented(random: Random, room: Room): Figure {
    const { stars, step, turn, apart, branch, loop, tries } = INVENTED;
    const places: [Place, ...Place[]] = [[0, 0]];
    const links: Link[] = [];
    const clear = (from: number, to: Place) =>
        links.every(([a, b]) => !cross(places[a]!, places[b]!, places[from]!, to));
    const fits = (place: Place) => {
        const { wide, high } = boxOf([...places, place]);
        return wide <= room.columns - 1 && high <= (room.rows - 1) * CELL_RATIO;
    };
    let heading = random() * 2 * Math.PI;
    for (let more = drawCount(random, stars) - 1; more > 0; more--)
        for (let left = tries; left > 0; left--) {
            const from = random() < branch ? drawUpTo(random, places.length - 1) : places.length - 1;
            const way = heading + between(random, -turn, turn);
            const far = within(random, step);
            const [x, y] = places[from]!;
            const place: Place = [x + Math.cos(way) * far, y + Math.sin(way) * far];
            const isApart = places.every(([u, v]) => Math.hypot(place[0] - u, place[1] - v) >= apart);
            if (!isApart || !fits(place) || !clear(from, place)) {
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
        const [x, y] = places[last]!;
        const joined = new Set(links.flatMap(([a, b]) => (a === last ? [b] : b === last ? [a] : [])));
        const near = places.findIndex(
            ([u, v], at) => at !== last && !joined.has(at) && Math.hypot(u - x, v - y) <= step[1] && clear(last, [u, v])
        );
        if (near >= 0) links.push([last, near]);
    }
    return { places, links };
}

/** How far apart a line's dots are, in characters' widths, and how far off a star the first and the last keep. */
const DOTS = { every: 1.05, clear: 1.1 } as const;

/** A figure in characters: its lines' dots each as high in its character as the line passes, and its stars. */
function written(random: Random, { places, links }: Figure): Constellation {
    const { left, top, wide, high } = boxOf(places);
    const columns = Math.round(wide) + 1;
    const rows = Math.round(high / CELL_RATIO) + 1;
    // A place in characters: a star in the middle of its own, a dot in the third of it the line crosses
    const cellOf = ([x, y]: Place) => ({ column: Math.round(x - left), down: (y - top) / CELL_RATIO + 0.5 });
    const grid = Array.from({ length: rows }, () => Array.from({ length: columns }, () => ' '));
    for (const [from, to] of links) {
        const [[x, y], [u, v]] = [places[from]!, places[to]!];
        const long = Math.hypot(u - x, v - y);
        const dots = Math.floor((long - 2 * DOTS.clear) / DOTS.every);
        for (let dot = 0; dot <= dots; dot++) {
            // From the middle out, so the line keeps as clear of one star as of the other
            const along = 0.5 + ((dot - dots / 2) * DOTS.every) / long;
            const { column, down } = cellOf([x + (u - x) * along, y + (v - y) * along]);
            const row = Math.min(Math.floor(down), rows - 1);
            grid[row]![column] = GLYPHS.starline[Math.min(Math.floor((down - row) * 3), 2)]!;
        }
    }
    // A star where it is, not in the nearest character: Orion's belt would be two stars, not three
    const stars = places.map((place) => {
        const { column, down } = cellOf(place);
        // No dot under it
        grid[Math.min(Math.floor(down), rows - 1)]![column] = ' ';
        const [across, low] = [place[0] - left, (place[1] - top) / CELL_RATIO];
        return { glyph: glyph(random, GLYPHS.starhead), column: across, row: low, twinkle: within(random, TWINKLE) };
    });
    return { columns, rows, lines: grid.map((row) => row.join('')).join('\n'), stars };
}

/** `count` constellations, each within the room: invented, or now and then a real one, one a night at most. */
export function constellations(random: Random, count: number, room: Room, southern: boolean): Constellation[] {
    let isKnown = false;
    return Array.from({ length: count }, () => {
        const isReal = random() < REAL_CHANCE && !isKnown;
        isKnown ||= isReal;
        return written(random, isReal ? real(random, room, southern) : invented(random, room));
    });
}
