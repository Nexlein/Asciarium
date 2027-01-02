// The design tokens (src/styles/tokens.css): every theme sets the same inputs, every fish hue reads at WCAG AA, as an
// anemone takes it and as a fish does (src/tank/colours/chroma.ts), also on a fish's card of glass over the water and
// on the row chosen in the list of fish, on the owner's card of gold, the bar, the words and your fish's name read on
// the water, the owner's in gold too, and the no-JavaScript
// fallback for a light system preference repeats Daylight's values exactly; a seabed shrimp's legs stand out from the
// water behind them. The canvas draws in the page's monospace, and the ease out is a cubic-bezier.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HUE_MAX } from '../shared/fish.ts';
import { MIDNIGHT } from '../server/picture/draw.ts';
import { bounds } from '../src/tank/screen/bounds.ts';
import { vividChroma } from '../src/tank/colours/chroma.ts';
import { MONO } from '../src/tank/world/glyphs.ts';
import { BUBBLE_LINE } from '../src/tank/pixel-art/motifs.ts';
import { THEMES } from '../src/ui/themes.ts';
import { shrimp } from '../src/tank/seabed/figures/shrimp.ts';
import { STRAY } from '../src/tank/pixel-art/dyes.ts';
import { seeded } from '../src/tank/world/chance.ts';

const css = readFileSync(resolve(import.meta.dirname, '../src/styles/tokens.css'), 'utf8');
const waterCss = readFileSync(resolve(import.meta.dirname, '../src/styles/tank/water.css'), 'utf8');
const cardCss = readFileSync(resolve(import.meta.dirname, '../src/styles/tank/card.css'), 'utf8');
const wordsCss = readFileSync(resolve(import.meta.dirname, '../src/styles/tank/words.css'), 'utf8');
const creaturesCss = readFileSync(resolve(import.meta.dirname, '../src/styles/tank/creatures.css'), 'utf8');
const kingCss = readFileSync(resolve(import.meta.dirname, '../src/styles/tank/king.css'), 'utf8');
const seabedCss = readFileSync(resolve(import.meta.dirname, '../src/styles/seabed.css'), 'utf8');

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

/** Linear sRGB as OKLab (Björn Ottosson's matrices, as CSS Color 4 uses them). */
function toOklab([r, g, b]: Rgb): Rgb {
    const l = Math.cbrt(0.412_221_470_8 * r + 0.536_332_536_3 * g + 0.051_445_992_9 * b);
    const m = Math.cbrt(0.211_903_498_2 * r + 0.680_699_545_1 * g + 0.107_396_956_6 * b);
    const s = Math.cbrt(0.088_302_461_9 * r + 0.281_718_837_6 * g + 0.629_978_700_5 * b);
    return [
        0.210_454_255_3 * l + 0.793_617_785 * m - 0.004_072_046_8 * s,
        1.977_998_495_1 * l - 2.428_592_205 * m + 0.450_593_709_9 * s,
        0.025_904_037_1 * l + 0.782_771_766_2 * m - 0.808_675_766 * s
    ];
}

/** An OKLab colour as linear sRGB, unclipped. */
function fromOklab([lightness, a, b]: Rgb): Rgb {
    const l = (lightness + 0.396_337_777_4 * a + 0.215_803_757_3 * b) ** 3;
    const m = (lightness - 0.105_561_345_8 * a - 0.063_854_172_8 * b) ** 3;
    const s = (lightness - 0.089_484_177_5 * a - 1.291_485_548 * b) ** 3;
    return [
        4.076_741_662_1 * l - 3.307_711_591_3 * m + 0.230_969_929_2 * s,
        -1.268_438_004_6 * l + 2.609_757_401_1 * m - 0.341_319_396_5 * s,
        -0.004_196_086_3 * l - 0.703_418_614_7 * m + 1.707_614_701 * s
    ];
}

/** An OKLCH colour as linear sRGB, unclipped. */
function fromOklch(lightness: number, chroma: number, hue: number): Rgb {
    const angle = (hue * Math.PI) / 180;
    return fromOklab([lightness, chroma * Math.cos(angle), chroma * Math.sin(angle)]);
}

