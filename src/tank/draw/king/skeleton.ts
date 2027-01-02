// The owner's fish in pixel art (docs/adr/0069-the-owner-s-fish-in-several-styles.md): the pixel twin of the skeleton
// its characters make (king.ts), over the same cells, so it swims, turns and is laid out as they are. Drawn from rules
// and ranges (docs/adr/0030-the-decor-is-generated-from-rules.md): visits seldom show the same bones. Pure: no page.
import type { ColouredPart } from '../../../../shared/fish.ts';
import { clear, pathsOf } from '../../pixel-art/rows.ts';
import type { Rows } from '../../pixel-art/rows.ts';
import { drawCount, drawOne, within } from '../../world/chance.ts';
import type { Random } from '../../world/chance.ts';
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
 * are painted. The page (glyph-element.ts) and the picture (src/tank/picture/king-picture.ts) draw any; `style` names
 * the page's class for what sets it apart (.bone-pixels in src/styles/tank/king.css). */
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
/** Its skull, over the last three characters: a wedge, the highest near its back, pointed at its snout. How high it is
 * over the spine and how deep under it, how far each edge runs flat before it slopes, how it slopes, straight at 1 and
 * fuller over it, how far from the spine it still is at the snout, and how many rows its shade takes at the bottom. */
const SKULL = {
    wide: 3 * CELL,
    over: [7, 8],
    under: [6, 8],
    flat: [2, 3],
    slope: [1, 1.3],
    snout: [0, 1],
    shade: [1, 2]
} as const;
/** How its back may be bowed, out, round, or in, as an arrow's: how much, and how far in front of it its gill is. */
const BACKS = [
    { way: 'out', bow: [2, 4], gill: [2, 3] },
    { way: 'in', bow: [1.8, 2.8], gill: [3, 4] }
] as const;
/** The line of its gill, bowed as its back is: how much, and how high it is over the spine, as under it. */
const GILL = { bow: [1.5, 3], high: [3, 4] } as const;
/** The middle of its eye, from the back of the skull and over the spine: any of these where the bone goes all round its
 * socket, as it does in every skull for the first of each. How likely it is narrowed to a slit, upright or lying, and
 * how likely an open one is to have its corners cut, or a dark heart. */
const EYE = { from: [8, 9, 10], over: [1, 2, 3], slit: 0.35, cut: 0.5, dark: 0.4 } as const;
/** Its mouth, a line just under the spine: how deep it is cut from the snout, how likely it has teeth and how far apart
 * they are, and how likely its corner droops, where the bone is thick enough. */
const MOUTH = { long: [4, 7], toothed: 0.7, teeth: [2, 3], droop: 0.5 } as const;
/** The column the middle of its crown stands on: this far behind its crest, a little back, and from this one on, so the
 * bone is under most of its foot. */
const CROWNED = { behind: 1, from: 3 } as const;

type Grid = string[][];
type Back = (typeof BACKS)[number];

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

/** How a line that crosses the spine is bowed, this much over this height: the column it is on, so far from it. */
const bowed =
    ({ way }: Back, bow: number, high: number) =>
    (away: number): number =>
        Math.round(bow * (way === 'out' ? (away / high) ** 2 : 1 - away / high));

/** The bone of a skull on one side of the spine: how far from it it reaches at each column, sloping from the crest on,
 * and the column it starts at, so far from the spine. */
interface Side {
    reach: readonly number[];
    crest: number;
    back: (away: number) => number;
}

/** A side of a skull this high at its crest, its back a line over that height. */
function sideOf(high: number, line: (high: number) => Side['back'], random: Random): Side {
    const back = line(high);
    const crest = back(high) + drawCount(random, SKULL.flat);
    const slope = within(random, SKULL.slope);
    const snout = drawCount(random, SKULL.snout);
    const along = (x: number) => Math.max(0, x - crest) / (SKULL.wide - 1 - crest);
    return {
        reach: Array.from({ length: SKULL.wide }, (_, x) => Math.round(high - (high - snout) * along(x) ** slope)),
        crest,
        back
    };
}

