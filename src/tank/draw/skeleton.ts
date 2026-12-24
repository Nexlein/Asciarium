// The owner's fish in pixel art (docs/adr/0069-the-owner-s-fish-in-several-styles.md): the pixel twin of the skeleton
// its characters make (king.ts), over the same cells, so it swims, turns and is laid out as they are. Drawn from rules
// and ranges (docs/adr/0030-the-decor-is-generated-from-rules.md): visits seldom show the same bones. Pure: no page.
import type { ColouredPart } from '../../../shared/fish.ts';
import { clear, pathsOf } from '../pixel-art/rows.ts';
import type { Rows } from '../pixel-art/rows.ts';
import { drawCount, drawOne, within } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';
import type { Foot } from './crown.ts';

/** What a shape is painted with: the colour of one of the fish's parts, plain, lighter or darker, or thin, the light
 * its eye throws in its socket (.motif-light, .motif-dark and .motif-glow in src/styles/tank/creatures.css); `jaw`, a
 * piece of its lower jaw, which drops as it eats. */
export interface Paint {
    part: ColouredPart;
    tone?: 'light' | 'dark' | 'glow';
    jaw?: boolean;
}

/** A character's part of a drawing, `wide` by `high` of its own units: flat shapes, each an SVG path, in the order they
 * are painted. The page (glyph-element.ts) and the picture (src/tank/card/king-picture.ts) draw any; `style` names the
 * page's class for what sets it apart (.bone-pixels in src/styles/tank/king.css). */
export interface Drawing {
    style: 'pixels';
    wide: number;
    high: number;
    shapes: readonly (Paint & { d: string })[];
}

/** What each letter of the skeleton's rows is painted with. */
export const LETTERS: Readonly<Record<string, Paint>> = {
    b: { part: 'body' },
    l: { part: 'body', tone: 'light' },
    d: { part: 'body', tone: 'dark' },
    j: { part: 'body', jaw: true },
    k: { part: 'body', tone: 'dark', jaw: true },
    t: { part: 'tail' },
    u: { part: 'tail', tone: 'light' },
    v: { part: 'tail', tone: 'dark' },
    e: { part: 'eye' },
    f: { part: 'eye', tone: 'light' },
    g: { part: 'eye', tone: 'glow' }
};
/** The letter of the light in the eye's socket. */
const SOCKET = 'g';

/** These rows as a drawing: a shape for each letter, a square per pixel. */
export const drawingOf = (rows: Rows): Drawing => ({
    style: 'pixels',
    wide: rows[0]!.length,
    high: rows.length,
    shapes: Array.from(pathsOf(rows), ([letter, d]) => ({ d, ...LETTERS[letter]! }))
});

/** How many pixels wide a character's cell is, and a pixel's side, in em of the line: the mono font's characters are
 * 0.6 em wide. How many pixels high the drawing is, a clear row at its top and its foot, and the row of its spine, its
 * middle. */
export const CELL = 6;
const SIDE = 0.1;
export const HIGH = 19;
const SPINE = (HIGH - 1) / 2;

/** Its tail, over two characters: how high each lobe rises from the spine, along an edge straighter as `edge` is nearer
 * 1, how deep the fork goes in, how far apart its rays are and how far they slant. */
const TAIL = { wide: 2 * CELL, lobe: [5, 7], edge: [0.65, 1], fork: [4, 8], rays: [3, 4], slant: [0.4, 0.8] } as const;
/** Its ribs: as long as this at most, over the spine and under it, and how far back their tips sweep: along a curve,
 * straighter as it is nearer 1. */
const RIBS = { long: 8, back: [3.2, 5], curve: [1.3, 2.2] } as const;
/** Its skull, over the last three characters: how high it is over the spine, where it is the highest from its back, how
 * round its back is and how blunt its snout, how much of it stays plain under its lit edge (a share, from its middle),
 * and how many rows its shade takes at the bottom. */
const SKULL = {
    wide: 3 * CELL,
    over: [6, 8],
    crest: [6, 9],
    back: [2, 2.6],
    snout: [1.5, 2.4],
    plain: [0.55, 0.7],
    shade: [1, 3]
} as const;
/** The line of its gill, this far from its back, as high over the spine as under it, bent less as `bend` is more. */
const GILL = { from: [2, 3], high: [2, 3], bend: [4, 9] } as const;
/** Its mouth: how far under the spine it opens, from the snout in, how wide, its teeth how far apart, how many rows its
 * jaw takes under it, and how far behind the snout its chin is. */
const MOUTH = { under: [2, 3], long: [6, 8], open: [1, 2], teeth: [2, 3], jaw: [2, 3], chin: [1, 3] } as const;
/** The middle of its eye, from the back of the skull and over the spine, `under` the top of the skull at least; how
 * likely it is narrowed to a slit, upright or lying, and how likely an open one is to have its corners cut, or a dark
 * heart. */
const EYE = { from: [9, 10], over: [2, 3], under: 4, slit: 0.35, cut: 0.5, dark: 0.4 } as const;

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
    const curve = within(random, TAIL.edge);
    const fork = drawCount(random, TAIL.fork);
    const rays = drawCount(random, TAIL.rays);
    const slant = within(random, TAIL.slant);
    for (let x = 0; x < TAIL.wide; x++) {
        const edge = Math.round(lobe * (1 - x / (TAIL.wide - 1)) ** curve);
        const inner = Math.max(0, Math.ceil(edge * (1 - (x + 1) / fork)));
        for (let away = inner; away <= edge; away++) {
            const ray = away > 0 && x > 1 && (away + Math.round(x * slant)) % rays === 0;
            pair(grid, x, away, away === edge && away > 0 ? 'u' : ray ? 'v' : 't');
        }
    }
}