// --raised mixes the surface with some ink, in OKLab: the share comes from the CSS itself
const RAISED = /--raised: color-mix\(in oklab, var\(--surface\) (\d+)%, var\(--ink\)\);/.exec(css);

/** A theme's raised card, as `color-mix(in oklab, …)` computes it. */
function raised(tokens: Record<string, string>): Rgb {
    expect(RAISED, '--raised').not.toBeNull();
    const share = Number(RAISED?.[1]) / 100;
    const surface = toOklab(fromHex(tokens['--surface']));
    const ink = toOklab(fromHex(tokens['--ink']));
    return fromOklab(surface.map((value, at) => share * value + (1 - share) * (ink[at] ?? 0)) as Rgb);
}

function luminance([r, g, b]: Rgb): number {
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2 contrast ratio. */
function contrast(x: Rgb, y: Rgb): number {
    const [light, dark] = [luminance(x), luminance(y)].toSorted((p, q) => q - p) as [number, number];
    return (light + 0.05) / (dark + 0.05);
}

/** Linear sRGB as the 0-1 values the screen shows, where CSS blends a see-through colour over another. */
function encode(rgb: Rgb): Rgb {
    return rgb.map((channel) =>
        channel <= 0.003_130_8 ? channel * 12.92 : 1.055 * channel ** (1 / 2.4) - 0.055
    ) as Rgb;
}

function decode(rgb: Rgb): Rgb {
    return rgb.map((channel) => (channel <= 0.040_45 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4)) as Rgb;
}

/** The arguments of a CSS function, split at its own commas only. */
function args(expression: string): string[] {
    const inner = expression.slice(expression.indexOf('(') + 1, expression.lastIndexOf(')'));
    const parts = [''];
    let depth = 0;
    for (const character of inner) {
        if (character === ',' && depth === 0) {
            parts.push('');
            continue;
        }
        if (character === '(') depth++;
        if (character === ')') depth--;
        parts[parts.length - 1] += character;
    }
    return parts.map((part) => part.trim());
}

/** The side of `light-dark(…)` the theme's colour scheme takes; any other value as it is. */
function forScheme(expression: string, tokens: Record<string, string>): string {
    const value = expression.trim();
    if (!value.startsWith('light-dark(')) return value;
    const [light = '', dark = ''] = args(value);
    return tokens['color-scheme'] === 'light' ? light : dark;
}

/** A see-through colour (`rgb(r g b / a%)`, or a colour mixed with `transparent`) as linear sRGB and its alpha. */
function seeThrough(expression: string, tokens: Record<string, string>): [Rgb, number] {
    const rgb = /^rgb\((\d+) (\d+) (\d+) \/ (\d+)%\)$/.exec(expression);
    if (rgb) {
        const [, r = 0, g = 0, b = 0, alpha = 0] = rgb.map(Number);
        return [decode([r / 255, g / 255, b / 255]), alpha / 100];
    }
    const [, colour = '', clear = ''] = args(expression);
    expect(clear, expression).toBe('transparent');
    return [evaluate(colour.replace(/\s+\d+%$/, ''), tokens), Number(/(\d+)%$/.exec(colour)?.[1]) / 100];
}

/** A colour of this alpha over another, both linear sRGB, blended as the screen shows them. */
function over(colour: Rgb, alpha: number, behind: Rgb): Rgb {
    const top = encode(colour);
    const under = encode(behind);
    return decode(top.map((channel, at) => alpha * channel + (1 - alpha) * (under[at] ?? 0)) as Rgb);
}

/** A colour the derived block writes (`#hex`, `var(--x)`, `color-mix(in oklab, …)`, `light-dark(…)`) as linear sRGB. */
function evaluate(expression: string, tokens: Record<string, string>): Rgb {
    const value = expression.trim();
    if (value.startsWith('#')) return fromHex(value);
    if (value.startsWith('var(')) {
        const name = value.slice(4, -1);
        const named = tokens[name] ?? derived[name];
        expect(named, name).toBeDefined();
        return evaluate(named ?? '', tokens);
    }
    if (value.startsWith('light-dark(')) return evaluate(forScheme(value, tokens), tokens);
    expect(value, 'a colour the test can read').toMatch(/^color-mix\(in oklab,/);
    const [, first = '', second = ''] = args(value);
    const share = Number(/(\d+)%$/.exec(first)?.[1]) / 100;
    const x = toOklab(evaluate(first.replace(/\s+\d+%$/, ''), tokens));
    const y = toOklab(evaluate(second, tokens));
    return fromOklab(x.map((channel, at) => share * channel + (1 - share) * (y[at] ?? 0)) as Rgb);
}

/** A fish's every hue as vivid as sRGB holds it, at the theme's lightness, as `hue <h>`. */
function vivid(tokens: Record<string, string>): [string, Rgb][] {
    const lightness = Number(tokens['--fish-l']);
    const most = Number(tokens['--fish-vivid']);
    return Array.from({ length: HUE_MAX + 1 }, (_, hue): [string, Rgb] => [
        `hue ${hue}`,
        fromOklch(lightness, vividChroma(lightness, most, hue), hue)
    ]);
}

/** A ray's colour, and its alpha `depth` down the tank (0 at the top, 1 at the floor): a ray starts above the tank and
 * fades as it goes down (src/styles/tank/water.css). */
function rayAt(depth: number, tokens: Record<string, string>): [Rgb, number] {
    const geometry = /\.ray \{[^}]*top: -(\d+)%;[^}]*height: (\d+)%;[^}]*var\(--ray\), transparent (\d+)%\)/.exec(
        waterCss
    );
    expect(geometry, '.ray').not.toBeNull();
    const [, above = 0, height = 0, fadesBy = 0] = (geometry ?? []).map(Number);
    const [ray, full] = seeThrough(forScheme(derived['--ray'] ?? '', tokens), tokens);
    return [ray, Math.max(0, full * (1 - (above + 100 * depth) / height / (fadesBy / 100)))];
}

