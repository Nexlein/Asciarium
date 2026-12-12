// The seabed's small creatures and things in pixel art (docs/adr/0029-small-creatures-are-pixel-art.md): each a
// figure of square pixels in its poses, coloured in hues drawn for it
// (docs/adr/0030-the-decor-is-generated-from-rules.md) and, if it faces a way, either way. Rows of palette letters, top
// first, '.' clear; src/tank/pixel-svg.ts draws them as SVG. Pure: no page.
import { between, drawOne } from '../chance.ts';
import type { Random } from '../chance.ts';
import { GRID } from './grid.ts';

/** Colours by palette letter, as CSS colours. */
export type Palette = Readonly<Record<string, string>>;
/** A drawing: rows of palette letters, top first, '.' clear. */
export type Rows = readonly string[];

/** Rows `wide` pixels by `high`, each pixel's letter from `at`. */
export function drawn(wide: number, high: number, at: (x: number, y: number) => string): Rows {
    return Array.from({ length: high }, (_row, y) => Array.from({ length: wide }, (_column, x) => at(x, y)).join(''));
}

/** A clear drawing `wide` pixels by `high` to paint pixel by pixel, then join into rows. */
export function clear(wide: number, high: number): string[][] {
    return Array.from({ length: high }, () => Array.from({ length: wide }, () => '.'));
}

/** A letter's tone: its lightness and chroma (oklch), and how many degrees it turns off its dye's hue. */
export interface Tone {
    l: number;
    c: number;
    turn?: number;
}

/** Letters that share one hue, drawn within `hues` (in degrees; past 360 wraps round), each at its tone: a shell and
 * its outline, the glass of a bottle. */
export interface Dye {
    hues: readonly [readonly [number, number], ...(readonly [number, number])[]];
    tones: Readonly<Record<string, Tone>>;
}

/** A figure: its poses, the same size, the first the one it stands in; its dyes, each drawn its own hue, and the
 * colours that never change (an eye, a pearl, paper); the way it faces as drawn, `front` for one that looks the same
 * from either side; and, for a thing that lies still, how many of its bottom rows of pixels the sand may cover. */
export interface Figure {
    poses: readonly [Rows, ...Rows[]];
    dyes: readonly [Dye, ...Dye[]];
    fixed?: Palette;
    faces: 'left' | 'right' | 'front';
    sinks?: number;
}

/** How far a figure's colours stray from its tones as drawn: lighter or darker by up to `light`, more or less vivid by
 * the `vivid` factor. Within these the figures keep their contrast, in both themes. */
const STRAY = { light: 0.04, vivid: { least: 0.75, most: 1.2 } } as const;

/** A palette for a figure: each dye in a hue drawn within its ranges, the whole a little lighter or darker, more or
 * less vivid. */
export function colour({ dyes, fixed }: Figure, random: Random): Palette {
    const light = between(random, -STRAY.light, STRAY.light);
    const vivid = between(random, STRAY.vivid.least, STRAY.vivid.most);
    const palette: Record<string, string> = { ...fixed };
    for (const { hues, tones } of dyes) {
        const [from, to] = drawOne(random, hues);
        const hue = between(random, from, to);
        for (const [letter, { l, c, turn = 0 }] of Object.entries(tones))
            palette[letter] =
                `oklch(${(l + light).toFixed(3)} ${(c * vivid).toFixed(3)} ${((hue + turn + 360) % 360).toFixed(1)})`;
    }
    return palette;
}

/** A figure as one floor draws it: a palette, whether it is turned to face the other way, and how many of its bottom
 * rows of pixels are under the sand. */
export interface Look {
    figure: Figure;
    palette: Palette;
    turned: boolean;
    sunk: number;
}

/** One pose of a look, ready to draw. */
export interface Pixels {
    rows: Rows;
    palette: Palette;
}

/** A pixel's side, in CSS pixels. */
export const PIXEL = 2;

/** How far a creature that roams, a snail or a shrimp, goes the way it faces and back, in columns: the sand is
 * levelled under it that far. */
export const ROAM = 2;

/** A look for this figure: its colours, either way if it faces one, and sunk in the sand by up to as much as it may
 * be. */
export function dress(figure: Figure, random: Random): Look {
    return {
        figure,
        palette: colour(figure, random),
        turned: figure.faces !== 'front' && random() < 0.5,
        sunk: figure.sinks ? Math.floor(random() * (figure.sinks + 1)) : 0
    };
}

