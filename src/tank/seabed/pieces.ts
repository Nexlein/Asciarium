// The seabed's still pieces (docs/adr/0028-the-seabed-is-drawn-at-random.md): each a recognisable shape whose size,
// details and characters are drawn, so no two floors are alike. `size` runs from 0, the smallest, to 1, the largest
// (src/tank/seabed/budget.ts bounds it per screen); a cell marked `tint` takes the piece's hue when it is laid out
// (compose.ts). Each is built from rules, its characters drawn from their families (glyphs.ts), never picked from a
// list of finished shapes; the ranges and looks it is drawn within are named below (SHAPES, LOOKS). Pure: no page.
import { drawCount, drawNear, drawUpTo, drawOne, within } from '../world/chance.ts';
import type { Random, Range } from '../world/chance.ts';
import { GLYPHS, glyph, glyphs } from '../world/glyphs.ts';
import { art, blank, edge, narrowed, trimmed } from './grid.ts';
import type { Sprite } from './grid.ts';
import { clamp } from '../world/geometry.ts';

/** The ranges each piece is drawn within, in columns or rows unless said: a count is a whole number, each as likely,
 * the ends included; a share or an angle any number between. A size's own part (`size`) adds to them where said. A
 * range marked "by size" is not drawn: the piece's size picks the number in it (`scaled`), 0 its least, 1 its most. */
const SHAPES = {
    /** A rock: its width and its height, by size, how much flatter or taller than that it is; how far it leans (a
     * share of its width), and its bump: where (a share across), how high (a share of its height, either way) and how
     * wide (a share of its width). Its cave's mouth: how wide, and where under it (a share of the room left). */
    rock: {
        cols: [12, 34],
        rows: [2.6, 6.6],
        tall: [0.75, 1.3],
        lean: [-0.25, 0.25],
        bumpAt: [0.25, 0.75],
        bumpHeight: [-0.18, 0.18],
        bumpWidth: [0.1, 0.18]
    },
    cave: { width: [4, 6], at: [0.25, 0.75] },
    /** A coral bush: each branch's stem over its fork; how many times it forks, its fewest, or its most past
     * `BRANCHY` of its size. */
    bush: { rise: [0, 1], forks: [2, 3] },
    /** A sea fan: its rows, by size; how wide its rays spread (columns a row), its lattice's share of the room between
     * them, its rays. */
    fan: { rows: [3, 5], spread: [0.7, 1.15], lattice: [0.1, 0.4], rays: [3, 7] },
    /** Sponge tubes: how many pipes, by size; each pipe's width inside, and the tallest one's height, `size` × 2 rows
     * more, the others a share of theirs. */
    tubes: { pipes: [2, 4], inside: [0, 1], height: [2, 3.5], shorter: [0.5, 0.85] },
    /** Sea flowers: how many more than one, the range's ends growing by `grows` × `size` (0 to 1); their tallest stem,
     * by size. */
    flowers: { count: [0, 1], grows: [1, 3], tall: [2, 4] },
    /** Seagrass: its blades and its rows, by size; how much shorter each blade is than the tuft. */
    grass: { blades: [3, 6], rows: [2, 3], shorter: [0, 1] },
    /** A shell's rim, how wide inside; pebbles, how many. */
    trinket: { rim: [0, 1], grains: [1, 2] },
    /** An anemone: its tentacles, their spread (degrees from upright), each one's stem (rows), and how far one strays
     * from its place in the fan, a share of the way to the next. */
    anemone: { tentacles: [5, 9], spread: [44, 66], length: [2, 3], stray: [-0.25, 0.25] }
} as const satisfies Record<string, Record<string, Range>>;

/** How often a piece takes a look, from 0 to 1: a coral bush's branch ends early in a polyp; sponge tubes are thick;
 * sea flowers are letters, a stem forks; a blade of grass bends at its tip; a shell is a rim, not a character. */
const LOOKS = { early: 0.15, thick: 0.3, letter: 0.2, fork: 0.3, bent: 0.4, rim: 0.3 } as const;

/** How far a coral bush reaches either side of its trunk, at most, in columns. */
const BUSH_REACH = 7;
/** The size past which a coral bush forks its most times (`forks` in SHAPES). */
const BRANCHY = 0.55;
/** How far apart a tuft of seagrass's blades stand at its foot, in columns. */
const BLADES_APART = 0.8;

