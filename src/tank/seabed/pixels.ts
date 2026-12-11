// The seabed's small creatures and things in pixel art (docs/adr/0029-small-creatures-are-pixel-art.md): each a
// figure of square pixels in its poses, drawn in one of its palettes and, if it faces a way, either way. Rows of
// palette letters, top first, '.' clear; src/tank/seabed/draw.ts draws them as SVG. Pure: no page.
import { drawOne } from '../sim.ts';
import { GRID } from './grid.ts';

type Random = () => number;

/** Colours by palette letter. */
export type Palette = Readonly<Record<string, string>>;
/** A drawing: rows of palette letters, top first, '.' clear. */
export type Rows = readonly string[];

/** A figure: its poses, the same size, the first the one it stands in; the palettes it may be drawn in; and the way it
 * faces as drawn, `front` for one that looks the same from either side. */
export interface Figure {
    poses: readonly [Rows, ...Rows[]];
    palettes: readonly [Palette, ...Palette[]];
    faces: 'left' | 'right' | 'front';
}

/** A figure as one floor draws it: a palette, and whether it is turned to face the other way. */
export interface Look {
    figure: Figure;
    palette: Palette;
    turned: boolean;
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

/** A look for this figure: one of its palettes, and either way if it faces one. */
export function dress(figure: Figure, random: Random): Look {
    return { figure, palette: drawOne(random, figure.palettes), turned: figure.faces !== 'front' && random() < 0.5 };
}

/** Whether a look faces left: a creature that moves goes the way it faces. */
export function facesLeft({ figure, turned }: Look): boolean {
    return (figure.faces === 'left') !== turned;
}

/** A pose of a look, turned if it is. */
export function pose({ figure, palette, turned }: Look, index = 0): Pixels {
    const rows = figure.poses[index] ?? figure.poses[0];
    return { rows: turned ? rows.map((row) => Array.from(row).toReversed().join('')) : rows, palette };
}

/** How many grid columns and rows a figure takes, rounded up, its columns the narrowest the page draws. */
export function cellsOf({ poses: [rows] }: Figure): { cols: number; rows: number } {
    return {
        cols: Math.ceil((rows[0]!.length * PIXEL) / GRID.narrowest),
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
    palettes: [
        { o: '#5a3020', l: '#f6cfb0', s: '#d9946e', d: '#3a2018', w: '#fffaf0' },
        { o: '#3a2440', l: '#ecd2f4', s: '#b08ac8', d: '#3a2018', w: '#fffaf0' },
        { o: '#3a3428', l: '#ece4cc', s: '#b8a888', d: '#3a2018', w: '#fffaf0' }
    ],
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
    palettes: [
        { o: '#6a2418', l: '#ffc09a', s: '#ec7a56' },
        { o: '#6a1838', l: '#ffc0d8', s: '#e86a98' },
        { o: '#6a4a10', l: '#ffe8a0', s: '#e8b040' }
    ],
    faces: 'front'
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
    palettes: [
        { o: '#5a3408', y: '#f2b23a', l: '#ffe08a', k: '#1a0c04', f: '#f7d27a' },
        { o: '#5a2008', y: '#f08a3a', l: '#ffc080', k: '#1a0c04', f: '#f8b070' },
        { o: '#5a1838', y: '#f07aa8', l: '#ffc0d8', k: '#1a0410', f: '#f8a0c0' }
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
    palettes: [
        {
            o: '#7a1428',
            r: '#ff5d74',
            L: '#ffb3bf',
            s: '#cf3150',
            a: '#ff8f9e',
            k: '#1a0408',
            w: '#ffffff'
        },
        {
            o: '#7a2a08',
            r: '#ff8a4a',
            L: '#ffc8a0',
            s: '#d05a20',
            a: '#ffa070',
            k: '#1a0408',
            w: '#ffffff'
        }
    ],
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
    palettes: [
        { o: '#3a2a22', m: '#8a6a58', l: '#b89480' },
        { o: '#1e2428', m: '#5a6670', l: '#8a98a4' }
    ],
    faces: 'front'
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
    palettes: [
        { o: '#2a1638', s: '#9b6cc8', p: '#5a2f80', l: '#9a70c8' },
        { o: '#1a0a0a', s: '#d05a5a', p: '#4a1a1a', l: '#8a3a3a' },
        { o: '#0e2a1a', s: '#6ac88a', p: '#1e5a3a', l: '#4aa070' }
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
    palettes: [
        { o: '#5a1408', r: '#ef5a3a', l: '#ffa080', w: '#ffffff', k: '#111111' },
        { o: '#5a2a08', r: '#f39a3a', l: '#ffd0a0', w: '#ffffff', k: '#111111' },
        { o: '#10204a', r: '#4a8ae8', l: '#a0c8ff', w: '#ffffff', k: '#111111' }
    ],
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
    palettes: [
        { o: '#3a2418', s: '#e8b070', l: '#fff0c8', r: '#ef5a3a', w: '#ffffff', k: '#111111' },
        { o: '#4a1828', s: '#f0a0b8', l: '#ffe0ea', r: '#ef5a3a', w: '#ffffff', k: '#111111' },
        { o: '#0e3430', s: '#70c8c0', l: '#d0fff8', r: '#f39a3a', w: '#ffffff', k: '#111111' }
    ],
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
    palettes: [
        { o: '#3a2418', s: '#d88a40', l: '#ffd08a', b: '#c8c0a8' },
        { o: '#2e1a10', s: '#a86a3a', l: '#e8b888', b: '#b8b0a0' },
        { o: '#3a3010', s: '#e8c040', l: '#fff0a0', b: '#d0c8b4' }
    ],
    faces: 'left'
};