/** Whether a look faces left: a creature that moves goes the way it faces. */
export function facesLeft({ figure, turned }: Look): boolean {
    return (figure.faces === 'left') !== turned;
}

/** A pose of a look, turned if it is, without its rows under the sand: it stands on the sand line as cut. */
export function pose({ figure, palette, turned, sunk }: Look, index = 0): Pixels {
    const rows = (figure.poses[index] ?? figure.poses[0]).slice(0, figure.poses[0].length - sunk);
    return { rows: turned ? rows.map((row) => Array.from(row).toReversed().join('')) : rows, palette };
}

/** How many grid columns and rows a figure takes, rounded up, over columns `column` pixels wide. */
export function cellsOf({ poses: [rows] }: Figure, column: number): { cols: number; rows: number } {
    return {
        cols: Math.ceil((rows[0]!.length * PIXEL) / column),
        rows: Math.ceil((rows.length * PIXEL) / GRID.line)
    };
}

/** A clam, shut, then open on its pearl. */
export const CLAM: Figure = {
    poses: [
        [
            '.............',
            '....ooooo....',
            '..oollllloo..',
            '.olssssssslo.',
            'olllllllllllo',
            'ossssssssssso',
            'ooooooooooooo',
            '.ossssssssso.',
            '..ooooooooo..'
        ],
        [
            '....ooooo....',
            '..oollllloo..',
            '.olssssssslo.',
            'ooooooooooooo',
            '.odddddddddo.',
            '..dddwwwddd..',
            'ollllwwwllllo',
            'ossssssssssso',
            '.ooooooooooo.'
        ]
    ],
    dyes: [
        {
            hues: [
                [25, 109],
                [287, 337]
            ],
            tones: { o: { l: 0.33, c: 0.049 }, l: { l: 0.9, c: 0.049, turn: 8 }, s: { l: 0.72, c: 0.081 } }
        }
    ],
    fixed: { d: '#3a2018', w: '#fffaf0' },
    faces: 'front'
};

/** A scallop, its ribs fanned to its hinge. */
export const SCALLOP: Figure = {
    poses: [
        [
            '.....oooooo....',
            '...ooslslsoo...',
            '..oslslslslso..',
            '.olslslslslslo.',
            'oslslslslslslso',
            'oslslslslslslso',
            '.olslslslslslo.',
            '..oslslslslso..',
            '...ooslslsoo...',
            '..osloosoolso..',
            '..ooooooooooo..'
        ]
    ],
    dyes: [
        {
            hues: [[-26, 106]],
            tones: { o: { l: 0.38, c: 0.101 }, l: { l: 0.89, c: 0.087, turn: 7 }, s: { l: 0.73, c: 0.151 } }
        }
    ],
    faces: 'front',
    sinks: 3
};

/** A seahorse, its tail curled. */
export const SEAHORSE: Figure = {
    poses: [
        [
            '...oo......',
            '..oyyo.....',
            '..oyyyoooo.',
            '..oykyyyyyo',
            '...oyyyoooo',
            '...oyyo....',
            '..oyyyyo...',
            '.foyyllyo..',
            'ffoyyllyo..',
            '.foyyllyo..',
            '..oyyyyo...',
            '...oyyo....',
            '....oyo....',
            '....oyo.oo.',
            '....oyyoyo.',
            '.....oyyo..',
            '......oo...'
        ]
    ],
    dyes: [
        {
            hues: [
                [30, 104],
                [332, 382]
            ],
            tones: {
                o: { l: 0.34, c: 0.09, turn: -11 },
                y: { l: 0.75, c: 0.152 },
                l: { l: 0.88, c: 0.099, turn: 6 },
                k: { l: 0.17, c: 0.035, turn: -12 },
                f: { l: 0.83, c: 0.114, turn: 5 }
            }
        }
    ],
    faces: 'right'
};

