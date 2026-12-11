// The seabed's still pieces (docs/adr/0028-the-seabed-is-drawn-at-random.md): each a recognisable shape whose size,
// details and characters are drawn, so no two floors are alike. `size` runs from 0, the smallest, to 1, the largest
// (src/tank/seabed/budget.ts bounds it per screen); a cell marked `tint` takes the piece's hue when it is laid out
// (compose.ts). Pure: no page.
import { between, drawOne } from '../sim.ts';
import { art, blank, runs, trimmed } from './grid.ts';
import type { Sprite } from './grid.ts';

type Random = () => number;

/** A character for a surface line at this height within its row, from 0 (its foot) to 1 (its top): `_.-'`. */
export function edge(share: number): string {
    return share < 0.25 ? '_' : share < 0.5 ? '.' : share < 0.75 ? '-' : "'";
}

/** A rock in the house style: a dome with `_.-'` shoulders and a `:` body lit from above and the left, leaning a
 * little, a bump on it; a cave at its foot if asked. `profile` gives its height in rows at each column, for the solid
 * mass drawn under its characters. */
export interface Rock {
    sprite: Sprite;
    profile: number[];
    /** The cave's mouth, in columns from the rock's left, when it has one. */
    cave?: { col: number; width: number };
}

export function rock(random: Random, size: number, cave: boolean): Rock {
    const cols = Math.round(12 + size * 22);
    const rows = Math.min(2.6 + size * 4, cols / 3);
    const lean = between(random, -0.25, 0.25);
    const bump = {
        at: between(random, 0.25, 0.75),
        height: between(random, -0.18, 0.18),
        width: between(random, 0.1, 0.18)
    };
    const heights = Array.from({ length: cols }, (_, col) => {
        const across = (col + 0.5) / cols;
        const leaned = Math.min(1, Math.max(0, across + lean * across * (1 - across) * 2));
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
    return { sprite: trimmed(sprite), profile: heights, cave: mouth };
}

/** A cave at a rock's foot: an arch over a dark mouth two rows high. */
function carve(sprite: Sprite, random: Random): Rock['cave'] {
    const cols = sprite[0]!.length;
    const width = 4 + Math.floor(random() * 3);
    const col = Math.round((cols - width) * between(random, 0.25, 0.75));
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

/** Brain coral: a low dome, its outline one unbroken line, its grooves winding inside. */
export function brain(random: Random, size: number): Sprite {
    const rows = 2 + Math.round(size);
    const top = 2 + Math.round(size * 2 + random());
    const grooves = drawOne(random, ['∽', '≋', '~'] as const);
    const lines = Array.from({ length: rows }, (_, row) => {
        const inner = top + 2 * row;
        const fill = Array.from({ length: inner }, () => (random() < 0.85 ? grooves : ' ')).join('');
        const inset = ' '.repeat(rows - 1 - row);
        return row === 0 ? `${inset}╭${fill}╮` : `${inset}╭╯${fill.slice(2)}╰╮`;
    });
    return art(lines.join('\n'), (ch) => ('╭╮╯╰'.includes(ch) ? 'brain-edge tint' : 'brain tint'));
}

/** A branching coral: a trunk that forks, and forks again, each branch rising its own height to a polyp. */
export function bush(random: Random, size: number): Sprite {
    const spans =
        size > 0.55
            ? [4, 2, 1]
            : drawOne(random, [
                  [2, 1],
                  [3, 1]
              ] as const);
    const tip = drawOne(random, ['°', '·', '*', 'o', '¤'] as const);
    const reach = spans.reduce((sum, span) => sum + span, 0);
    const cols = 2 * reach + 1;
    const rows = 2 + spans.length * 3;
    const sprite = blank(rows, cols);
    const put = (row: number, col: number, ch: string, cls: string) => {
        if (row >= 0 && row < rows) sprite[rows - 1 - row]![col] = { ch, cls };
    };
    // Bottom up: a stretch of stem, then a fork, or a polyp at the end
    const grow = (col: number, row: number, level: number): void => {
        const rise = level === 0 ? 1 : Math.floor(random() * 2);
        for (let up = 0; up < rise; up++) put(row + up, col, '│', 'stem tint');
        const at = row + rise;
        const span = spans[level];
        if (span === undefined || (level > 0 && random() < 0.15)) return put(at, col, tip, 'polyp tint');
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

/** A sea fan: five rays spread from its foot, a light lattice between them. */
export function fan(random: Random, size: number): Sprite {
    const rows = 3 + Math.round(size * 2);
    const spread = between(random, 0.7, 1.15);
    const lattice = { share: between(random, 0.1, 0.4), ch: drawOne(random, ['·', ':', '∴', '░'] as const) };
    const cols = Math.ceil(2 * rows * spread) + 3;
    const mid = Math.floor(cols / 2);
    const sprite = blank(rows, cols);
    for (let up = 1; up <= rows; up++) {
        const row = rows - up;
        const half = Math.round(up * spread);
        if (up > 1)
            for (let col = mid - half + 1; col < mid + half; col++)
                if (random() < lattice.share) sprite[row]![col] = { ch: lattice.ch, cls: 'fan-lattice tint' };
        for (const ray of [-1, -0.5, 0, 0.5, 1])
            sprite[row]![mid + Math.round(ray * up * spread)] = {
                ch: ray < 0 ? '╲' : ray > 0 ? '╱' : '│',
                cls: 'fan tint'
            };
    }
    return trimmed(sprite);
}

/** Sponge tubes: open pipes of their own heights, side by side, the tallest in the middle. */
export function tubes(random: Random, size: number): Sprite {
    const count = 2 + Math.round(size * 2);
    const [rim, wall] = drawOne<readonly [string, string]>(random, [
        ['╭╮', '││'],
        ['┌┐', '││'],
        ['╭─╮', '│ │']
    ]);
    const width = rim.length + 1;
    const heights = Array.from({ length: count }, (_, i) =>
        Math.round((2 + size * 2 + random() * 1.5) * (i === Math.floor(count / 2) ? 1 : 0.7))
    );
    const rows = Math.max(...heights) + 1;
    const sprite = blank(rows, count * width - 1);
    heights.forEach((height, i) => {
        Array.from(rim, (ch, j) => (sprite[rows - 1 - height]![i * width + j] = { ch, cls: 'tube-rim tint' }));
        for (let up = 0; up < height; up++)
            Array.from(wall, (ch, j) => {
                if (ch !== ' ') sprite[rows - 1 - up]![i * width + j] = { ch, cls: 'tube tint' };
            });
    });
    return trimmed(sprite);
}

/** Sea flowers: a few stems of their own heights, each topped by a flower, open, and shut in a bud; a leaf now and
 * then. Their stems, flowers and buds are drawn once per tuft. */
export interface Flowers {
    open: Sprite;
    shut: Sprite;
}

export function flowers(random: Random, size: number): Flowers {
    const count = 2 + Math.round(size * 2 + random());
    const stem = drawOne(random, ['│', '╎', '┆', '¦'] as const);
    const [bloom, bud] = drawOne<readonly [string, string]>(random, [
        ['*', '·'],
        ['¤', '°'],
        ['°', '·'],
        ['•', '·'],
        ['@', 'o']
    ]);
    const cols = 2 * count + 1;
    const tall = 2 + Math.round(size * 2);
    const heights = Array.from({ length: count }, () => 1 + Math.floor(random() * tall));
    const rows = Math.max(...heights) + 1;
    const draw = (head: string) => {
        const sprite = blank(rows, cols);
        heights.forEach((height, i) => {
            const col = 1 + 2 * i;
            for (let up = 0; up < height; up++) sprite[rows - 1 - up]![col] = { ch: stem, cls: 'flower-stem' };
            sprite[rows - 1 - height]![col] = { ch: head, cls: 'bloom tint' };
        });
        return sprite;
    };
    const open = draw(bloom);
    const shut = draw(bud);
    // A leaf low on a stem, the same in both
    for (const sprite of [open, shut])
        heights.forEach((height, i) => {
            if (height > 1 && random() < 0.5) {
                const side = random() < 0.5 ? -1 : 1;
                sprite[rows - 1]![1 + 2 * i + side] = { ch: side < 0 ? '‚' : '´', cls: 'leaf' };
            }
        });
    return { open, shut };
}

/** Seagrass: blades fanned out from a tuft, the outer ones shorter, a tip bent over now and then. */
export function grass(random: Random, size: number): Sprite {
    const count = 3 + Math.round(size * 3);
    const rows = 2 + Math.round(size);
    const cols = count + 2 * rows;
    const sprite = blank(rows + 1, cols);
    const mid = Math.floor(cols / 2);
    for (let i = 0; i < count; i++) {
        const side = i - (count - 1) / 2;
        const lean = Math.abs(side) < 0.6 ? 0 : Math.sign(side);
        const tall = Math.max(1, rows - Math.floor(random() * 2) - (Math.abs(side) > 1.5 ? 1 : 0));
        let col = mid + Math.round(side * 0.8);
        for (let up = 0; up < tall; up++) {
            if (up > 0) col += lean;
            const ch = lean < 0 ? '╲' : lean > 0 ? '╱' : '│';
            if (sprite[rows - up]![col]?.ch === ' ') sprite[rows - up]![col] = { ch, cls: 'grass' };
        }
        // A tip that bends over, now and then
        if (random() < 0.4 && sprite[rows - tall]?.[col + lean]?.ch === ' ')
            sprite[rows - tall]![col + lean] = { ch: lean < 0 ? '´' : '‚', cls: 'grass' };
    }
    return narrowed(trimmed(sprite));
}

/** The drawing without blank columns at its sides. */
function narrowed(sprite: Sprite): Sprite {
    const cols = sprite[0]?.length ?? 0;
    const used = (col: number) => sprite.some((line) => line[col]!.ch !== ' ');
    let first = 0;
    let last = cols - 1;
    while (first < last && !used(first)) first++;
    while (last > first && !used(last)) last--;
    return sprite.map((line) => line.slice(first, last + 1));
}

/** A starfish, seen from above, in its piece's hue. */
export function starfish(): Sprite {
    return art('*', () => 'star tint');
}

/** Something small on the sand: a spiral shell, a cockle, pebbles. */
const TRINKETS: readonly [readonly [string, string], ...(readonly [string, string])[]] = [
    ['@', 'shell'],
    ['╭╮', 'shell'],
    ['·', 'pebble'],
    ['°·', 'pebble'],
    ['o', 'pebble'],
    ['•', 'pebble'],
    ['º', 'shell']
];

export function trinket(random: Random): Sprite {
    const [text, cls] = drawOne(random, TRINKETS);
    return art(text, () => cls);
}

/** A bottle with a message, standing on the sand: its cork, its neck, the message rolled inside. */
export function bottle(random: Random): Sprite {
    const paper = drawOne(random, ['≋', '§', '¶', '░'] as const);
    const tall = 1 + Math.floor(random() * 2);
    return runs([
        [[' ▄', 'cork']],
        [['╭┴╮', 'glass']],
        ...Array.from(
            { length: tall },
            (_, i) =>
                [
                    ['│', 'glass'],
                    [i === tall - 1 ? paper : ' ', 'paper'],
                    ['│', 'glass']
                ] as const
        ),
        [['╰─╯', 'glass']]
    ]);
}
