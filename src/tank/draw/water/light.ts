// The water's light (docs/adr/0018-tank-engine.md): thin lines where three slow, bent waves cancel out, and rings where
// the pointer passed, drawn as characters on a canvas about 15 times a second. A canvas, because a <pre> of 8,500
// characters cost a text layout per redraw. Decor only: aria-hidden, and blank under the words.
import { SURFACE } from '../../screen/bounds.ts';
import { MONO } from '../../world/glyphs.ts';
import { device } from '../../screen/screen.ts';
import { within } from '../../world/chance.ts';
import type { Random, Range } from '../../world/chance.ts';
import type { Box, World } from '../../world/sim.ts';

/** A ring on the water: where it started, in character cells, and how long ago, in seconds; how fast it spreads, in
 * columns a second; how bright its edge is at its start, and how many seconds it takes to fade. */
export interface Ring {
    column: number;
    row: number;
    age: number;
    speed: number;
    light: number;
    life: number;
}

/** The glyphs, dimmest first: a cell lit less than a quarter shows nothing. */
const RAMP = ['.', '·', ':'] as const;
const DIMMEST = 0.25;
/** A cell's height, in CSS pixels; its width is the font's. */
const CELL_HEIGHT = 18;
/** The first row under the surface: the rows above it stay dark. */
const FIRST_ROW = Math.ceil(SURFACE / CELL_HEIGHT);
/** A cell's width, in CSS pixels, until the font is measured. */
const CELL_WIDTH = 8.4;
/** The dark margin round the words, in CSS pixels, across and down. */
const WORDS_MARGIN = { across: 30, down: 20 } as const;
/** A glyph's opacity: `base` at the faintest, up to `base + gain` at full light. */
const ALPHA = { base: 0.45, gain: 0.55 } as const;
/** How the light fades down the tank: its opacity at each stop, by share of the tank's height, straight between them,
 * none above the first or below the last. As the CSS mask on the canvas had it; drawn into each glyph instead, as a
 * mask on a layer redrawn 15 times a second costs a pass of its own at each frame. */
const MASK = [
    { at: 0.03, alpha: 0 },
    { at: 0.12, alpha: 1 },
    { at: 0.55, alpha: 0.4 },
    { at: 0.85, alpha: 0 }
] as const;
/** Where in its cell a glyph's ink sits, down from the cell's top, in CSS pixels: the mask is read there. */
const GLYPH_MIDDLE = 8;
/** How many opacities a glyph takes, its light's and the mask's together, each rounded to the nearest: a draw sets each
 * once, not once a cell. At 32, a glyph is at most 1/64 off, 4 shades in 255 at most. */
const LEVELS = 32;

/** The mask's opacity at `share` of the tank's height (MASK). */
export function maskAt(share: number): number {
    const below = MASK.findIndex((stop) => stop.at > share);
    if (below <= 0) return 0;
    const from = MASK[below - 1]!;
    const to = MASK[below]!;
    return from.alpha + ((share - from.at) / (to.at - from.at)) * (to.alpha - from.alpha);
}

/**
 * What the light is drawn from, once a visit, so no two visits open on the same lines drifting the same way. Three
 * waves cross the water: one along the columns, one down the rows, one on the slant. `along` is how fast each turns
 * per cell, in radians; the first two sway, bent by `bend` radians as a slower wave of `sway` radians per cell passes
 * across them, at `swaySpeed`; each drifts at `drift`. Speeds are in radians per second of the light's time, `pace`
 * times the world's, and each comes either way (the way today's light took at a draw of 0.5 and above). The lines lie
 * where the three cancel out, thinner as `sharp` grows; they fade by `fade` at the bottom. A ring is `ring` cells
 * wide; the light starts `since` seconds into its waves. Each range's middle is the light as it was approved.
 */
