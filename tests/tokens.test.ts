// The design tokens (src/styles/tokens.css): every theme sets the same inputs, and the no-JavaScript fallback for a
// light system preference repeats Daylight's values exactly.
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

describe('themes', () => {
    const midnight = block("[data-theme='midnight']");
    const daylight = block("[data-theme='daylight']");
    const lightFallback = block(':root:not([data-theme])');

    it('each sets the six colours, the depth and the colour scheme', () => {
        const inputs = ['--bg', '--surface', '--ink', '--signal', '--cold', '--third', '--depth', 'color-scheme'];
        expect(Object.keys(midnight).toSorted()).toEqual(inputs.toSorted());
        expect(Object.keys(daylight).toSorted()).toEqual(inputs.toSorted());
    });

    it('give a light system preference without a chosen theme the Daylight values', () => {
        expect(lightFallback).toEqual(daylight);
    });
});
