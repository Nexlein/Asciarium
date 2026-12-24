// A creature that passes by in each style: low poly (facets.ts), pixel art (pixels.ts) and characters (characters.ts).
import { describe, expect, it } from 'vitest';
import { lightOf } from '../low-poly/light.ts';
import { toned } from '../low-poly/tones.ts';
import { tintsOf } from '../seabed/low-poly/tints.ts';
import { seeded } from '../world/chance.ts';
import { TONES, glyphsOfCreature } from './characters.ts';
import { facesOfCreature } from './facets.ts';
import { jellyfish } from './jellyfish.ts';
import { octopus } from './octopus.ts';
import { MIDWAY, isInside } from './parts.ts';
import type { Moment, Part } from './parts.ts';
import { pixelsOf, runsOf } from './pixels.ts';
import { shrimp } from './shrimp.ts';
import { turtle } from './turtle.ts';

const CREATURES = Object.entries({ octopus, shrimp, jellyfish, turtle });
const PAINTS = tintsOf(seeded(1));
const LIGHT = lightOf(1);
const MOMENT: Moment = { ...MIDWAY, stroke: 0.3, sway: 0.6 };
const SQUARE = [
    [-10, -10, 0],
    [10, -10, 0],
    [10, 10, 0],
    [-10, 10, 0]
] as const;
const hull = (more: Partial<Extract<Part, { kind: 'hull' }>> = {}): Part => ({
    kind: 'hull',
    tint: 'body',
    outline: SQUARE,
    domes: [[0, 0, 8]],
    text: '~-',
    ...more
});

/** Moments all through a swim, in one posture after another. */
const MOMENTS = Array.from({ length: 24 }, (_, at): Moment => ({
    ...MIDWAY,
    stroke: (at / 12) % 1,
    sway: at / 24,
    tuck: at % 3 ? 0 : at / 23,
    spread: Math.sin(at * 1.7),
    lean: Math.cos(at * 2.3)
}));
/** Twice a shape's area, more than nothing for one that turns one way. */
const areaOf = (points: readonly (readonly [number, number, ...unknown[]])[]) =>
    points.reduce((sum, [x, y], at) => sum + points.at(at - 1)![0] * y - x * points.at(at - 1)![1], 0);
const glyphsOf = (parts: readonly Part[]) => glyphsOfCreature(() => parts)(MOMENT);

describe('low poly', () => {
    it.each(CREATURES)('cuts %s once: its facets only move, and none folds over', (_, creature) => {
        for (let seed = 1; seed <= 30; seed++) {
            const partsAt = creature(seeded(seed));
            const facesAt = facesOfCreature(partsAt, seed);
            const cuts = MOMENTS.map((moment) => {
                const faces = facesAt(moment);
                const hulls = partsAt(moment).filter((part) => part.kind === 'hull');
                const corners = hulls.flatMap(({ outline, domes }) => [...outline, ...domes]).map(String);
                const cut = faces.filter(({ points }) => points.every((point) => corners.includes(String(point))));
                // All of them turn one way, and cover the outlines between them
                const areas = cut.map(({ points }) => areaOf(points));
                expect(new Set(areas.filter((area) => Math.abs(area) > 1).map(Math.sign)).size).toBe(1);
                const whole = hulls.reduce((sum, { outline }) => sum + Math.abs(areaOf(outline)), 0);
                expect(Math.abs(areas.reduce((sum, area) => sum + area, 0))).toBeCloseTo(whole, 3);
                // Which corners each joins, and how many faces there are in all
                return `${faces.length}: ${cut.map(({ points }) => points.map((point) => corners.indexOf(String(point))).join('-')).join(' ')}`;
            });
            expect(new Set(cuts).size).toBe(1);
        }
    });
});

/** The pixel at a place of these parts' drawing. */
const dotsOf = (parts: readonly Part[]) => {
    const { left, top, wide, dots } = pixelsOf(parts, PAINTS, LIGHT);
    return (x: number, y: number) => dots[(Math.floor(y / 2) - top) * wide + Math.floor(x / 2) - left];
};

describe('pixel art', () => {
    it('fills a hull, lighter where the light comes from, and nothing round it', () => {
        const dot = dotsOf([hull()]);
        const { from } = LIGHT;
        const toward = Math.sign(from[0]) || 1;
        expect(dot(toward * 7, -7)!.step).toBeGreaterThan(dot(toward * -7, 7)!.step);
        const { dots, wide, high } = pixelsOf([hull()], PAINTS, LIGHT);
        expect([wide, high, dots.filter(Boolean).length]).toEqual([10, 10, 100]);
    });

    it('paints a part over the ones before it, and keeps a thin line whole', () => {
        const line: Part = {
            kind: 'limb',
            tint: 'tip',
            line: [
                [-20, 0],
                [20, 0]
            ],
            widths: [0.2, 0.2]
        };
        const over = dotsOf([hull(), line]);
        for (let x = -19; x < 20; x += 2)
            expect([over(x, 0), over(x, -1)].some((dot) => dot?.tint === 'tip')).toBe(true);
        expect(dotsOf([line, hull()])(1, 1)!.tint).toBe('body');
    });

    it('gives an eye its white and its dark heart', () => {
        for (const look of ['pale', 'dark'] as const) {
            const { dots } = pixelsOf([{ kind: 'eye', at: [0, 0], size: 5, look }], PAINTS, LIGHT);
            const whites = dots.filter((dot) => dot?.tint === 'white').length;
            const darks = dots.filter((dot) => dot?.tint === 'dark').length;
            expect(whites).toBeGreaterThan(0);
            expect(darks).toBeGreaterThan(0);
            expect(whites > darks).toBe(look === 'pale');
        }
    });

    it.each(CREATURES)('draws %s as paths that cover its pixels, once each', (_, creature) => {
        const drawing = pixelsOf(creature(seeded(5))(MOMENT), PAINTS, LIGHT);
        const covered = runsOf(drawing).flatMap(({ d }) =>
            Array.from(d.matchAll(/h(\d+)v/g), ([, run]) => Number(run))
        );
        expect(covered.reduce((sum, run) => sum + run, 0)).toBe(drawing.dots.filter(Boolean).length);
    });
});

