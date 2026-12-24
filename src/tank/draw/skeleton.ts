// The owner's fish in pixel art (docs/adr/0069-the-owner-s-fish-in-several-styles.md): the pixel twin of the skeleton
// its characters make (king.ts), over the same cells, so it swims, turns and is laid out as they are. Drawn from rules
// and ranges (docs/adr/0030-the-decor-is-generated-from-rules.md): no two visits show the same bones. Pure: no page.
import type { ColouredPart } from '../../../shared/fish.ts';
import { clear } from '../pixel-art/rows.ts';
import type { Rows } from '../pixel-art/rows.ts';
import { drawCount, drawOne, within } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';
import type { Foot } from './crown.ts';

/** What a letter of the drawing is painted with: the colour of one of the fish's parts, plain, lighter or darker, or
 * thin, the light the eye throws in its socket (.bone-light, .bone-dark and .bone-glow in src/styles/tank/king.css). */
export const BONES: Readonly<Record<string, { part: ColouredPart; tone?: 'light' | 'dark' | 'glow' }>> = {
    b: { part: 'body' },
    l: { part: 'body', tone: 'light' },
    d: { part: 'body', tone: 'dark' },
    t: { part: 'tail' },
    u: { part: 'tail', tone: 'light' },
    v: { part: 'tail', tone: 'dark' },
    e: { part: 'eye' },
    f: { part: 'eye', tone: 'light' },
    g: { part: 'eye', tone: 'glow' }
};

/** How many pixels wide a character's cell is, and a pixel's side, in em of the line: the mono font's characters are
 * 0.6 em wide. How many pixels high the drawing is, and the row of its spine, its middle. */
export const CELL = 6;
const SIDE = 0.1;
export const HIGH = 21;
const SPINE = 10;

/** Its tail, over two characters: how high each lobe rises from the spine, how deep the fork goes in, and how far apart
 * its rays are. */
const TAIL = { wide: 2 * CELL, lobe: [5, 7], fork: [4, 8], rays: [3, 4] } as const;
/** Its ribs: as long as this at most, over the spine and under it, and how far back their tips sweep: along a curve,
 * straighter as it is nearer 1. */
const RIBS = { long: 8, back: [3.2, 5], curve: [1.3, 2.2] } as const;
/** Its skull, over the last three characters: how high it is over the spine and under it, where it is the highest from
 * its back, how round its back is and how blunt its snout; its mouth, from the snout in, open this wide, its teeth this
 * far apart. */
const SKULL = {
    wide: 3 * CELL,
    over: [6, 8],
    under: [5, 6],
    crest: [6, 9],
    back: [2, 2.6],
    snout: [1.5, 2.4],
    mouth: [5, 8],
    open: [1, 2],
    teeth: [2, 3]
} as const;
/** Its eye, this far from the back of the skull and over the spine, in a socket it lights: a square ember, a slit, a
 * ring of sparks, or one with a dark heart. */
const EYE = { from: 9, over: 2 } as const;
const EYES: readonly [Rows, ...Rows[]] = [
    ['eef', 'eee', 'eee'],
    ['gfg', 'geg', 'geg'],
    ['gfg', 'ege', 'geg'],
    ['eef', 'ege', 'eee']
];

type Grid = string[][];

/** Paints a pixel, if it is in the drawing. */
function dot(grid: Grid, x: number, y: number, letter: string): void {
    const row = grid[y];
    if (row?.[x] !== undefined) row[x] = letter;
}

/** Paints a pixel over the spine, and its mirror under it. */
function pair(grid: Grid, x: number, away: number, letter: string): void {
    dot(grid, x, SPINE - away, letter);
    dot(grid, x, SPINE + away, letter);
}

/** A forked tail, its edge lit, rays across it. */
function drawTail(grid: Grid, random: Random): void {
    const lobe = drawCount(random, TAIL.lobe);
    const fork = drawCount(random, TAIL.fork);
    const rays = drawCount(random, TAIL.rays);
    for (let x = 0; x < TAIL.wide; x++) {
        const edge = Math.round(lobe * (1 - x / (TAIL.wide - 1)) ** 0.8);
        const inner = Math.max(0, Math.ceil(edge * (1 - (x + 1) / fork)));
        for (let away = inner; away <= edge; away++) {
            const ray = away > 0 && x > 1 && (away + Math.round(x * 0.6)) % rays === 0;
            pair(grid, x, away, away === edge && away > 0 ? 'u' : ray ? 'v' : 't');
        }
    }
}