/** This water under no ray, one, two and three that cross, their cores lined up: about the most that do; lower
 * down, where each is fainter, a little more very rarely (src/tank/draw/water/decor.ts places, slants and sways
 * them). */
function underRays(water: Rgb, [ray, alpha]: [Rgb, number]): Rgb[] {
    const lit = [water];
    for (let rays = 1; rays <= 3; rays++) lit.push(over(ray, alpha, lit.at(-1)!));
    return lit;
}

/** The water `depth` down the tank, 0 at the top to 1 at the floor, as its gradient mixes it (water.css). */
function waterAt(depth: number, tokens: Record<string, string>): Rgb {
    const [, stop] = /var\(--water-mid\) (\d+)%/.exec(waterCss) ?? [];
    const middle = Number(stop) / 100;
    const [from, to, share] =
        depth < middle
            ? ['--water-top', '--water-mid', depth / middle]
            : ['--water-mid', '--water-deep', (depth - middle) / (1 - middle)];
    return evaluate(`color-mix(in oklab, var(${to}) ${Math.round(100 * share)}%, var(${from}))`, tokens);
}

/** The derived block: surfaces, text tones, the water, the glass. */
const derived = block('[data-theme] {');

/** What the words of a card may lie on, over this glass: the glass itself, or the sheen that crosses it under them
 * (card.css). */
function sheened(glass: Rgb, tokens: Record<string, string>): Rgb[] {
    const [sheen, alpha] = seeThrough(forScheme(derived['--sheen'] ?? '', tokens), tokens);
    return [glass, over(sheen, alpha, glass)];
}

/** A fish's mark, "Your fish" or "Newest", against its own pill over what is behind it: the pill tints it. */
function markContrast(under: Rgb, tokens: Record<string, string>): number {
    const tint = /\.mark \{[^}]*background: color-mix\(in oklab, var\(--signal\) (\d+)%, transparent\);/.exec(cardCss);
    expect(tint, '.mark').not.toBeNull();
    const signal = fromHex(tokens['--signal']);
    return contrast(signal, over(signal, Number(tint?.[1]) / 100, under));
}

