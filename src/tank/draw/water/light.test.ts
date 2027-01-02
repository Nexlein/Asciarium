import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLight, drawWaves, glyphFor, lightField, maskAt } from './light.ts';
import type { Ring, Waves } from './light.ts';
import { seeded } from '../../world/chance.ts';
import { mediaOf } from '../../screen/fixture.ts';
import { SURFACE } from '../../screen/bounds.ts';

/** A window of 1,440 by 900 CSS pixels in cells of 8.4 by 18 */
const COLUMNS = 170;
const ROWS = 50;
const RATIO = 18 / 8.4;

/** The light as approved: each wave at the middle of its range. */
const MIDDLE = drawWaves(() => 0.5);

/** A usual ring: 22 columns a second, and the same on the page, in pixels. */
const RING = { speed: 22, light: 0.9, life: 3.5 };
const RIPPLE = { ...RING, speed: 22 * 8.4 };

/** Every cell's light at time `t`, without rings, row by row. */
function field(t: number, waves = MIDDLE): number[][] {
    const lightAt = lightField(t, RATIO, COLUMNS, ROWS, [], waves);
    return Array.from({ length: ROWS }, (_, row) =>
        Array.from({ length: COLUMNS }, (__, column) => lightAt(column, row))
    );
}

/** Visits' waves, each drawn from a seed of its own. */
const VISITS: Waves[] = Array.from({ length: 40 }, (_, seed) => drawWaves(seeded(seed)));

/** Draws in turn from these values, round and round. */
const turns =
    (...values: number[]) =>
    () => {
        const value = values[0]!;
        values.push(values.shift()!);
        return value;
    };

/** The light at its ranges' corners: every draw the least, every one the most, and each way in turn, the thickest
 * lines and the busiest. */
const CORNERS: Waves[] = [() => 0, () => 0.9999, turns(0, 0.9), turns(0.9, 0), turns(0, 0.9999)].map(drawWaves);

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

describe('the light field', () => {
    it('lights thin lines: a tenth of the cells or so, at any time, on any visit, at the corners of its ranges too', () => {
        for (const waves of [MIDDLE, ...CORNERS, ...VISITS.slice(0, 8)])
            for (const t of [0, 3, 10, 60]) {
                const cells = field(t, waves).flat();
                const lit = cells.filter((light) => glyphFor(light) !== undefined).length / cells.length;
                expect(lit).toBeGreaterThan(0.05);
                expect(lit).toBeLessThan(0.2);
            }
    });

    it('draws each visit its own waves, each within its range, either way', () => {
        const bounds = {
            along: [0.048, 0.12],
            sway: [0, 0.054],
            swaySpeed: [0, 0.42],
            drift: [0.24, 0.6]
        } as const;
        for (const waves of VISITS) {
            for (const wave of [waves.across, waves.down, waves.slant])
                for (const [key, [least, most]] of Object.entries(bounds)) {
                    const value = Math.abs(wave[key as keyof typeof bounds]);
                    expect(value).toBeGreaterThanOrEqual(least);
                    expect(value).toBeLessThanOrEqual(most);
                }
            expect(waves.bend).toBeGreaterThanOrEqual(1.8);
            expect(waves.bend).toBeLessThanOrEqual(2.6);
            expect(waves.sharp).toBeGreaterThanOrEqual(14);
            expect(waves.sharp).toBeLessThanOrEqual(18);
            expect(waves.ring).toBeGreaterThanOrEqual(4);
            expect(waves.ring).toBeLessThanOrEqual(6);
            expect(waves.since).toBeGreaterThanOrEqual(0);
            expect(waves.since).toBeLessThanOrEqual(600);
        }
        // Each wave drifts both ways over the visits, and no two visits draw the same light
        for (const kind of ['across', 'down', 'slant'] as const)
            expect(new Set(VISITS.map((waves) => Math.sign(waves[kind].drift)))).toEqual(new Set([1, -1]));
        expect(new Set(VISITS.map((waves) => waves.across.along)).size).toBe(VISITS.length);
    });

    it('keeps the approved light at the middle of each range', () => {
        expect(MIDDLE.across).toEqual({
            along: expect.closeTo(0.085),
            sway: expect.closeTo(0.045),
            swaySpeed: expect.closeTo(0.3),
            drift: expect.closeTo(0.5)
        });
        expect(MIDDLE.down.drift).toBeCloseTo(-0.4);
        expect(MIDDLE.down.swaySpeed).toBeCloseTo(-0.35);
        expect([MIDDLE.bend, MIDDLE.sharp, MIDDLE.ring, MIDDLE.since]).toEqual([expect.closeTo(2.2), 16, 5, 300]);
    });

    it('fades with depth', () => {
        const rows = field(10);
        expect(mean(rows.slice(2, 12).flat())).toBeGreaterThan(1.5 * mean(rows.slice(-10).flat()));
    });

    it('moves with time', () => {
        expect(field(5)).not.toEqual(field(0));
    });
});