/** The number a range marked "by size" gives a piece of this size: its least at 0, its most at 1. Its span
 * is rounded to a billionth, so a range written in decimals spans what it says: 6.6 - 2.6 gives 4, not
 * 3.9999999999999996. */
export function scaled([least, most]: Range, size: number): number {
    return least + size * (Math.round((most - least) * 1e9) / 1e9);
}

/** A number near what a range gives a thing of this size: up to `STRAY` of it off. */
export const bySize = (random: Random, range: Range, size: number) => scaled(range, size) * within(random, STRAY);
const STRAY = [0.88, 1.12] as const;

/** A rock in the house style: a dome with `_.-'` shoulders and a `:` body lit from above and the left, leaning a
 * little, a bump on it; a cave at its foot if asked. `profile` gives its height in rows at each column, for the solid
 * mass drawn under its characters. */
export interface Rock {
    sprite: Sprite;
    profile: number[];
    /** How much flatter or taller than its size has it. */
    tall: number;
    /** The cave's mouth, in columns from the rock's left, when it has one. */
    cave?: { col: number; width: number };
}

export function rock(random: Random, size: number, cave: boolean, tall = within(random, SHAPES.rock.tall)): Rock {
    const { lean: leaning, bumpAt, bumpHeight, bumpWidth } = SHAPES.rock;
    const cols = Math.round(scaled(SHAPES.rock.cols, size));
    const rows = scaled(SHAPES.rock.rows, size) * tall;
    const lean = within(random, leaning);
    const bump = {
        at: within(random, bumpAt),
        height: within(random, bumpHeight),
        width: within(random, bumpWidth)
    };
    const heights = Array.from({ length: cols }, (_, col) => {
        const across = (col + 0.5) / cols;
        const leaned = clamp(across + lean * across * (1 - across) * 2);
        const bumped = 1 + bump.height * Math.exp(-((across - bump.at) ** 2) / (2 * bump.width ** 2));
        return rows * Math.pow(Math.sin(Math.PI * leaned), 0.7) * bumped;
    });
    const top = Math.ceil(Math.max(...heights)) + 1;
    const sprite = blank(top, cols);
    heights.forEach((height, col) => {
        // Quarter rows, so a flat top keeps one character
        const quarter = Math.round(height * 4) / 4;
        const row = Math.floor(quarter);
        const left = heights[col - 1] ?? 0;
        const right = heights[col + 1] ?? 0;
        const flat = Math.abs(right - left) < 0.35 && quarter - row > 0.2;
        const ch = height - left > 1.1 ? '/' : height - right > 1.1 ? '\\' : flat ? '-' : edge(quarter - row);
        sprite[top - 1 - row]![col] = { ch, cls: 'rock' };
        for (let below = 0; below < row; below++) {
            // Lit from above and the left: four tones
            const across = ((col + 0.5) / cols) * 2 - 1;
            const up = (below + 0.5) / Math.max(1, rows);
            const light = -0.5 * across + 0.8 * up;
            const tone = light > 0.65 ? 3 : light > 0.4 ? 2 : light > 0.15 ? 1 : 0;
            sprite[top - 1 - below]![col] = { ch: ':', cls: `rock-fill rock-t${tone}` };
        }
    });
    const mouth = cave && rows > 4.2 && cols > 18 ? carve(sprite, random) : undefined;
    return { sprite: trimmed(sprite), profile: heights, tall, cave: mouth };
}

/** A cave at a rock's foot: an arch over a dark mouth two rows high. */
function carve(sprite: Sprite, random: Random): Rock['cave'] {
    const cols = sprite[0]!.length;
    const { width: wide, at } = SHAPES.cave;
    const width = drawCount(random, wide);
    const col = drawNear(random, [(cols - width) * at[0], (cols - width) * at[1]]);
    const foot = sprite.length - 1;
    for (let j = 0; j < width; j++)
        sprite[foot - 2]![col + j] = { ch: j === 0 || j === width - 1 ? '.' : '-', cls: 'rock' };
    for (const row of [foot - 1, foot]) {
        sprite[row]![col] = { ch: row === foot - 1 ? '(' : '|', cls: 'rock' };
        sprite[row]![col + width - 1] = { ch: row === foot - 1 ? ')' : '|', cls: 'rock' };
        for (let j = 1; j < width - 1; j++) sprite[row]![col + j] = { ch: ' ', cls: 'cave' };
    }
    return { col: col + 1, width: width - 2 };
}

/** A branching coral: a trunk that forks, and forks again, each branch rising its own height to a polyp. Each fork
 * spreads wider than all those above it together, so two branches never meet. */