describe('themes', () => {
    // Every theme the bar offers, so a new one is checked as soon as it is declared
    const all = THEMES.map((id): [string, Record<string, string>] => [
        id.charAt(0).toUpperCase() + id.slice(1),
        block(`[data-theme='${id}']`)
    ]);
    const daylight = block("[data-theme='daylight']");
    const lightFallback = block(':root:not([data-theme])');

    it('each sets the six colours, the colour scheme, and the fish lightness, chroma and most chroma', () => {
        const inputs = [
            '--bg',
            '--surface',
            '--ink',
            '--signal',
            '--cold',
            '--third',
            'color-scheme',
            '--fish-l',
            '--fish-c',
            '--fish-vivid'
        ];
        for (const [name, tokens] of all) expect(Object.keys(tokens).toSorted(), name).toEqual(inputs.toSorted());
    });

    it('give a light system preference without a chosen theme the Daylight values', () => {
        expect(lightFallback).toEqual(daylight);
    });

    it.each(all)(
        '%s: every hue up to HUE_MAX stays in sRGB and reads at WCAG AA (4.5:1) on the page, a card and a raised card',
        (_, tokens) => {
            const lightness = Number(tokens['--fish-l']);
            const chroma = Number(tokens['--fish-c']);
            const unders = [fromHex(tokens['--bg']), fromHex(tokens['--surface']), raised(tokens)];
            const failing: string[] = [];
            for (let hue = 0; hue <= HUE_MAX; hue += 1) {
                const colour = fromOklch(lightness, chroma, hue);
                if (colour.some((channel) => channel < -1e-4 || channel > 1 + 1e-4))
                    failing.push(`${hue}: out of sRGB`);
                for (const under of unders) {
                    if (contrast(colour, under) < 4.5) failing.push(`${hue}: ${contrast(colour, under).toFixed(2)}:1`);
                }
            }
            expect(failing).toEqual([]);
        }
    );

    it.each(all)(
        "%s: a fish's every hue, as vivid as sRGB holds it, reads at AA on the page, a card and a raised card",
        (_, tokens) => {
            const unders = [fromHex(tokens['--bg']), fromHex(tokens['--surface']), raised(tokens)];
            const failing = vivid(tokens).flatMap(([name, colour]) =>
                unders
                    .filter((under) => contrast(colour, under) < 4.5)
                    .map((under) => `${name}: ${contrast(colour, under).toFixed(2)}:1`)
            );
            expect(failing).toEqual([]);
        }
    );

    it.each(all)('%s: takes each hue further than the chroma any hue takes, never past its most', (_, tokens) => {
        const lightness = Number(tokens['--fish-l']);
        const most = Number(tokens['--fish-vivid']);
        expect(most).toBeGreaterThan(Number(tokens['--fish-c']));
        for (let hue = 0; hue <= HUE_MAX; hue += 1) {
            expect(vividChroma(lightness, most, hue), `hue ${hue}`).toBeGreaterThanOrEqual(Number(tokens['--fish-c']));
            // The screen shows it: inside sRGB as computed apart from src/tank/colours/chroma.ts
            const colour = fromOklch(lightness, vividChroma(lightness, most, hue), hue);
            expect(
                colour.every((channel) => channel >= -1e-4 && channel <= 1 + 1e-4),
                `hue ${hue}`
            ).toBe(true);
        }
    });

    it.each(all)(
        "%s: on a fish's card, glass and its sheen over the water, a ray at its top, every hue, the text, muted and the marks read at AA",
        (_, tokens) => {
            // The glass is the surface, see-through: drawn over the water as the screen blends it
            const glass = /--glass: color-mix\(in oklab, var\(--surface\) (\d+)%, transparent\);/.exec(css);
            expect(glass, '--glass').not.toBeNull();
            const opacity = Number(glass?.[1]) / 100;
            const surface = fromHex(tokens['--surface']);
            const top = evaluate('var(--water-top)', tokens);
            const [ray, alpha] = rayAt(0, tokens);
            const waters = [
                top,
                over(ray, alpha, top),
                evaluate('var(--water-mid)', tokens),
                evaluate('var(--water-deep)', tokens)
            ];
            const unders = waters.flatMap((water) => sheened(over(surface, opacity, water), tokens));
            const texts: [string, Rgb][] = [
                ['ink', fromHex(tokens['--ink'])],
                ['muted', evaluate(derived['--muted'] ?? '', tokens)]
            ];
            texts.push(...vivid(tokens));
            const failing = texts.flatMap(([name, text]) =>
                unders
                    .filter((under) => contrast(text, under) < 4.5)
                    .map((under) => `${name}: ${contrast(text, under).toFixed(2)}:1`)
            );
            for (const under of unders) {
                const ratio = markContrast(under, tokens);
                if (ratio < 4.5) failing.push(`the marks: ${ratio.toFixed(2)}:1`);
            }
            expect(failing).toEqual([]);
        }
    );

    it.each(all)(
        '%s: on the water at the top, under up to three rays that cross, and the vignette, the bar reads at AA',
        (_, tokens) => {
            // At the top, where the bar floats, a ray has faded some already. Three can cross there on a window 640 to
            // 700 px wide, or on a portrait one near 1080×1920
            const lit = underRays(evaluate('var(--water-top)', tokens), rayAt(0, tokens));
            // The vignette darkens the corners, where the bar's controls sit: counted at its darkest
            const [shade, depth] = seeThrough(forScheme(derived['--vignette'] ?? '', tokens), tokens);
            const unders = lit.flatMap((under) => [under, over(shade, depth, under)]);
            const texts: [string, Rgb][] = [
                ['on-water, its text', evaluate(derived['--on-water'] ?? '', tokens)],
                ['ink, a control the mouse is over', fromHex(tokens['--ink'])]
            ];
            const failing = texts.flatMap(([name, text]) =>
                unders
                    .filter((under) => contrast(text, under) < 4.5)
                    .map((under) => `${name}: ${contrast(text, under).toFixed(2)}:1`)
            );
            expect(failing).toEqual([]);
        }
    );

    it.each(all)(
        '%s: the words read at AA on the water down to its middle, under up to three rays, where their pool thins',
        (_, tokens) => {
            // The pool of calm water under the words (.intro::before) is solid to a stop, then fades out to its edge.
            // Measured in Chromium from 320×568 to 3840×2160: the muted words (the text, the count, the pills beside
            // it) start a tenth of the way down at least and reach 0.8 of the pool's radius at most (e2e/a11y.spec.ts);
            // in a narrow window over about 960 px tall the count and the text start a little higher, near the pool's
            // middle, where it is solid. The ink ones (the title, the name in ASCII, the lines under the count) are
            // counted from the top, on the bare water. No word measured passes 45% of the tank's height: the water is
            // counted down to its middle stop. Between the stops the browser mixes in OKLab, as the stops are mixed
            // colours. Up to three rays can cross under one word (src/tank/draw/water/decor.ts places, slants and sways
            // them at random; three on a portrait window near 1080×1800 with their cores lined up), at full strength,
            // though their brightest is 0.9 (`DRAWN` there), for the page without JavaScript. The vignette, a few per
            // cent at the words' edge, is left out.
            const middle =
                /\.tank \{[^}]*linear-gradient\(to bottom, var\(--water-top\), var\(--water-mid\) (\d+)%,/.exec(
                    waterCss
                );
            const pool = /\.intro::before \{[^}]*closest-side,\s*(color-mix\([^;]*?\)) (\d+)%,\s*transparent\s*\)/.exec(
                wordsCss
            );
            expect(middle, '.tank').not.toBeNull();
            expect(pool, '.intro::before').not.toBeNull();
            const stop = Number(middle?.[1]) / 100;
            const solid = Number(pool?.[2]) / 100;
            const calm = evaluate(pool?.[1] ?? '', tokens);
            const texts = [
                {
                    name: 'muted',
                    text: evaluate(derived['--muted'] ?? '', tokens),
                    from: 0.1,
                    strength: 0.2 / (1 - solid)
                },
                { name: 'ink', text: fromHex(tokens['--ink']), from: 0, strength: 0 }
            ];
            const failing: string[] = [];
            for (const { name, text, from, strength } of texts)
                for (let tenth = 0; tenth <= 10; tenth += 1) {
                    // A share of the middle stop's colour, whole, as color-mix() writes it
                    const share = Math.round((100 * from) / stop + ((100 - (100 * from) / stop) * tenth) / 10);
                    const depth = (stop * share) / 100;
                    const water = evaluate(`color-mix(in oklab, var(--water-mid) ${share}%, var(--water-top))`, tokens);
                    for (const behind of underRays(water, rayAt(depth, tokens))) {
                        const ratio = contrast(text, over(calm, Math.min(1, strength), behind));
                        if (ratio < 4.5)
                            failing.push(`${name}, ${Math.round(depth * 100)}% down: ${ratio.toFixed(2)}:1`);
                    }
                }
            expect(failing).toEqual([]);
        }
    );

    it.each(all)(
        "%s: the name under the visitor's own fish, and under the owner's, reads at AA on the water, down to the lowest",
        (_, tokens) => {
            // The lowest line a fish swims (src/tank/screen/bounds.ts), its name about 30 px under it, on the tallest
            // window counted. Under no ray: over dark text in a light theme a ray only helps; under light text in a
            // dark one it takes a little off, and 6,000 visits drawn on each of four screens left the name at 4.57:1 at
            // least, two rays crossing at most on a phone
            const tallest = 2160;
            const lowest = (bounds(3840, tallest).bottom + 30) / tallest;
            expect(creaturesCss).toMatch(/\.fish-own \{[^}]*color: var\(--signal-on-water\);/);
            expect(kingCss).toMatch(/\.fish-owner \{[^}]*color: var\(--gold-text\);/);
            const failing: string[] = [];
            for (const token of ['--signal-on-water', '--gold-text'])
                for (let depth = 0; depth <= lowest; depth += 0.01) {
                    const ratio = contrast(evaluate(`var(${token})`, tokens), waterAt(depth, tokens));
                    if (ratio < 4.5) failing.push(`${token}, ${Math.round(depth * 100)}% down: ${ratio.toFixed(2)}:1`);
                }
            expect(failing).toEqual([]);
        }
    );

    it.each(all)(
        "%s: the owner's tag reads at AA on its gold, and his card of gold, top to foot, over any water",
        (_, tokens) => {
            expect(contrast(evaluate('var(--gold-ink)', tokens), evaluate('var(--gold)', tokens))).toBeGreaterThan(4.5);
            const texts: [string, Rgb][] = [
                ['ink', fromHex(tokens['--ink'])],
                ...['--muted', '--gold-text', '--signal'].map((token): [string, Rgb] => [
                    token,
                    evaluate(`var(${token})`, tokens)
                ]),
                // His fish's own hue, its tail's and its eye's
                ...vivid(tokens).filter(([name]) => name === 'hue 63')
            ];
            const failing: string[] = [];
            for (const glass of ['--gold-glass', '--gold-glass-foot'])
                for (const depth of [0, 0.5, 1]) {
                    const [colour, alpha] = seeThrough(forScheme(derived[glass] ?? '', tokens), tokens);
                    for (const under of sheened(over(colour, alpha, waterAt(depth, tokens)), tokens))
                        for (const [name, text] of texts) {
                            const ratio = contrast(text, under);
                            if (ratio < 4.5) failing.push(`${name} on ${glass}: ${ratio.toFixed(2)}:1`);
                        }
                }
            expect(failing).toEqual([]);
        }
    );

    it.each(all)('%s: "ink", the text colour, reads at WCAG AA on the page and on a card', (_, tokens) => {
        const ink = fromHex(tokens['--ink']);
        expect(contrast(ink, fromHex(tokens['--bg']))).toBeGreaterThanOrEqual(4.5);
        expect(contrast(ink, fromHex(tokens['--surface']))).toBeGreaterThanOrEqual(4.5);
    });

    it.each(all)(
        '%s: on the row chosen in the list of fish, raised, the text, muted and the marks read at AA',
        (_, tokens) => {
            const texts: [string, Rgb][] = [
                ['ink', fromHex(tokens['--ink'])],
                ['muted', evaluate(derived['--muted'] ?? '', tokens)]
            ];
            const failing = texts
                .filter(([, text]) => contrast(text, raised(tokens)) < 4.5)
                .map(([name, text]) => `${name}: ${contrast(text, raised(tokens)).toFixed(2)}:1`);
            expect(failing).toEqual([]);
            expect(markContrast(raised(tokens), tokens), 'the marks').toBeGreaterThanOrEqual(4.5);
        }
    );

    it.each(all)(
        "%s: a seabed shrimp's legs, in every hue and stray a floor draws, stand out from the deep water and the far dunes",
        (_, tokens) => {
            // Its legs' tone as its dye gives it (src/tank/seabed/figures/shrimp.ts), at each end of a floor's stray
            // (src/tank/pixel-art/dyes.ts); behind them the water at the floor and the far dunes, see-through over it
            // (src/styles/seabed.css)
            const [{ hues, tones }] = shrimp(seeded(1)).dyes;
            const leg: { l: number; c: number; turn?: number } | undefined = tones.g;
            expect(leg, 'its legs').toBeDefined();
            const { l, c, turn = 0 } = leg ?? { l: 0, c: 0 };
            const dunes = /\.seabed-dunes \{[^}]*background: ([^;]+);[^}]*opacity: ([\d.]+);/.exec(seabedCss);
            expect(dunes, '.seabed-dunes').not.toBeNull();
            const water = evaluate('var(--water-deep)', tokens);
            const unders = [water, over(evaluate(dunes?.[1] ?? '', tokens), Number(dunes?.[2]), water)];
            const strays = [-STRAY.light, STRAY.light].flatMap((light) =>
                STRAY.vivid.map((factor) => ({ light, factor }))
            );
            // One tone for both themes, between the dark water and the light: about 2.9:1 is the most it reaches as
            // written, 2.83:1 at worst; a floor's stray takes it to about 2.36:1 at worst
            const failing = hues
                .flatMap(([low, high]) => Array.from({ length: high - low + 1 }, (__, at) => low + at))
                .flatMap((hue) =>
                    strays.flatMap(({ light, factor }) =>
                        unders.map((under) => contrast(fromOklch(l + light, c * factor, hue + turn), under))
                    )
                )
                .filter((ratio) => ratio < 2.3)
                .map((ratio) => `${ratio.toFixed(2)}:1`);
            expect(failing).toEqual([]);
        }
    );
});