describe('a ring', () => {
    const centre = { column: 80, row: 25 };
    /** What a ring of age `age`, in its ways or the usual ones, adds to the cell `columns` to the right of its
     * centre. */
    const added = (columns: number, age: number, ways: Partial<Ring> = {}) =>
        lightField(
            7,
            RATIO,
            COLUMNS,
            ROWS,
            [{ ...centre, age, ...RING, ...ways }],
            MIDDLE
        )(centre.column + columns, centre.row) -
        lightField(7, RATIO, COLUMNS, ROWS, [], MIDDLE)(centre.column + columns, centre.row);

    it('lights its edge as it spreads, not its middle', () => {
        // 22 columns a second: 11 columns out after half a second
        expect(added(11, 0.5)).toBeGreaterThan(0.5);
        expect(added(0, 0.5)).toBeLessThan(0.01);
        expect(added(22, 1)).toBeGreaterThan(0.5);
        // A slower one, not as far
        expect(added(8, 0.5, { speed: 16 })).toBeGreaterThan(0.5);
    });

    it('fades, and is gone after its life', () => {
        expect(added(44, 2)).toBeLessThan(added(22, 1));
        expect(added(44, 2, { life: 2.8 })).toBeLessThan(added(44, 2));
        expect(added(Math.round(22 * RING.life), RING.life)).toBe(0);
    });

    it('starts as bright as it is drawn', () => {
        expect(added(11, 0.5, { light: 0.45 })).toBeCloseTo(added(11, 0.5) / 2, 9);
    });
});

describe('a glyph', () => {
    it('stays dark under a quarter, then brightens with the light', () => {
        expect(glyphFor(0)).toBeUndefined();
        expect(glyphFor(0.24)).toBeUndefined();
        expect(glyphFor(0.25)).toBe('.');
        expect(glyphFor(0.6)).toBe('·');
        expect(glyphFor(0.9)).toBe(':');
        expect(glyphFor(1.8)).toBe(':');
    });
});

/**
 * The light on a made-up canvas, on a screen of `density` pixels per CSS pixel, a finger its pointer when `touch`. The
 * function it returns lays it out in a window of the size given, and reports the canvas's pixels and the scale it
 * draws at.
 */
function lightOn(density: number, touch = false) {
    const size = { width: 0, height: 0, touch };
    vi.stubGlobal('window', { devicePixelRatio: density, matchMedia: mediaOf(size) });
    vi.stubGlobal('getComputedStyle', () => ({ color: 'rgb(255, 255, 255)' }));
    let scale = 0;
    const context = {
        setTransform: (x: number) => {
            scale = x;
        },
        measureText: (text: string) => ({ width: text.length * 8.4 })
    };
    const canvas = { width: 0, height: 0, getContext: () => context };
    const light = createLight(canvas as unknown as HTMLCanvasElement);
    if (!light) throw new Error('no light');
    return (width: number, height: number) => {
        Object.assign(size, { width, height });
        light.layout(width, height, { left: 0, top: 0, width: 0, height: 0 });
        return `${canvas.width}x${canvas.height} at ${scale}`;
    };
}

