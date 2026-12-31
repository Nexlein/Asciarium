import { describe, expect, it } from 'vitest';
import { lightOf } from '../low-poly/light.ts';
import type { Place } from '../low-poly/solids.ts';
import { lit, reliefsOf, runsOf, toneOf } from './relief.ts';
import type { Stroke } from './relief.ts';

const LIGHT = lightOf(1);
const PAINTS = { stem: {}, leaf: { calm: 0.4 }, heart: { flat: 3 } } as const;

/** A line of this colour from one place to another, `half` as wide on either side. */
const line = <Colour extends string>(tint: Colour, from: Place, to: Place, half: number): Stroke<Colour> => ({
    tint,
    line: [from, to],
    widths: [half, half]
});

/** Where a drawing has a pixel of this colour, or of any: its column and its row, from its top left corner. */
const placesOf = ({ wide, grains }: ReturnType<typeof reliefsOf>[0], tint?: string) =>
    grains.flatMap((grain, at) =>
        grain && (!tint || grain.tint === tint) ? [[at % wide, Math.floor(at / wide)] as const] : []
    );

describe('reliefsOf', () => {
    it('draws two CSS pixels to one, from the top of what it holds down to the sand', () => {
        const [post] = reliefsOf([[line('stem', [0, 0], [0, -20], 2.6)]]);
        // A pixel either side of its line and one past its top, round; its foot, round too, is in the sand
        expect(post.wide).toBe(3);
        expect(post.high).toBe(11);
        expect(placesOf(post).filter(([, y]) => y === post.high - 1)).toHaveLength(3);
    });

    it('lights what leans as a whole as one, one lean for its every pixel', () => {
        const lean = [0.2, -0.3] as const;
        const [blade] = reliefsOf([[{ ...line('leaf', [0, 0], [4, -20], 2), lean }]]);
        for (const grain of blade.grains) if (grain) expect(grain).toEqual({ tint: 'leaf', lean });
    });

    it('draws a line too thin for a pixel as one pixel wide all along, in one piece', () => {
        const [thread] = reliefsOf([[line('stem', [0, 0], [14, -30], 0.1)]]);
        const rows = Map.groupBy(placesOf(thread), ([, y]) => y);
        expect(rows.size).toBe(thread.high);
        const places = new Set(placesOf(thread).map(([x, y]) => `${x} ${y}`));
        for (const [x, y] of placesOf(thread).filter(([, row]) => row > 0))
            expect([-1, 0, 1].some((aside) => places.has(`${x + aside} ${y - 1}`))).toBe(true);
    });

    it('paints its strokes in order, the last over the others', () => {
        const strokes = [line('stem', [0, 0], [0, -20], 5), line('heart', [0, -10], [0, -10], 3)];
        expect(placesOf(reliefsOf<string>([strokes])[0], 'heart').length).toBeGreaterThan(2);
        expect(placesOf(reliefsOf<string>([strokes.toReversed()])[0], 'heart')).toEqual([]);
    });

    it('gives every pose the same box, and one that is rooted its foot in the middle', () => {
        const up = [line('stem', [0, 0], [0, -30], 1)];
        const aside = [line('stem', [0, 0], [24, -10], 1)];
        for (const isRooted of [false, true]) {
            const [first, second] = reliefsOf([up, aside], isRooted);
            expect([first.wide, first.high]).toEqual([second!.wide, second!.high]);
            const foot = placesOf(first).filter(([, y]) => y === first.high - 1);
            expect(foot.some(([x]) => x === (first.wide - 1) / 2)).toBe(isRooted);
        }
    });
});

describe('toneOf', () => {
    it('holds a colour that is, then a pixel’s own tone, else lights it as it leans', () => {
        expect(toneOf({ tint: 'heart', step: 1 }, PAINTS, LIGHT)).toBe(3);
        expect(toneOf({ tint: 'stem', step: 1 }, PAINTS, LIGHT)).toBe(1);
        const [x, y] = LIGHT.from;
        const toward = toneOf({ tint: 'stem', lean: [x, y] }, PAINTS, LIGHT);
        const away = toneOf({ tint: 'stem', lean: [-x, -y] }, PAINTS, LIGHT);
        expect(toward).toBeGreaterThan(away);
        // A calm colour goes less far from light to shade
        const calm = (sign: number) => toneOf({ tint: 'leaf', lean: [sign * x, sign * y] }, PAINTS, LIGHT);
        expect(calm(1) - calm(-1)).toBeLessThan(toward - away);
    });
});

describe('runsOf', () => {
    it('draws each pixel once, in its colour and tone, a path for each', () => {
        const [relief] = reliefsOf<keyof typeof PAINTS>([
            [
                line('stem', [0, 0], [6, -40], 4),
                line('leaf', [0, -20], [20, -26], 3),
                line('heart', [6, -40], [6, -40], 3)
            ]
        ]);
        const drawn = lit(relief, PAINTS, LIGHT);
        const runs = runsOf(drawn);
        expect(new Set(runs.map(({ tint, step }) => `${tint} ${step}`)).size).toBe(runs.length);
        const covered = new Map<number, string>();
        for (const { tint, step, d } of runs)
            for (const [, x, y, long] of d.matchAll(/M(\d+) (\d+)h(\d+)v1h-\3z/g))
                for (let at = Number(x); at < Number(x) + Number(long); at++) {
                    expect(covered.has(Number(y) * relief.wide + at)).toBe(false);
                    covered.set(Number(y) * relief.wide + at, `${tint} ${step}`);
                }
        for (const [at, dot] of drawn.dots.entries()) expect(covered.get(at)).toBe(dot && `${dot.tint} ${dot.step}`);
    });
});
