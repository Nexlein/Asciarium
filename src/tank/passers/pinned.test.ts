// The creatures that pass by, pinned: what a few seeds draw, in each style, and the ways they take. The other tests say
// what must hold of any creature; here a change in any number of a drawing changes a hash, so none goes unseen. Changed
// on purpose, once looked at on the page: `npx vitest run src/tank/passers/pinned.test.ts -u`.
import { describe, expect, it } from 'vitest';
import { hash } from '../../../tests/fixtures.ts';
import { lightOf } from '../low-poly/light.ts';
import { tintsOf } from '../seabed/low-poly/tints.ts';
import { seeded } from '../world/chance.ts';
import { glyphsOfCreature } from './characters.ts';
import { startCrossing } from './crossing.ts';
import type { Waters } from './crossing.ts';
import { facesOfCreature } from './facets.ts';
import { HABITS } from './habits.ts';
import { inkCloud } from './ink.ts';
import { MIDWAY } from './parts.ts';
import type { Creature, Moment } from './parts.ts';
import { pixelsOf, runsOf } from './pixels.ts';
import { whole } from './whole.ts';

const SEEDS = [1, 2, 3, 5, 8, 13, 21, 34, 55, 89];
/** Moments of a swim, in one posture after another, turned, and on its way round. */
const MOMENTS = Array.from({ length: 8 }, (_, at): Moment => ({
    ...MIDWAY,
    stroke: at / 8,
    sway: (at * 0.3) % 1,
    tuck: at % 3 ? 0 : at / 7,
    spread: Math.sin(at * 1.7),
    lean: Math.cos(at * 2.3),
    tilt: at % 2 ? 0 : at / 8,
    facing: at % 4 === 1 ? -0.6 : 1
}));
const WIDE: Waters = { width: 1440, height: 900, top: 130, bottom: 710, beyond: 170, open: true };
const PHONE: Waters = { width: 390, height: 844, top: 430, bottom: 704, beyond: 130, open: false };

/** One hash for all of it, its numbers to the hundredth. */
const pin = (drawn: unknown) =>
    hash(JSON.stringify(drawn, (_, value) => (typeof value === 'number' ? Math.round(value * 100) / 100 || 0 : value)));

/** What these seeds draw at every moment: the creature's parts, and what each style makes of them. */
function drawings(draw: (seed: number) => Creature) {
    const paints = tintsOf(seeded(1));
    const all = SEEDS.map((seed) => {
        const creature = whole(draw(seed));
        return { creature, facesAt: facesOfCreature(creature, seed), glyphsAt: glyphsOfCreature(creature) };
    });
    const each = (at: (one: (typeof all)[number], moment: Moment) => unknown) =>
        pin(all.map((one) => MOMENTS.map((moment) => at(one, moment))));
    return {
        parts: each(({ creature }, moment) => creature(moment)),
        ascii: each(({ glyphsAt }, moment) => glyphsAt(moment)),
        facets: each(({ facesAt }, moment) => facesAt(moment)),
        pixel: each(({ creature }, moment) => {
            const drawing = pixelsOf(creature(moment), paints, lightOf(1));
            return [drawing.left, drawing.top, runsOf(drawing)];
        })
    };
}

/** The ways these seeds take, second after second, touched now and then. */
function ways(kind: keyof typeof HABITS, room: Waters): string {
    return pin(
        SEEDS.map((seed) => {
            const left: unknown[] = [];
            const crossing = startCrossing(HABITS[kind], seeded(seed), room, {
                bubble: (...at) => left.push(['bubble', ...at]),
                ink: (...at) => left.push(['ink', ...at])
            });
            for (let step = 1; !crossing.isOver && step < 4000; step++) {
                crossing.step(0.1, room, step % 90 > 60);
                if (step % 110 === 0) crossing.touch({ x: crossing.x + 5, y: crossing.y - 5 });
                const { x, y, moment, glow, dyes } = crossing;
                if (step % 5 === 0) left.push([x, y, moment, glow, dyes]);
            }
            return left;
        })
    );
}

describe('a few seeds', () => {
    it('draw the same creatures, in each style, as pinned', () => {
        const drawn = Object.entries(HABITS).map(([kind, { draw }]) => [kind, drawings((seed) => draw(seeded(seed)))]);
        expect(Object.fromEntries(drawn)).toMatchInlineSnapshot(`
          {
            "jellyfish": {
              "ascii": "75407cfd5e58a",
              "facets": "16d71ad294aa6b",
              "parts": "7979abbf86e5c",
              "pixel": "1fb853fc7a1ad2",
            },
            "octopus": {
              "ascii": "82b484084d9b7",
              "facets": "13965940f7760a",
              "parts": "1b7a852bc8714f",
              "pixel": "f0a6826e19f2e",
            },
            "shrimp": {
              "ascii": "13d4306251d2b8",
              "facets": "63d7a6cef011c",
              "parts": "481a8817f0717",
              "pixel": "9668073177a04",
            },
            "turtle": {
              "ascii": "913397894a321",
              "facets": "192b1872987b24",
              "parts": "1bade2f61f1e5f",
              "pixel": "46dfa54c8c4bb",
            },
          }
        `);
    });

    it('draw the same ink, as pinned', () => {
        expect(drawings((seed) => inkCloud(seeded(seed)))).toMatchInlineSnapshot(`
          {
            "ascii": "afeb8d1ed4885",
            "facets": "13529d23eab3d0",
            "parts": "bb8b1241a3d43",
            "pixel": "1e03bd4d6c4193",
          }
        `);
    });

    it('take the same ways, on a wide screen and a phone, as pinned', () => {
        const kinds = Object.keys(HABITS) as (keyof typeof HABITS)[];
        const taken = kinds.map((kind) => [kind, { wide: ways(kind, WIDE), phone: ways(kind, PHONE) }]);
        expect(Object.fromEntries(taken)).toMatchInlineSnapshot(`
          {
            "jellyfish": {
              "phone": "1cbe6a1f17ed7e",
              "wide": "1a472ee092b63e",
            },
            "octopus": {
              "phone": "1ca1e2b88e162a",
              "wide": "874666ab26187",
            },
            "shrimp": {
              "phone": "10b4db2c4ce568",
              "wide": "1f6ffdc9f6b008",
            },
            "turtle": {
              "phone": "f0bdf80fe977c",
              "wide": "1d5992e63b19bd",
            },
          }
        `);
    });
});
