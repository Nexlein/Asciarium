// What was lost at sea, in pixel art, each drawn from its rules: an anchor, a bottle and a treasure chest. Their low
// poly twins: ../low-poly/wreck.ts. Pure: no page.
import { drawCount, drawUpTo } from '../../world/chance.ts';
import type { Random, Range } from '../../world/chance.ts';
import type { Dye } from '../../pixel-art/dyes.ts';
import type { Figure } from '../pixels.ts';
import { spot, ring, mirrored, framed } from './sheet.ts';
import type { Sheet } from './sheet.ts';

/** The ranges each is drawn within, in pixels unless said: a count is a whole number, each as likely, the ends
 * included; a size or an angle any number between. */
export const SHAPES = {
    /** An anchor: its shank's length under the stock, its stock's half width, its arms' reach and how far they curve
     * up, their flukes three rows under the stock at least, and its ring's hole. */
    anchor: {
        shank: [7, 10],
        stock: [3, 5],
        arms: [3, 5],
        curve: [2, 4],
        hole: [1, 2]
    },
    /** A bottle: its neck's rows, and its body's, room for its message (`MESSAGE`) and a row; its width, its outline
     * included, and its width holding a message, room for it across inside beside its shine. */
    bottle: { neck: [3, 7], body: [7, 11], wide: [7, 9], posted: [8, 9] },
    /** A chest: its half width, its box's rows under its lid, how far in its bands lie, and its planks' rows; its
     * lock's half width and rows, how many bands a side and how far in from the first the second lies. */
    chest: {
        half: [7, 9],
        body: [5, 7],
        band: [2, 3],
        seam: [2, 3],
        lock: [1, 2],
        hasp: [2, 3],
        bands: [1, 2],
        apart: [2, 3]
    }
} as const satisfies Record<string, Record<string, Range>>;

/** The share of a still thing's height the sand may cover at most: less than half, its top always out. */
const SINKS = { anchor: 0.18, bottle: 1 / 3 } as const;

/** How often a bottle takes a look, from 0 to 1: corked; holding a message, of those corked; part full, of all, never
 * with a message. */
const BOTTLE = { corked: 0.7, message: 0.5, full: 0.4 } as const;

/** An anchor, standing on its flukes: its ring, its stock across, its shank down to its crown, its arms curving up
 * either side to their flukes. */
export function anchor(random: Random): Figure {
    const shape = SHAPES.anchor;
    const hole = drawCount(random, shape.hole);
    const stock = drawCount(random, shape.stock);
    const shank = drawCount(random, shape.shank);
    const arms = drawCount(random, shape.arms);
    const curve = drawCount(random, shape.curve);
    // The ring's band round its hole, rows 0 to hole + 1; the stock under it; the shank from there to the crown
    const sheet: Sheet = new Map();
    for (let y = 0; y <= hole + 1; y++) for (const x of [-1, 0, 1]) sheet.set(spot(x, y), 'm');
    const stockAt = hole + 3;
    for (let x = -stock; x <= stock; x++) sheet.set(spot(x, stockAt), x === 0 ? 'l' : 'm');
    const crown = stockAt + shank;
    for (let y = stockAt + 1; y <= crown; y++) sheet.set(spot(0, y), 'l');
    sheet.set(spot(0, crown), 'm');
    // Each arm a curve up from the crown, a fluke at its tip
    let last = crown;
    for (let x = 1; x <= arms; x++) {
        const y = crown - Math.round(curve * (x / arms) ** 2);
        for (let fill = y; fill <= last; fill++) sheet.set(spot(x, fill), 'l');
        last = y;
    }
    sheet.set(spot(arms, last - 1), 'l');
    sheet.set(spot(arms + 1, last), 'l');
    const outlined = ring(mirrored(sheet, 0));
    for (let y = 1; y <= hole; y++) outlined.delete(spot(0, y));
    const [rows] = framed([outlined]);
    return {
        poses: [rows],
        dyes: [
            {
                hues: [
                    [26, 76],
                    [143, 193],
                    [219, 269]
                ],
                tones: { o: { l: 0.29, c: 0.026 }, m: { l: 0.54, c: 0.049 }, l: { l: 0.71, c: 0.049 } }
            }
        ],
        facing: 'front',
        sinks: Math.floor(rows.length * SINKS.anchor)
    };
}

/** A bottle's glass, in amber, green or blue: its outline, body, shine and base. */
const GLASS: Dye = {
    hues: [
        [60, 95],
        [131, 181],
        [226, 276]
    ],
    tones: { o: { l: 0.34, c: 0.069 }, g: { l: 0.77, c: 0.098 }, l: { l: 0.96, c: 0.034 }, d: { l: 0.58, c: 0.106 } }
};

/** A message rolled up, tied with a ribbon, five columns wide, in a bottle's glass right of its shine: top first, '.'
 * the glass. One small drawing, as a glyph is, the bottle round it drawn. */
const MESSAGE = ['...pP', '..pP.', '.rr..', '.pP..', 'pP...', 'P....'];

/** How many columns of water lie either side of a bottle's neck, outside its outline; its cork's rim and its shoulder
 * a column further out. */
const NECK_IN = 2;

/** A row of a bottle: what it holds, outline included, `water` columns of water either side. */
function padded(fill: string, water = NECK_IN): string {
    return '.'.repeat(water) + fill + '.'.repeat(water);
}

/** A bottle: its width, its neck and body each of their own length, corked or open, and empty, part full of
 * something, or holding a message. */
