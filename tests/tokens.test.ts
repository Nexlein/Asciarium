// The design tokens (src/styles/tokens.css): every theme sets the same inputs, every fish hue reads at WCAG AA, and
// the no-JavaScript fallback for a light system preference repeats Daylight's values exactly.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(import.meta.dirname, '../src/styles/tokens.css'), 'utf8');

/** The custom properties and colour scheme declared in the first block that follows `selector`. */
function block(selector: string): Record<string, string> {
    const start = css.indexOf(selector);
    expect(start, selector).toBeGreaterThan(-1);
    const body = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start));
    return Object.fromEntries(
        [...body.matchAll(/(--[\w-]+|color-scheme):\s*([^;]+);/g)].map(([, name = '', value = '']) => [
            name,
            value.trim()
        ])
    );
}

type Rgb = [number, number, number];

/** A hex colour (#rgb or #rrggbb) as linear sRGB. */
function fromHex(hex = ''): Rgb {
    const digits = hex.length === 4 ? Array.from(hex.slice(1), (d) => d + d).join('') : hex.slice(1);
    expect(digits, hex).toMatch(/^[\da-f]{6}$/i);
    return [0, 2, 4].map((at) => {
        const channel = Number.parseInt(digits.slice(at, at + 2), 16) / 255;
        return channel <= 0.040_45 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    }) as Rgb;
}

/** An OKLCH colour as linear sRGB, unclipped (Björn Ottosson's OKLab matrices, as CSS Color 4 uses them). */
function fromOklch(lightness: number, chroma: number, hue: number): Rgb {
    const a = chroma * Math.cos((hue * Math.PI) / 180);
    const b = chroma * Math.sin((hue * Math.PI) / 180);
    const l = (lightness + 0.396_337_777_4 * a + 0.215_803_757_3 * b) ** 3;
    const m = (lightness - 0.105_561_345_8 * a - 0.063_854_172_8 * b) ** 3;
    const s = (lightness - 0.089_484_177_5 * a - 1.291_485_548 * b) ** 3;
    return [
        4.076_741_662_1 * l - 3.307_711_591_3 * m + 0.230_969_929_2 * s,
        -1.268_438_004_6 * l + 2.609_757_401_1 * m - 0.341_319_396_5 * s,
        -0.004_196_086_3 * l - 0.703_418_614_7 * m + 1.707_614_701 * s
    ];
}

function luminance([r, g, b]: Rgb): number {
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2 contrast ratio. */
function contrast(x: Rgb, y: Rgb): number {
    const [light, dark] = [luminance(x), luminance(y)].toSorted((p, q) => q - p) as [number, number];
    return (light + 0.05) / (dark + 0.05);
}

describe('themes', () => {
    const midnight = block("[data-theme='midnight']");
    const daylight = block("[data-theme='daylight']");
    const lightFallback = block(':root:not([data-theme])');

    it('each sets the six colours, the depth, the colour scheme and the fish lightness and chroma', () => {
        const inputs = [
            '--bg',
            '--surface',
            '--ink',
            '--signal',
            '--cold',
            '--third',
            '--depth',
            'color-scheme',
            '--fish-l',
            '--fish-c'
        ];
        expect(Object.keys(midnight).toSorted()).toEqual(inputs.toSorted());
        expect(Object.keys(daylight).toSorted()).toEqual(inputs.toSorted());
    });

    it('give a light system preference without a chosen theme the Daylight values', () => {
        expect(lightFallback).toEqual(daylight);
    });

    it.each([
        ['Midnight', midnight],
        ['Daylight', daylight]
    ])('%s: every hue, 0 to 359, stays in sRGB and reads at WCAG AA (4.5:1) on the page and on a card', (_, tokens) => {
        const lightness = Number(tokens['--fish-l']);
        const chroma = Number(tokens['--fish-c']);
        const unders = [fromHex(tokens['--bg']), fromHex(tokens['--surface'])];
        const failing: string[] = [];
        for (let hue = 0; hue < 360; hue += 1) {
            const colour = fromOklch(lightness, chroma, hue);
            if (colour.some((channel) => channel < -1e-4 || channel > 1 + 1e-4)) failing.push(`${hue}: out of sRGB`);
            for (const under of unders) {
                if (contrast(colour, under) < 4.5) failing.push(`${hue}: ${contrast(colour, under).toFixed(2)}:1`);
            }
        }
        expect(failing).toEqual([]);
    });

    it.each([
        ['Midnight', midnight],
        ['Daylight', daylight]
    ])('%s: "ink", the text colour, reads at WCAG AA on the page and on a card', (_, tokens) => {
        const ink = fromHex(tokens['--ink']);
        expect(contrast(ink, fromHex(tokens['--bg']))).toBeGreaterThanOrEqual(4.5);
        expect(contrast(ink, fromHex(tokens['--surface']))).toBeGreaterThanOrEqual(4.5);
    });
});