describe('the canvas', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('matches a sharp screen up to 2 pixels per CSS pixel', () => {
        expect(lightOn(1)(1280, 800)).toBe('1280x800 at 1');
        expect(lightOn(1.5)(1280, 800)).toBe('1920x1200 at 1.5');
        expect(lightOn(3)(1280, 800)).toBe('2560x1600 at 2');
    });

    it('takes 1 pixel per CSS pixel on a phone, and the sharp screen back when the window widens again', () => {
        const layOut = lightOn(2.625);
        expect(layOut(1280, 800)).toBe('2560x1600 at 2');
        expect(layOut(412, 915)).toBe('412x915 at 1');
        expect(layOut(1280, 800)).toBe('2560x1600 at 2');
    });

    it('takes 1 pixel per CSS pixel on a phone on its side too, wide to the styles; a short window with a mouse stays sharp', () => {
        expect(lightOn(2.625, true)(915, 412)).toBe('915x412 at 1');
        expect(lightOn(2)(915, 412)).toBe('1830x824 at 2');
    });
});

/** A short fingerprint of numbers, bit for bit: FNV-1a over their 64-bit floats. */
function fingerprint(numbers: Iterable<number>): string {
    let hash = 0x811c9dc5;
    for (const byte of new Uint8Array(Float64Array.from(numbers).buffer)) hash = Math.imul(hash ^ byte, 0x01000193);
    return (hash >>> 0).toString(16).padStart(8, '0');
}

/** Two rings, one young near the top left, one old further in, in cells and seconds. */
const RINGS: Ring[] = [
    { column: 40, row: 20, age: 0.6, ...RING },
    { column: 10, row: 5, age: 1.9, ...RING }
];

/** Fields of visits' waves: a wide screen's, a phone's with rings, a narrow font's with rings, late in the visit. */
const FIELDS = [
    { seed: 1, columns: 229, rows: 60, ratio: 18 / 8.4, t: 0, rings: [] },
    { seed: 2, columns: 49, rows: 51, ratio: 18 / 8.4, t: 3.7, rings: RINGS },
    { seed: 3, columns: 109, rows: 23, ratio: 18 / 7.8, t: 61.25, rings: RINGS }
];

/** What a canvas is drawn with: a light of the seed's waves, laid out to a tank with words in it, drawn at `t`. */
const DRAWS = [
    { seed: 4, width: 1920, height: 1080, words: { left: 760, top: 400, width: 400, height: 200 }, t: 2, ripples: [] },
    {
        seed: 5,
        width: 412,
        height: 915,
        words: { left: 20, top: 300, width: 372, height: 240 },
        t: 30.5,
        ripples: [{ x: 200, y: 600, t0: 29.9, ...RIPPLE }]
    },
    {
        seed: 6,
        width: 844,
        height: 390,
        words: { left: 200, top: 100, width: 444, height: 150 },
        t: 600,
        ripples: [
            { x: 100, y: 200, t0: 599, ...RIPPLE },
            { x: 700, y: 300, t0: 598.4, ...RIPPLE }
        ]
    }
];