export function bush(random: Random, size: number): Sprite {
    // From the top fork down: one column, then each one wider than those above it together, a column more now and
    // then if the whole still fits
    const spansOf = (extra: () => number) => {
        const spans = [1];
        while (spans.length < SHAPES.bush.forks[size > BRANCHY ? 1 : 0])
            spans.unshift(spans.reduce((sum, span) => sum + span, 1) + extra());
        return spans;
    };
    const drawn = spansOf(() => (random() < 0.5 ? 1 : 0));
    const spans = drawn.reduce((sum, span) => sum + span, 0) <= BUSH_REACH ? drawn : spansOf(() => 0);
    const tip = glyph(random, random() < 0.5 ? GLYPHS.head : GLYPHS.star);
    const reach = spans.reduce((sum, span) => sum + span, 0);
    const cols = 2 * reach + 1;
    // Room for its trunk, each fork and the most a stem over it rises, and its polyps
    const rows = 2 + spans.length * (1 + SHAPES.bush.rise[1]);
    const sprite = blank(rows, cols);
    const put = (row: number, col: number, ch: string, cls: string) => {
        if (row >= 0 && row < rows) sprite[rows - 1 - row]![col] = { ch, cls };
    };
    // Bottom up: a stretch of stem, then a fork, or a polyp at the end
    const grow = (col: number, row: number, level: number): void => {
        const rise = level === 0 ? 1 : drawCount(random, SHAPES.bush.rise);
        for (let up = 0; up < rise; up++) put(row + up, col, '│', 'stem tint');
        const at = row + rise;
        const span = spans[level];
        if (span === undefined || (level > 0 && random() < LOOKS.early)) return put(at, col, tip, 'polyp tint');
        put(at, col, '┬', 'stem tint');
        for (let j = 1; j < span; j++) {
            put(at, col - j, '─', 'stem tint');
            put(at, col + j, '─', 'stem tint');
        }
        put(at, col - span, '╰', 'stem tint');
        put(at, col + span, '╯', 'stem tint');
        grow(col - span, at + 1, level + 1);
        grow(col + span, at + 1, level + 1);
    };
    grow(reach, 0, 0);
    return trimmed(sprite);
}

/** A sea fan: rays spread from its foot, three to seven, a light lattice between them. */
export function fan(random: Random, size: number): Sprite {
    const rows = Math.round(scaled(SHAPES.fan.rows, size));
    const spread = within(random, SHAPES.fan.spread);
    const lattice = { share: within(random, SHAPES.fan.lattice), ch: glyph(random, GLYPHS.lattice) };
    const rays = drawCount(random, SHAPES.fan.rays);
    const cols = Math.ceil(2 * rows * spread) + 3;
    const mid = Math.floor(cols / 2);
    const sprite = blank(rows, cols);
    for (let up = 1; up <= rows; up++) {
        const row = rows - up;
        const half = Math.round(up * spread);
        if (up > 1)
            for (let col = mid - half + 1; col < mid + half; col++)
                if (random() < lattice.share) sprite[row]![col] = { ch: lattice.ch, cls: 'fan-lattice tint' };
        for (let i = 0; i < rays; i++) {
            const ray = (2 * i) / (rays - 1) - 1;
            sprite[row]![mid + Math.round(ray * up * spread)] = {
                ch: ray < -0.2 ? '╲' : ray > 0.2 ? '╱' : '│',
                cls: 'fan tint'
            };
        }
    }
    return trimmed(sprite);
}

/** Sponge tubes' shape: open pipes of their own heights and widths, side by side, any of them the tallest; their
 * rims round or square, their walls thin or thick. Drawn in characters (tubeArt), or in pixels
 * (src/tank/seabed/twins.ts). */
export interface TubeShape {
    pipes: { inside: number; height: number }[];
    round: boolean;
    thick: boolean;
}

/** Sponge tubes' shape, drawn with `random`, more pipes for a larger `size` (0 to 1). */
export function tubeShape(random: Random, size: number): TubeShape {
    const count = Math.round(scaled(SHAPES.tubes.pipes, size));
    const round = random() < 0.5;
    const thick = random() < LOOKS.thick;
    const [low, high] = SHAPES.tubes.height;
    const tallest = drawUpTo(random, count - 1);
    const pipes = Array.from({ length: count }, (_, i) => {
        const share = i === tallest ? 1 : within(random, SHAPES.tubes.shorter);
        return {
            inside: drawCount(random, SHAPES.tubes.inside),
            height: drawNear(random, [(low + size * 2) * share, (high + size * 2) * share])
        };
    });
    return { pipes, round, thick };
}