const LIGHT = {
    pace: 0.9,
    across: { along: [0.068, 0.102], sway: [0.036, 0.054], swaySpeed: [0.24, 0.36], drift: [0.4, 0.6], way: 1 },
    down: { along: [0.08, 0.12], sway: [0.032, 0.048], swaySpeed: [0.28, 0.42], drift: [0.32, 0.48], way: -1 },
    slant: { along: [0.048, 0.072], drift: [0.24, 0.36], way: 1 },
    bend: [1.8, 2.6],
    sharp: [14, 18],
    fade: 0.5,
    ring: [4, 6],
    since: [0, 600]
} as const;

/** A wave of the light, as drawn: radians per cell, radians per second of the light's time. */
interface Wave {
    along: number;
    sway: number;
    swaySpeed: number;
    drift: number;
}

/** The light's waves for one visit, drawn within LIGHT. */
export interface Waves {
    across: Wave;
    down: Wave;
    slant: Wave;
    bend: number;
    sharp: number;
    ring: number;
    since: number;
}

/** A speed within `range`, its way `way` or, at a draw under a half, the other. */
const speed = (random: Random, range: Range, way: number) => within(random, range) * (random() < 0.5 ? -way : way);

/** Draws the light's waves for a visit, within LIGHT. */
export function drawWaves(random: Random): Waves {
    const wave = (kind: { along: Range; sway?: Range; swaySpeed?: Range; drift: Range; way: number }): Wave => ({
        along: within(random, kind.along),
        sway: kind.sway ? within(random, kind.sway) : 0,
        swaySpeed: kind.swaySpeed ? speed(random, kind.swaySpeed, kind.way) : 0,
        drift: speed(random, kind.drift, kind.way)
    });
    return {
        across: wave(LIGHT.across),
        down: wave(LIGHT.down),
        slant: wave(LIGHT.slant),
        bend: within(random, LIGHT.bend),
        sharp: within(random, LIGHT.sharp),
        ring: within(random, LIGHT.ring),
        since: within(random, LIGHT.since)
    };
}

/** The glyphs' font, the page's monospace with its fallbacks (MONO): the page loads it before the light measures a cell
 * (src/tank/tank.ts). */
export const FONT = `400 14px ${MONO}`;

/**
 * How lit each cell is, 0 to about 1, in a field of `columns` by `rows` cells (the light fades with depth) at the
 * world's time `t`: `ratio` is a cell's height over its width, `rings` the rings on the water, `waves` the visit's.
 * What depends on the row alone or the column alone (two of the five sines, the fade) is worked out once here, not once
 * a cell; the function returned takes a cell by its column and row, both within the field.
 */
export function lightField(
    t: number,
    ratio: number,
    columns: number,
    rows: number,
    rings: readonly Ring[],
    waves: Waves
): (column: number, row: number) => number {
    const { across, down, slant, bend } = waves;
    const time = (t + waves.since) * LIGHT.pace;
    const drift = { across: time * across.drift, down: time * down.drift, slant: time * slant.drift };
    // By row: its height in columns' widths, the across wave's sway, the down wave's run, the fade
    const ys = Float64Array.from({ length: rows }, (_, row) => row * ratio);
    const rowSway = ys.map((y) => Math.sin(y * across.sway + time * across.swaySpeed) * bend);
    const rowRun = ys.map((y) => y * down.along);
    const fades = Float64Array.from({ length: rows }, (_, row) => 1 - (LIGHT.fade * row) / rows);
    // By column: the across wave's run, the down wave's sway
    const columnRun = Float64Array.from({ length: columns }, (_, column) => column * across.along);
    const columnSway = Float64Array.from(
        { length: columns },
        (_, column) => Math.sin(column * down.sway + time * down.swaySpeed) * bend
    );
    return (column, row) => {
        const y = ys[row]!;
        const a = columnRun[column]! + rowSway[row]! + drift.across;
        const b = rowRun[row]! + columnSway[column]! + drift.down;
        const c = (column - y) * slant.along + drift.slant;
        // Bright only where the three waves almost cancel out: thin lines
        let light = (1 - Math.abs((Math.sin(a) + Math.sin(b) + Math.sin(c)) / 3)) ** waves.sharp * fades[row]!;
        for (const ring of rings) {
            const off = Math.hypot(column - ring.column, (row - ring.row) * ratio) - ring.age * ring.speed;
            light += Math.exp(-(off * off) / waves.ring) * Math.max(0, 1 - ring.age / ring.life) * ring.light;
        }
        return light;
    };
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
    draw(world: Pick<World, 't' | 'ripples'>): void;
}