/** A shrimp, side on: its legs one way, then the other. */
export const SHRIMP: Figure = {
    poses: [
        [
            '.....aaaaaaaa..........',
            '...aa........aaa.......',
            '..a......oooooo.aa.....',
            '.a.....oorrrrrrooo.....',
            '......orrrLrrLrrrroo...',
            '.ooookwrrrrrrrrrrrrro..',
            'orrrokkrrrrrrrrrrsrrro.',
            '.ooorrrrrrrrrrrrrsrrro.',
            '...ooossssssssssosssro.',
            '....ooooooooooooo.oorro',
            '.....o.o.o.o.o.o.oorrro',
            '.....o.o.o.o.o.o.orLrro',
            '....o.o.o.o.o.o..ooooo.'
        ],
        [
            '.....aaaaaaaa..........',
            '...aa........aaa.......',
            '..a......oooooo.aa.....',
            '.a.....oorrrrrrooo.....',
            '......orrrLrrLrrrroo...',
            '.ooookwrrrrrrrrrrrrro..',
            'orrrokkrrrrrrrrrrsrrro.',
            '.ooorrrrrrrrrrrrrsrrro.',
            '...ooossssssssssosssro.',
            '....ooooooooooooo.oorro',
            '....o.o.o.o.o.o..oorrro',
            '....o.o.o.o.o.o..orLrro',
            '.....o.o.o.o.o.o.ooooo.'
        ]
    ],
    dyes: [
        {
            hues: [
                [-10, 68],
                [205, 255]
            ],
            tones: {
                o: { l: 0.4, c: 0.099, turn: 4 },
                r: { l: 0.78, c: 0.133 },
                L: { l: 0.9, c: 0.057, turn: -23 },
                s: { l: 0.64, c: 0.14 },
                a: { l: 0.83, c: 0.098, turn: -3 },
                k: { l: 0.16, c: 0.034, turn: -10 }
            }
        }
    ],
    fixed: { w: '#ffffff' },
    faces: 'left'
};

/** An anchor, standing on its flukes. */
export const ANCHOR: Figure = {
    poses: [
        [
            '....ooo....',
            '...om.mo...',
            '...om.mo...',
            '....omo....',
            '.ooooloooo.',
            '.ommmlmmmo.',
            '.ooooloooo.',
            '....olo....',
            '....olo....',
            '....olo....',
            '....olo....',
            'o...olo...o',
            'lo..olo..ol',
            'olo.olo.olo',
            '.olooloolo.',
            '..ollmllo..',
            '...ooooo...'
        ]
    ],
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
    faces: 'front',
    sinks: 3
};

/** A sea urchin, its spines out. */
export const URCHIN: Figure = {
    poses: [
        [
            '.s....s....s.',
            '..s...s...s..',
            's..s..s..s..s',
            '.s..ooooo..s.',
            'ss.oplllpo.ss',
            '..oplppplpo..',
            'ssoppppppposs',
            '..ooooooooo..'
        ]
    ],
    dyes: [
        {
            hues: [
                [-2, 48],
                [128, 178],
                [281, 331]
            ],
            tones: {
                o: { l: 0.23, c: 0.047 },
                s: { l: 0.67, c: 0.14 },
                p: { l: 0.37, c: 0.096 },
                l: { l: 0.57, c: 0.119 }
            }
        }
    ],
    faces: 'front'
};

/** A crab, from the front: its legs one way, then the other, and its claws up and open when it stops. */
export const CRAB: Figure = {
    poses: [
        [
            '......owk..kwo......',
            'oo.o...o....o...o.oo',
            'olor.oooooooooo.rolo',
            'orrrorrrllllrrrorrro',
            '.oororrrrrrrrrroroo.',
            '...oorrrrrrrrrroo...',
            '.....oooooooooo.....',
            '...o.o.o....o.o.o...',
            '..o.o.o......o.o.o..'
        ],
        [
            '......owk..kwo......',
            'oo.o...o....o...o.oo',
            'olor.oooooooooo.rolo',
            'orrrorrrllllrrrorrro',
            '.oororrrrrrrrrroroo.',
            '...oorrrrrrrrrroo...',
            '.....oooooooooo.....',
            '..o.o.o......o.o.o..',
            '...o.o.o....o.o.o...'
        ],
        [
            'o..o..owk..kwo..o..o',
            'ol.r...o....o...r.lo',
            'orrroooooooooooorrro',
            '.oororrrllllrrroroo.',
            '...oorrrrrrrrrroo...',
            '....orrrrrrrrrro....',
            '.....oooooooooo.....',
            '...o.o.o....o.o.o...',
            '..o.o.o......o.o.o..'
        ]
    ],
    dyes: [
        {
            hues: [
                [9, 88],
                [233, 283]
            ],
            tones: { o: { l: 0.3, c: 0.089 }, r: { l: 0.69, c: 0.165 }, l: { l: 0.83, c: 0.098 } }
        }
    ],
    fixed: { w: '#ffffff', k: '#111111' },
    faces: 'front'
};