/** The spine, from the tail to the skull, and a pair of ribs per character, as long as `sizes` say, each on a vertebra
 * and swept back. */
function drawRibs(grid: Grid, sizes: readonly number[], random: Random): void {
    const back = within(random, RIBS.back);
    const curve = within(random, RIBS.curve);
    for (let x = TAIL.wide - 1; x < TAIL.wide + sizes.length * CELL; x++) dot(grid, x, SPINE, 'b');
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

/** The bone of the skull, `under` rows under the spine, lit from above. Gives where its top is: the column of its
 * crest, and how high it rises over the spine. */
function drawBone(grid: Grid, from: number, under: number, random: Random): { crest: number; over: number } {
    const { wide } = SKULL;
    const over = drawCount(random, SKULL.over);
    const crest = drawCount(random, SKULL.crest);
    const back = within(random, SKULL.back);
    const snout = within(random, SKULL.snout);
    const plain = within(random, SKULL.plain);
    const shade = drawCount(random, SKULL.shade);
    for (let x = 0; x < wide; x++)
        for (let y = -over; y <= under; y++) {
            const round = x < crest ? back : snout;
            const across = Math.abs(x - crest) / (x < crest ? crest + 0.5 : wide - crest - 0.5);
            const out = across ** round + (Math.abs(y) / ((y < 0 ? over : under) + 0.5)) ** round;
            if (out <= 1) dot(grid, from + x, SPINE + y, y < 0 && out > plain ? 'l' : y > under - shade ? 'd' : 'b');
        }
    return { crest, over };
}

/** The line of its gill, broken where the spine comes in. */
function drawGill(grid: Grid, from: number, random: Random): void {
    const x = from + drawCount(random, GILL.from);
    const bend = within(random, GILL.bend);
    for (let away = drawCount(random, GILL.high); away > 0; away--)
        pair(grid, x + Math.round(away ** 2 / bend), away, '.');
}

/** Its mouth, open `open` rows from `top` down to its jaw, its upper teeth in it, where the bone over it holds them. */
function drawMouth(grid: Grid, from: number, { top, open }: { top: number; open: number }, random: Random): void {
    const long = drawCount(random, MOUTH.long);
    const teeth = drawCount(random, MOUTH.teeth);
    const chin = drawCount(random, MOUTH.chin);
    const jaw = top + open;
    for (let deep = 1; deep <= long; deep++) {
        const x = from + SKULL.wide - deep;
        const tooth = deep > 1 && deep % teeth === 0 && grid[top - 1]![x] !== '.';
        for (let y = top; y < jaw; y++) dot(grid, x, y, tooth ? 'l' : '.');
        // The skull's own bone down there, and on to its chin where the skull is too round to reach it
        for (let y = jaw; y < HIGH; y++) if (grid[y]![x] !== '.') dot(grid, x, y, grid[y]![x] === 'd' ? 'k' : 'j');
        if (deep > chin && grid[jaw]![x] === '.') dot(grid, x, jaw, 'k');
    }
}

/** Its eye, an ember of three pixels by three, or a slit of three, with a spark on one of its pixels, in a socket it
 * lights, in the bone of a skull `over` rows over the spine. */
function drawEye(grid: Grid, from: number, over: number, random: Random): void {
    const [low, high] = EYE.over;
    const above = drawCount(random, [low, Math.min(high, over - EYE.under)]);
    const middle = { x: from + drawCount(random, EYE.from), y: SPINE - above };
    const slit = random() < EYE.slit ? drawOne(random, ['upright', 'lying'] as const) : undefined;
    const cut = !slit && random() < EYE.cut;
    const dark = !slit && random() < EYE.dark;
    const ember: { x: number; y: number }[] = [];
    for (let y = -2; y <= 2; y++)
        for (let x = -2; x <= 2; x++) {
            const away = Math.abs(x) + Math.abs(y);
            if (away < 4) dot(grid, middle.x + x, middle.y + y, SOCKET);
            const lit = Math.abs(x) <= (slit === 'upright' ? 0 : 1) && Math.abs(y) <= (slit === 'lying' ? 0 : 1);
            if (lit && !(cut && away === 2) && !(dark && away === 0)) ember.push({ x, y });
        }
    for (const { x, y } of ember) dot(grid, middle.x + x, middle.y + y, 'e');
    const spark = drawOne(random, ember);
    if (spark) dot(grid, middle.x + spark.x, middle.y + spark.y, 'f');
}

/** Its bones, facing right, and where its crown stands: a drawing `CELL` pixels wide for each character of its line,
 * from its tail to its mouth, two for the tail, one for each pair of ribs (as long as `ribs` say, each from 0 to 1),
 * three for the skull; and the crown's foot, from the left of the skull and the top of the line, in em, a pixel into
 * the bone. */
export function drawSkeleton(ribs: readonly number[], random: Random): { cells: Rows[]; foot: Foot } {
    const skull = TAIL.wide + ribs.length * CELL;
    const grid = clear(skull + SKULL.wide, HIGH);
    drawTail(grid, random);
    drawRibs(grid, ribs, random);
    const mouth = drawCount(random, MOUTH.under);
    const open = drawCount(random, MOUTH.open);
    const { crest, over } = drawBone(grid, skull, mouth + open - 1 + drawCount(random, MOUTH.jaw), random);
    drawGill(grid, skull, random);
    drawMouth(grid, skull, { top: SPINE + mouth, open }, random);
    drawEye(grid, skull, over, random);
    return {
        cells: Array.from({ length: grid[0]!.length / CELL }, (_, at) =>
            grid.map((row) => row.slice(at * CELL, (at + 1) * CELL).join(''))
        ),
        foot: { along: (crest + 0.5) * SIDE, down: 0.5 - (over - 0.5) * SIDE }
    };
}
