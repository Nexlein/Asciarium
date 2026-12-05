// The design tokens (src/styles/tokens.css): every theme sets the same inputs, every fish colour reads at WCAG AA, and
// the no-JavaScript fallback for a light system preference repeats Daylight's values exactly.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COLOURS } from '../shared/fish.ts';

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

/** WCAG 2 contrast ratio of two hex colours (#rgb or #rrggbb). */
function contrast(a = '', b = ''): number {
    const [light, dark] = [luminance(a), luminance(b)].toSorted((x, y) => y - x) as [number, number];
    return (light + 0.05) / (dark + 0.05);
}

function luminance(hex: string): number {
    const digits = hex.length === 4 ? Array.from(hex.slice(1), (d) => d + d).join('') : hex.slice(1);
    expect(digits, hex).toMatch(/^[\da-f]{6}$/i);
    const [r = 0, g = 0, b = 0] = [0, 2, 4].map((at) => {
        const channel = Number.parseInt(digits.slice(at, at + 2), 16) / 255;
        return channel <= 0.040_45 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

describe('themes', () => {
    const midnight = block("[data-theme='midnight']");
    const daylight = block("[data-theme='daylight']");
    const lightFallback = block(':root:not([data-theme])');

    it('each sets the six colours, the depth, the colour scheme and one colour per fish colour id', () => {
        const inputs = [
            '--bg',
            '--surface',
            '--ink',
            '--signal',
            '--cold',
            '--third',
            '--depth',
            'color-scheme',
            ...COLOURS.map((id) => `--fish-${id}`)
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
    ])('%s: every fish colour reads at WCAG AA (4.5:1) on the page and on a card', (_theme, tokens) => {
        const low = COLOURS.flatMap((id) =>
            (['--bg', '--surface'] as const)
                .map((under) => ({ id, under, ratio: contrast(tokens[`--fish-${id}`], tokens[under]) }))
                .filter(({ ratio }) => ratio < 4.5)
        );
        expect(low).toEqual([]);
    });
});