/** A hermit crab peeking out of its shell, carrying it, then gone into it, the shell down on the sand. */
export const HERMIT: Figure = {
    poses: [
        [
            '........oooo..',
            '.wk....osssso.',
            '..o...oslllsso',
            '..o..osloooslo',
            '..o..oslosslso',
            'oo..oosllllso.',
            'orrooossssso..',
            'orlrrooooooo..',
            '.oo.o.o.......'
        ],
        [
            '..............',
            '........oooo..',
            '.......osssso.',
            '......oslllsso',
            '.....osloooslo',
            '.....oslosslso',
            '....oosllllso.',
            '....oossssso..',
            '.....ooooooo..'
        ]
    ],
    dyes: [
        {
            hues: [
                [-25, 25],
                [44, 94],
                [163, 213]
            ],
            tones: { o: { l: 0.29, c: 0.054, turn: -7 }, s: { l: 0.79, c: 0.096 }, l: { l: 0.95, c: 0.046, turn: 5 } }
        },
        { hues: [[9, 88]], tones: { r: { l: 0.69, c: 0.177 } } }
    ],
    fixed: { w: '#ffffff', k: '#111111' },
    faces: 'left'
};

/** A snail, its feelers up. */
export const SNAIL: Figure = {
    poses: [
        [
            'o.o...........',
            '.b.b...oooo...',
            '.b.b..osssso..',
            '..bb.osllosso.',
            '..bb.osloosso.',
            '.obboosllssso.',
            'obbbbboossoob.',
            'obbbbbbbbbbbbo',
            '.oooooooooooo.'
        ]
    ],
    dyes: [
        {
            hues: [[32, 116]],
            tones: { o: { l: 0.28, c: 0.042, turn: -7 }, s: { l: 0.7, c: 0.126 }, l: { l: 0.88, c: 0.096, turn: 11 } }
        },
        { hues: [[60, 117]], tones: { b: { l: 0.8, c: 0.029 } } }
    ],
    faces: 'left'
};

/** A bottle's glass, in amber, green or blue: its outline, body, shine and base. */
const GLASS: Dye = {
    hues: [
        [60, 95],
        [131, 181],
        [226, 276]
    ],
    tones: { o: { l: 0.34, c: 0.069 }, g: { l: 0.77, c: 0.098 }, l: { l: 0.96, c: 0.034 }, d: { l: 0.58, c: 0.106 } }
};

/** A message rolled up, tied with a ribbon, across the five columns inside a bottle: top first, '.' the glass. */
const MESSAGE = ['...pP', '..pP.', '.rr..', '.pP..', 'pP...', 'P....'];

/** A bottle: its neck and body each of their own length, corked or open, and empty, part full of something, or
 * holding a message. */
export function bottle(random: Random): Figure {
    const corked = random() < 0.7;
    const neck = 3 + Math.floor(random() * 5);
    const body = MESSAGE.length + 1 + Math.floor(random() * 5);
    const holds = random();
    const message = corked && holds < 0.5;
    const filled = !message && holds > 0.6 ? 1 + Math.floor(random() * (body - 1)) : 0;
    // Its glass, a column of shine down the left; a full part darker
    const inside = Array.from({ length: body }, (_, i) => 'ol' + (i >= body - filled ? 'fffff' : 'ggggg') + 'o');
    if (message) {
        const top = Math.floor(random() * (body - MESSAGE.length + 1));
        MESSAGE.forEach((line, i) => {
            const row = Array.from(inside[top + i]!);
            Array.from(line).forEach((ch, j) => {
                if (ch !== '.') row[2 + j] = ch;
            });
            inside[top + i] = row.join('');
        });
    }
    const rows = [
        ...(corked ? ['..oooo..', '.occcco.', '..oCCo..', '..oCCo..'] : []),
        '..oooo..',
        ...Array.from({ length: neck }, () => '..olgo..'),
        '.olgggo.',
        ...inside,
        'oddddddo',
        '.oooooo.'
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
        faces: 'front',
        // Up to a third of it under the sand
        sinks: Math.floor(rows.length / 3)
    };
}