/** The bone of the skull, lit from above. */
function drawBone(grid: Grid, from: number, { top, throat }: { top: Side; throat: Side }, random: Random): void {
    const shade = drawCount(random, SKULL.shade);
    for (let x = 0; x < SKULL.wide; x++) {
        const over = top.reach[x]!;
        const under = throat.reach[x]!;
        for (let y = -over; y <= under; y++) {
            const bone = y === 0 || x >= (y < 0 ? top : throat).back(Math.abs(y));
            if (bone) dot(grid, from + x, SPINE + y, y === -over ? 'l' : y > under - shade ? 'd' : 'b');
        }
    }
}

/** The middle of an eye, from the back of the skull and over the spine. */
interface Eye {
    from: number;
    over: number;
}

/** A place for the eye in a skull whose top reaches so far. */
function eyeUnder(reach: readonly number[], random: Random): Eye {
    const [first, ...others] = EYE.from.flatMap((from) => EYE.over.map((over): Eye => ({ from, over })));
    const held = others.filter(({ from, over }) => reach[from + 1]! > over + 2 && reach[from + 2]! > over + 1);
    return drawOne(random, [first!, ...held]);
}

/** The line of its gill, in front of its back and bowed as it is, broken where the spine comes in, clear of the eye's
 * socket. */
function drawGill(grid: Grid, from: number, back: Back, eye: Eye, random: Random): void {
    const ahead = drawCount(random, back.gill);
    const high = drawCount(random, GILL.high);
    const line = bowed(back, within(random, GILL.bow), high);
    for (let away = high; away > 0; away--) pair(grid, from + Math.min(ahead + line(away), eye.from - 4), away, '.');
}

/** Its mouth, open from the snout toward the eye, its teeth in it, its jaw under it. */
function drawMouth(grid: Grid, from: number, throat: Side, eye: Eye, random: Random): void {
    const long = Math.min(drawCount(random, MOUTH.long), SKULL.wide - 3 - eye.from);
    const teeth = random() < MOUTH.toothed ? drawCount(random, MOUTH.teeth) : Infinity;
    const droop = random() < MOUTH.droop && throat.reach[SKULL.wide - long + 1]! > 2 ? 1 : 0;
    for (let deep = 1; deep <= long; deep++) {
        const x = from + SKULL.wide - deep;
        const y = SPINE + 1 + (deep === long ? droop : 0);
        const tooth = deep > 1 && deep < long && deep % teeth === 0;
        dot(grid, x, y, tooth ? 'l' : '.');
        // The skull's own bone down there, and its jaw where the skull is too thin to have any
        for (let down = y + 1; down < HIGH; down++)
            if (grid[down]![x] !== '.') dot(grid, x, down, grid[down]![x] === 'd' ? 'k' : 'j');
        if (deep > 1 && grid[y + 1]![x] === '.') dot(grid, x, y + 1, 'k');
    }
}

/** Its eye, an ember of three pixels by three, or a slit of three, with a spark on one of its pixels, in a socket it
 * lights. */
function drawEye(grid: Grid, from: number, eye: Eye, random: Random): void {
    const middle = { x: from + eye.from, y: SPINE - eye.over };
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
 * three for the skull; and the crown's foot, from the left of the skull and the top of the line, in em, a pixel
 * and a half into the top of the bone, which falls away under its front and its back. */
export function drawSkeleton(ribs: readonly number[], random: Random): { cells: Rows[]; foot: Foot } {
    const skull = TAIL.wide + ribs.length * CELL;
    const grid = clear(skull + SKULL.wide, HIGH);
    drawTail(grid, random);
    drawRibs(grid, ribs, random);
    const back = drawOne<Back>(random, BACKS);
    const bow = within(random, back.bow);
    const line = (high: number) => bowed(back, bow, high);
    const top = sideOf(drawCount(random, SKULL.over), line, random);
    const throat = sideOf(drawCount(random, SKULL.under), line, random);
    const eye = eyeUnder(top.reach, random);
    drawBone(grid, skull, { top, throat }, random);
    drawGill(grid, skull, back, eye, random);
    drawMouth(grid, skull, throat, eye, random);
    drawEye(grid, skull, eye, random);
    const crowned = Math.max(CROWNED.from, top.crest - CROWNED.behind);
    return {
        cells: Array.from({ length: grid[0]!.length / CELL }, (_, at) =>
            grid.map((row) => row.slice(at * CELL, (at + 1) * CELL).join(''))
        ),
        foot: { along: (crowned + 0.5) * SIDE, down: 0.5 - (top.reach[top.crest]! - 1) * SIDE }
    };
}