export function bottle(random: Random): Figure {
    const shape = SHAPES.bottle;
    const corked = random() < BOTTLE.corked;
    const neck = drawCount(random, shape.neck);
    const body = drawCount(random, shape.body);
    // One draw for what it holds: a message at its low end, part full at its high end
    const holds = random();
    const message = corked && holds < BOTTLE.message;
    // Holding a message, wide enough for it beside its shine
    const wide = drawCount(random, message ? shape.posted : shape.wide);
    const narrow = wide - 2 * NECK_IN;
    // Part full: a row of it at least, never to its shoulder
    const filled = !message && holds > 1 - BOTTLE.full ? drawCount(random, [1, body - 1]) : 0;
    // Its glass, a column of shine down the left; a full part darker
    const inside = Array.from(
        { length: body },
        (_, i) => 'ol' + (i >= body - filled ? 'f' : 'g').repeat(wide - 3) + 'o'
    );
    if (message) {
        const top = drawUpTo(random, body - MESSAGE.length);
        // In the glass right of its shine, centred there, a column over on its right when it cannot be
        const left = 2 + Math.floor((wide - 3 - MESSAGE[0]!.length) / 2);
        MESSAGE.forEach((line, i) => {
            const row = Array.from(inside[top + i]!);
            Array.from(line).forEach((ch, j) => {
                if (ch !== '.') row[left + j] = ch;
            });
            inside[top + i] = row.join('');
        });
    }
    const rows = [
        ...(corked
            ? [
                  padded('o'.repeat(narrow)),
                  padded('o' + 'c'.repeat(narrow) + 'o', NECK_IN - 1),
                  padded('o' + 'C'.repeat(narrow - 2) + 'o'),
                  padded('o' + 'C'.repeat(narrow - 2) + 'o')
              ]
            : []),
        padded('o'.repeat(narrow)),
        ...Array.from({ length: neck }, () => padded('ol' + 'g'.repeat(narrow - 3) + 'o')),
        padded('ol' + 'g'.repeat(narrow - 1) + 'o', NECK_IN - 1),
        ...inside,
        'o' + 'd'.repeat(wide - 2) + 'o',
        padded('o'.repeat(wide - 2), 1)
    ];
    const dyes: [Dye, ...Dye[]] = [GLASS];
    if (message) dyes.push({ hues: [[0, 360]], tones: { r: { l: 0.55, c: 0.165 } } });
    if (filled) dyes.push({ hues: [[0, 360]], tones: { f: { l: 0.6, c: 0.12 } } });
    return {
        poses: [rows],
        dyes,
        fixed: {
            ...(corked ? { c: '#c08a4a', C: '#7a4e22' } : {}),
            ...(message ? { p: '#f6ecd2', P: '#d8c69c' } : {})
        },
        facing: 'front',
        // Up to a third of it under the sand
        sinks: Math.floor(rows.length * SINKS.bottle)
    };
}

/** A chest's gold: its bands, their shade, its lock, and the glints inside it open. */
const GOLD = { g: '#e2b84a', G: '#9a7426', k: '#f6e08a', i: '#2a1a10' } as const;

/** A treasure chest, shut, then its lid lifted on the gold inside: its width, its planks, its bands where they fall
 * and its lock all drawn. Rare, by a wreck (src/tank/seabed/scenes.ts). */
export function chest(random: Random): Figure {
    const shape = SHAPES.chest;
    const wide = 2 * drawCount(random, shape.half);
    const body = drawCount(random, shape.body);
    const band = drawCount(random, shape.band);
    const mid = wide / 2;
    // A plank's seam every second or third row, from a row drawn
    const seam = drawCount(random, shape.seam);
    const from = drawUpTo(random, seam - 1);
    // Its lock's half width and its rows, its hasp the first; a second band further in, where it stays clear of it
    const lock = drawCount(random, shape.lock);
    const hasp = drawCount(random, shape.hasp);
    const inner = band + drawCount(random, shape.apart);
    const bands = drawCount(random, shape.bands) > 1 && inner < mid - lock - 1 ? [band, inner] : [band];
    const across = (y: number, fill: string, metal: string) =>
        Array.from({ length: wide }, (_, x) => {
            if (x === 0 || x === wide - 1) return 'o';
            if (bands.some((at) => x === at || x === wide - 1 - at)) return 'g';
            if (metal && x >= mid - lock && x < mid + lock) return metal;
            return (y + from) % seam === 0 ? 'W' : fill;
        }).join('');
    const lid = ['.' + 'o'.repeat(wide - 2) + '.', across(1, 'w', ''), across(2, 'w', ''), 'o'.repeat(wide)];
    const box = Array.from({ length: body }, (_, y) => across(y, 'w', y === 0 ? 'k' : y < hasp ? 'G' : ''));
    const foot = 'o'.repeat(wide);
    const inside = (y: number) =>
        'o' + Array.from({ length: wide - 2 }, (_, x) => ((x + y) % 3 === 0 ? 'k' : 'i')).join('') + 'o';
    return {
        poses: [
            ['.'.repeat(wide), '.'.repeat(wide), ...lid, ...box, foot],
            [...lid, inside(0), inside(1), ...box, foot]
        ],
        dyes: [
            { hues: [[18, 42]], tones: { o: { l: 0.25, c: 0.05 }, w: { l: 0.5, c: 0.09 }, W: { l: 0.38, c: 0.07 } } }
        ],
        fixed: GOLD,
        facing: 'front',
        // Up to half its box under the sand
        sinks: Math.floor(body / 2)
    };
}