// Pinned from the light as it was drawn before lightField worked out its terms by row and by column once a draw
// (lightAt, once a cell): the same numbers, to 12 decimals. A change to the light itself changes them, on purpose. Not
// bit for bit: `**` rounds its last bit as the platform's C library does, so Linux and Windows part by 1e-16 in a few
// cells. 12 is the most decimals that leave every cell here over 3 such bits from rounding the other way
describe('the light as drawn', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('lights each cell as before its terms by row and by column were worked out once a draw', () => {
        const fields = FIELDS.map(({ seed, columns, rows, ratio, t, rings }) => {
            const lightAt = lightField(t, ratio, columns, rows, rings, drawWaves(seeded(seed)));
            return fingerprint(
                Array.from({ length: rows * columns }, (_, cell) =>
                    Math.round(lightAt(cell % columns, Math.floor(cell / columns)) * 1e12)
                )
            );
        });
        expect(fields).toEqual(['2862669c', '14070377', '5699c03b']);
    });

    // Pinned since the mask went into each glyph's opacity, rounded to LEVELS: the test after checks each glyph
    // against its light
    it('draws the same glyphs, as bright, in the same places', () => {
        expect(DRAWS.map((draw) => drawn(draw).pinned)).toEqual(['1375 2f775363', '246 eb6465d6', '141 3afda3a3']);
    });

    it.each(DRAWS)(
        'draws each glyph of its cell, as bright as its light under the mask, to 1/64, and every cell it shows (seed $seed)',
        (draw) => {
            const columns = Math.ceil(draw.width / 8.4);
            const rows = Math.ceil(draw.height / 18);
            const lightAt = lightField(
                draw.t,
                18 / 8.4,
                columns,
                rows,
                draw.ripples.map(({ x, y, t0 }) => ({ column: x / 8.4, row: y / 18, age: draw.t - t0, ...RING })),
                drawWaves(seeded(draw.seed))
            );
            /** A cell's opacity under the mask, as drawn: its light's, faded at the glyph's middle. */
            const alphaAt = (light: number, row: number) =>
                (0.45 + Math.min(1, light) * 0.55) * maskAt((row * 18 + 8) / draw.height);
            const { calls } = drawn(draw);
            for (const { alpha, glyph, x, y } of calls) {
                const light = lightAt(Math.round(x / 8.4), y / 18);
                expect(glyph).toBe(glyphFor(light));
                expect(Math.abs(alpha - alphaAt(light, y / 18))).toBeLessThan(1 / 64 + 1e-9);
            }
            // Every cell under the surface and off the words' box (30 px across, 20 down round it), lit, and not so
            // faded it rounds to nothing: none left out
            const { left, top, width, height } = draw.words;
            const blank = {
                left: Math.floor((left - 30) / 8.4),
                right: Math.ceil((left + width + 30) / 8.4),
                top: Math.floor((top - 20) / 18),
                bottom: Math.ceil((top + height + 20) / 18)
            };
            let shown = 0;
            for (let row = Math.ceil(SURFACE / 18); row < rows; row++)
                for (let column = 0; column < columns; column++) {
                    const words = row >= blank.top && row <= blank.bottom && column >= blank.left;
                    if (words && column <= blank.right) continue;
                    const light = lightAt(column, row);
                    if (glyphFor(light) && Math.round(alphaAt(light, row) * 32) > 0) shown++;
                }
            expect(calls).toHaveLength(shown);
        }
    );

    it.each(DRAWS)('draws nothing the mask hides, at the top or under its last stop (seed $seed)', (draw) => {
        const { calls, alphas } = drawn(draw);
        expect(calls.length).toBeGreaterThan(100);
        for (const { y } of calls) {
            expect(maskAt((y + 8) / draw.height)).toBeGreaterThan(0);
            expect(y + 8).toBeLessThan(draw.height * 0.85);
        }
        // One opacity set for each level drawn, and once more back to 1: not one a cell
        expect(alphas).toBeLessThanOrEqual(34);
    });
});

/** A draw of DRAWS on a made-up canvas: each glyph drawn, how many times the opacity was set, and a fingerprint. */
function drawn({ seed, width, height, words, t, ripples }: (typeof DRAWS)[number]) {
    vi.stubGlobal('window', { devicePixelRatio: 1, matchMedia: () => ({ matches: false }) });
    vi.stubGlobal('getComputedStyle', () => ({ color: 'rgb(255, 255, 255)' }));
    vi.spyOn(Math, 'random').mockImplementation(seeded(seed));
    const calls: { alpha: number; glyph: string; x: number; y: number }[] = [];
    let alpha = 1;
    let alphas = 0;
    const context = {
        set globalAlpha(value: number) {
            alpha = value;
            alphas++;
        },
        get globalAlpha() {
            return alpha;
        },
        setTransform: () => undefined,
        clearRect: () => undefined,
        measureText: (text: string) => ({ width: text.length * 8.4 }),
        fillText(glyph: string, x: number, y: number) {
            calls.push({ alpha, glyph, x, y });
        }
    };
    const canvas = { width: 0, height: 0, getContext: () => context };
    const light = createLight(canvas as unknown as HTMLCanvasElement)!;
    light.layout(width, height, words);
    alphas = 0;
    light.draw({ t, ripples });
    const numbers = calls.flatMap((call) => [call.alpha, call.glyph.codePointAt(0)!, call.x, call.y]);
    return { calls, alphas, pinned: `${calls.length} ${fingerprint(numbers)}` };
}

describe('the mask', () => {
    it('fades in under the surface, full at 12%, to 40% at 55%, and out at 85%', () => {
        const shares = [0, 0.03, 0.075, 0.12, 0.55, 0.7, 0.85, 1];
        expect(shares.map((share) => Math.round(maskAt(share) * 1000) / 1000)).toEqual([0, 0, 0.5, 1, 0.4, 0.2, 0, 0]);
    });
});
