// The values a script and the stylesheets both hold, each written twice: a drift between them would misplace things
// with no error, so each pair is read here from its TypeScript and from the CSS source, as tests/tank-css.test.ts
// reads the styles. The surface's height, how far a plane overhangs the tank, the fish's weight and the name under
// your fish as src/tank/draw/fish/fish-sizes.ts measures them, the bones of the owner's fish as its picture draws them
// (src/tank/draw/king/king.ts), where the rays stand without JavaScript, how large the decor's kelp is, and the water
// and the bubbles as a fish's picture draws them (src/tank/picture/picture.ts, src/tank/picture/bubble-picture.ts).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { OVERHANG, SURFACE } from './screen/bounds.ts';
import { WATER } from './picture/picture.ts';
import { TONED } from './picture/canvas.ts';
import { SEAM } from './picture/king-picture.ts';
import { BUBBLE_INK } from './picture/postcard.ts';
import { MONO_BASELINE } from './world/glyphs.ts';
import { DRAWN } from './draw/water/decor.ts';
import { CROWN, sizeOf } from './draw/king/crown.ts';
import { RIB, crownOf, kingOf } from './draw/king/king.ts';
import { FISH_WEIGHT, NAME, TAG } from './draw/fish/fish-sizes.ts';
import { GRID } from './seabed/grid.ts';
import { HANDHELD } from './world/screen-kind.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const read = (path: string) => readFileSync(resolve(ROOT, path), 'utf8');
const water = read('src/styles/tank/water.css');
const creatures = read('src/styles/tank/creatures.css');
const king = read('src/styles/tank/king.css');
const lowPoly = read('src/styles/tank/low-poly.css');
const last = read('src/styles/tank/motion-and-phone.css');
const card = read('src/styles/tank/card.css');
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
        const name = rule(creatures, '.fish-name');
        expect(name.font).toBe(`${NAME.weight} ${NAME.size.wide}px/1 var(--font-sans)`);
        expect(name['letter-spacing']).toBe(`${NAME.spacing}em`);
        expect(rule(tokens, ':root')['--font-sans']?.replaceAll("'", '"')).toBe(NAME.family);
        const phone = [...rules(blocks(last, `@media ${HANDHELD}`))].filter(([selectors]) =>
            selectors.split(', ').includes('.fish-name')
        );
        expect(phone.map(([, declarations]) => declarations['font-size'])).toEqual([`${NAME.size.phone}px`]);
    });

    it("size the owner's tag, and space it from his name, as TAG measures it", () => {
        const tag = rule(king, '.fish-owner > span');
        expect(tag['font-size']).toBe(`${TAG.size}em`);
        expect(tag['margin-left']).toBe(`${TAG.gap}em`);
        expect(tag.padding).toBe(`0.05em ${TAG.padding}em`);
    });

    it("draw the ribs of the owner's fish in the page as RIB draws them on his picture, and their mirror", () => {
        const { font, wide, tall, foot, from } = RIB;
        const both = rule(king, "[data-bone='rib']::before, [data-bone='rib']::after");
        expect(both['font-size']).toBe(`${font}em`);
        expect(both.transform).toBe(
            `scale(calc(${wide.least} + ${wide.more} * var(--rib)), calc(${tall} * var(--rib)))`
        );
        const above = rule(king, "[data-bone='rib']::before");
        const below = rule(king, "[data-bone='rib']::after");
        expect(above).toMatchObject({ content: `'\\${RIB.above}'`, 'transform-origin': `100% ${foot.above * 100}%` });
        expect(below).toMatchObject({ content: `'${RIB.below}'`, 'transform-origin': `100% ${foot.below * 100}%` });
        // Where the foot of each is, from the middle of its character on the spine, in em of the line: the rib's box is
        // 0.6 em of its own wide, a character of the mono font
        const left = Number.parseFloat(both.left ?? '') * font;
        expect(left + 0.6 * font - 0.3).toBeCloseTo(from.along, 2);
        expect(0.5 - (Number.parseFloat(above.bottom ?? '') + 1 - foot.above) * font).toBeCloseTo(from.down, 2);
        expect((Number.parseFloat(below.top ?? '') + foot.below) * font - 0.5).toBeCloseTo(from.down, 2);
        const flipped = "[data-bone='rib'][data-facing='left']";
        expect(rule(king, `${flipped}::before, ${flipped}::after`)).toEqual({ right: both.left, left: 'auto' });
        expect(rule(king, `${flipped}::before`)).toEqual({
            content: below.content,
            'transform-origin': `0 ${foot.above * 100}%`
        });
        expect(rule(king, `${flipped}::after`)).toEqual({
            content: above.content,
            'transform-origin': `0 ${foot.below * 100}%`
        });
    });

    it("set the crown of the owner's fish in the page as CROWN sets it on his picture", () => {
        expect(rule(king, '.crown-pixels, .crown-facets').width).toBe(`calc(var(--columns) * ${CROWN.pixel}em)`);
        expect(rule(king, '.crown-mark::before')).toMatchObject({
            'font-size': `${CROWN.font}em`,
            'line-height': '1',
            '-webkit-text-stroke': `${CROWN.stroke}em`
        });
        // A line an em high holds the mono font's baseline this far under its middle
        expect(rule(king, '.crown-mark').bottom).toBe(`calc(var(--y) - ${(0.5 - MONO_BASELINE) * CROWN.font}em)`);
    });

    it("stand the crown of the owner's fish on its foot, and mirror it and its bones swimming left", () => {
        const [along, back] = ['var(--along)', 'var(--back)'];
        expect(rule(king, '.crown')).toMatchObject({ top: 'var(--down)', left: along, rotate: `calc(-1 * ${back})` });
        const left = "[data-facing='left']";
        expect(rule(king, `${left} > .crown`)).toEqual({ left: `calc(100% - ${along})`, rotate: back });
        expect(rule(king, `${left} > .bone-drawing`)).toEqual({ scale: '-1 1' });
        // Over the rest of the skull, whichever way it faces: on the character, whose own layer would hold a crown's
        expect(rule(king, '.fish-crowned')).toEqual({ 'z-index': '1' });
    });

    it("leave room on his card, on a wide screen and on a phone, for the tallest crown of the owner's fish", () => {
        // How high a crown's ink stands over the middle of the line, in em of it: a character's 0.8 em of its own over
        // its baseline and 0.3 either side of its middle, leaning back, its front up
        const heights = Array.from({ length: 1000 }, (_, dress) => {
            const crown = kingOf(dress).flatMap(({ bone }) => (bone && crownOf(bone)) ?? [])[0]!;
            const { foot, lean, marks } = crown;
            const back = (lean * Math.PI) / 180;
            const fronts = marks.map(({ x, y }) => ({ x: x + 0.3 * CROWN.font, y: y + 0.8 * CROWN.font }));
            const { wide, high } = sizeOf(crown);
            fronts.push({ x: (wide / 2) * CROWN.pixel, y: high * CROWN.pixel });
            return 0.5 - foot.down + Math.max(...fronts.map(({ x, y }) => y * Math.cos(back) + x * Math.sin(back)));
        });
        // Each rule over the one before it, as in the cascade
        const [any, his] = ['.card-specimen', '.card-specimen.glow-gold'];
        const handheld = blocks(last, `@media ${HANDHELD}`);
        const wide = { ...rule(card, any), ...rule(king, his) };
        const phone = { ...rule(card, any), ...rule(handheld, any), ...rule(king, his), ...rule(handheld, his) };
        for (const { height, 'padding-top': over, 'font-size': em } of [wide, phone]) {
            const [tall, down, size] = [height, over, em].map((value = '') => Number.parseFloat(value));
            // 4 pixels, and one for a crown taller than any drawn here
            expect((down! + tall!) / 2 - Math.max(...heights) * size!).toBeGreaterThan(5);
        }
        // His card on a phone is no taller than another's
        const [others, own] = [rule(handheld, any), rule(handheld, his)].map(
            (size) => Number.parseFloat(size.height ?? '') + Number.parseFloat(size['margin-bottom'] ?? '')
        );
        expect(own).toBe(others);
    });

    it("bend the skeleton of the owner's fish, drawn, with the wave that moves its characters, and not held still", () => {
        const swing = 'var(--swing, 1)';
        const wave = 'var(--beat) - var(--lag)';
        expect(rule(creatures, '.fish-glyph').translate).toBe(
            `0 calc(var(--sway) * ${swing} * var(--reach) * sin(${wave}))`
        );
        expect(rule(king, '.bone-drawing').transform).toBe(`skewY(atan(calc(var(--slope) * ${swing} * cos(${wave}))))`);
        // Straight with its characters: under the pause, and under reduced motion
        expect(rule(creatures, '.still .fish-glyph')).toEqual({ translate: 'none', rotate: 'none' });
        expect(rule(king, '.still .bone-drawing')).toEqual({ transform: 'none' });
        const reduced = blocks(last, '@media (prefers-reduced-motion: reduce)');
        expect(rule(reduced, '.fish-glyph')).toEqual({ translate: 'none', rotate: 'none' });
        expect(rule(reduced, '.bone-drawing')).toEqual({ transform: 'none' });
    });

    it("close the facets of the owner's fish with the same hair of a line on its picture, SEAM", () => {
        expect(rule(lowPoly, '.bone-facets > .facet, .crown-facets > .facet')['stroke-width']).toBe(String(SEAM));
    });

    it("tone the skeleton of the owner's fish in pixels as TONED does on his picture", () => {
        for (const tone of ['light', 'dark', 'glow'] as const)
            expect(rule(creatures, `.motif-${tone}`).fill).toBe(
                `color-mix(in oklab, currentColor ${TONED[tone].share}%, ${TONED[tone].mixed})`
            );
    });

    it('draw the fish at the weight fish-sizes.ts measures', () => {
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

    it('draw a stalk of kelp as large in low poly as in characters, far off and close to the glass', () => {
        const row = Number.parseFloat(rule(water, '.kelp')['line-height']!);
        for (const plane of ['far', 'front'] as const) {
            const size = Number.parseFloat(rule(water, `.kelp-${plane}`)['font-size']!);
            expect(DRAWN[plane].scale, plane).toBeCloseTo((size * row) / GRID.line, 1);
        }
    });

    it('stand each ray where the decor draws it from, without JavaScript, one rule for each ray in the page', () => {
        const { first, gap, slant, width } = DRAWN.ray;
        const rays = [...rules(water)].filter(([selectors]) => /^\.ray:nth-child\(\d+\)$/.test(selectors));
        expect(rays.length).toBeGreaterThan(0);
        expect(rays).toHaveLength(read('index.html').match(/class="ray[ "]/g)?.length ?? 0);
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