/** A chest's gold: its bands, their shade, its lock, and the glints inside it open. */
const GOLD = { g: '#e2b84a', G: '#9a7426', k: '#f6e08a', i: '#2a1a10' } as const;

/** A treasure chest, shut, then its lid lifted on the gold inside: its width, its planks, its bands where they fall
 * and its lock all drawn. Rare, by a wreck (src/tank/seabed/scenes.ts). */
export function chest(random: Random): Figure {
    const wide = 14 + 2 * Math.floor(random() * 3);
    const body = 5 + Math.floor(random() * 3);
    const band = 2 + Math.floor(random() * 2);
    const mid = wide / 2;
    // A plank's seam every second or third row
    const seam = 2 + Math.floor(random() * 2);
    const across = (y: number, fill: string, lock: string) =>
        Array.from({ length: wide }, (_, x) => {
            if (x === 0 || x === wide - 1) return 'o';
            if (x === band || x === wide - 1 - band) return 'g';
            if (lock && (x === mid - 1 || x === mid)) return lock;
            return y % seam === 0 ? 'W' : fill;
        }).join('');
    const lid = ['.' + 'o'.repeat(wide - 2) + '.', across(1, 'w', ''), across(2, 'w', ''), 'o'.repeat(wide)];
    const box = Array.from({ length: body }, (_, y) => across(y, 'w', y === 0 ? 'k' : y === 1 ? 'G' : ''));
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
        faces: 'front',
        // Up to half its box under the sand
        sinks: Math.floor(body / 2)
    };
}

/** One to three pebbles side by side, a column apart, each of its own size: an oval outlined, its top left lit. */
export function pebbles(random: Random): Figure {
    const ovals = Array.from({ length: 1 + Math.floor(random() * 3) }, () => {
        // Never smaller than an outline round a lit middle, never taller than wide
        const width = 4 + Math.floor(random() * 4);
        const height = 3 + Math.floor(random() * (width - 3));
        const inside = (x: number, y: number) =>
            ((x + 0.5 - width / 2) / (width / 2)) ** 2 + ((y + 0.5 - height / 2) / (height / 2)) ** 2 <= 1;
        return Array.from({ length: height }, (_row, y) =>
            Array.from({ length: width }, (_column, x) => {
                if (!inside(x, y)) return '.';
                const edge = [inside(x - 1, y), inside(x + 1, y), inside(x, y - 1), inside(x, y + 1)].includes(false);
                if (edge) return 'o';
                return x < width / 2 && y < height / 2 ? 'l' : 's';
            }).join('')
        );
    });
    const height = Math.max(...ovals.map((oval) => oval.length));
    // Side by side, each on the foot row
    const rows = Array.from({ length: height }, (_, y) =>
        ovals.map((oval) => oval[y - height + oval.length] ?? '.'.repeat(oval[0]!.length)).join('.')
    );
    return {
        poses: [rows],
        dyes: [
            {
                hues: [[0, 360]],
                tones: { o: { l: 0.34, c: 0.02 }, l: { l: 0.85, c: 0.03 }, s: { l: 0.65, c: 0.04 } }
            }
        ],
        faces: 'front',
        // The shortest one's lit middle always shows
        sinks: Math.floor((Math.min(...ovals.map((oval) => oval.length)) - 1) / 2)
    };
}

/** A cockle, its ribs up. */
export const COCKLE: Figure = {
    poses: [['..ooo..', '.olslo.', 'olslslo', 'olslslo', '.ooooo.']],
    dyes: [
        {
            hues: [
                [24, 74],
                [153, 203],
                [276, 326]
            ],
            tones: { o: { l: 0.35, c: 0.056, turn: 6 }, l: { l: 0.93, c: 0.047, turn: 7 }, s: { l: 0.72, c: 0.101 } }
        }
    ],
    faces: 'front',
    sinks: 2
};

/** A spiral shell, coiled one way. */
export const SPIRAL: Figure = {
    poses: [['..ooooo..', '.ollllso.', 'olsoooslo', 'olsolsolo', 'olsoosolo', 'osslllsso', '.ossssso.', '..ooooo..']],
    dyes: [
        {
            hues: [
                [24, 113],
                [312, 362]
            ],
            tones: { o: { l: 0.35, c: 0.066 }, l: { l: 0.92, c: 0.061, turn: 4 }, s: { l: 0.72, c: 0.111 } }
        }
    ],
    faces: 'left',
    sinks: 3
};
