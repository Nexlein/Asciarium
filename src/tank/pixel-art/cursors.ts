// The tank's own cursors (docs/adr/0041-the-tank-s-cursors.md): pixel art like its icons, for a mouse on the water
// (an arrow), over a fish (a hook, as if to catch it) and feeding (the Feed button's crumbs). Each in the theme's ink,
// outlined in its --bg so that it reads on the water and on a fish, as an SVG file at the page's size and one at twice it, for
// screens of high density: scripts/cursors.ts writes them to public/cursors/, src/styles/tank.css names them. Pure:
// no page.
import type { Theme } from '../../ui/themes.ts';
import { THEME_COLORS, THEME_INK } from '../../ui/themes.ts';
import { FOOD } from './icons.ts';
import { PIXEL, pathsOf } from './rows.ts';
import type { Rows } from './rows.ts';

/** Where the cursors are served from, in public/. */
export const CURSOR_DIR = 'cursors';

/** A cursor's drawing, in the ink ('o'), and its hot spot: the pixel that points, from the top left. */
interface Drawing {
    rows: Rows;
    hot: readonly [x: number, y: number];
    /** The system's cursor when the file cannot be had. */
    fallback: string;
}

/** An arrow, its tip the hot spot. */
const ARROW: Rows = [
    'o.......',
    'oo......',
    'ooo.....',
    'oooo....',
    'ooooo...',
    'oooooo..',
    'ooooooo.',
    'oooooooo',
    'oooo....',
    'oo.oo...',
    'o..oo...',
    '....oo..',
    '....oo..'
];

/** A fish hook hung from its eye, its point the hot spot. */
const HOOK: Rows = [
    '....ooo',
    '....o.o',
    '....ooo',
    '.....o.',
    '.....o.',
    '.....o.',
    'o....o.',
    'oo...o.',
    'o....o.',
    'o....o.',
    '.o..o..',
    '..oo...'
];

/** Each cursor: on the water, over a fish, and feeding, the pinch falling about its middle. */
const DRAWINGS = {
    water: { rows: ARROW, hot: [0, 0], fallback: 'auto' },
    fish: { rows: HOOK, hot: [0, 6], fallback: 'auto' },
    food: { rows: FOOD, hot: [4, 4], fallback: 'crosshair' }
} as const satisfies Record<string, Drawing>;

/** Where the cursor is: on the water, over a fish, or feeding. */
export type CursorMode = keyof typeof DRAWINGS;

export const CURSOR_MODES = Object.keys(DRAWINGS) as readonly CursorMode[];

/** The densities each cursor is drawn at: the page's pixels, and twice as many. */
const DENSITIES = [1, 2] as const;

type Density = (typeof DENSITIES)[number];

/** `rows` a pixel wider on every side, each clear pixel by the ink, even across a corner, an outline ('w'). */
export function outlined(rows: Rows): Rows {
    const inked = (x: number, y: number) => rows[y]?.[x] === 'o';
    const wide = rows[0]!.length + 2;
    return Array.from({ length: rows.length + 2 }, (_row, y) =>
        Array.from({ length: wide }, (_column, x) => {
            if (inked(x - 1, y - 1)) return 'o';
            const near = [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => inked(x - 1 + dx, y - 1 + dy)));
            return near ? 'w' : '.';
        }).join('')
    );
}

/** A cursor's drawing as its files show it, outlined, and its hot spot in it. */
export function cursorDrawing(mode: CursorMode): { rows: Rows; hot: readonly [x: number, y: number] } {
    const { rows, hot } = DRAWINGS[mode];
    return { rows: outlined(rows), hot: [hot[0] + 1, hot[1] + 1] };
}

/** A cursor's file name at a density: `fish-midnight.svg`, `fish-midnight-2x.svg`. */
export function cursorFile(mode: CursorMode, theme: Theme, density: Density): string {
    return `${mode}-${theme}${density === 1 ? '' : `-${density}x`}.svg`;
}

/** A cursor as an SVG file: square pixels, each PIXEL page pixels wide at density 1, in the theme's ink over its
 * --bg. */
function cursorSvg(mode: CursorMode, theme: Theme, density: Density): string {
    const { rows } = cursorDrawing(mode);
    const side = PIXEL * density;
    const colours: Record<string, string> = { o: THEME_INK[theme], w: THEME_COLORS[theme] };
    const paths = [...pathsOf(rows)].map(([letter, d]) => `<path fill="${colours[letter]}" d="${d}"/>`).join('');
    const [wide, high] = [rows[0]!.length, rows.length];
    return (
        `<svg xmlns="http://www.w3.org/2000/svg" width="${wide * side}" height="${high * side}" ` +
        `viewBox="0 0 ${wide} ${high}" shape-rendering="crispEdges">${paths}</svg>\n`
    );
}

/** Every cursor file, by name: each cursor in each theme at each density. */
export function cursorFiles(themes: readonly Theme[]): Map<string, string> {
    return new Map(
        CURSOR_MODES.flatMap((mode) =>
            themes.flatMap((theme) =>
                DENSITIES.map((density) => [cursorFile(mode, theme, density), cursorSvg(mode, theme, density)] as const)
            )
        )
    );
}

/** A cursor's value for CSS: its two files by density, its hot spot in the middle of its pixel, in page pixels, then
 * the system's cursor. The page's stylesheet holds it as it is (tests check it). */
export function cursorValue(mode: CursorMode, theme: Theme): string {
    const [x, y] = cursorDrawing(mode).hot.map((at) => at * PIXEL + PIXEL / 2);
    const files = DENSITIES.map((density) => `url('/${CURSOR_DIR}/${cursorFile(mode, theme, density)}') ${density}x`);
    return `image-set(${files.join(', ')}) ${x} ${y}, ${DRAWINGS[mode].fallback}`;
}