/** The light on `canvas`, `density` of its pixels to a CSS pixel, by default as the screen asks; or undefined when the
 * browser gives no 2D context. */
export function createLight(canvas: HTMLCanvasElement, density?: number): Light | undefined {
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    let width = 0;
    let height = 0;
    let cellWidth = CELL_WIDTH;
    let blank: Cells = { left: 0, top: 0, right: -1, bottom: -1 };
    let colour = '';
    // Drawn each visit, so no two pages open on the same lines
    const waves = drawWaves(Math.random);
    // A draw's lit cells, by opacity level (0 to LEVELS): their glyphs, and their places as x then y. Kept between
    // draws
    const levels = Array.from({ length: LEVELS + 1 }, () => ({ glyphs: [] as string[], places: [] as number[] }));

    return {
        layout(w, h, words) {
            width = w;
            height = h;
            // Pixels to match the screen's, up to 2 per CSS pixel; 1 on a phone either way up, where faint dots need no
            // more and a sharp screen would give four times the pixels to draw about 15 times a second
            const dpr = density ?? (device() === 'phone' ? 1 : Math.min(2, window.devicePixelRatio || 1));
            canvas.width = Math.round(w * dpr);
            canvas.height = Math.round(h * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.font = FONT;
            ctx.textBaseline = 'top';
            cellWidth = ctx.measureText('x'.repeat(20)).width / 20;
            // The words' cells, with a margin, stay dark
            blank = {
                left: Math.floor((words.left - WORDS_MARGIN.across) / cellWidth),
                right: Math.ceil((words.left + words.width + WORDS_MARGIN.across) / cellWidth),
                top: Math.floor((words.top - WORDS_MARGIN.down) / CELL_HEIGHT),
                bottom: Math.ceil((words.top + words.height + WORDS_MARGIN.down) / CELL_HEIGHT)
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
            const rings = world.ripples.map((ring) => ({
                column: ring.x / cellWidth,
                row: ring.y / CELL_HEIGHT,
                age: world.t - ring.t0,
                speed: ring.speed / cellWidth,
                light: ring.light,
                life: ring.life
            }));
            const lightAt = lightField(world.t, ratio, columns, rows, rings, waves);
            for (const level of levels) {
                level.glyphs.length = 0;
                level.places.length = 0;
            }
            for (let row = FIRST_ROW; row < rows; row++) {
                // The mask at the glyphs' middle; a row it hides is not drawn
                const mask = maskAt((row * CELL_HEIGHT + GLYPH_MIDDLE) / height);
                if (mask === 0) continue;
                const under = row >= blank.top && row <= blank.bottom;
                for (let column = 0; column < columns; column++) {
                    if (under && column >= blank.left && column <= blank.right) continue;
                    const light = lightAt(column, row);
                    const glyph = glyphFor(light);
                    if (!glyph) continue;
                    const at = Math.round((ALPHA.base + Math.min(1, light) * ALPHA.gain) * mask * LEVELS);
                    if (at === 0) continue;
                    const level = levels[at]!;
                    level.glyphs.push(glyph);
                    level.places.push(column * cellWidth, row * CELL_HEIGHT);
                }
            }
            // One opacity at a time: the cells never overlap, so the order they are drawn in shows nowhere
            ctx.clearRect(0, 0, width, height);
            ctx.fillStyle = colour;
            for (const [at, { glyphs, places }] of levels.entries()) {
                if (glyphs.length === 0) continue;
                ctx.globalAlpha = at / LEVELS;
                for (let cell = 0; cell < glyphs.length; cell++)
                    ctx.fillText(glyphs[cell]!, places[cell * 2]!, places[cell * 2 + 1]!);
            }
            ctx.globalAlpha = 1;
        }
    };
}