/** Sponge tubes in characters. */
export function tubes(random: Random, size: number): Sprite {
    return tubeArt(tubeShape(random, size));
}

/** Sponge tubes in characters, from their shape: each pipe its walls and its rim, its mouth open. */
function tubeArt({ pipes, round, thick }: TubeShape): Sprite {
    const line = thick
        ? { left: '┏', right: '┓', wall: '┃', across: '━' }
        : { left: round ? '╭' : '┌', right: round ? '╮' : '┐', wall: '│', across: '─' };
    const rows = Math.max(...pipes.map(({ height }) => height)) + 1;
    const sprite = blank(
        rows,
        pipes.reduce((sum, { inside }) => sum + inside + 3, -1)
    );
    let col = 0;
    for (const { inside, height } of pipes) {
        const rim = line.left + line.across.repeat(inside) + line.right;
        Array.from(rim, (ch, j) => (sprite[rows - 1 - height]![col + j] = { ch, cls: 'tube-rim tint' }));
        for (let up = 0; up < height; up++)
            for (const j of [0, inside + 1]) sprite[rows - 1 - up]![col + j] = { ch: line.wall, cls: 'tube tint' };
        col += inside + 3;
    }
    return trimmed(sprite);
}

/** Sea flowers: stems of their own heights, each topped by a flower, open, and shut in a bud; now and then a stem
 * that forks into two flowers, a leaf low on a stem. A tuft draws its stems, flowers and buds from their families
 * once: round heads, stars, or now and then a letter. */
export interface Flowers {
    open: Sprite;
    shut: Sprite;
}

export function flowers(random: Random, size: number): Flowers {
    // Its ends grow with the tuft's size
    const { count: more, grows } = SHAPES.flowers;
    const count = 1 + drawNear(random, [more[0] + size * grows[0], more[1] + size * grows[1]]);
    const stem = glyph(random, GLYPHS.stem);
    const family = random() < LOOKS.letter ? GLYPHS.letter : random() < 0.5 ? GLYPHS.star : GLYPHS.head;
    const bloom = glyph(random, family);
    const bud = glyph(random, GLYPHS.speck);
    const tall = Math.round(scaled(SHAPES.flowers.tall, size));
    const widest = 2 * count + 1;
    // Left to right, a column between them: a stem one column wide, a fork three, while the tuft has room
    const stems: { col: number; height: number; fork: boolean }[] = [];
    let cursor = 1;
    while (cursor + 1 < widest) {
        const height = drawCount(random, [1, tall]);
        const fork = height > 1 && height < tall && cursor + 3 < widest && random() < LOOKS.fork;
        stems.push({ col: cursor + (fork ? 1 : 0), height, fork });
        cursor += fork ? 4 : 2;
    }
    const rows = Math.max(...stems.map(({ height, fork }) => height + (fork ? 1 : 0))) + 1;
    const leaves = stems.map(({ height }) => (height > 1 && random() < 0.5 ? (random() < 0.5 ? -1 : 1) : 0));
    const draw = (head: string) => {
        const sprite = blank(rows, cursor);
        const put = (up: number, col: number, ch: string, cls: string) => (sprite[rows - 1 - up]![col] = { ch, cls });
        stems.forEach(({ col, height, fork }, i) => {
            for (let up = 0; up < height; up++) put(up, col, stem, 'flower-stem');
            if (fork) {
                put(height, col - 1, '╰', 'flower-stem');
                put(height, col, '┬', 'flower-stem');
                put(height, col + 1, '╯', 'flower-stem');
                put(height + 1, col - 1, head, 'bloom tint');
                put(height + 1, col + 1, head, 'bloom tint');
            } else put(height, col, head, 'bloom tint');
            // A leaf low on the stem, the same open or shut
            const leaf = leaves[i];
            if (leaf) put(0, col + leaf, leaf < 0 ? '‚' : '´', 'leaf');
        });
        return trimmed(sprite);
    };
    return { open: draw(bloom), shut: draw(bud) };
}

