// The water's light (docs/adr/0018-tank-engine.md): thin lines where three slow, bent waves cancel out, and rings where
// the pointer passed, drawn as characters on a canvas about 15 times a second. A canvas, because a <pre> of 8,500
// characters cost a text layout per redraw. Decor only: aria-hidden, and blank under the words.
import type { Box } from './card.ts';
import { SURFACE } from './decor.ts';
import { MONO } from './render.ts';
import { screen } from './screen.ts';
import { RIPPLE_LIFE } from './sim.ts';
import { between } from './chance.ts';
import type { World } from './sim.ts';

/** A ring on the water, in character cells, and how long ago it started, in seconds. */
export interface Ring {
    column: number;
    row: number;
    age: number;
}

/** The glyphs, dimmest first: a cell lit less than a quarter shows nothing. */
const RAMP = ['.', '·', ':'] as const;
const DIMMEST = 0.25;
/** How fast a ring spreads, in columns per second. */
const RING_SPEED = 22;
/** A cell's height, in CSS pixels; its width is the font's. */
const CELL_HEIGHT = 18;
/** The first row under the surface: the rows above it stay dark. */
const FIRST_ROW = Math.ceil(SURFACE / CELL_HEIGHT);
/** The glyphs' font, the page's monospace with its fallbacks (MONO): the page loads it before the light measures a cell
 * (src/tank/tank.ts). */
export const FONT = `400 14px ${MONO}`;

/**
 * How lit one cell is, 0 to about 1: `column` and `row` count cells, `ratio` is a cell's height over its width, `rows`
 * the tank's height in cells (the light fades with depth), `t` the world's time.
 */
export function lightAt(
    column: number,
    row: number,
    t: number,
    ratio: number,
    rows: number,
    rings: readonly Ring[]
): number {
    const y = row * ratio;
    const time = t * 0.9;
    const a = column * 0.085 + Math.sin(y * 0.045 + time * 0.3) * 2.2 + time * 0.5;
    const b = y * 0.1 + Math.sin(column * 0.04 - time * 0.35) * 2.2 - time * 0.4;
    const c = (column - y) * 0.06 + time * 0.3;
    // Bright only where the three waves almost cancel out: thin lines
    let light = (1 - Math.abs((Math.sin(a) + Math.sin(b) + Math.sin(c)) / 3)) ** 16 * (1 - (0.5 * row) / rows);
    for (const ring of rings) {
        const off = Math.hypot(column - ring.column, (row - ring.row) * ratio) - ring.age * RING_SPEED;
        light += Math.exp(-(off * off) / 5) * Math.max(0, 1 - ring.age / RIPPLE_LIFE) * 0.9;
    }
    return light;
}

/** The glyph for a cell's light, or undefined when it stays dark. */
export function glyphFor(light: number): string | undefined {
    if (light < DIMMEST) return undefined;
    return RAMP[Math.min(RAMP.length - 1, Math.floor(((light - DIMMEST) / (1 - DIMMEST)) * RAMP.length))];
}

/** A run of the field's cells, by column and row, both ends in. */
interface Cells {
    left: number;
    top: number;
    right: number;
    bottom: number;
}

export interface Light {
    /** The tank's size and the words' box, which stays blank. Clears the canvas: draw again after. */
    layout(width: number, height: number, words: Box): void;
    /** Reads the colour again, after a change of theme. */
    recolour(): void;
    draw(world: World): void;
}

/** The light on `canvas`, or undefined when the browser gives no 2D context. */
export function createLight(canvas: HTMLCanvasElement): Light | undefined {
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    let width = 0;
    let height = 0;
    let cellWidth = 8.4;
    let blank: Cells = { left: 0, top: 0, right: -1, bottom: -1 };
    let colour = '';
    // Where in its slow waves the light starts, in seconds: drawn each visit, so no two pages open on the same lines
    const since = between(Math.random, 0, 600);

    return {
        layout(w, h, words) {
            width = w;
            height = h;
            // Pixels to match the screen's, up to 2 per CSS pixel; 1 on a phone, where faint dots need no more and a
            // sharp screen would give four times the pixels to draw about 15 times a second
            const dpr = screen() === 'phone' ? 1 : Math.min(2, window.devicePixelRatio || 1);
            canvas.width = Math.round(w * dpr);
            canvas.height = Math.round(h * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.font = FONT;
            ctx.textBaseline = 'top';
            cellWidth = ctx.measureText('x'.repeat(20)).width / 20;
            // The words' cells, with a margin, stay dark
            blank = {
                left: Math.floor((words.left - 30) / cellWidth),
                right: Math.ceil((words.left + words.width + 30) / cellWidth),
                top: Math.floor((words.top - 20) / CELL_HEIGHT),
                bottom: Math.ceil((words.top + words.height + 20) / CELL_HEIGHT)
            };
            colour = getComputedStyle(canvas).color;
        },
        recolour() {
            colour = getComputedStyle(canvas).color;
        },
        draw(world) {
            const columns = Math.ceil(width / cellWidth);
            const rows = Math.ceil(height / CELL_HEIGHT);
            const ratio = CELL_HEIGHT / cellWidth;
            const rings = world.ripples.map(({ x, y, t0 }) => ({
                column: x / cellWidth,
                row: y / CELL_HEIGHT,
                age: world.t - t0
            }));
            ctx.clearRect(0, 0, width, height);
            ctx.fillStyle = colour;
            for (let row = FIRST_ROW; row < rows; row++) {
                const under = row >= blank.top && row <= blank.bottom;
                for (let column = 0; column < columns; column++) {
                    if (under && column >= blank.left && column <= blank.right) continue;
                    const light = lightAt(column, row, world.t + since, ratio, rows, rings);
                    const glyph = glyphFor(light);
                    if (!glyph) continue;
                    ctx.globalAlpha = 0.45 + Math.min(1, light) * 0.55;
                    ctx.fillText(glyph, column * cellWidth, row * CELL_HEIGHT);
                }
            }
            ctx.globalAlpha = 1;
        }
    };
}
