import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLight, glyphFor, lightAt } from './light.ts';
import { RIPPLE_LIFE } from '../world/sim.ts';

/** A window of 1,440 by 900 CSS pixels in cells of 8.4 by 18 */
const COLUMNS = 170;
const ROWS = 50;
const RATIO = 18 / 8.4;

/** Every cell's light at time `t`, without rings, row by row. */
function field(t: number): number[][] {
    return Array.from({ length: ROWS }, (_, row) =>
        Array.from({ length: COLUMNS }, (__, column) => lightAt(column, row, t, RATIO, ROWS, []))
    );
}

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

describe('the light field', () => {
    it('lights thin lines: a tenth of the cells or so, at any time', () => {
        for (const t of [0, 3, 10, 60]) {
            const cells = field(t).flat();
            const lit = cells.filter((light) => glyphFor(light) !== undefined).length / cells.length;
            expect(lit).toBeGreaterThan(0.05);
            expect(lit).toBeLessThan(0.2);
        }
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
    /** What a ring of age `age` adds to the cell `columns` to the right of its centre. */
    const added = (columns: number, age: number) =>
        lightAt(centre.column + columns, centre.row, 7, RATIO, ROWS, [{ ...centre, age }]) -
        lightAt(centre.column + columns, centre.row, 7, RATIO, ROWS, []);

    it('lights its edge as it spreads, not its middle', () => {
        // 22 columns a second: 11 columns out after half a second
        expect(added(11, 0.5)).toBeGreaterThan(0.5);
        expect(added(0, 0.5)).toBeLessThan(0.01);
        expect(added(22, 1)).toBeGreaterThan(0.5);
    });

    it('fades, and is gone after its life', () => {
        expect(added(44, 2)).toBeLessThan(added(22, 1));
        expect(added(Math.round(22 * RIPPLE_LIFE), RIPPLE_LIFE)).toBe(0);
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
 * The light on a made-up canvas, on a screen of `density` pixels per CSS pixel. The function it returns lays it out
 * in a window of the size given, and reports the canvas's pixels and the scale it draws at.
 */
function lightOn(density: number) {
    let windowWidth = 0;
    vi.stubGlobal('window', { devicePixelRatio: density, matchMedia: () => ({ matches: windowWidth <= 640 }) });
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
        windowWidth = width;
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
});