/** Seagrass: blades fanned out from a tuft, the outer ones shorter, a tip bent over now and then. */
export function grass(random: Random, size: number): Sprite {
    const count = Math.round(scaled(SHAPES.grass.blades, size));
    const rows = Math.round(scaled(SHAPES.grass.rows, size));
    const cols = count + 2 * rows;
    const sprite = blank(rows + 1, cols);
    const mid = Math.floor(cols / 2);
    for (let i = 0; i < count; i++) {
        const side = i - (count - 1) / 2;
        const lean = Math.abs(side) < 0.6 ? 0 : Math.sign(side);
        const tall = Math.max(1, rows - drawCount(random, SHAPES.grass.shorter) - (Math.abs(side) > 1.5 ? 1 : 0));
        let col = mid + Math.round(side * BLADES_APART);
        for (let up = 0; up < tall; up++) {
            if (up > 0) col += lean;
            const ch = lean < 0 ? '╲' : lean > 0 ? '╱' : '│';
            if (sprite[rows - up]![col]?.ch === ' ') sprite[rows - up]![col] = { ch, cls: 'grass' };
        }
        // A tip that bends over, now and then
        if (random() < LOOKS.bent && sprite[rows - tall]?.[col + lean]?.ch === ' ')
            sprite[rows - tall]![col + lean] = { ch: lean < 0 ? '´' : '‚', cls: 'grass' };
    }
    return narrowed(trimmed(sprite));
}

/** A starfish, seen from above, in its piece's hue: a star's character. Its pixel twin draws its arms
 * (src/tank/seabed/twins.ts). */
export function starfish(random: Random): Sprite {
    return art(glyph(random, GLYPHS.star), () => 'star tint');
}

/** Something small on the sand or buried in the sediment: a shell, or a pebble or two. A shell is one character, or
 * a rim open up or down, closed or a column across. */
export function trinket(random: Random, shell: boolean): Sprite {
    if (shell) {
        const [left, right] = random() < 0.5 ? ['╭', '╮'] : ['╰', '╯'];
        const rim = left + '─'.repeat(drawCount(random, SHAPES.trinket.rim)) + right;
        return art(random() < LOOKS.rim ? rim : glyph(random, GLYPHS.shell), () => 'shell');
    }
    return art(glyphs(random, GLYPHS.grain, drawCount(random, SHAPES.trinket.grains)), () => 'pebble');
}

/** What a stalk of kelp winds with as it rises, one turn then the other. */
export function turns(random: Random): string {
    const pair = drawOne(random, GLYPHS.turns);
    return random() < 0.5 ? pair : Array.from(pair).toReversed().join('');
}

/** A stalk of kelp, `height` characters that wind as they rise with the two of `winds`: the seabed's, and the decor's
 * far and near ones (src/tank/draw/water/decor.ts). */
export function stalk(height: number, winds: string): string {
    return Array.from({ length: height }, (_, i) => winds[i % 2]).join('\n');
}

/** An anemone's shape: its tentacles, how many, how far they fan out either side and how long they are, and the
 * characters of their beads and of its core. Within the reach its bed leaves either side (`ANEMONE` in parts.ts). */
export interface AnemoneShape {
    tentacles: number;
    /** The outer tentacles' angle from upright, in degrees. */
    spread: number;
    /** How far each tentacle strays from its place in the fan, left to right, a share of the way to the next. */
    strays: number[];
    /** Each tentacle's stem, in rows under its bead. */
    length: number;
    bead: string;
    core: string;
}

export function anemoneShape(random: Random): AnemoneShape {
    const tentacles = drawCount(random, SHAPES.anemone.tentacles);
    return {
        tentacles,
        spread: within(random, SHAPES.anemone.spread),
        length: drawCount(random, SHAPES.anemone.length),
        bead: glyph(random, GLYPHS.bead),
        core: glyph(random, GLYPHS.core),
        strays: Array.from({ length: tentacles }, () => within(random, SHAPES.anemone.stray))
    };
}

/** Each tentacle's angle from upright, in degrees, left to right: fanned out to the shape's spread, each straying a
 * little from its place, none past the spread. */
export function anglesOf({ tentacles, spread, strays }: AnemoneShape): number[] {
    return strays.map((stray, i) => clamp((2 * (i + stray)) / (tentacles - 1) - 1, -1, 1) * spread);
}

/** A worm's plume, pulled into its tube. */
export const PLUME_IN = '·';

/** Eyes in a cave: open, a pair of one round character, and as they blink. */
export function eyes(random: Random): { open: string; shut: string } {
    return { open: glyph(random, GLYPHS.bead).repeat(2), shut: glyph(random, GLYPHS.blink).repeat(2) };
}