/** The spine, from the tail to the skull, and a pair of ribs per character, as long as `sizes` say, each on a vertebra
 * and swept back. */
function drawRibs(grid: Grid, sizes: readonly number[], random: Random): void {
    const back = within(random, RIBS.back);
    const curve = within(random, RIBS.curve);
    for (let x = TAIL.wide - 1; x < TAIL.wide + sizes.length * CELL + 2; x++) dot(grid, x, SPINE, 'b');
    sizes.forEach((size, at) => {
        const foot = TAIL.wide + (at + 1) * CELL - 1;
        const long = Math.round(size * RIBS.long);
        for (let away = 1; away <= long; away++) {
            const x = foot - Math.round(back * (away / RIBS.long) ** (1 / curve));
            dot(grid, x, SPINE - away, away === long ? 'l' : 'b');
            dot(grid, x, SPINE + away, away === long ? 'd' : 'b');
        }
        pair(grid, foot, 1, 'b');
        dot(grid, foot, SPINE, 'l');
    });
}

/** The skull, lit from above, its gill, its mouth with its teeth, and its eye in its socket. Gives where its top is:
 * the column of its crest, and how high it rises over the spine. */
function drawSkull(grid: Grid, from: number, random: Random): { crest: number; over: number } {
    const { wide } = SKULL;
    const over = drawCount(random, SKULL.over);
    const under = drawCount(random, SKULL.under);
    const crest = drawCount(random, SKULL.crest);
    const back = within(random, SKULL.back);
    const snout = within(random, SKULL.snout);
    for (let x = 0; x < wide; x++)
        for (let y = -over; y <= under; y++) {
            const round = x < crest ? back : snout;
            const across = Math.abs(x - crest) / (x < crest ? crest + 0.5 : wide - crest - 0.5);
            const out = across ** round + (Math.abs(y) / ((y < 0 ? over : under) + 0.5)) ** round;
            if (out <= 1) dot(grid, from + x, SPINE + y, y < 0 && out > 0.62 ? 'l' : y > 3 ? 'd' : 'b');
        }
    for (let up = -3; up <= 3; up++) if (up) dot(grid, from + 2 + Math.round(up ** 2 / 6), SPINE + up, '.');
    const mouth = drawCount(random, SKULL.mouth);
    const open = drawCount(random, SKULL.open);
    const teeth = drawCount(random, SKULL.teeth);
    for (let x = 1; x <= mouth; x++)
        for (let y = 0; y < open; y++) dot(grid, from + wide - x, SPINE + 2 + y, x > 1 && x % teeth === 0 ? 'l' : '.');
    const eye = drawOne(random, EYES);
    for (let y = -2; y <= 2; y++)
        for (let x = -2; x <= 2; x++)
            if (Math.abs(x) + Math.abs(y) < 4)
                dot(grid, from + EYE.from + x, SPINE - EYE.over + y, eye[y + 1]?.[x + 1] ?? 'g');
    return { crest, over };
}

/** Its bones, facing right, and where its crown stands: a drawing `CELL` pixels wide for each character of its line,
 * from its tail to its mouth, two for the tail, one for each pair of ribs (as long as `ribs` say, each from 0 to 1),
 * three for the skull; and the crown's foot, from the left of the skull and the top of the line, in em, a pixel into
 * the bone. */
export function drawSkeleton(ribs: readonly number[], random: Random): { cells: Rows[]; foot: Foot } {
    const cells = 2 + ribs.length + 3;
    const grid = clear(cells * CELL, HIGH);
    drawTail(grid, random);
    drawRibs(grid, ribs, random);
    const { crest, over } = drawSkull(grid, (2 + ribs.length) * CELL, random);
    return {
        cells: Array.from({ length: cells }, (_, at) =>
            grid.map((row) => row.slice(at * CELL, (at + 1) * CELL).join(''))
        ),
        foot: { along: crest * SIDE, down: 0.5 - (over - 0.5) * SIDE }
    };
}