/** The lightness past which a colour stands out 3 to 1 from the water: over it by night, under it by day. */
const READABLE = { night: 0.5, day: 0.52 };
/** How light a colour written in oklch is, from 0 to 1. */
const lightnessOf = (colour: string) => Number(colour.match(/^oklch\(([\d.]+)/)![1]);
/** A line that gets longer as its stroke goes. */
const growing = ({ stroke }: Moment): Part[] => [
    {
        kind: 'limb',
        tint: 'body',
        line: [
            [0, 0],
            [40 + 20 * stroke, 0]
        ],
        widths: [2, 1],
        text: '-'
    }
];

describe('characters', () => {
    it('writes a hull round its outline: its own along its top and its foot, brackets up its sides', () => {
        const glyphs = glyphsOf([hull()]);
        const texts = (keep: (x: number, y: number) => boolean) =>
            new Set(glyphs.filter(({ x, y }) => keep(x, y)).map(({ text }) => text));
        expect(texts((_, y) => y < -9)).toEqual(new Set(['~']));
        expect(texts((_, y) => y > 9)).toEqual(new Set(['-']));
        expect(
            glyphsOf([hull({ outline: SQUARE.map(([x, y, z]) => [x * 3, y * 3, z]) })]).map(({ text }) => text)
        ).toEqual(expect.arrayContaining(['(', ')']));
    });

    it('hides what a hull stands in front of', () => {
        const mark: Part = { kind: 'mark', tint: 'tip', at: [0, 0], size: 2, text: '*' };
        expect(glyphsOf([mark, hull()]).some(({ text }) => text === '*')).toBe(false);
        expect(glyphsOf([hull(), mark]).some(({ text }) => text === '*')).toBe(true);
    });

    it('turns each character the way its line goes, never upside down, and ends on its own', () => {
        const limb: Part = {
            kind: 'limb',
            tint: 'body',
            line: [
                [0, 0],
                [40, 40]
            ],
            widths: [2, 1],
            text: '--',
            tip: 'o'
        };
        const glyphs = glyphsOf([limb]);
        expect(glyphs.at(-1)!.text).toBe('o');
        expect(glyphs.slice(0, -1).every(({ text }) => text === '-')).toBe(true);
        for (const { turn } of glyphs) expect(turn).toBeCloseTo(Math.PI / 4);
        const back = glyphsOf([{ ...limb, line: [...limb.line].toReversed() }]);
        for (const { turn } of back) expect(turn).toBeCloseTo(Math.PI / 4);
    });

    it('leaves out a part with no character of its own', () => {
        expect(glyphsOf([{ kind: 'mark', tint: 'tip', at: [0, 0], size: 2 }, hull({ text: undefined })])).toEqual([]);
    });

    it.each(CREATURES)('writes %s light on the night water and dark on the day water', (_, creature) => {
        for (let seed = 1; seed <= 60; seed++) {
            const paints = tintsOf(seeded(seed));
            for (const { tint } of glyphsOfCreature(creature(seeded(seed)))(MOMENT)) {
                if (!tint) continue;
                expect(lightnessOf(toned(paints[tint].night, TONES.night, 1))).toBeGreaterThan(READABLE.night);
                expect(lightnessOf(toned(paints[tint].day, TONES.day, 1))).toBeLessThan(READABLE.day);
            }
        }
    });

    it('writes a limb with as many characters however long it gets', () => {
        const glyphsAt = glyphsOfCreature(growing);
        const [short, long] = [0, 1].map((stroke) => glyphsAt({ ...MOMENT, stroke }));
        expect(short!.length).toBe(long!.length);
        expect(long!.at(-1)!.x).toBeGreaterThan(short!.at(-1)!.x);
    });

    it.each(CREATURES)('writes %s in characters the font has, its eyes in the colour of the page', (_, creature) => {
        for (let seed = 1; seed <= 60; seed++) {
            const partsAt = creature(seeded(seed));
            const [parts, glyphs] = [partsAt(MOMENT), glyphsOfCreature(partsAt)(MOMENT)];
            expect(glyphs.length).toBeGreaterThan(20);
            expect(glyphs.length).toBeLessThan(120);
            // Plain ASCII, or the ring that is a bubble in the tank (GLYPHS.round)
            for (const { text } of glyphs) expect(text).toMatch(/^[!-~°]$/);
            const eyes = parts.filter(({ kind }) => kind === 'eye').length;
            expect(glyphs.filter(({ tint }) => tint === undefined)).toHaveLength(eyes);
        }
    });
});

it('tells what is inside an outline', () => {
    const outline = SQUARE.map(([x, y]) => [x, y] as const);
    expect(isInside(outline, 0, 0)).toBe(true);
    expect(isInside(outline, 9, -9)).toBe(true);
    expect(isInside(outline, 11, 0)).toBe(false);
    expect(isInside(outline, 0, -11)).toBe(false);
});