describe("the picture a fish's link shows", () => {
    it("is drawn in Midnight's colours, as the page works them out", () => {
        const tokens = block("[data-theme='midnight']");
        for (const [colour, token] of [
            [MIDNIGHT.ink, '--ink'],
            [MIDNIGHT.onWater, '--on-water'],
            [MIDNIGHT.gold, '--gold'],
            [MIDNIGHT.goldInk, '--gold-ink']
        ] as const)
            expect(
                encode(evaluate(`var(${token})`, tokens)).map((channel) => Math.round(channel * 255)),
                token
            ).toEqual(colour);
        expect([tokens['--fish-l'], tokens['--fish-vivid']].map(Number)).toEqual([
            MIDNIGHT.fish.lightness,
            MIDNIGHT.fish.vivid
        ]);
    });
});

describe('motion', () => {
    it('give the ease out as a cubic-bezier, so what src/ui/motion.ts reads at runtime animates', () => {
        expect(css).toMatch(/--ease-out:\s*cubic-bezier\(\s*[\d.]+(?:\s*,\s*-?[\d.]+){3}\s*\);/);
    });
});

describe('fonts', () => {
    it("give the fish's measure and the light the page's monospace: MONO is --font-mono, quotes aside", () => {
        const [, token = ''] = /--font-mono:\s*([^;]+);/.exec(css) ?? [];
        expect(MONO).toMatch(/monospace$/);
        expect(token.replaceAll("'", '"')).toBe(MONO);
    });

    it('draw a bubble on the line its pixel twin is measured against: BUBBLE_LINE is .bubble’s font', () => {
        const [, size = ''] = /\.bubble,\s*\.snow\s*\{[^}]*font:\s*\d+\s+(\d+)px\/1\b/.exec(creaturesCss) ?? [];
        expect(Number(size)).toBe(BUBBLE_LINE);
    });
});
