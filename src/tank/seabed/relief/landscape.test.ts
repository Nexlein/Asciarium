import { describe, expect, it } from 'vitest';
import { lightOf } from '../../low-poly/light.ts';
import { lit } from '../../low-poly/relief.ts';
import { PIXEL } from '../../pixel-art/rows.ts';
import { seeded } from '../../world/chance.ts';
import { GRID } from '../grid.ts';
import { tintsOf } from '../../low-poly/tints.ts';
import { rock } from '../pieces.ts';
import { carveRock } from './landscape.ts';

/** How wide a column is on the page: the site's own font, a narrower one, and large text. */
const CELLS = [7.2, 6, 14];
/** How high eyes on a cave's second row reach, in pixels of the drawing. */
const EYES = (1.7 * GRID.line) / PIXEL;
const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);
/** Rocks of every size, with a cave when they are big enough for one: in characters, and the same in pixels. */
const ROCKS = SEEDS.flatMap((seed) => {
    const random = seeded(seed);
    const drawn = rock(random, (seed % 6) / 5, true);
    return CELLS.map((cell) => ({ drawn, cell, cut: carveRock(seeded(seed), drawn, cell) }));
});

/** The pixels of a rock's column, from the sand up. */
const columnOf = ({ wide, high, grains }: (typeof ROCKS)[number]['cut']['relief'], x: number) =>
    Array.from({ length: high }, (_, up) => grains[(high - 1 - up) * wide + x]);

/** What a sum and how many went in it come to, on average. */
const mean = ([sum, all]: number[]) => sum! / all!;

describe('carveRock', () => {
    it('gives the height of what is drawn at each column, near the height of its characters', () => {
        for (const [at, { drawn, cell, cut }] of ROCKS.entries()) {
            const { profile, relief } = cut;
            expect(profile).toHaveLength(drawn.profile.length);
            expect(Math.abs(relief.wide * PIXEL - profile.length * cell)).toBeLessThanOrEqual(PIXEL / 2);
            for (const [col, height] of profile.entries()) {
                const pixels = columnOf(relief, Math.floor(((col + 0.5) * relief.wide) / profile.length));
                expect(pixels.findLastIndex(Boolean) + 1, `${at}, ${col}`).toBe(
                    Math.round((height * GRID.line) / PIXEL)
                );
                const isOverCave = drawn.cave && Math.abs(col + 0.5 - drawn.cave.col - drawn.cave.width / 2) < 5;
                if (!isOverCave) expect(Math.abs(height - drawn.profile[col]!), `${at}, ${col}`).toBeLessThan(1);
            }
        }
    });

    it('shows no water through it: solid from its outline to the sand, all along its foot', () => {
        for (const { cut } of ROCKS)
            for (let x = 0; x < cut.relief.wide; x++) {
                const pixels = columnOf(cut.relief, x);
                const high = pixels.findLastIndex(Boolean) + 1;
                expect(high).toBeGreaterThan(0);
                expect(pixels.slice(0, high).every(Boolean)).toBe(true);
            }
    });

    it('never carves two alike, some with moss on their top, some bare', () => {
        const drawings = ROCKS.map(({ cut }) => JSON.stringify(cut.relief.grains));
        expect(new Set(drawings).size).toBe(ROCKS.length);
        const mossy = ROCKS.filter(({ cut }) => cut.relief.grains.some((grain) => grain?.tint === 'moss'));
        expect(mossy.length / ROCKS.length).toBeGreaterThan(0.25);
        expect(mossy.length / ROCKS.length).toBeLessThan(0.65);
    });

    it('lights its stones in several tones whatever the light, no tone over most of it', () => {
        const paints = tintsOf(seeded(1));
        for (const { cut } of ROCKS)
            for (const light of [1, 2, 3, 4, 5].map(lightOf)) {
                const stone = lit(cut.relief, paints, light).dots.filter((dot) => dot?.tint === 'rock');
                const tones = [...Map.groupBy(stone, (dot) => dot!.step).values()].map((each) => each.length);
                expect(tones.length).toBeGreaterThanOrEqual(4);
                expect(Math.max(...tones) / stone.length).toBeLessThan(0.75);
            }
    });

    it('lights them from the side the light comes from: lighter toward it, and above', () => {
        const paints = tintsOf(seeded(1));
        for (const light of [1, 2, 3, 4, 5].map(lightOf)) {
            const tones = { toward: [0, 0], away: [0, 0], top: [0, 0], foot: [0, 0] };
            const count = (half: keyof typeof tones, step: number) => {
                tones[half][0]! += step;
                tones[half][1]!++;
            };
            for (const { relief } of ROCKS.map(({ cut }) => cut))
                for (const [at, dot] of lit(relief, paints, light).dots.entries()) {
                    if (dot?.tint !== 'rock') continue;
                    const [x, y] = [
                        (at % relief.wide) - relief.wide / 2,
                        Math.floor(at / relief.wide) - relief.high / 2
                    ];
                    count(x * light.from[0] > 0 ? 'toward' : 'away', dot.step);
                    count(y * light.from[1] > 0 ? 'top' : 'foot', dot.step);
                }
            expect(mean(tones.toward)).toBeGreaterThan(mean(tones.away));
            expect(mean(tones.top)).toBeGreaterThan(mean(tones.foot));
        }
    });

    it('parts its stones by dark seams, and shades them round its cave', () => {
        const stepsOf = ({ relief }: (typeof ROCKS)[number]['cut']) =>
            new Set(relief.grains.flatMap((grain) => (grain?.tint === 'rock' && 'step' in grain ? [grain.step] : [])));
        // A rock of two stones or three may have none seen
        const seamed = ROCKS.filter(({ cut }) => stepsOf(cut).has(0));
        expect(seamed.length / ROCKS.length).toBeGreaterThan(0.9);
        for (const { drawn, cut } of ROCKS) expect(stepsOf(cut).has(1)).toBe(Boolean(drawn.cave));
    });

    it('opens its cave under its outline, dark all round the eyes that may look out of it', () => {
        const caved = ROCKS.filter(({ drawn }) => drawn.cave);
        expect(caved.length).toBeGreaterThan(20);
        // And in the lowest rock that has one
        const low = { profile: Array.from({ length: 20 }, () => 1.9), cave: { col: 6, width: 4 } };
        const lowest = SEEDS.map((seed) => ({ drawn: low, cell: 7.2, cut: carveRock(seeded(seed), low, 7.2) }));
        for (const { drawn, cut } of [...caved, ...lowest]) {
            const { profile, relief } = cut;
            const { col, width } = drawn.cave!;
            const column = relief.wide / profile.length;
            for (let x = Math.ceil((col + 0.25 * width) * column); x < Math.floor((col + 0.75 * width) * column); x++) {
                const pixels = columnOf(relief, x);
                expect(pixels.slice(0, Math.ceil(EYES)).every((grain) => grain?.tint === 'cave')).toBe(true);
            }
            // Rock all round it, over it as beside it
            for (let x = 0; x < relief.wide; x++) {
                const pixels = columnOf(relief, x).filter(Boolean);
                const dark = pixels.findLastIndex((grain) => grain!.tint === 'cave') + 1;
                if (dark) expect(pixels.length - dark).toBeGreaterThanOrEqual(3);
            }
            expect(columnOf(relief, 0)[0]!.tint).not.toBe('cave');
        }
        for (const { drawn, cut } of ROCKS)
            if (!drawn.cave) expect(cut.relief.grains.some((grain) => grain?.tint === 'cave')).toBe(false);
    });
});
