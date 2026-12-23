// The values a script and the stylesheets both hold, each written twice: a drift between them would misplace things
// with no error, so each pair is read here from its TypeScript and from the CSS source, as tests/tank-css.test.ts
// reads the styles. The surface's height, how far a plane overhangs the tank, the fish's weight and the name under
// your fish as src/tank/draw/render.ts measures them, where the rays stand without JavaScript, and the water and the
// bubbles as a fish's picture draws them (src/tank/card/download.ts).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { OVERHANG, SURFACE } from './bounds.ts';
import { BUBBLE_INK, WATER } from './card/download.ts';
import { DRAWN } from './draw/decor.ts';
import { FISH_WEIGHT, NAME } from './draw/render.ts';
import { HANDHELD } from './world/screen-kind.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const read = (path: string) => readFileSync(resolve(ROOT, path), 'utf8');
const water = read('src/styles/tank/water.css');
const creatures = read('src/styles/tank/creatures.css');
const last = read('src/styles/tank/motion-and-phone.css');
const tokens = read('src/styles/tokens.css');

/** Each rule of `css` that holds only declarations, nested or not, by its selectors (comments dropped, one space after
 * each comma): its declarations, by property. */
function rules(css: string): Map<string, Record<string, string>> {
    const found = new Map<string, Record<string, string>>();
    const bare = css.replaceAll(/\/\*[\s\S]*?\*\//g, '');
    for (const [, selectors = '', body = ''] of bare.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        const key = selectors.trim().replaceAll(/\s*,\s*/g, ', ');
        const declarations = [...body.matchAll(/([\w-]+)\s*:\s*([^;]+);/g)].map(([, property = '', value = '']) => [
            property,
            value.trim()
        ]);
        // A selector written twice: the later rule wins where both set a property, as in the cascade
        found.set(key, { ...found.get(key), ...Object.fromEntries(declarations) });
    }
    return found;
}

/** The text inside each at-rule that starts with `head`, to its closing brace, joined: one at least. */
function blocks(css: string, head: string): string {
    const inside: string[] = [];
    for (let start = css.indexOf(head); start > -1; start = css.indexOf(head, start + 1)) {
        const open = css.indexOf('{', start);
        let depth = 0;
        let at = open;
        for (; at < css.length; at++) {
            if (css[at] === '{') depth++;
            if (css[at] === '}' && --depth === 0) break;
        }
        expect(at, `${head} is closed`).toBeLessThan(css.length);
        inside.push(css.slice(open + 1, at));
    }
    expect(inside.length, head).toBeGreaterThan(0);
    return inside.join('\n');
}

/** The declarations of the rule written with exactly these selectors. */
function rule(css: string, selectors: string): Record<string, string> {
    const found = rules(css).get(selectors);
    expect(found, selectors).toBeDefined();
    return found ?? {};
}

describe('the values written in TypeScript and in CSS', () => {
    it('give the surface one height: SURFACE is --surface-height', () => {
        expect(rule(water, '.home')['--surface-height']).toBe(`${SURFACE}px`);
    });

    it('overhang the tank by OVERHANG on every side of a plane', () => {
        expect(rule(water, '.plane').inset).toBe(`-${OVERHANG}px`);
    });

    it('write the name under your fish in the font NAME measures, on a wide screen and on a phone', () => {
        const own = rule(creatures, '.fish-own');
        expect(own.font).toBe(`${NAME.weight} ${NAME.size.wide}px/1 var(--font-sans)`);
        expect(own['letter-spacing']).toBe(`${NAME.spacing}em`);
        expect(rule(tokens, ':root')['--font-sans']?.replaceAll("'", '"')).toBe(NAME.family);
        const phone = [...rules(blocks(last, `@media ${HANDHELD}`))].filter(([selectors]) =>
            selectors.split(', ').includes('.fish-own')
        );
        expect(phone.map(([, declarations]) => declarations['font-size'])).toEqual([`${NAME.size.phone}px`]);
    });

    it('draw the fish at the weight render.ts measures', () => {
        expect(rule(creatures, '.fish')['font-weight']).toBe(`${FISH_WEIGHT}`);
    });

    it("give a fish's picture the water and the bubbles of the tank", () => {
        // Each colour of the gradient, its stop where it has one: the first at 0, the last at 1
        const css = rule(water, '.tank').background ?? '';
        const stops = [...css.matchAll(/var\((--[\w-]+)\)(?: (\d+(?:\.\d+)?)%)?/g)].map(([, token, at], i, all) => ({
            token,
            at: at === undefined ? (i === 0 ? 0 : i === all.length - 1 ? 1 : Number.NaN) : Number(at) / 100
        }));
        expect(css).toMatch(/^linear-gradient\(to bottom, /);
        expect(stops).toEqual(WATER.map(({ token, at }) => ({ token, at })));
        expect(rule(creatures, '.bubble').color).toBe(`color-mix(in oklab, var(--ink) ${BUBBLE_INK}%, transparent)`);
    });

    it('stand each ray where the decor draws it from, without JavaScript, one rule for each ray in the page', () => {
        const { first, gap, slant, width } = DRAWN.ray;
        const rays = [...rules(water)].filter(([selectors]) => /^\.ray:nth-child\(\d+\)$/.test(selectors));
        expect(rays.length).toBeGreaterThan(0);
        expect(rays).toHaveLength(read('index.html').match(/class="ray"/g)?.length ?? 0);
        for (const [selectors, declarations] of rays) {
            const nth = Number(/\d+/.exec(selectors)?.[0]);
            expect(declarations.left, selectors).toBe(`${first + gap * (nth - 1)}%`);
            const rotate = Number.parseFloat(declarations.rotate ?? '');
            expect(rotate, selectors).toBeGreaterThanOrEqual(slant[0]);
            expect(rotate, selectors).toBeLessThanOrEqual(slant[1]);
        }
        const drawn = Number.parseFloat(rule(water, '.ray').width ?? '');
        expect(drawn).toBeGreaterThanOrEqual(width[0]);
        expect(drawn).toBeLessThanOrEqual(width[1]);
    });
});
