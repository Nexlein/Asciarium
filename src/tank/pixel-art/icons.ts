// The icons in pixels: the maker's (docs/adr/0034-make-a-fish-on-the-fish.md), a die for a fish drawn at random, any
// of its six faces; a box with an arrow out of it for the links, as links out are drawn everywhere; a pencil by the
// name; a whole fish for one colour everywhere. An arrow down into a tray, to take a fish away, and what as: a
// picture, a sticker, text (docs/adr/0087-share-and-take-a-fish-away.md); one up out of it, to share the fish just made
// (docs/adr/0073-share-the-fish-just-made.md), crumbs falling, to feed the fish
// (docs/adr/0038-feeding-the-fish.md), and two sheets, one over the other, to copy a fish's link, a tick once copied
// and a cross when the browser refuses (docs/adr/0039-a-link-to-a-fish.md). Each in the colour around it ('o', TONES in
// rows.ts), put in the page by motifArt (svg.ts). Pure: no page.
import { drawn } from './rows.ts';
import type { Rows } from './rows.ts';

/** A die's side, in pixels: an edge with its corners cut, and room inside for three rows of pips. */
const DIE_SIDE = 9;

/** Each face's pips, as the die's middle shows them: three rows of three places, on its pixels 2, 4 and 6. */
const PIPS = {
    1: ['...', '.o.', '...'],
    2: ['o..', '...', '..o'],
    3: ['o..', '.o.', '..o'],
    4: ['o.o', '...', 'o.o'],
    5: ['o.o', '.o.', 'o.o'],
    6: ['o.o', 'o.o', 'o.o']
} as const satisfies Record<number, Rows>;

/** A die's face: the number of its pips. */
export type DieFace = keyof typeof PIPS;

export const DIE_FACES = [1, 2, 3, 4, 5, 6] as const satisfies readonly DieFace[];

/** The die showing this face. */
export function die(face: DieFace): Rows {
    const last = DIE_SIDE - 1;
    return drawn(DIE_SIDE, DIE_SIDE, (x, y) => {
        const edge = x === 0 || y === 0 || x === last || y === last;
        const corner = (x === 0 || x === last) && (y === 0 || y === last);
        const pip = x % 2 === 0 && y % 2 === 0 && PIPS[face][y / 2 - 1]?.[x / 2 - 1] === 'o';
        return (edge && !corner) || pip ? 'o' : '.';
    });
}

/** A box open at its top right, and an arrow leaving it there. */
export const LINK_OUT: Rows = [
    'ooo..oooo',
    'o......oo',
    'o.....o.o',
    'o....o..o',
    'o...o....',
    'o..o....o',
    'o.......o',
    'o.......o',
    'ooooooooo'
];

/** A pencil on the slant, its point down at the left. */
export const PENCIL: Rows = ['....oo.', '...o..o', '..o..o.', '.o..o..', 'o..o...', 'o.o....', 'oo.....'];

/** A fish all of one colour, facing right, its eye left clear. */
export const WHOLE_FISH: Rows = [
    '.....ooo....',
    'o..oooooo...',
    'oooooooo.oo.',
    'oooooooooooo',
    'o..oooooooo.',
    '.....ooo....'
];

/** An arrow pointing down into an open tray, as downloads are drawn everywhere. */
export const DOWNLOAD: Rows = [
    '....o....',
    '....o....',
    '....o....',
    '.o..o..o.',
    '..o.o.o..',
    '...ooo...',
    'o...o...o',
    'o.......o',
    'ooooooooo'
];

/** A picture in its frame: the sun over two hills. */
export const PICTURE: Rows = [
    'ooooooooo',
    'o.......o',
    'o.oo....o',
    'o.oo....o',
    'o.....o.o',
    'o..o.oooo',
    'o.ooooooo',
    'ooooooooo',
    'ooooooooo'
];

/** A sticker, its corner peeling off. */
export const STICKER: Rows = [
    '.ooooooo.',
    'o.......o',
    'o.......o',
    'o.......o',
    'o.......o',
    'o....oooo',
    'o....o.o.',
    'o....oo..',
    '.ooooo...'
];

/** Lines of text, the last one short. */
export const TEXT: Rows = [
    '.........',
    'ooooooooo',
    '.........',
    'ooooooo..',
    '.........',
    'ooooooooo',
    '.........',
    'oooo.....',
    '.........'
];

/** An arrow pointing up out of an open box, as sharing is drawn on phones. */
export const SHARE: Rows = [
    '....o....',
    '...ooo...',
    '..o.o.o..',
    '....o....',
    'ooo.o.ooo',
    'o...o...o',
    'o.......o',
    'o.......o',
    'ooooooooo'
];

/** Two sheets, the front one over the back one, as copying is drawn everywhere. */
export const COPY: Rows = [
    'oooooo...',
    'o....o...',
    'o....o...',
    'o..oooooo',
    'o..o....o',
    'oooo....o',
    '...o....o',
    '...o....o',
    '...oooooo'
];

/** A tick: done. */
export const COPIED: Rows = [
    '.........',
    '........o',
    '.......oo',
    '......oo.',
    'o....oo..',
    'oo..oo...',
    '.oooo....',
    '..oo.....',
    '.........'
];

/** A cross: refused. */
export const NOT_COPIED: Rows = [
    '.........',
    '.oo...oo.',
    '.ooo.ooo.',
    '..ooooo..',
    '...ooo...',
    '..ooooo..',
    '.ooo.ooo.',
    '.oo...oo.',
    '.........'
];

/** Crumbs falling, scattered as a pinch is. */
export const FOOD: Rows = [
    '.oo......',
    '.oo...oo.',
    '......oo.',
    '...oo....',
    '...oo....',
    'oo.....oo',
    'oo.....oo',
    '....oo...',
    '....oo...'
];
